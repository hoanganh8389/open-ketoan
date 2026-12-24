// @bizcity-layer M data/masterdata
// [2026-12-24 09:08 PM kiennt] BL-15 — đổi đơn vị cha / MST theo ngày hiệu lực: một hàm cho DM16 và Chi nhánh, lên lịch, tự áp đến ngày, huỷ lịch (đóng góp)
/**
 * ĐỔI QUAN HỆ CƠ CẤU THEO NGÀY HIỆU LỰC (bl-15-thiet-ke.md §2).
 *   - Ngày đã qua: từ chối. Hôm nay (giờ Việt Nam): đổi ngay.
 *   - Ngày tới: chỉ ghi phiên bản (org_link_versions 'unit_parent', tax_id_versions 'branch'); branches giữ nguyên nên cây, phân quyền,
 *     nhóm giá vốn chưa đổi. Đến ngày, việc định kỳ `core.co-cau-ap-lich` (mỗi ngày, từ 01:00) áp vào branches; lần đổi kế tiếp cũng áp trước khi làm.
 *   - Đổi làm khác nhóm giá vốn / đơn vị công nợ / MST của đơn vị đã có chứng từ thì ngày hiệu lực phải là mùng 1.
 * Lịch không có bảng riêng: phiên bản có valid_from sau hôm nay chính là lịch. Phiên bản "đã lên lịch, tới hạn, chưa áp" nhận ra bằng
 * ngày ghi (changed_at) trước valid_from; dữ liệu cũ lệch cây vì lý do khác không bị đụng tới.
 */
import { sql } from 'kysely';
import { defineSchedule } from '@bizcity/platform/core/jobs';
import { writeAudit } from '../../core/audit.js';
import { Errors } from '../../core/errors.js';
import type { Db } from '../../db/client.js';
import { syncBranchLevels } from './cay-tuong-thich.js';

const HOM_NAY = sql`(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;
export const ngayVN = (d: string) => d.split('-').reverse().join('/');
export type QuanHe = 'cha' | 'mst';
const TEN: Record<QuanHe, string> = { cha: 'đơn vị cha', mst: 'mã số thuế' };
const BANG = { cha: { bang: 'org_link_versions', scope: 'unit_parent' }, mst: { bang: 'tax_id_versions', scope: 'branch' } } as const;
const SAI_NGAY = /^\d{4}-\d{2}-\d{2}$/;

export async function homNay(trx: Db): Promise<string> {
  return (await sql<{ d: string }>`SELECT to_char(${HOM_NAY}, 'YYYY-MM-DD') AS d`.execute(trx)).rows[0]!.d;
}
/** Ngày có thật, dạng YYYY-MM-DD. */
export function ngayThat(d: string): boolean {
  if (!SAI_NGAY.test(d)) return false;
  const x = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(x.getTime()) && x.toISOString().startsWith(d);
}

export async function khoaCay(trx: Db, tenantId: string): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(hashtext(${`co-cau-doi:${tenantId}`}))`.execute(trx);
}

/** Đơn vị và mọi đơn vị bên trong, theo cây hiện tại. */
export async function idsTrong(trx: Db, tenantId: string, id: string): Promise<string[]> {
  return (await sql<{ id: string }>`WITH RECURSIVE t AS (SELECT id FROM branches WHERE tenant_id = ${tenantId} AND id = ${id}
    UNION SELECT b.id FROM branches b JOIN t ON b.unit_parent_id = t.id WHERE b.tenant_id = ${tenantId}) SELECT id::text FROM t`.execute(trx)).rows.map((r) => r.id);
}

/** Ghi thẳng vào branches; trigger 0174 ghi phiên bản từ `ngay`. Đổi cha thì nhóm giá vốn của cả nhánh tính lại (trigger chỉ tính dòng được sửa). */
export async function apNgay(trx: Db, tenantId: string, id: string, qh: QuanHe, giaTri: string | null, ngay: string): Promise<void> {
  await sql`SELECT set_config('ketoan.valid_from', ${ngay}, true)`.execute(trx);
  if (qh === 'mst') await sql`UPDATE branches SET tax_code = ${giaTri ?? ''} WHERE tenant_id = ${tenantId} AND id = ${id}`.execute(trx);
  else {
    await sql`UPDATE branches SET unit_parent_id = ${giaTri}::bigint WHERE tenant_id = ${tenantId} AND id = ${id}`.execute(trx);
    const ids = await idsTrong(trx, tenantId, id);
    await sql`UPDATE branches b SET accounting_unit_id = x.u FROM (SELECT i AS id, bizcity_cost_unit_of(${tenantId}::bigint, i) AS u FROM unnest(${ids}::bigint[]) i) x
      WHERE b.id = x.id AND x.u IS NOT NULL AND b.accounting_unit_id IS DISTINCT FROM x.u`.execute(trx);
  }
  await sql`SELECT set_config('ketoan.valid_from', '', true)`.execute(trx);
}

/** Chạy thử `fn` rồi trả CSDL về như cũ, trong cùng giao dịch. */
export async function chayThu<T>(trx: Db, fn: () => Promise<T>): Promise<T> {
  await sql`SAVEPOINT co_cau_thu`.execute(trx);
  try { return await fn(); } finally { await sql`ROLLBACK TO SAVEPOINT co_cau_thu`.execute(trx); }
}

/* ------------------------------------------------------------------ so trước – sau */

export interface AnhDonVi { id: string; code: string; name: string; nhom: string | null; congNo: string | null; mst: string; coChungTu: boolean }
/** Nhóm giá vốn (hiện tại), đơn vị công nợ và MST (tại ngày) của các đơn vị. */
export async function chupDonVi(trx: Db, tenantId: string, ids: string[], ngay: string): Promise<AnhDonVi[]> {
  return (await sql<AnhDonVi>`
    SELECT b.id::text, b.code, b.name, a.code AS nhom, u.code AS "congNo", bizcity_tax_id_at(b.tenant_id, b.id, NULL, ${ngay}::date) AS mst,
           (EXISTS (SELECT 1 FROM accounting_events e WHERE e.tenant_id = b.tenant_id AND e.branch_id = b.id)
             OR EXISTS (SELECT 1 FROM business_documents d WHERE d.tenant_id = b.tenant_id AND d.branch_code = b.code)) AS "coChungTu"
      FROM branches b LEFT JOIN accounting_units a ON a.id = b.accounting_unit_id
      CROSS JOIN LATERAL bizcity_internal_unit_at(b.tenant_id, b.id, ${ngay}::date) r LEFT JOIN branches u ON u.id = r.unit_id
     WHERE b.tenant_id = ${tenantId} AND b.id = ANY(${ids}::bigint[]) ORDER BY b.unit_path, b.code`.execute(trx)).rows;
}
export type LoaiDoi = 'nhom' | 'congNo' | 'mst';
export interface ThayDoi { loai: LoaiDoi; code: string; name: string; tu: string | null; den: string | null; coChungTu: boolean }
const TEN_LOAI: Record<LoaiDoi, string> = { nhom: 'nhóm giá vốn', congNo: 'đơn vị công nợ', mst: 'mã số thuế' };
export function soAnh(truoc: AnhDonVi[], sau: AnhDonVi[]): ThayDoi[] {
  const moi = new Map(sau.map((x) => [x.id, x]));
  return truoc.flatMap((t) => (['nhom', 'congNo', 'mst'] as const).flatMap((loai) => {
    const s = moi.get(t.id);
    const tu = t[loai] || null, den = s?.[loai] || null;
    return s && tu !== den ? [{ loai, code: t.code, name: t.name, tu, den, coChungTu: t.coChungTu }] : [];
  }));
}
/** Vì sao không đổi được giữa tháng. Khai lần đầu đơn vị công nợ / MST (trước đó chưa có) không phải là đổi. */
export function lyDoMungMot(ds: ThayDoi[], ngay: string): string | null {
  if (ngay.endsWith('-01')) return null;
  const chan = ds.filter((x) => x.coChungTu && (x.loai === 'nhom' || x.tu !== null));
  if (!chan.length) return null;
  const loai = [...new Set(chan.map((x) => TEN_LOAI[x.loai]))].join(', ');
  const ma = [...new Set(chan.map((x) => x.code))];
  return `Lần đổi này làm khác ${loai} của đơn vị đã có chứng từ (${ma.slice(0, 5).join(', ')}${ma.length > 5 ? ` và ${ma.length - 5} đơn vị nữa` : ''}): chọn ngày hiệu lực là mùng 1`;
}

/* ------------------------------------------------------------------ lịch */

export interface LichDoi { code: string; name: string; quanHe: QuanHe; tu: string | null; den: string | null; ngay: string; nguoi: string; luc: string }
/** Mọi thay đổi chưa tới ngày hiệu lực (`ids` = chỉ các đơn vị này). */
export async function dsLich(trx: Db, tenantId: string, ids?: string[]): Promise<LichDoi[]> {
  const loc = ids ? sql`AND b.id = ANY(${ids}::bigint[])` : sql``;
  return (await sql<LichDoi>`
    SELECT b.code, b.name, 'cha' AS "quanHe", c.code AS tu, p.code AS den, to_char(v.valid_from, 'YYYY-MM-DD') AS ngay, v.changed_by AS nguoi, v.changed_at::text AS luc
      FROM org_link_versions v JOIN branches b ON b.id = v.ref_id LEFT JOIN branches p ON p.id = v.parent_id LEFT JOIN branches c ON c.id = b.unit_parent_id
     WHERE v.tenant_id = ${tenantId} AND v.scope = 'unit_parent' AND v.valid_from > ${HOM_NAY} ${loc}
    UNION ALL
    SELECT b.code, b.name, 'mst', NULLIF(b.tax_code, ''), NULLIF(v.tax_id, ''), to_char(v.valid_from, 'YYYY-MM-DD'), v.changed_by, v.changed_at::text
      FROM tax_id_versions v JOIN branches b ON b.id = v.ref_id
     WHERE v.tenant_id = ${tenantId} AND v.scope = 'branch' AND v.valid_from > ${HOM_NAY} ${loc}
     ORDER BY 6, 1, 3`.execute(trx)).rows;
}

/** Áp các lịch đã tới ngày. Chạy lại không đổi gì thêm. Trả số thay đổi đã áp. */
export async function apLichDenHan(trx: Db, tenantId: string): Promise<number> {
  await khoaCay(trx, tenantId);
  const den = (await sql<{ id: string; code: string; qh: QuanHe; tu: string | null; gia_tri: string | null; ngay: string; nguoi: string }>`
    SELECT b.id::text, b.code, 'cha' AS qh, b.unit_parent_id::text AS tu, v.parent_id::text AS gia_tri, to_char(v.valid_from, 'YYYY-MM-DD') AS ngay, v.changed_by AS nguoi
      FROM org_link_versions v JOIN branches b ON b.id = v.ref_id
     WHERE v.tenant_id = ${tenantId} AND v.scope = 'unit_parent' AND v.valid_from <= ${HOM_NAY} AND v.valid_to IS NULL
       AND (v.changed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date < v.valid_from AND b.unit_parent_id IS DISTINCT FROM v.parent_id
    UNION ALL
    SELECT b.id::text, b.code, 'mst', b.tax_code, v.tax_id, to_char(v.valid_from, 'YYYY-MM-DD'), v.changed_by
      FROM tax_id_versions v JOIN branches b ON b.id = v.ref_id
     WHERE v.tenant_id = ${tenantId} AND v.scope = 'branch' AND v.valid_from <= ${HOM_NAY} AND v.valid_to IS NULL
       AND (v.changed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date < v.valid_from AND btrim(b.tax_code) IS DISTINCT FROM v.tax_id
     ORDER BY 6, 2`.execute(trx)).rows;
  if (!den.length) return 0;
  const nguoiCu = (await sql<{ n: string | null }>`SELECT current_setting('ketoan.actor_name', true) AS n`.execute(trx)).rows[0]?.n ?? '';
  for (const x of den) {
    await sql`SELECT set_config('ketoan.actor_name', ${x.nguoi}, true)`.execute(trx);
    await apNgay(trx, tenantId, x.id, x.qh, x.gia_tri, x.ngay);
    await writeAudit(trx, { tenantId, actor: 'system:co-cau-ap-lich', action: 'co_cau.lich_ap', objectType: 'branch', objectId: x.code, after: { quanHe: TEN[x.qh], validFrom: x.ngay } });
  }
  await sql`SELECT set_config('ketoan.actor_name', ${nguoiCu}, true)`.execute(trx);
  await sql`SELECT bizcity_unit_paths(${tenantId})`.execute(trx);
  await syncBranchLevels(trx, tenantId);
  return den.length;
}

/** Từng đơn vị sử dụng, mỗi ngày từ 01:00 giờ Việt Nam: lịch đổi cơ cấu tới ngày thì áp. Máy chủ tắt lúc đó thì áp khi chạy lại. */
export const apLichCoCau = defineSchedule({
  id: 'core.co-cau-ap-lich', module: 'core', every: 'daily', label: 'Áp thay đổi cơ cấu tổ chức đã lên lịch',
  handle: async (ctx) => { await apLichDenHan(ctx.tx as unknown as Db, String(ctx.tenantId)); },
});

/** Từ `ngay` trở đi, đi lên theo cha tại từng ngày có gặp lại chính đơn vị không. */
async function vongLap(trx: Db, tenantId: string, id: string, ngay: string): Promise<boolean> {
  return (await sql<{ c: boolean }>`
    WITH RECURSIVE m AS (SELECT ${ngay}::date AS d UNION SELECT valid_from FROM org_link_versions WHERE tenant_id = ${tenantId} AND scope = 'unit_parent' AND valid_from > ${ngay}::date),
    up AS (SELECT m.d, bizcity_link_at(${tenantId}::bigint, 'unit_parent', ${id}::bigint, m.d) AS id, 0 AS n FROM m
      UNION ALL SELECT up.d, bizcity_link_at(${tenantId}::bigint, 'unit_parent', up.id, up.d), up.n + 1 FROM up WHERE up.id IS NOT NULL AND up.id <> ${id}::bigint AND up.n < 40)
    SELECT EXISTS (SELECT 1 FROM up WHERE id = ${id}::bigint) AS c`.execute(trx)).rows[0]!.c;
}

/** Ngày hiệu lực hợp lệ (trống = hôm nay); ngày đã qua thì từ chối. */
export async function ngayHieuLuc(trx: Db, validFrom: string | null | undefined): Promise<{ ngay: string; nay: string }> {
  const nay = await homNay(trx);
  const ngay = validFrom || nay;
  if (!ngayThat(ngay)) throw Errors.validation('Ngày hiệu lực không có thật');
  if (ngay < nay) throw Errors.validation(`Ngày hiệu lực ${ngayVN(ngay)} đã qua: chọn từ hôm nay (${ngayVN(nay)}) trở đi`);
  return { ngay, nay };
}

/**
 * Đổi cha (`giaTri` = id đơn vị cha, null = gốc) hoặc MST. Trả ngày lên lịch khi chưa áp; người gọi tự tính lại đường dẫn sau khi áp ngay.
 * Người gọi đã đặt ketoan.actor_name và kiểm đơn vị cha có thật.
 */
export async function doiQuanHe(trx: Db, tenantId: string, dv: { id: string; code: string }, qh: QuanHe, giaTri: string | null, validFrom?: string | null): Promise<{ doi: boolean; lich: string | null }> {
  const { ngay, nay } = await ngayHieuLuc(trx, validFrom);
  await apLichDenHan(trx, tenantId);
  const b = (await sql<{ cha: string | null; mst: string }>`SELECT unit_parent_id::text AS cha, tax_code AS mst FROM branches WHERE tenant_id = ${tenantId} AND id = ${dv.id}`.execute(trx)).rows[0]!;
  const cu = qh === 'cha' ? b.cha : b.mst.trim();
  if ((cu ?? '') === (giaTri ?? '').trim()) return { doi: false, lich: null };
  const cho = (await dsLich(trx, tenantId, [dv.id])).find((x) => x.quanHe === qh);
  if (cho) throw Errors.conflict(`${dv.code} đã có lịch đổi ${TEN[qh]} từ ${ngayVN(cho.ngay)}: huỷ lịch đó trước khi đổi tiếp`);
  if (!ngay.endsWith('-01')) {
    const ids = await idsTrong(trx, tenantId, dv.id);
    const truoc = await chupDonVi(trx, tenantId, ids, ngay);
    const sau = await chayThu(trx, async () => { await apNgay(trx, tenantId, dv.id, qh, giaTri, ngay); return chupDonVi(trx, tenantId, ids, ngay); });
    const chan = lyDoMungMot(soAnh(truoc, sau), ngay);
    if (chan) throw Errors.validation(chan);
  }
  if (ngay > nay) {
    if (qh === 'cha') await sql`SELECT bizcity_put_link_version(${tenantId}::bigint, 'unit_parent', ${dv.id}::bigint, ${giaTri}::bigint, ${ngay}::date)`.execute(trx);
    else await sql`SELECT bizcity_put_tax_version(${tenantId}::bigint, 'branch', ${dv.id}::bigint, ${giaTri ?? ''}, ${ngay}::date)`.execute(trx);
  } else await apNgay(trx, tenantId, dv.id, qh, giaTri, ngay);
  if (qh === 'cha' && await vongLap(trx, tenantId, dv.id, ngay)) throw Errors.validation(`${dv.code} sẽ nằm trong chính nó: đơn vị cha đang là, hoặc đã có lịch thành, cấp dưới của đơn vị này`);
  return { doi: true, lich: ngay > nay ? ngay : null };
}

/** Bỏ lịch chưa tới ngày: phiên bản trước đó lại không có ngày kết thúc. */
export async function huyLich(trx: Db, tenantId: string, dv: { id: string; code: string }, qh: QuanHe): Promise<{ ngay: string }> {
  await apLichDenHan(trx, tenantId);
  const { bang, scope } = BANG[qh];
  const v = (await sql<{ id: string; ngay: string }>`SELECT id::text, to_char(valid_from, 'YYYY-MM-DD') AS ngay FROM ${sql.table(bang)}
    WHERE tenant_id = ${tenantId} AND scope = ${scope} AND ref_id = ${dv.id} AND valid_from > ${HOM_NAY} ORDER BY valid_from DESC LIMIT 1`.execute(trx)).rows[0];
  if (!v) throw Errors.conflict(`${dv.code} không có lịch đổi ${TEN[qh]} nào chưa tới ngày`);
  await sql`DELETE FROM ${sql.table(bang)} WHERE id = ${v.id}`.execute(trx);
  await sql`UPDATE ${sql.table(bang)} SET valid_to = NULL WHERE tenant_id = ${tenantId} AND scope = ${scope} AND ref_id = ${dv.id} AND valid_to = ${v.ngay}::date`.execute(trx);
  // Lịch ghi trước BL-15 đã đổi cây ngay lúc lưu: huỷ thì trả cây về theo phiên bản còn lại.
  const nay = await homNay(trx);
  const [r] = (await sql<{ gia_tri: string | null; hien: string | null }>`SELECT ${qh === 'cha'
    ? sql`bizcity_link_at(tenant_id, 'unit_parent', id, ${nay}::date)::text AS gia_tri, unit_parent_id::text AS hien`
    : sql`bizcity_tax_ver_at(tenant_id, 'branch', id, ${nay}::date) AS gia_tri, btrim(tax_code) AS hien`} FROM branches WHERE tenant_id = ${tenantId} AND id = ${dv.id}`.execute(trx)).rows;
  if (r && (r.gia_tri ?? '') !== (r.hien ?? '') && (qh === 'cha' || r.gia_tri)) {
    await apNgay(trx, tenantId, dv.id, qh, r.gia_tri, nay);
    await sql`SELECT bizcity_unit_paths(${tenantId})`.execute(trx);
    await syncBranchLevels(trx, tenantId);
  }
  return { ngay: v.ngay };
}
