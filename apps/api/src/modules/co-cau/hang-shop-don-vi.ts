// @bizcity-layer M data/masterdata
// [2026-12-11 08:00 AM kiennt] NT-DM-023 — gán hạng shop / cờ không nhận phân bổ chi phí chung cho đơn vị loại Cửa hàng (ghi bảng branches); phân hệ Kế toán gọi qua đây (A-17) (đóng góp)
import { z } from 'zod';
import { sql } from 'kysely';
import type { Db } from '../../db/client.js';
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { writeAudit } from '../../core/audit.js';

const khongDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').trim().toLowerCase();
/** Đơn vị là cửa hàng (có hạng shop) theo tên gọi cấp: Cửa hàng / Shop / Điểm bán. */
export const laCuaHang = (levelLabel: string | null | undefined) => ['cua hang', 'shop', 'diem ban'].includes(khongDau(levelLabel ?? ''));

export const ganInput = z.object({
  codes: z.array(z.string().trim().min(1).max(32)).min(1, 'Chọn ít nhất một cửa hàng').max(5000),
  /** Mã hạng; null = bỏ hạng (trọng số 1); bỏ trống = giữ nguyên. */
  tierCode: z.string().trim().max(32).nullable().optional(),
  noCostAllocation: z.boolean().optional(),
});

/** Đổi hạng / cờ "không nhận phân bổ" của các cửa hàng; mỗi đơn vị đổi ghi một dòng nhật ký (thẻ Lịch sử của đơn vị). */
export async function ganHang(trx: Db, auth: AuthContext, input: z.infer<typeof ganInput>) {
  await sql`SELECT set_config('ketoan.actor_name', ${auth.actorName || auth.actor}, true)`.execute(trx);
  const codes = [...new Set(input.codes)];
  const rows = (await sql<{ id: string; code: string; name: string; level_label: string; no_cost_allocation: boolean; tier_code: string | null }>`
    SELECT b.id, b.code, b.name, b.level_label, b.no_cost_allocation, t.code AS tier_code
      FROM branches b LEFT JOIN shop_tiers t ON t.id = b.shop_tier_id WHERE b.tenant_id = ${auth.tenantId} AND b.code = ANY(${codes}::text[])`.execute(trx)).rows;
  const thieu = codes.filter((c) => !rows.some((r) => r.code === c));
  if (thieu.length) throw Errors.notFound(`đơn vị ${thieu.slice(0, 8).join(', ')}`);
  const khongPhai = rows.filter((r) => !laCuaHang(r.level_label));
  if (khongPhai.length) throw Errors.validation(`Chỉ đơn vị loại Cửa hàng mới có hạng shop: ${khongPhai.slice(0, 8).map((r) => `${r.code} · ${r.name}`).join(', ')}${khongPhai.length > 8 ? '…' : ''}`);
  let tier: { id: string; code: string } | null | undefined;
  if (input.tierCode === null || input.tierCode === '') tier = null;
  else if (input.tierCode !== undefined) {
    const t = (await sql<{ id: string; code: string; is_active: boolean }>`SELECT id, code, is_active FROM shop_tiers WHERE tenant_id = ${auth.tenantId} AND lower(code) = lower(${input.tierCode})`.execute(trx)).rows[0];
    if (!t) throw Errors.validation(`Hạng ${input.tierCode} không có`);
    if (!t.is_active) throw Errors.validation(`Hạng ${t.code} đã ngừng dùng`);
    tier = { id: t.id, code: t.code };
  }
  let doi = 0;
  for (const r of rows) {
    const truoc: Record<string, unknown> = {}, sau: Record<string, unknown> = {};
    if (tier !== undefined && (r.tier_code ?? null) !== (tier?.code ?? null)) { truoc.shopTier = r.tier_code ?? ''; sau.shopTier = tier?.code ?? ''; }
    if (input.noCostAllocation !== undefined && r.no_cost_allocation !== input.noCostAllocation) { truoc.noCostAllocation = r.no_cost_allocation; sau.noCostAllocation = input.noCostAllocation; }
    if (!Object.keys(sau).length) continue;
    await sql`UPDATE branches SET ${sql.join([
      ...('shopTier' in sau ? [sql`shop_tier_id = ${tier?.id ?? null}`] : []),
      ...('noCostAllocation' in sau ? [sql`no_cost_allocation = ${input.noCostAllocation!}`] : []),
    ], sql`, `)} WHERE id = ${r.id}`.execute(trx);
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'co_cau.unit_update', objectType: 'branch', objectId: r.code, before: truoc, after: sau });
    doi++;
  }
  return { doi };
}
