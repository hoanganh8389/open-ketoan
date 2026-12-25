// @bizcity-layer M data/masterdata
// [2026-12-23 02:20 PM Võ Hoàng] NGHIEM-THU — NT-DM-031 (chốt 23/12): lịch sử giá của một bảng giá (DM14), đọc từ nhật ký bằng chứng sẵn có —
//   mỗi lần Ghi giá (sửa tay / nhập Excel) savePriceRows đã ghi giá cũ → giá mới từng ô, người làm, nguồn. Không migration, không ghi thêm (đóng góp)
/**
 * GET /api/v1/catalog/price-lists/:code/history?sku=&from=&to=
 * Nhật ký có hai dạng (như co-cau-history): bản cũ ghi before_data / after_data trực tiếp (action catalog.price_list.prices);
 * bản qua action (core.price-list.prices-save) ghi after_data = { input, notes: { audit: [{ action, objectId, before, after }] } }.
 * Mỗi ô có giá đổi một dòng: thời gian, người làm, mã, ĐVT, giá cũ, giá mới, nguồn. Ô ghi lại đúng giá cũ thì bỏ.
 */
import { sql } from 'kysely';
import type { Db } from '../../db/client.js';

export type NguonGia = 'sua-gia' | 'excel' | 'khac';
export interface DongLichSuGia { at: string; by: string; sku: string; name: string; unit: string; before: number | null; after: number | null; source: NguonGia }

interface Ghi { before?: { prices?: { sku: string; unit: string; price: number | null }[] }; after?: { source?: string; rows?: { sku: string; unit: string; price: number | null }[] } }
const SO_LAN_TOI_DA = 500;
// [2026-12-24 10:40 AM Võ Hoàng] NGHIEM-THU — NT-DM-031: SC-AUDIT-1 — không lọc audit_logs theo tên ngoài AUDIT_KEEP trong SQL; lọc theo bảng giá (object_id / notes.audit), tên lần ghi so ở đây (đóng góp)
const LAN_GHI_GIA = 'catalog.price_list.prices';

export async function lichSuGia(trx: Db, tenantId: string, code: string, loc: { sku?: string; from?: string; to?: string } = {}): Promise<DongLichSuGia[]> {
  const den = loc.to ? sql`AND created_at < (${loc.to}::date + 1)` : sql``;
  const tu = loc.from ? sql`AND created_at >= ${loc.from}::date` : sql``;
  const rows = (await sql<{ created_at: Date; actor: string; action: string; object_id: string | null; before_data: unknown; after_data: unknown }>`
    SELECT created_at, actor, action, object_id, before_data, after_data FROM audit_logs
     WHERE tenant_id = ${tenantId} AND object_type = 'price_list' ${tu} ${den}
       AND (object_id = ${code}
         OR after_data -> 'notes' -> 'audit' @> ${JSON.stringify([{ action: 'catalog.price_list.prices', objectId: code }])}::jsonb)
     ORDER BY created_at DESC, id DESC LIMIT ${SO_LAN_TOI_DA}`.execute(trx)).rows;

  // Tên người làm: user:<id> → họ tên; còn lại giữ nguyên (khoá API, hệ thống…).
  const userIds = [...new Set(rows.map((r) => /^user:(\d+)$/.exec(r.actor)?.[1]).filter((x): x is string => Boolean(x)))];
  const users = userIds.length ? await trx.selectFrom('users').select(['id', 'full_name', 'email']).where('tenant_id', '=', tenantId).where('id', 'in', userIds).execute() : [];
  const ten = new Map<string, string>(users.map((u) => [`user:${u.id}`, u.full_name || u.email]));

  const out: Omit<DongLichSuGia, 'name'>[] = [];
  for (const r of rows) {
    const sau = (r.after_data ?? {}) as { notes?: { audit?: (Ghi & { action?: string; objectId?: unknown })[] } } & Ghi['after'];
    const lan: Ghi[] = Array.isArray(sau.notes?.audit)
      ? sau.notes.audit.filter((x) => x.action === LAN_GHI_GIA && String(x.objectId) === code)
      : r.action === LAN_GHI_GIA ? [{ before: r.before_data as Ghi['before'], after: sau as Ghi['after'] }] : [];
    for (const g of lan) {
      const cu = new Map((g.before?.prices ?? []).map((x) => [`${x.sku}|${x.unit}`, x.price ?? null]));
      const source: NguonGia = g.after?.source === 'sua-gia' || g.after?.source === 'excel' ? g.after.source : 'khac';
      for (const x of g.after?.rows ?? []) {
        if (loc.sku && x.sku !== loc.sku) continue;
        const before = cu.get(`${x.sku}|${x.unit}`) ?? null;
        const after = x.price ?? null;
        if (before === after) continue;
        out.push({ at: r.created_at.toISOString(), by: ten.get(r.actor) ?? r.actor, sku: x.sku, unit: x.unit, before, after, source });
      }
    }
  }
  const skus = [...new Set(out.map((x) => x.sku))];
  const tenHang = new Map(skus.length ? (await trx.selectFrom('products').select(['sku', 'name']).where('tenant_id', '=', tenantId).where('sku', 'in', skus).execute()).map((p) => [p.sku, p.name]) : []);
  return out.map((x) => ({ ...x, name: tenHang.get(x.sku) ?? '' }));
}
