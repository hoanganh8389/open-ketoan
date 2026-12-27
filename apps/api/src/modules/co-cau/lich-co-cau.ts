// @bizcity-layer M data/masterdata
// [2026-12-27 11:25 AM Johnny Chu - Chu Hoàng Anh] BL-15 — đổi cơ cấu theo ngày hiệu lực: ngày quá khứ bị từ chối, ngày tương lai chỉ ghi phiên bản, đến ngày tự áp, huỷ được lịch (bl-15-thiet-ke.md §2 luật 1–5, 7, 8)
/**
 * Một hàm dùng chung cho hai cửa đổi cơ cấu (DM16 `PATCH /api/v1/co-cau/units/:code` và Chi nhánh `PATCH /api/v1/branches/:code`):
 *
 *   - Ngày hiệu lực trước hôm nay (giờ Việt Nam) → từ chối, không ghi gì (luật 1, UAT26).
 *   - Hôm nay (hoặc bỏ trống) → đổi ngay như cũ; phiên bản ghi từ hôm nay (luật 2).
 *   - Ngày tương lai → chỉ ghi phiên bản cha / MST (`org_link_versions` unit_parent, `tax_id_versions` branch) qua hàm có sẵn của 0121;
 *     cây hiện tại, phân quyền, nhóm giá vốn giữ nguyên tới ngày đó (luật 3). Hồ sơ tại ngày (`bizcity_link_at`, `bizcity_tax_id_at`,
 *     `bizcity_internal_unit_at`) đọc thẳng phiên bản nên thấy ngay thay đổi đã lên lịch.
 *   - Lịch = phiên bản có ngày hiệu lực muộn hơn ngày ghi. Đến ngày, `apLich` đưa cây hiện tại về đúng phiên bản (luật 4): chạy hằng ngày
 *     bằng lịch của lõi, chạy lại nhiều lần như một; máy chủ tắt qua ngày thì lần chạy sau áp bù.
 *   - Lịch chưa tới ngày huỷ được, có nhật ký người huỷ; đang có lịch thì phải huỷ trước khi đổi tiếp cùng quan hệ đó (luật 5).
 *   - Không chạm chứng từ, bút toán (luật 8). Không migration: dùng bảng phiên bản và hàm của 0121 / 0174.
 *
 *   GET  /api/v1/co-cau/lich?code=          các lịch đổi chưa tới ngày (DM16 › "Thay đổi đã lên lịch")
 *   POST /api/v1/co-cau/lich/huy            huỷ một lịch { code, loai: 'cha' | 'mst', validFrom }
 */
import { z } from 'zod';
import { sql } from 'kysely';
import { defineSchedule } from '@bizcity/platform/core/jobs';
import { appendRunLog } from '@bizcity/platform/core/run-log';
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { writeAudit } from '../../core/audit.js';
import type { Db } from '../../db/client.js';

export const LICH_LOG = 'co-cau-doi-cha';

/** Ngày dạng YYYY-MM-DD có thật. */
export const ngayHieuLuc = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD')
  .refine((s) => { const d = new Date(`${s}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s); }, 'Ngày không có thật');

const ddmmyyyy = (d: string) => d.split('-').reverse().join('/');

/** Hôm nay theo giờ Việt Nam (máy chủ CSDL chạy giờ nào cũng vậy). */
export async function homNayVn(trx: Db): Promise<string> {
  return (await sql<{ d: string }>`SELECT to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD') AS d`.execute(trx)).rows[0]!.d;
}

export type CachDoi = { kieu: 'ngay'; ngay: string } | { kieu: 'lich'; ngay: string };

/**
 * Luật 1–3: ngày trống = hôm nay; trước hôm nay → lỗi; hôm nay → đổi ngay; sau hôm nay → lên lịch.
 * Đặt luôn biến phiên `ketoan.valid_from` để trigger phiên bản (0121) ghi đúng ngày (trước đây cửa DM16 không đặt).
 */
export async function cachDoi(trx: Db, auth: AuthContext, validFrom: string | null | undefined): Promise<CachDoi> {
  const homNay = await homNayVn(trx);
  const ngay = validFrom || homNay;
  if (!ngayHieuLuc.safeParse(ngay).success) throw Errors.validation(`Ngày hiệu lực ${ngay} không hợp lệ`);
  if (ngay < homNay) {
    throw Errors.validation(`Ngày hiệu lực ${ddmmyyyy(ngay)} đã qua (hôm nay ${ddmmyyyy(homNay)}). Đổi cơ cấu chỉ có hiệu lực từ hôm nay trở đi; chứng từ đã ghi giữ nguyên đơn vị lúc ghi.`);
  }
  await sql`SELECT set_config('ketoan.actor_name', ${auth.actorName || auth.actor}, true), set_config('ketoan.valid_from', ${ngay}, true)`.execute(trx);
  return { kieu: ngay === homNay ? 'ngay' : 'lich', ngay };
}

export interface LichDto { code: string; name: string; loai: 'cha' | 'mst'; validFrom: string; /** cha: mã đơn vị cha mới (null = lên gốc); mst: MST mới ('' = bỏ khai). */ moi: string | null; cu: string | null; nguoi: string; luc: string }

/** Phiên bản là lịch: ngày hiệu lực muộn hơn ngày ghi (giờ VN). */
const LA_LICH = sql`v.valid_from > (v.changed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;

/** Các lịch chưa tới ngày (một đơn vị, hoặc cả đơn vị sử dụng). */
export async function dsLich(trx: Db, tenantId: string, code?: string): Promise<LichDto[]> {
  const homNay = await homNayVn(trx);
  const loc = code ? sql`AND b.code = ${code}` : sql``;
  const cha = (await sql<LichDto>`
    SELECT b.code, b.name, 'cha' AS loai, to_char(v.valid_from, 'YYYY-MM-DD') AS "validFrom", p.code AS moi,
           (SELECT pc.code FROM org_link_versions o LEFT JOIN branches pc ON pc.id = o.parent_id
             WHERE o.tenant_id = v.tenant_id AND o.scope = v.scope AND o.ref_id = v.ref_id AND o.valid_to = v.valid_from LIMIT 1) AS cu,
           v.changed_by AS nguoi, v.changed_at::text AS luc
      FROM org_link_versions v JOIN branches b ON b.id = v.ref_id LEFT JOIN branches p ON p.id = v.parent_id
     WHERE v.tenant_id = ${tenantId} AND v.scope = 'unit_parent' AND v.valid_from > ${homNay}::date AND ${LA_LICH} ${loc}`.execute(trx)).rows;
  const mst = (await sql<LichDto>`
    SELECT b.code, b.name, 'mst' AS loai, to_char(v.valid_from, 'YYYY-MM-DD') AS "validFrom", v.tax_id AS moi,
           (SELECT o.tax_id FROM tax_id_versions o WHERE o.tenant_id = v.tenant_id AND o.scope = v.scope AND o.ref_id = v.ref_id AND o.valid_to = v.valid_from LIMIT 1) AS cu,
           v.changed_by AS nguoi, v.changed_at::text AS luc
      FROM tax_id_versions v JOIN branches b ON b.id = v.ref_id
     WHERE v.tenant_id = ${tenantId} AND v.scope = 'branch' AND v.valid_from > ${homNay}::date AND ${LA_LICH} ${loc}`.execute(trx)).rows;
  return [...cha, ...mst].sort((a, b) => a.validFrom.localeCompare(b.validFrom) || a.code.localeCompare(b.code));
}

/** Luật 5: đang có lịch cùng quan hệ thì phải huỷ trước. */
async function chanKhiCoLich(trx: Db, tenantId: string, code: string, loai: 'cha' | 'mst'): Promise<void> {
  const co = (await dsLich(trx, tenantId, code)).find((l) => l.loai === loai);
  if (co) {
    const ten = loai === 'cha' ? `đổi cấp quản lý sang ${co.moi ?? '(gốc)'}` : `đổi MST sang ${co.moi || '(bỏ khai)'}`;
    throw Errors.conflict(`Đơn vị ${code} đang có lịch ${ten} từ ${ddmmyyyy(co.validFrom)}. Huỷ lịch đó ở DM16 › Thay đổi đã lên lịch rồi đổi lại.`);
  }
}

/** Đổi cha với ngày hiệu lực: hôm nay → trả 'ngay' để nơi gọi đổi cây như cũ; tương lai → ghi phiên bản, cây giữ nguyên. */
export async function doiCha(trx: Db, auth: AuthContext, a: { id: string; code: string; parentId: string | null; cach: CachDoi }): Promise<'ngay' | 'lich'> {
  await chanKhiCoLich(trx, auth.tenantId, a.code, 'cha');
  if (a.cach.kieu === 'ngay') return 'ngay';
  await sql`SELECT bizcity_put_link_version(${auth.tenantId}, 'unit_parent', ${a.id}, ${a.parentId}, ${a.cach.ngay}::date)`.execute(trx);
  return 'lich';
}

/** Đổi MST với ngày hiệu lực: như `doiCha`. */
export async function doiMst(trx: Db, auth: AuthContext, a: { id: string; code: string; taxCode: string; cach: CachDoi }): Promise<'ngay' | 'lich'> {
  await chanKhiCoLich(trx, auth.tenantId, a.code, 'mst');
  if (a.cach.kieu === 'ngay') return 'ngay';
  await sql`SELECT bizcity_put_tax_version(${auth.tenantId}, 'branch', ${a.id}, ${a.taxCode}, ${a.cach.ngay}::date)`.execute(trx);
  return 'lich';
}

/** Luật 5: huỷ một lịch chưa tới ngày — xoá phiên bản tương lai, mở lại phiên bản trước nó. Ghi nhật ký người huỷ. */
export async function huyLich(trx: Db, auth: AuthContext, i: { code: string; loai: 'cha' | 'mst'; validFrom: string }): Promise<{ huy: LichDto }> {
  const l = (await dsLich(trx, auth.tenantId, i.code)).find((x) => x.loai === i.loai && x.validFrom === i.validFrom);
  if (!l) throw Errors.notFound(`lịch ${i.loai === 'cha' ? 'đổi cấp' : 'đổi MST'} của ${i.code} từ ${ddmmyyyy(i.validFrom)} (đã tới ngày hoặc đã huỷ)`);
  const id = (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${auth.tenantId} AND code = ${i.code}`.execute(trx)).rows[0]!.id;
  if (i.loai === 'cha') {
    await sql`DELETE FROM org_link_versions WHERE tenant_id = ${auth.tenantId} AND scope = 'unit_parent' AND ref_id = ${id} AND valid_from = ${i.validFrom}::date`.execute(trx);
    await sql`UPDATE org_link_versions SET valid_to = NULL WHERE tenant_id = ${auth.tenantId} AND scope = 'unit_parent' AND ref_id = ${id} AND valid_to = ${i.validFrom}::date`.execute(trx);
  } else {
    await sql`DELETE FROM tax_id_versions WHERE tenant_id = ${auth.tenantId} AND scope = 'branch' AND ref_id = ${id} AND valid_from = ${i.validFrom}::date`.execute(trx);
    await sql`UPDATE tax_id_versions SET valid_to = NULL WHERE tenant_id = ${auth.tenantId} AND scope = 'branch' AND ref_id = ${id} AND valid_to = ${i.validFrom}::date`.execute(trx);
  }
  const nguoi = auth.actorName || auth.actor;
  await appendRunLog(LICH_LOG, auth.tenantId, { code: i.code, huyLich: i.loai, apDung: i.validFrom, moi: l.moi, nguoi });
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'co_cau.lich_huy', objectType: 'branch', objectId: i.code, before: l });
  return { huy: l };
}

/**
 * Luật 4: đưa cây hiện tại (cha, MST) về đúng phiên bản có hiệu lực ngày `homNay` — chỉ với phiên bản là lịch (ghi trước ngày hiệu lực),
 * không đụng lệch cũ của dữ liệu trước BL-15. Chạy lại như một (đã khớp thì bỏ qua). Trả mã đơn vị đã áp.
 * `dongBo` = tính lại đường dẫn, cấp, kho tổng (truyền vào để tránh vòng import với co-cau.ts).
 */
export async function apLich(trx: Db, tenantId: string, homNay: string, dongBo: (trx: Db, tenantId: string) => Promise<void>): Promise<string[]> {
  const cha = (await sql<{ id: string; code: string; parent_id: string | null; tu: string }>`
    SELECT b.id::text, b.code, v.parent_id::text, to_char(v.valid_from, 'YYYY-MM-DD') AS tu FROM org_link_versions v JOIN branches b ON b.id = v.ref_id
     WHERE v.tenant_id = ${tenantId} AND v.scope = 'unit_parent' AND v.valid_from <= ${homNay}::date AND (v.valid_to IS NULL OR ${homNay}::date < v.valid_to)
       AND ${LA_LICH} AND b.unit_parent_id IS DISTINCT FROM v.parent_id ORDER BY b.unit_level, b.id`.execute(trx)).rows;
  const mst = (await sql<{ id: string; code: string; tax_id: string; tu: string }>`
    SELECT b.id::text, b.code, v.tax_id, to_char(v.valid_from, 'YYYY-MM-DD') AS tu FROM tax_id_versions v JOIN branches b ON b.id = v.ref_id
     WHERE v.tenant_id = ${tenantId} AND v.scope = 'branch' AND v.valid_from <= ${homNay}::date AND (v.valid_to IS NULL OR ${homNay}::date < v.valid_to)
       AND ${LA_LICH} AND btrim(coalesce(b.tax_code, '')) IS DISTINCT FROM btrim(coalesce(v.tax_id, '')) ORDER BY b.id`.execute(trx)).rows;
  if (!cha.length && !mst.length) return [];
  await sql`SELECT set_config('ketoan.actor_name', 'Hệ thống (lịch đổi cơ cấu)', true)`.execute(trx);
  for (const r of cha) {
    await sql`SELECT set_config('ketoan.valid_from', ${r.tu}, true)`.execute(trx);
    await sql`UPDATE branches SET unit_parent_id = ${r.parent_id} WHERE id = ${r.id}`.execute(trx);
    await appendRunLog(LICH_LOG, tenantId, { code: r.code, apLich: 'cha', apDung: r.tu, nguoi: 'Hệ thống (lịch đổi cơ cấu)' });
  }
  for (const r of mst) {
    await sql`SELECT set_config('ketoan.valid_from', ${r.tu}, true)`.execute(trx);
    await sql`UPDATE branches SET tax_code = ${r.tax_id} WHERE id = ${r.id}`.execute(trx);
    await appendRunLog(LICH_LOG, tenantId, { code: r.code, apLich: 'mst', apDung: r.tu, nguoi: 'Hệ thống (lịch đổi cơ cấu)' });
  }
  if (cha.length) await dongBo(trx, tenantId);
  return [...new Set([...cha, ...mst].map((r) => r.code))];
}

/** Lịch của lõi: mỗi ngày (giờ VN) áp các lịch đổi cơ cấu đã tới ngày; "Chạy ngay" ở màn việc nền cũng áp bù. */
export function lichApCoCau(dongBo: (trx: Db, tenantId: string) => Promise<void>) {
  return defineSchedule({
    id: 'bizcity.platform.co-cau-ap-lich', module: 'bizcity.platform', every: 'daily', label: 'Áp các thay đổi cơ cấu đã lên lịch khi tới ngày hiệu lực',
    retry: { maxAttempts: 5, baseDelayMs: 60_000, maxDelayMs: 3_600_000 },
    async handle(ctx, run) { await apLich(ctx.tx, ctx.tenantId, run.date, dongBo); },
  });
}
