// @bizcity-layer D modules/ke-toan
// [2026-12-15 05:00 PM kiennt] NT-DM-029 + NT-KT-001 — chi phí theo đơn vị / khoản mục, chi phí chưa gắn đơn vị (kế toán trưởng chấp nhận có lý do);
//   lần chạy phân bổ chi phí chung HO / chi nhánh xuống shop theo trọng số hạng: chạy thử, giải trình, gửi duyệt, duyệt / trả lại, ghi sổ, huỷ (đảo);
//   bảng kê, P&L shop / chi nhánh trước – sau phân bổ, chi phí theo hạng (màn ACC11) (đóng góp)
/**
 * Bút toán phân bổ (chốt #1 NT-KT-001 = chiều phân tích): mỗi đơn vị nguồn một chứng từ "Phân bổ chi phí chung" (doc_type cost_allocation)
 * thuộc chính đơn vị nguồn; dòng Nợ từng shop, dòng Có đơn vị nguồn, cùng tài khoản và khoản mục. Đơn vị chịu chi phí ghi ở
 * dims.costUnit của dòng (lõi gán một đơn vị cho cả bút toán), mã lần chạy ở dims.allocationRun. Báo cáo quản trị đọc costUnit;
 * sổ / báo cáo theo chi nhánh của lõi vẫn thấy chi phí ở đơn vị nguồn (đã ghi ở phiếu).
 *
 * Kiểm khoản mục (NT-DM-029): lõi chưa có chỗ móc kiểm dòng trước khi ghi sổ cho mọi loại chứng từ, nên không chặn lúc ghi. Báo cáo
 * "Chi phí chưa gắn đơn vị" phát hiện dòng sai; kế toán trưởng chấp nhận từng dòng có lý do; bộ chạy phân bổ từ chối khi còn dòng chưa
 * xử lý. Chặn lúc ghi và chặn khoá sổ là đề xuất lõi.
 *
 *   GET  /api/v1/ke-toan/chi-phi-theo-don-vi?ky=YYYY-MM       tổng trực tiếp / chung / chưa phân loại theo đơn vị (+ chi tiết tài khoản × khoản mục)
 *   GET  /api/v1/ke-toan/chi-phi-chua-gan-don-vi?ky=YYYY-MM   dòng Nợ 641 / 642 sai quy tắc khoản mục, dòng đã chấp nhận
 *   POST /api/v1/ke-toan/chi-phi-chua-gan-don-vi/chap-nhan    kế toán trưởng chấp nhận dòng (lý do)
 *   POST /api/v1/ke-toan/chi-phi-chua-gan-don-vi/bo-chap-nhan
 *   GET  /api/v1/ke-toan/phan-bo-chi-phi?ky=                   danh sách lần chạy (+ cài đặt)
 *   GET  /api/v1/ke-toan/phan-bo-chi-phi/:id                   chi tiết lần chạy (bảng kê, cảnh báo, biến động)
 *   POST /api/v1/ke-toan/phan-bo-chi-phi/chay-thu | giai-trinh | gui-duyet | duyet | tra-lai | ghi-so | huy | cai-dat
 *   GET  /api/v1/ke-toan/phan-bo-chi-phi/bao-cao?ky=&run=      P&L shop, P&L chi nhánh, theo hạng (lần chạy đã ghi sổ của kỳ)
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, mountActions, sameTx, type AnyActionDef } from '@bizcity/platform/core/actions';
import { db, type Db } from '../../db/client.js';
import { authOf, requirePermission, type AuthContext } from '../../core/auth.js';
import { ok } from '../../core/http.js';
import { Errors } from '../../core/errors.js';
import { writeAudit } from '../../core/audit.js';
import { perm } from '../../modules/access/permissions.js';
import { accountRepository, eventStore } from '../../kernel/public.js';
import type { DraftLine } from '../../kernel/public.js';
import type { DocType } from '@ketoan/contracts';
import { keToanPorts } from './ports.js';
import { shopVaTrongSo } from './hang-shop.js';
import { bienDongVuotNguong, tinhPhanBo, tongTheoShop, type DonViChup, type NguonChiPhi } from './phan-bo-tinh.js';

// Quyền khai ở modules/phan-quyen/permissions/ke-toan.json; route ghi thẳng mã quyền.
const tags = ['Kế toán: Phân bổ chi phí chung'];
/**
 * Loại chứng từ của bút toán phân bổ. Danh sách loại chứng từ của lõi (DOC_TYPES) đóng, chưa có loại này; cột doc_type của sổ không chặn
 * giá trị. Đề xuất lõi: thêm cost_allocation vào DOC_TYPES và vào nhóm chứng từ hệ thống tự lập (không huỷ qua đề xuất huỷ, không so số
 * nguồn, bản nội bộ) như depreciation. Trong lúc chờ, chi tiết lần chạy cảnh báo khi chứng từ phân bổ bị huỷ ngoài màn này.
 */
export const DOC_TYPE = 'cost_allocation' as DocType;

/* ------------------------------------------------------------------ kỳ */

export interface Ky { ky: string; from: string; to: string; soNgay: number; year: number; month: number }
export function kyCua(s: string): Ky {
  const m = /^(\d{4})-(\d{2})$/.exec(s);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) throw Errors.validation('Kỳ dạng YYYY-MM');
  const p = { year: Number(m[1]), month: Number(m[2]) };
  const soNgay = new Date(Date.UTC(p.year, p.month, 0)).getUTCDate();
  const mm = String(p.month).padStart(2, '0');
  return { ky: `${p.year}-${mm}`, from: `${p.year}-${mm}-01`, to: `${p.year}-${mm}-${String(soNgay).padStart(2, '0')}`, soNgay, year: p.year, month: p.month };
}
const nhanKy = (k: Ky) => `${String(k.month).padStart(2, '0')}/${k.year}`;
const kyTruoc = (k: Ky) => kyCua(k.month === 1 ? `${k.year - 1}-12` : `${k.year}-${String(k.month - 1).padStart(2, '0')}`);
const tron2 = (x: number) => Math.round(x * 100) / 100;
const num = (v: unknown) => Number(v ?? 0);
const LA_CP = sql`(l.account_code LIKE '641%' OR l.account_code LIKE '642%')`;

/* ------------------------------------------------------------------ khoản mục (NT-DM-029) */

export type LoaiPhanBo = 'direct' | 'shared';
export interface KhoanMuc { code: string; name: string; account: string | null; allocation: LoaiPhanBo | null }
export async function dsKhoanMuc(trx: Db, tenantId: string): Promise<Map<string, KhoanMuc>> {
  const rows = (await sql<{ code: string; name: string; extra: Record<string, unknown> | null }>`
    SELECT code, name, extra FROM dimensions WHERE tenant_id = ${tenantId} AND kind = 'cost_item'`.execute(trx)).rows;
  return new Map(rows.map((r) => {
    const a = r.extra?.allocation;
    return [r.code, { code: r.code, name: r.name, account: typeof r.extra?.account === 'string' && r.extra.account ? r.extra.account : null, allocation: a === 'direct' || a === 'shared' ? a : null }];
  }));
}

/* ------------------------------------------------------------------ chi phí theo đơn vị */

export interface DongChiPhi { unit: string; unitName: string; laShop: boolean; account: string; costItem: string | null; loai: LoaiPhanBo | 'none'; amount: number }

/** Chi phí 641 / 642 của kỳ theo đơn vị × tài khoản × khoản mục × loại (không gồm bút toán phân bổ). NT-KT-001 dùng lại. */
// [2026-12-16 10:30 AM kiennt] NT-KT-001 — chỉ lấy chứng từ đang ghi sổ, bỏ bút toán đảo: bút toán đảo của lõi không chép khoản mục, cộng cả cặp huỷ / đảo thì
//   chi phí chung phồng lên (+ ở khoản mục) và "chưa phân loại" âm tương ứng — ACC31 bỏ ghi / ghi lại nhiều lần làm lần chạy chia gấp nhiều lần (đóng góp)
export async function chiPhiTheoDonVi(trx: Db, tenantId: string, k: Ky): Promise<DongChiPhi[]> {
  const [rows, km] = await Promise.all([
    sql<{ unit: string; unit_name: string; level_label: string; account_code: string; cost_item: string | null; amount: string }>`
      SELECT b.code AS unit, b.name AS unit_name, b.level_label, l.account_code, NULLIF(l.dims->>'costItem', '') AS cost_item, SUM(l.debit - l.credit) AS amount
        FROM bizcity_read.ledger_lines l JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id JOIN branches b ON b.id = l.branch_id
       WHERE l.tenant_id = ${tenantId} AND l.posting_date BETWEEN ${k.from}::date AND ${k.to}::date AND ${LA_CP} AND e.doc_type <> ${DOC_TYPE}
         AND e.status = 'posted' AND NOT e.is_reversal
       GROUP BY 1, 2, 3, 4, 5 HAVING SUM(l.debit - l.credit) <> 0 ORDER BY 1, 4, 5`.execute(trx),
    dsKhoanMuc(trx, tenantId),
  ]);
  const units = new Map((await shopVaTrongSo(trx, tenantId)).map((u) => [u.code, u]));
  return rows.rows.map((r) => ({
    unit: r.unit, unitName: r.unit_name, laShop: units.get(r.unit)?.laShop ?? false, account: r.account_code, costItem: r.cost_item,
    loai: (r.cost_item ? km.get(r.cost_item)?.allocation : null) ?? 'none', amount: tron2(num(r.amount)),
  }));
}

export function tongTheoDonVi(dong: DongChiPhi[]) {
  const m = new Map<string, { unit: string; unitName: string; laShop: boolean; direct: number; shared: number; none: number }>();
  for (const d of dong) {
    const t = m.get(d.unit) ?? m.set(d.unit, { unit: d.unit, unitName: d.unitName, laShop: d.laShop, direct: 0, shared: 0, none: 0 }).get(d.unit)!;
    t[d.loai === 'none' ? 'none' : d.loai] = tron2(t[d.loai === 'none' ? 'none' : d.loai] + d.amount);
  }
  return [...m.values()];
}

/* ------------------------------------------------------------------ chi phí chưa gắn đơn vị */

export type LyDoViPham = 'thieu-khoan-muc' | 'chua-phan-loai' | 'khong-khop-tk' | 'truc-tiep-cap-tren' | 'shop-ngung';
export const CHU_LY_DO: Record<LyDoViPham, string> = {
  'thieu-khoan-muc': 'Thiếu khoản mục',
  'chua-phan-loai': 'Khoản mục chưa khai tài khoản / loại phân bổ',
  'khong-khop-tk': 'Khoản mục không khớp tài khoản',
  'truc-tiep-cap-tren': 'Khoản mục trực tiếp shop ở đơn vị không phải cửa hàng',
  'shop-ngung': 'Cửa hàng đã ngừng hoạt động',
};
export interface DongViPham {
  lineId: string; entryId: string; entryNo: string; docNo: string; docType: string; eventId: string | null; postingDate: string;
  unit: string; unitName: string; account: string; costItem: string | null; costItemAccount: string | null; amount: number; description: string;
  lyDo: LyDoViPham[]; chapNhan: { reason: string; by: string; at: string } | null;
}

export async function chiPhiChuaGanDonVi(trx: Db, tenantId: string, k: Ky): Promise<{ dong: DongViPham[]; conLai: number; daChapNhan: number }> {
  const [rows, km, units] = await Promise.all([
    sql<{ line_id: string; entry_id: string; entry_no: string; doc_no: string; doc_type: string; event_id: string | null; posting_date: string; unit: string; unit_name: string; account_code: string; cost_item: string | null; debit: string; description: string | null; reason: string | null; accepted_name: string | null; accepted_at: Date | null }>`
      SELECT l.id::text AS line_id, e.id::text AS entry_id, e.entry_no, e.doc_no, e.doc_type, e.event_id::text AS event_id, to_char(l.posting_date, 'YYYY-MM-DD') AS posting_date,
             b.code AS unit, b.name AS unit_name, l.account_code, NULLIF(l.dims->>'costItem', '') AS cost_item, l.debit, l.description,
             x.reason, x.accepted_name, x.accepted_at
        FROM bizcity_read.ledger_lines l JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id JOIN branches b ON b.id = l.branch_id
        LEFT JOIN cost_allocation_exceptions x ON x.tenant_id = l.tenant_id AND x.ledger_line_id = l.id
       WHERE l.tenant_id = ${tenantId} AND l.posting_date BETWEEN ${k.from}::date AND ${k.to}::date AND ${LA_CP} AND l.debit > 0
         AND e.status = 'posted' AND NOT e.is_reversal AND e.doc_type <> ${DOC_TYPE}
       ORDER BY l.posting_date, e.entry_no, l.line_no`.execute(trx),
    dsKhoanMuc(trx, tenantId),
    shopVaTrongSo(trx, tenantId),
  ]);
  const byUnit = new Map(units.map((u) => [u.code, u]));
  const dong: DongViPham[] = [];
  for (const r of rows.rows) {
    const item = r.cost_item ? km.get(r.cost_item) : undefined;
    const u = byUnit.get(r.unit);
    const lyDo: LyDoViPham[] = [];
    if (!item) lyDo.push('thieu-khoan-muc');
    else if (!item.account || !item.allocation) lyDo.push('chua-phan-loai');
    else {
      if (item.account !== r.account_code) lyDo.push('khong-khop-tk');
      // Cửa hàng đã tích "không nhận phân bổ" vẫn là chi phí trực tiếp của chính đơn vị đó (NT-DM-029 mục 7 #5).
      if (item.allocation === 'direct' && !u?.laShop) lyDo.push('truc-tiep-cap-tren');
    }
    if (u?.laShop && !u.isActive) lyDo.push('shop-ngung');
    if (!lyDo.length) continue;
    dong.push({
      lineId: r.line_id, entryId: r.entry_id, entryNo: r.entry_no, docNo: r.doc_no, docType: r.doc_type, eventId: r.event_id, postingDate: r.posting_date,
      unit: r.unit, unitName: r.unit_name, account: r.account_code, costItem: r.cost_item, costItemAccount: item?.account ?? null, amount: tron2(num(r.debit)),
      description: r.description ?? '', lyDo,
      chapNhan: r.reason ? { reason: r.reason, by: r.accepted_name ?? '', at: r.accepted_at?.toISOString() ?? '' } : null,
    });
  }
  const daChapNhan = dong.filter((d) => d.chapNhan).length;
  return { dong, conLai: dong.length - daChapNhan, daChapNhan };
}

const chapNhanInput = z.object({ lineIds: z.array(z.string().regex(/^\d+$/)).min(1).max(500), reason: z.string().trim().min(1, 'Nhập lý do chấp nhận').max(500) });
export async function chapNhan(trx: Db, auth: AuthContext, input: z.infer<typeof chapNhanInput>) {
  const lines = (await sql<{ id: string; entry_id: string }>`
    SELECT l.id::text AS id, l.entry_id::text AS entry_id FROM bizcity_read.ledger_lines l
     WHERE l.tenant_id = ${auth.tenantId} AND l.id = ANY(${input.lineIds}::bigint[]) AND ${LA_CP} AND l.debit > 0`.execute(trx)).rows;
  if (lines.length !== new Set(input.lineIds).size) throw Errors.validation('Có dòng không phải dòng Nợ 641 / 642 của đơn vị');
  for (const l of lines) {
    await sql`INSERT INTO cost_allocation_exceptions (tenant_id, ledger_line_id, entry_id, reason, accepted_by, accepted_name)
      VALUES (${auth.tenantId}, ${l.id}, ${l.entry_id}, ${input.reason}, ${auth.actor}, ${auth.actorName || auth.actor})
      ON CONFLICT (tenant_id, ledger_line_id) DO UPDATE SET reason = EXCLUDED.reason, accepted_by = EXCLUDED.accepted_by, accepted_name = EXCLUDED.accepted_name, accepted_at = now()`.execute(trx);
  }
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'cost_allocation.exception.accept', objectType: 'ledger_line', objectId: input.lineIds.slice(0, 20).join(','), after: { reason: input.reason, lineIds: input.lineIds } });
  return { soDong: lines.length };
}
export async function boChapNhan(trx: Db, auth: AuthContext, lineIds: string[]) {
  const n = (await sql`DELETE FROM cost_allocation_exceptions WHERE tenant_id = ${auth.tenantId} AND ledger_line_id = ANY(${lineIds}::bigint[])`.execute(trx)).numAffectedRows ?? 0n;
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'cost_allocation.exception.remove', objectType: 'ledger_line', objectId: lineIds.slice(0, 20).join(','), after: { lineIds } });
  return { soDong: Number(n) };
}

/* ------------------------------------------------------------------ lần chạy */

type TrangThai = 'draft' | 'pending' | 'approved' | 'posted' | 'reversed';
interface RunRow {
  id: string; code: string; period: string; status: TrangThai; threshold: string; snapshot: (DonViChup & { path?: string; theoTyLe?: boolean })[]; sources: NguonChiPhi[];
  warnings: string[]; skipped: unknown[]; variances: { shop: string; truoc: number; nay: number; pct: number }[]; explanations: Record<string, string>;
  shop_days: Record<string, number>; doc_keys: string[]; run_by: string; run_by_name: string; run_at: Date; submitted_at: Date | null;
  approved_by: string; approved_at: Date | null; returned_reason: string; posted_by: string; posted_at: Date | null; reversed_by: string; reversed_at: Date | null; reverse_reason: string;
}
const runCua = async (trx: Db, tenantId: string, id: string, khoa = false) => (await sql<RunRow>`
  SELECT * FROM allocation_runs WHERE tenant_id = ${tenantId} AND id = ${id} ${khoa ? sql`FOR UPDATE` : sql``}`.execute(trx)).rows[0];
const canRun = async (trx: Db, tenantId: string, id: string) => {
  const r = await runCua(trx, tenantId, id, true);
  if (!r) throw Errors.notFound(`lần chạy phân bổ ${id}`);
  return r;
};

export async function nguongBienDong(trx: Db, tenantId: string): Promise<number> {
  const r = (await sql<{ v: string }>`SELECT variance_threshold AS v FROM cost_allocation_settings WHERE tenant_id = ${tenantId}`.execute(trx)).rows[0];
  return r ? num(r.v) : 20;
}

/** Thẻ khấu hao / phân bổ của kỳ chưa ghi sổ (ACC31), hỏi qua cổng của phân hệ Tài sản. Không gắn cổng (không cài Tài sản) thì không chặn. */
async function theChuaGhi(trx: Db, auth: AuthContext, k: Ky): Promise<number> {
  const f = keToanPorts().theChuaGhiSo;
  return f ? f(trx, auth, k.year, k.month) : 0;
}

async function tongShopKyTruoc(trx: Db, tenantId: string, k: Ky): Promise<Map<string, number>> {
  const rows = (await sql<{ shop_code: string; amount: string }>`
    SELECT l.shop_code, SUM(l.amount) AS amount FROM allocation_run_lines l JOIN allocation_runs r ON r.id = l.run_id
     WHERE r.tenant_id = ${tenantId} AND r.period = ${kyTruoc(k).ky} AND r.status = 'posted' GROUP BY 1`.execute(trx)).rows;
  return new Map(rows.map((r) => [r.shop_code, num(r.amount)]));
}

/** Nguồn chi phí chung dùng để chia: dòng khoản mục "Chi phí chung" của đơn vị không phải shop nhận phân bổ. */
async function nguonChung(trx: Db, tenantId: string, k: Ky): Promise<NguonChiPhi[]> {
  return (await chiPhiTheoDonVi(trx, tenantId, k)).filter((d) => d.loai === 'shared').map((d) => ({ unit: d.unit, account: d.account, costItem: d.costItem, amount: d.amount }));
}
const khoaNguon = (n: NguonChiPhi[]) => JSON.stringify([...n].map((x) => [x.unit, x.account, x.costItem ?? '', tron2(x.amount)]).sort());
// [2026-12-15 05:30 PM kiennt] NT-KT-001 — số nguồn đổi sau khi chạy thì báo ngay ở mọi trạng thái, không đợi tới Ghi sổ (đóng góp)
const nguonDaDoi = async (trx: Db, tenantId: string, r: { period: string; sources: NguonChiPhi[] }) =>
  khoaNguon(await nguonChung(trx, tenantId, kyCua(r.period))) !== khoaNguon(r.sources);

const chayThuInput = z.object({
  ky: z.string().regex(/^\d{4}-\d{2}$/, 'Kỳ dạng YYYY-MM'),
  /** Số ngày hoạt động của shop mở / đóng giữa kỳ. */
  soNgay: z.record(z.string(), z.number()).default({}),
  // [2026-12-24 05:25 AM Nguyễn Văn Thủy] BL-10 — tỷ lệ phân bổ (%) theo shop thay trọng số hạng; cộng phải đúng 100; đổi tỷ lệ là lập bản mới (FR54, UAT54) (đóng góp)
  /** Tỷ lệ % từng shop nhận phân bổ, thay trọng số hạng của lần chạy này; cộng phải bằng 100. Shop không ghi = không nhận. */
  tyLe: z.record(z.string(), z.number().finite().min(0)).optional(),
});

/** Tỷ lệ % theo mã shop (hoa / thường như nhau) → map mã chuẩn; mã lạ, tổng khác 100 → lỗi. Không gửi → undefined (dùng trọng số hạng). */
function tyLeHopLe(tyLe: Record<string, number> | undefined, ds: { code: string; laShop: boolean; nhanPhanBo: boolean }[]): Record<string, number> | undefined {
  if (!tyLe) return undefined;
  const out: Record<string, number> = {};
  const khongCo: string[] = [];
  for (const [ma, pct] of Object.entries(tyLe)) {
    const u = ds.find((x) => x.laShop && x.nhanPhanBo && x.code.toUpperCase() === ma.trim().toUpperCase());
    if (!u) khongCo.push(ma); else out[u.code] = pct;
  }
  if (khongCo.length) throw Errors.validation(`Không phải shop nhận phân bổ: ${khongCo.join(', ')}`);
  const tong = tron2(Object.values(out).reduce((s, x) => s + x, 0));
  if (Math.abs(tong - 100) > 0.001) throw Errors.validation(`Tỷ lệ phân bổ phải cộng đúng 100% (đang ${tong}%)`);
  return out;
}
/** Khoá so trọng số shop nhận phân bổ của hai lần chạy (đổi tỷ lệ = lập bản mới). */
const khoaTrongSo = (units: DonViChup[]) => JSON.stringify(units.filter((u) => u.laShop && u.nhanPhanBo).map((u) => [u.code, u.weight]).sort());

export async function chayThu(trx: Db, auth: AuthContext, input: z.infer<typeof chayThuInput>) {
  const k = kyCua(input.ky);
  await sql`SELECT pg_advisory_xact_lock(hashtext(${`allocation_run:${auth.tenantId}:${k.ky}`}))`.execute(trx);
  let cur: RunRow | undefined = (await sql<RunRow>`SELECT * FROM allocation_runs WHERE tenant_id = ${auth.tenantId} AND period = ${k.ky} AND status <> 'reversed' FOR UPDATE`.execute(trx)).rows[0];
  if (cur?.status === 'posted') throw Errors.conflict(`Kỳ ${nhanKy(k)} đã có ${cur.code} đang ghi sổ — huỷ lần đó trước`);
  if (cur?.status === 'pending' || cur?.status === 'approved') throw Errors.conflict(`Kỳ ${nhanKy(k)} đã có ${cur.code} ${cur.status === 'pending' ? 'đang chờ duyệt' : 'đã duyệt'} — trả lại lần đó trước khi chạy lại`);

  // Ràng buộc cứng (chốt #7): phân bổ TK 242 đã ghi đủ, không còn chi phí chưa gắn đơn vị.
  const chuaGhi = await theChuaGhi(trx, auth, k);
  if (chuaGhi) throw Errors.validation(`Kỳ ${nhanKy(k)} chưa ghi sổ phân bổ chi phí trả trước / khấu hao (ACC31): ${chuaGhi} thẻ`);
  const vp = await chiPhiChuaGanDonVi(trx, auth.tenantId, k);
  if (vp.conLai) throw Errors.validation(`Kỳ ${nhanKy(k)} còn ${vp.conLai} dòng chi phí chưa gắn đơn vị / sai khoản mục — xử lý ở thẻ "Chi phí chưa gắn đơn vị" trước khi chạy`);

  const dsDonVi = await shopVaTrongSo(trx, auth.tenantId);
  // [2026-12-15 05:30 PM kiennt] NT-KT-001 — mã shop gõ hoa / thường đều nhận; số ngày từ 0 tới số ngày của kỳ (đóng góp)
  const soNgay: Record<string, number> = {};
  const khongCo: string[] = [];
  for (const [ma, ngay] of Object.entries(input.soNgay)) {
    const u = dsDonVi.find((x) => x.nhanPhanBo && x.code.toUpperCase() === ma.trim().toUpperCase());
    if (!u) { khongCo.push(ma); continue; }
    if (!Number.isInteger(ngay) || ngay < 0 || ngay > k.soNgay) throw Errors.validation(`Số ngày hoạt động của ${u.code} phải là số nguyên từ 0 tới ${k.soNgay} (kỳ ${nhanKy(k)} có ${k.soNgay} ngày)`);
    soNgay[u.code] = ngay;
  }
  if (khongCo.length) throw Errors.validation(`Không phải shop nhận phân bổ: ${khongCo.join(', ')}`);
  const tyLe = tyLeHopLe(input.tyLe, dsDonVi);
  // [2026-12-24 06:30 AM Nguyễn Văn Thủy] BL-10 — ghi dấu "chia theo tỷ lệ %" vào ảnh chụp đơn vị để màn đọc lại tỷ lệ, Chạy thử lại giữ đúng cách chia (đóng góp)
  const units: (DonViChup & { theoTyLe?: boolean })[] = dsDonVi.map((u) => ({
    code: u.code, name: u.name, parentCode: u.parentCode, laShop: u.laShop, nhanPhanBo: u.nhanPhanBo, tierCode: u.tierCode, tierName: u.tierName,
    weight: tyLe && u.laShop && u.nhanPhanBo ? tyLe[u.code] ?? 0 : u.weight,
    soNgay: soNgay[u.code] ?? null,
    ...(tyLe && u.laShop && u.nhanPhanBo ? { theoTyLe: true } : {}),
  }));
  if (!units.some((u) => u.nhanPhanBo)) throw Errors.validation('Toàn chuỗi không có shop nào nhận phân bổ — khai đơn vị loại Cửa hàng ở Cơ cấu tổ chức');
  const nguon = await nguonChung(trx, auth.tenantId, k);
  const kq = tinhPhanBo({ units, nguon, soNgayKy: k.soNgay });
  const nguong = await nguongBienDong(trx, auth.tenantId);
  const variances = bienDongVuotNguong(tongTheoShop(kq.dong), await tongShopKyTruoc(trx, auth.tenantId, k), nguong);
  const giuGiaiTrinh = Object.fromEntries(Object.entries(cur?.explanations ?? {}).filter(([s]) => variances.some((v) => v.shop === s)));
  const snap = JSON.stringify(units.map((u) => ({ ...u, path: undefined })));
  const shopDays = JSON.stringify(soNgay);

  let id: string;
  let code: string;
  // Đổi tỷ lệ / trọng số so với lần chạy thử đang có: lần cũ giữ lại (huỷ, có lý do), lập bản mới (FR54).
  if (cur && khoaTrongSo(cur.snapshot) !== khoaTrongSo(units)) {
    await sql`UPDATE allocation_runs SET status = 'reversed', reversed_by = ${auth.actorName || auth.actor}, reversed_at = now(), reverse_reason = 'Đổi tỷ lệ phân bổ: lập bản mới', updated_at = now() WHERE id = ${cur.id}`.execute(trx);
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'cost_allocation.reverse', objectType: 'allocation_run', objectId: cur.code, after: { reason: 'Đổi tỷ lệ phân bổ: lập bản mới' } });
    cur = undefined;
  }
  if (cur) {
    id = cur.id; code = cur.code;
    await sql`UPDATE allocation_runs SET threshold = ${nguong}, snapshot = ${snap}::jsonb, sources = ${JSON.stringify(nguon)}::jsonb, warnings = ${JSON.stringify(kq.canhBao)}::jsonb,
      skipped = ${JSON.stringify(kq.boQua)}::jsonb, variances = ${JSON.stringify(variances)}::jsonb, explanations = ${JSON.stringify(giuGiaiTrinh)}::jsonb, shop_days = ${shopDays}::jsonb,
      returned_reason = '', run_by = ${auth.actor}, run_by_name = ${auth.actorName || auth.actor}, run_at = now(), updated_at = now() WHERE id = ${id}`.execute(trx);
    await sql`DELETE FROM allocation_run_lines WHERE run_id = ${id}`.execute(trx);
  } else {
    const n = (await sql<{ n: number }>`SELECT count(*)::int AS n FROM allocation_runs WHERE tenant_id = ${auth.tenantId} AND period = ${k.ky}`.execute(trx)).rows[0]!.n;
    code = `PB-${k.ky}-${String(n + 1).padStart(2, '0')}`;
    id = (await sql<{ id: string }>`INSERT INTO allocation_runs (tenant_id, code, period, threshold, snapshot, sources, warnings, skipped, variances, explanations, shop_days, run_by, run_by_name)
      VALUES (${auth.tenantId}, ${code}, ${k.ky}, ${nguong}, ${snap}::jsonb, ${JSON.stringify(nguon)}::jsonb, ${JSON.stringify(kq.canhBao)}::jsonb, ${JSON.stringify(kq.boQua)}::jsonb,
        ${JSON.stringify(variances)}::jsonb, '{}'::jsonb, ${shopDays}::jsonb, ${auth.actor}, ${auth.actorName || auth.actor}) RETURNING id::text`.execute(trx)).rows[0]!.id;
  }
  for (let i = 0; i < kq.dong.length; i += 500) {
    const part = kq.dong.slice(i, i + 500);
    await sql`INSERT INTO allocation_run_lines (run_id, tenant_id, source_code, alloc_at_code, shop_code, account_code, cost_item, tier_code, weight, weight_eff, total_weight, group_total, standard, amount, rounding)
      VALUES ${sql.join(part.map((d) => sql`(${id}, ${auth.tenantId}, ${d.source}, ${d.chiaTai}, ${d.shop}, ${d.account}, ${d.costItem}, ${d.tierCode}, ${d.weight}, ${d.weightEff}, ${d.totalWeight}, ${d.groupTotal}, ${d.standard}, ${d.amount}, ${d.rounding})`))}`.execute(trx);
  }
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'cost_allocation.run', objectType: 'allocation_run', objectId: code, after: { period: k.ky, lines: kq.dong.length, total: tron2(kq.dong.reduce((s, d) => s + d.amount, 0)) } });
  return chiTiet(trx, auth.tenantId, id, auth);
}

export async function giaiTrinh(trx: Db, auth: AuthContext, input: { id: string; shop: string; text: string }) {
  const r = await canRun(trx, auth.tenantId, input.id);
  if (r.status !== 'draft') throw Errors.conflict(`${r.code} không ở trạng thái Chạy thử — không sửa giải trình`);
  if (!r.variances.some((v) => v.shop === input.shop)) throw Errors.validation(`Shop ${input.shop} không có biến động vượt ngưỡng`);
  const ex = { ...r.explanations, [input.shop]: input.text.trim() };
  if (!input.text.trim()) delete ex[input.shop];
  await sql`UPDATE allocation_runs SET explanations = ${JSON.stringify(ex)}::jsonb, updated_at = now() WHERE id = ${r.id}`.execute(trx);
  return { code: r.code };
}

export async function guiDuyet(trx: Db, auth: AuthContext, id: string) {
  const r = await canRun(trx, auth.tenantId, id);
  if (r.status !== 'draft') throw Errors.conflict(`${r.code} không ở trạng thái Chạy thử`);
  const thieu = r.variances.filter((v) => !r.explanations[v.shop]?.trim());
  if (thieu.length) throw Errors.validation(`Chưa giải trình biến động vượt ngưỡng ${num(r.threshold)}%: ${thieu.map((v) => `${v.shop} (${v.pct > 0 ? '+' : ''}${v.pct}%)`).join(', ')}`);
  if (await nguonDaDoi(trx, auth.tenantId, r)) throw Errors.conflict(`Chi phí chung kỳ ${nhanKy(kyCua(r.period))} đã đổi sau khi chạy ${r.code} — chạy thử lại trước khi gửi duyệt`);
  await sql`UPDATE allocation_runs SET status = 'pending', submitted_at = now(), updated_at = now() WHERE id = ${r.id}`.execute(trx);
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'cost_allocation.submit', objectType: 'allocation_run', objectId: r.code });
  return { code: r.code, status: 'pending' };
}

// [2026-12-16 11:00 AM kiennt] NT-KT-001 — chủ sở hữu (vai trò owner) được tự duyệt lần chạy của mình; vai trò khác vẫn phải người khác duyệt (đóng góp)
const laChuSoHuu = (auth: AuthContext): boolean => [auth.role, ...(auth.roles ?? [])].includes('owner');

export async function duyet(trx: Db, auth: AuthContext, id: string) {
  const r = await canRun(trx, auth.tenantId, id);
  if (r.status !== 'pending') throw Errors.conflict(`${r.code} không ở trạng thái Chờ duyệt`);
  if (r.run_by === auth.actor && !laChuSoHuu(auth)) throw Errors.forbidden('Người chạy không tự duyệt lần chạy của mình (trừ chủ sở hữu)');
  if (await nguonDaDoi(trx, auth.tenantId, r)) throw Errors.conflict(`Chi phí chung kỳ ${nhanKy(kyCua(r.period))} đã đổi sau khi chạy ${r.code} — trả lại để chạy thử lại`);
  await sql`UPDATE allocation_runs SET status = 'approved', approved_by = ${auth.actorName || auth.actor}, approved_at = now(), updated_at = now() WHERE id = ${r.id}`.execute(trx);
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'cost_allocation.approve', objectType: 'allocation_run', objectId: r.code });
  return { code: r.code, status: 'approved' };
}

export async function traLai(trx: Db, auth: AuthContext, id: string, reason: string) {
  const r = await canRun(trx, auth.tenantId, id);
  if (r.status !== 'pending' && r.status !== 'approved') throw Errors.conflict(`${r.code} không ở trạng thái Chờ duyệt / Đã duyệt`);
  await sql`UPDATE allocation_runs SET status = 'draft', returned_reason = ${reason}, approved_by = '', approved_at = NULL, submitted_at = NULL, updated_at = now() WHERE id = ${r.id}`.execute(trx);
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'cost_allocation.return', objectType: 'allocation_run', objectId: r.code, after: { reason } });
  return { code: r.code, status: 'draft' };
}

interface LineRow { source_code: string; shop_code: string; account_code: string; cost_item: string | null; amount: string }
const docKeyCua = (code: string, source: string) => `${DOC_TYPE}:${code}:${source}`;

export async function ghiSo(trx: Db, auth: AuthContext, id: string) {
  const r = await canRun(trx, auth.tenantId, id);
  if (r.status !== 'approved') throw Errors.conflict(`${r.code} chưa được duyệt`);
  const k = kyCua(r.period);
  if (await nguonDaDoi(trx, auth.tenantId, r)) throw Errors.conflict(`Chi phí chung kỳ ${nhanKy(k)} đã đổi sau khi chạy ${r.code} — trả lại và chạy thử lại`);
  const lines = (await sql<LineRow>`SELECT source_code, shop_code, account_code, cost_item, amount FROM allocation_run_lines WHERE run_id = ${r.id} ORDER BY source_code, account_code, cost_item, shop_code`.execute(trx)).rows;
  const branchId = new Map((await sql<{ id: string; code: string }>`SELECT id::text, code FROM branches WHERE tenant_id = ${auth.tenantId}`.execute(trx)).rows.map((b) => [b.code, b.id]));
  const accounts = await accountRepository.mapByCode(trx, auth.tenantId);
  const theoNguon = new Map<string, LineRow[]>();
  for (const l of lines) (theoNguon.get(l.source_code) ?? theoNguon.set(l.source_code, []).get(l.source_code)!).push(l);
  const docKeys: string[] = [];
  for (const [source, ls] of theoNguon) {
    const bId = branchId.get(source);
    if (!bId) throw Errors.validation(`Đơn vị ${source} không còn trong cơ cấu tổ chức`);
    const description = `${r.code} — phân bổ chi phí chung ${source} ${nhanKy(k)}`;
    const draft: DraftLine[] = [];
    const nhom = new Map<string, LineRow[]>();
    for (const l of ls) { const g = `${l.account_code}\u0000${l.cost_item ?? ''}`; (nhom.get(g) ?? nhom.set(g, []).get(g)!).push(l); }
    let pairNo = 0;
    for (const g of nhom.values()) {
      pairNo += 1;
      const ci = g[0]!.cost_item ? { costItem: g[0]!.cost_item } : {};
      let tong = 0;
      for (const l of g) {
        const a = num(l.amount);
        if (a === 0) continue;
        tong = tron2(tong + a);
        draft.push({ accountCode: l.account_code, debit: a, credit: 0, pairNo, part: 'other', description, dims: { ...ci, costUnit: l.shop_code, allocationRun: r.code } });
      }
      if (tong) draft.push({ accountCode: g[0]!.account_code, debit: 0, credit: tong, pairNo, part: 'other', description, dims: { ...ci, costUnit: source, allocationRun: r.code } });
    }
    if (!draft.length) continue;
    const docKey = docKeyCua(r.code, source);
    const docNo = `${r.code}/${source}`;
    const total = tron2(draft.reduce((s, l) => s + num(l.debit), 0));
    const existing = await eventStore.lock(trx, auth.tenantId, docKey);
    const reversed = existing ? await eventStore.reverseActive(trx, auth, existing.id, accounts, 'Ghi lại phân bổ chi phí chung') : 0;
    const ev = await eventStore.saveVersion(trx, auth, existing, {
      docKey, docType: DOC_TYPE, docNo,
      fields: { branch_id: bId, doc_date: k.to, total, payload: JSON.stringify({ run: r.code, period: k.ky, source, description }) },
    });
    const entry = await eventStore.post(trx, auth, ev, { branchId: bId, docType: DOC_TYPE, docNo, docDate: k.to, postingDate: k.to, description, lines: draft }, accounts);
    await eventStore.markPosted(trx, auth, { ...ev, docKey, docType: DOC_TYPE, docNo, entryIds: [entry.id], reversed, total, action: existing ? 'repost' : 'post' });
    docKeys.push(docKey);
  }
  await sql`UPDATE allocation_runs SET status = 'posted', posted_by = ${auth.actorName || auth.actor}, posted_at = now(), doc_keys = ${docKeys}::text[], updated_at = now() WHERE id = ${r.id}`.execute(trx);
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'cost_allocation.post', objectType: 'allocation_run', objectId: r.code, after: { docKeys } });
  return { code: r.code, status: 'posted', docKeys };
}

/** Huỷ lần chạy: đã ghi sổ thì đảo bút toán (cùng kỳ); chưa ghi sổ thì chỉ đánh dấu huỷ. */
export async function huy(trx: Db, auth: AuthContext, id: string, reason: string) {
  const r = await canRun(trx, auth.tenantId, id);
  if (r.status === 'reversed') throw Errors.conflict(`${r.code} đã huỷ`);
  let reversed = 0;
  if (r.status === 'posted') {
    const accounts = await accountRepository.mapByCode(trx, auth.tenantId);
    for (const docKey of r.doc_keys) {
      const ev = await eventStore.lock(trx, auth.tenantId, docKey);
      if (!ev) continue;
      const n = await eventStore.reverseActive(trx, auth, ev.id, accounts, `Huỷ ${r.code}: ${reason}`);
      reversed += n;
      await eventStore.cancel(trx, auth, ev, { message: `Huỷ ${r.code}: ${reason}`, reversed: n });
    }
  }
  await sql`UPDATE allocation_runs SET status = 'reversed', reversed_by = ${auth.actorName || auth.actor}, reversed_at = now(), reverse_reason = ${reason}, updated_at = now() WHERE id = ${r.id}`.execute(trx);
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'cost_allocation.reverse', objectType: 'allocation_run', objectId: r.code, after: { reason, reversed } });
  return { code: r.code, status: 'reversed', reversed };
}

export async function luuCaiDat(trx: Db, auth: AuthContext, nguong: number) {
  await sql`INSERT INTO cost_allocation_settings (tenant_id, variance_threshold, updated_by) VALUES (${auth.tenantId}, ${nguong}, ${auth.actorName || auth.actor})
    ON CONFLICT (tenant_id) DO UPDATE SET variance_threshold = EXCLUDED.variance_threshold, updated_by = EXCLUDED.updated_by, updated_at = now()`.execute(trx);
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'cost_allocation.settings', objectType: 'cost_allocation_settings', objectId: auth.tenantId, after: { nguong } });
  return { nguong };
}

/* ------------------------------------------------------------------ đọc */

const iso = (d: Date | null) => d?.toISOString() ?? null;
function tomTat(r: RunRow & { total?: string }) {
  return {
    id: r.id, code: r.code, period: r.period, status: r.status, threshold: num(r.threshold), total: num(r.total),
    runBy: r.run_by_name, runAt: iso(r.run_at), submittedAt: iso(r.submitted_at), approvedBy: r.approved_by, approvedAt: iso(r.approved_at),
    returnedReason: r.returned_reason, postedBy: r.posted_by, postedAt: iso(r.posted_at), reversedBy: r.reversed_by, reversedAt: iso(r.reversed_at), reverseReason: r.reverse_reason,
  };
}

export async function dsLanChay(trx: Db, tenantId: string, ky?: string) {
  const rows = (await sql<RunRow & { total: string }>`
    SELECT r.*, COALESCE((SELECT SUM(l.amount) FROM allocation_run_lines l WHERE l.run_id = r.id), 0) AS total
      FROM allocation_runs r WHERE r.tenant_id = ${tenantId} ${ky ? sql`AND r.period = ${ky}` : sql``} ORDER BY r.period DESC, r.code DESC LIMIT 500`.execute(trx)).rows;
  return { items: rows.map(tomTat), nguong: await nguongBienDong(trx, tenantId) };
}

/** Đơn vị cấp 1 dưới gốc chứa đơn vị (chi nhánh của shop); shop trực thuộc gốc thì là chính nó. */
function chiNhanhCua(code: string, byCode: Map<string, { parentCode: string | null }>): string {
  let c = code;
  const seen = new Set<string>();
  while (!seen.has(c)) {
    seen.add(c);
    const p = byCode.get(c)?.parentCode;
    if (!p || !byCode.get(p)?.parentCode) return c;
    c = p;
  }
  return c;
}

// [2026-12-16 11:00 AM kiennt] NT-KT-001 — nguồn của chi phí đem chia: từng chứng từ đang ghi sổ (không gồm bút toán đảo) tạo nên số nguồn của lần chạy,
//   kèm đã chia ở đâu hoặc vì sao không chia — để kế toán biết 15.000.000 của một đơn vị đến từ chứng từ nào (đóng góp)
async function chungTuNguon(trx: Db, tenantId: string, r: RunRow, ls: { source_code: string; alloc_at_code: string; account_code: string; cost_item: string | null }[]) {
  const khoa = (u: string, a: string, c: string | null) => `${u}\u0000${a}\u0000${c ?? ''}`;
  const trongNguon = new Set(r.sources.map((n) => khoa(n.unit, n.account, n.costItem)));
  if (!trongNguon.size) return [];
  const chiaTai = new Map(ls.map((l) => [khoa(l.source_code, l.account_code, l.cost_item), l.alloc_at_code]));
  const boQua = new Map((r.skipped as { unit: string; account: string; costItem: string | null; lyDo: string }[]).map((b) => [khoa(b.unit, b.account, b.costItem), b.lyDo]));
  const k = kyCua(r.period);
  const rows = (await sql<{ entry_id: string; entry_no: string; doc_no: string; doc_type: string; posting_date: string; unit: string; unit_name: string; account_code: string; cost_item: string | null; description: string; amount: string }>`
    SELECT e.id::text AS entry_id, e.entry_no, e.doc_no, e.doc_type, to_char(l.posting_date, 'YYYY-MM-DD') AS posting_date, b.code AS unit, b.name AS unit_name,
           l.account_code, NULLIF(l.dims->>'costItem', '') AS cost_item, COALESCE(NULLIF(l.description, ''), e.description, '') AS description, SUM(l.debit - l.credit) AS amount
      FROM bizcity_read.ledger_lines l JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id JOIN branches b ON b.id = l.branch_id
     WHERE l.tenant_id = ${tenantId} AND l.posting_date BETWEEN ${k.from}::date AND ${k.to}::date AND ${LA_CP} AND e.doc_type <> ${DOC_TYPE}
       AND e.status = 'posted' AND NOT e.is_reversal
     GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 HAVING SUM(l.debit - l.credit) <> 0
     ORDER BY b.code, l.account_code, 9, 5, e.entry_no`.execute(trx)).rows;
  return rows.filter((x) => trongNguon.has(khoa(x.unit, x.account_code, x.cost_item))).map((x) => {
    const kh = khoa(x.unit, x.account_code, x.cost_item);
    return {
      entryId: x.entry_id, entryNo: x.entry_no, docNo: x.doc_no, docType: x.doc_type, postingDate: x.posting_date, unit: x.unit, unitName: x.unit_name,
      account: x.account_code, costItem: x.cost_item, description: x.description, amount: tron2(num(x.amount)),
      chiaTai: chiaTai.get(kh) ?? null, khongChia: chiaTai.has(kh) ? null : boQua.get(kh) ?? null,
    };
  });
}

// [2026-12-16 02:30 PM kiennt] NT-KT-001 — hạch toán của lần chạy đã ghi sổ: mọi dòng bút toán phân bổ (cả bút toán đảo khi ghi lại / huỷ),
//   theo chứng từ của lần chạy — để kế toán xem Nợ / Có từng shop ngay trong hộp lần chạy (đóng góp)
async function hachToan(trx: Db, tenantId: string, r: RunRow) {
  if (!r.doc_keys?.length) return [];
  const rows = (await sql<{ entry_id: string; entry_no: string; doc_no: string; posting_date: string; status: string; is_reversal: boolean; line_no: number; account_code: string; account_name: string | null; cost_unit: string | null; cost_item: string | null; description: string; debit: string; credit: string }>`
    SELECT e.id::text AS entry_id, e.entry_no, e.doc_no, to_char(e.posting_date, 'YYYY-MM-DD') AS posting_date, e.status, e.is_reversal, l.line_no,
           l.account_code, a.name AS account_name, NULLIF(l.dims->>'costUnit', '') AS cost_unit, NULLIF(l.dims->>'costItem', '') AS cost_item,
           COALESCE(NULLIF(l.description, ''), e.description, '') AS description, l.debit, l.credit
      FROM bizcity_read.ledger_lines l JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id
      LEFT JOIN accounts a ON a.tenant_id = l.tenant_id AND a.code = l.account_code
     WHERE l.tenant_id = ${tenantId}
       AND e.event_id IN (SELECT id FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ANY(${r.doc_keys}::text[]))
     ORDER BY e.created_at, e.entry_no, l.line_no`.execute(trx)).rows;
  const ten = new Map(r.snapshot.map((u) => [u.code, u.name]));
  return rows.map((x) => ({
    entryId: x.entry_id, entryNo: x.entry_no, docNo: x.doc_no, postingDate: x.posting_date, status: x.status, isReversal: x.is_reversal, lineNo: x.line_no,
    account: x.account_code, accountName: x.account_name ?? '', unit: x.cost_unit, unitName: x.cost_unit ? ten.get(x.cost_unit) ?? '' : '', costItem: x.cost_item,
    description: x.description, debit: tron2(num(x.debit)), credit: tron2(num(x.credit)),
  }));
}

/** nguoiXem: người đang xem — trả laNguoiChay / chuSoHuu để màn khoá nút Duyệt trước khi bấm (người chạy không tự duyệt, trừ chủ sở hữu). */
export async function chiTiet(trx: Db, tenantId: string, id: string, nguoiXem?: AuthContext) {
  const r = (await sql<RunRow & { total: string }>`SELECT r.*, COALESCE((SELECT SUM(l.amount) FROM allocation_run_lines l WHERE l.run_id = r.id), 0) AS total
    FROM allocation_runs r WHERE r.tenant_id = ${tenantId} AND r.id = ${id}`.execute(trx)).rows[0];
  if (!r) throw Errors.notFound(`lần chạy phân bổ ${id}`);
  const ls = (await sql<{ source_code: string; alloc_at_code: string; shop_code: string; account_code: string; cost_item: string | null; tier_code: string | null; weight: string; weight_eff: string; total_weight: string; group_total: string; standard: string; amount: string; rounding: string }>`
    SELECT * FROM allocation_run_lines WHERE run_id = ${r.id} ORDER BY source_code, account_code, cost_item, shop_code`.execute(trx)).rows;
  const byCode = new Map(r.snapshot.map((u) => [u.code, u]));
  const goc = (c: string) => !byCode.get(c)?.parentCode;
  const canhBao = [...r.warnings];
  const nguonDoi = r.status !== 'reversed' && await nguonDaDoi(trx, tenantId, r);
  if (nguonDoi) {
    canhBao.push(r.status === 'posted' ? 'Số nguồn đã đổi sau khi ghi sổ — cần huỷ và chạy lại'
      : r.status === 'draft' ? 'Số nguồn đã đổi sau khi chạy thử — bấm Chạy thử lại để cập nhật'
      : 'Số nguồn đã đổi sau khi chạy thử — trả lại để chạy thử lại, không duyệt / ghi sổ được');
  }
  if (r.status === 'posted') {
    const lech = (await sql<{ doc_no: string }>`SELECT doc_no FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ANY(${r.doc_keys}::text[]) AND status <> 'posted'`.execute(trx)).rows;
    if (lech.length) canhBao.push(`Chứng từ phân bổ đã bị huỷ ngoài màn này: ${lech.map((x) => x.doc_no).join(', ')} — huỷ lần chạy rồi chạy lại`);
  }
  return {
    ...tomTat(r), laNguoiChay: nguoiXem !== undefined && r.run_by === nguoiXem.actor, chuSoHuu: nguoiXem !== undefined && laChuSoHuu(nguoiXem), nguonDoi, canhBao, boQua: r.skipped, bienDong: r.variances.map((v) => ({ ...v, giaiTrinh: r.explanations[v.shop] ?? '' })), soNgay: r.shop_days,
    nguon: r.sources,
    tyLe: r.snapshot.some((u) => u.theoTyLe) ? Object.fromEntries(r.snapshot.filter((u) => u.theoTyLe).map((u) => [u.code, u.weight])) : null,
    chungTuNguon: nguoiXem ? await chungTuNguon(trx, tenantId, r, ls) : [],
    hachToan: nguoiXem ? await hachToan(trx, tenantId, r) : [],
    donVi: r.snapshot.map((u) => ({ code: u.code, name: u.name, parentCode: u.parentCode })),
    shop: r.snapshot.filter((u) => u.laShop).map((u) => ({ code: u.code, name: u.name, parentCode: u.parentCode, nhanPhanBo: u.nhanPhanBo, tierCode: u.tierCode, tierName: u.tierName, weight: u.weight, soNgay: u.soNgay ?? null })),
    dong: ls.map((l) => ({
      source: l.source_code, sourceName: byCode.get(l.source_code)?.name ?? '', chiaTai: l.alloc_at_code, tuHo: goc(l.source_code),
      shop: l.shop_code, shopName: byCode.get(l.shop_code)?.name ?? '', chiNhanh: chiNhanhCua(l.shop_code, byCode),
      account: l.account_code, costItem: l.cost_item, tierCode: l.tier_code, tierName: byCode.get(l.shop_code)?.tierName ?? null,
      weight: num(l.weight), weightEff: num(l.weight_eff), totalWeight: num(l.total_weight), groupTotal: num(l.group_total), standard: num(l.standard), amount: num(l.amount), rounding: num(l.rounding),
    })),
  };
}

/** P&L shop trước / sau phân bổ, P&L chi nhánh, chi phí theo hạng — từ lần chạy đã ghi sổ của kỳ (hoặc lần chạy chỉ định). */
export async function baoCao(trx: Db, tenantId: string, kyStr: string, runId?: string) {
  const k = kyCua(kyStr);
  const run = runId
    ? (await sql<{ id: string }>`SELECT id::text FROM allocation_runs WHERE tenant_id = ${tenantId} AND id = ${runId} AND period = ${k.ky}`.execute(trx)).rows[0]
    : (await sql<{ id: string }>`SELECT id::text FROM allocation_runs WHERE tenant_id = ${tenantId} AND period = ${k.ky} AND status = 'posted'`.execute(trx)).rows[0];
  const ct = run ? await chiTiet(trx, tenantId, run.id) : null;
  // Cây đơn vị: ảnh chụp lúc chạy thắng cơ cấu hiện tại; chưa có lần chạy thì lấy cơ cấu hiện tại.
  const hienTai = await shopVaTrongSo(trx, tenantId);
  const byCode = new Map<string, { parentCode: string | null; name: string }>(hienTai.map((u) => [u.code, { parentCode: u.parentCode, name: u.name }]));
  for (const u of ct?.donVi ?? []) byCode.set(u.code, { parentCode: u.parentCode, name: u.name });
  const shops = ct ? ct.shop.filter((s) => s.nhanPhanBo) : hienTai.filter((u) => u.nhanPhanBo).map((u) => ({ code: u.code, name: u.name, parentCode: u.parentCode, tierCode: u.tierCode, tierName: u.tierName }));

  const so = (await sql<{ unit: string; dt: string; gv: string; cp: string }>`
    SELECT b.code AS unit,
           SUM(CASE WHEN l.account_code LIKE '511%' THEN l.credit - l.debit WHEN l.account_code LIKE '521%' THEN l.credit - l.debit ELSE 0 END) AS dt,
           SUM(CASE WHEN l.account_code LIKE '632%' THEN l.debit - l.credit ELSE 0 END) AS gv,
           SUM(CASE WHEN (l.account_code LIKE '641%' OR l.account_code LIKE '642%') AND e.doc_type <> ${DOC_TYPE} THEN l.debit - l.credit ELSE 0 END) AS cp
      FROM bizcity_read.ledger_lines l JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id JOIN branches b ON b.id = l.branch_id
     WHERE l.tenant_id = ${tenantId} AND l.posting_date BETWEEN ${k.from}::date AND ${k.to}::date
       AND (l.account_code LIKE '511%' OR l.account_code LIKE '521%' OR l.account_code LIKE '632%' OR l.account_code LIKE '641%' OR l.account_code LIKE '642%')
     GROUP BY 1`.execute(trx)).rows;
  const soCua = new Map(so.map((r) => [r.unit, { dt: num(r.dt), gv: num(r.gv), cp: num(r.cp) }]));
  const nhan = new Map<string, { cn: number; ho: number }>();
  for (const d of ct?.dong ?? []) {
    const t = nhan.get(d.shop) ?? nhan.set(d.shop, { cn: 0, ho: 0 }).get(d.shop)!;
    if (d.tuHo) t.ho = tron2(t.ho + d.amount); else t.cn = tron2(t.cn + d.amount);
  }
  const pl = shops.map((s) => {
    const x = soCua.get(s.code) ?? { dt: 0, gv: 0, cp: 0 };
    const n = nhan.get(s.code) ?? { cn: 0, ho: 0 };
    const laiGop = tron2(x.dt - x.gv);
    const dongGop = tron2(laiGop - x.cp);
    return { code: s.code, name: s.name, chiNhanh: chiNhanhCua(s.code, byCode), tierCode: s.tierCode, tierName: s.tierName,
      doanhThu: tron2(x.dt), giaVon: tron2(x.gv), laiGop, chiPhiTrucTiep: tron2(x.cp), laiDongGop: dongGop, nhanTuChiNhanh: n.cn, nhanTuHo: n.ho, laiThuan: tron2(dongGop - n.cn - n.ho) };
  });
  const cn = new Map<string, { code: string; name: string; soShop: number; doanhThu: number; giaVon: number; laiGop: number; chiPhiTrucTiep: number; laiDongGop: number; nhanTuChiNhanh: number; nhanTuHo: number; laiThuan: number }>();
  for (const p of pl) {
    const t = cn.get(p.chiNhanh) ?? cn.set(p.chiNhanh, { code: p.chiNhanh, name: byCode.get(p.chiNhanh)?.name ?? p.chiNhanh, soShop: 0, doanhThu: 0, giaVon: 0, laiGop: 0, chiPhiTrucTiep: 0, laiDongGop: 0, nhanTuChiNhanh: 0, nhanTuHo: 0, laiThuan: 0 }).get(p.chiNhanh)!;
    t.soShop++;
    for (const f of ['doanhThu', 'giaVon', 'laiGop', 'chiPhiTrucTiep', 'laiDongGop', 'nhanTuChiNhanh', 'nhanTuHo', 'laiThuan'] as const) t[f] = tron2(t[f] + p[f]);
  }
  const hang = new Map<string, { tierCode: string; tierName: string; weight: number; soShop: number; tong: number; binhQuan: number }>();
  const shopHang = new Map<string, Set<string>>();
  for (const d of ct?.dong ?? []) {
    const key = d.tierCode ?? '';
    const t = hang.get(key) ?? hang.set(key, { tierCode: key, tierName: d.tierName ?? '', weight: d.weight, soShop: 0, tong: 0, binhQuan: 0 }).get(key)!;
    t.tong = tron2(t.tong + d.amount);
    (shopHang.get(key) ?? shopHang.set(key, new Set()).get(key)!).add(d.shop);
  }
  for (const [key, t] of hang) { t.soShop = shopHang.get(key)!.size; t.binhQuan = Math.round(t.tong / t.soShop); }
  return {
    ky: k.ky, run: ct ? { id: ct.id, code: ct.code, status: ct.status } : null,
    plShop: pl, plChiNhanh: [...cn.values()].sort((a, b) => a.code.localeCompare(b.code)),
    theoHang: [...hang.values()].sort((a, b) => a.weight - b.weight || a.tierCode.localeCompare(b.tierCode)),
  };
}

/* ------------------------------------------------------------------ đường */

const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);
const idIn = z.object({ id: z.string().regex(/^\d+$/) });
const lyDoIn = idIn.extend({ reason: z.string().trim().min(1, 'Nhập lý do').max(500) });
const ev = (i: Record<string, unknown>) => String(i.id ?? i.ky ?? '');
const act = (o: { id: string; title: string; permission: 'ke-toan:allocation-run' | 'ke-toan:allocation-approve'; path: string; input: Parameters<typeof defineAction>[0]['input']; fn: (trx: Db, auth: AuthContext, input: never) => Promise<object> }): AnyActionDef => defineAction({
  id: o.id, title: o.title, tags, get permission() { return perm(o.permission); }, effect: 'write', sideEffects: ['ledger'], idempotency: 'natural',
  input: o.input, output: anyOut, expose: { http: { method: 'POST', path: o.path }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'allocation_run', objectId: (i) => ev(i as Record<string, unknown>) },
  handler: (ctx, input) => sameTx(ctx.data.tx, (trx) => o.fn(trx, ctx.legacyAuth, input as never)),
}) as AnyActionDef;
export const phanBoActions: AnyActionDef[] = [
  act({ id: 'ke-toan.phan-bo.chay-thu', title: 'Chạy thử phân bổ chi phí chung của kỳ (không ghi sổ)', permission: 'ke-toan:allocation-run', path: '/api/v1/ke-toan/phan-bo-chi-phi/chay-thu', input: chayThuInput, fn: (trx, a, i: z.infer<typeof chayThuInput>) => chayThu(trx, a, i) }),
  act({ id: 'ke-toan.phan-bo.giai-trinh', title: 'Giải trình biến động chi phí nhận phân bổ của shop', permission: 'ke-toan:allocation-run', path: '/api/v1/ke-toan/phan-bo-chi-phi/giai-trinh', input: idIn.extend({ shop: z.string().trim().min(1), text: z.string().max(1000) }), fn: (trx, a, i: { id: string; shop: string; text: string }) => giaiTrinh(trx, a, i) }),
  act({ id: 'ke-toan.phan-bo.gui-duyet', title: 'Gửi duyệt lần chạy phân bổ', permission: 'ke-toan:allocation-run', path: '/api/v1/ke-toan/phan-bo-chi-phi/gui-duyet', input: idIn, fn: (trx, a, i: { id: string }) => guiDuyet(trx, a, i.id) }),
  act({ id: 'ke-toan.phan-bo.duyet', title: 'Duyệt lần chạy phân bổ (người chạy không tự duyệt)', permission: 'ke-toan:allocation-approve', path: '/api/v1/ke-toan/phan-bo-chi-phi/duyet', input: idIn, fn: (trx, a, i: { id: string }) => duyet(trx, a, i.id) }),
  act({ id: 'ke-toan.phan-bo.tra-lai', title: 'Trả lại lần chạy phân bổ', permission: 'ke-toan:allocation-approve', path: '/api/v1/ke-toan/phan-bo-chi-phi/tra-lai', input: lyDoIn, fn: (trx, a, i: { id: string; reason: string }) => traLai(trx, a, i.id, i.reason) }),
  act({ id: 'ke-toan.phan-bo.ghi-so', title: 'Ghi sổ lần chạy phân bổ đã duyệt', permission: 'ke-toan:allocation-approve', path: '/api/v1/ke-toan/phan-bo-chi-phi/ghi-so', input: idIn, fn: (trx, a, i: { id: string }) => ghiSo(trx, a, i.id) }),
  act({ id: 'ke-toan.phan-bo.huy', title: 'Huỷ lần chạy phân bổ (đã ghi sổ thì đảo bút toán)', permission: 'ke-toan:allocation-run', path: '/api/v1/ke-toan/phan-bo-chi-phi/huy', input: lyDoIn, fn: (trx, a, i: { id: string; reason: string }) => huy(trx, a, i.id, i.reason) }),
  act({ id: 'ke-toan.phan-bo.cai-dat', title: 'Ngưỡng biến động phải giải trình', permission: 'ke-toan:allocation-approve', path: '/api/v1/ke-toan/phan-bo-chi-phi/cai-dat', input: z.object({ nguong: z.number().min(0).max(1000) }), fn: (trx, a, i: { nguong: number }) => luuCaiDat(trx, a, i.nguong) }),
  act({ id: 'ke-toan.chi-phi-chua-gan.chap-nhan', title: 'Kế toán trưởng chấp nhận dòng chi phí sai quy tắc khoản mục', permission: 'ke-toan:allocation-approve', path: '/api/v1/ke-toan/chi-phi-chua-gan-don-vi/chap-nhan', input: chapNhanInput, fn: (trx, a, i: z.infer<typeof chapNhanInput>) => chapNhan(trx, a, i) }),
  act({ id: 'ke-toan.chi-phi-chua-gan.bo-chap-nhan', title: 'Bỏ chấp nhận dòng chi phí sai quy tắc khoản mục', permission: 'ke-toan:allocation-approve', path: '/api/v1/ke-toan/chi-phi-chua-gan-don-vi/bo-chap-nhan', input: z.object({ lineIds: z.array(z.string().regex(/^\d+$/)).min(1).max(500) }), fn: (trx, a, i: { lineIds: string[] }) => boChapNhan(trx, a, i.lineIds) }),
];

const kyQ = z.object({ ky: z.string().regex(/^\d{4}-\d{2}$/, 'Kỳ dạng YYYY-MM') });
export async function phanBoChiPhiRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const xem = requirePermission(perm('ke-toan:allocation-read'));
  r.get('/api/v1/ke-toan/chi-phi-theo-don-vi', { preHandler: xem, schema: { tags, summary: 'Chi phí 641 / 642 theo đơn vị: trực tiếp shop, chi phí chung, chưa phân loại', querystring: kyQ },
    handler: async (req) => { const dong = await chiPhiTheoDonVi(db, authOf(req).tenantId, kyCua(req.query.ky)); return ok({ tong: tongTheoDonVi(dong), dong }); } });
  r.get('/api/v1/ke-toan/chi-phi-chua-gan-don-vi', { preHandler: xem, schema: { tags, summary: 'Chi phí chưa gắn đơn vị / sai khoản mục của kỳ', querystring: kyQ },
    handler: async (req) => ok({ ...(await chiPhiChuaGanDonVi(db, authOf(req).tenantId, kyCua(req.query.ky))), lyDo: CHU_LY_DO }) });
  r.get('/api/v1/ke-toan/phan-bo-chi-phi', { preHandler: xem, schema: { tags, summary: 'Danh sách lần chạy phân bổ', querystring: z.object({ ky: z.string().regex(/^\d{4}-\d{2}$/).optional() }) },
    handler: async (req) => ok(await dsLanChay(db, authOf(req).tenantId, req.query.ky)) });
  r.get('/api/v1/ke-toan/phan-bo-chi-phi/bao-cao', { preHandler: xem, schema: { tags, summary: 'P&L shop / chi nhánh trước – sau phân bổ, chi phí theo hạng', querystring: kyQ.extend({ run: z.string().regex(/^\d+$/).optional() }) },
    handler: async (req) => ok(await baoCao(db, authOf(req).tenantId, req.query.ky, req.query.run)) });
  // [2026-12-24 06:30 AM Nguyễn Văn Thủy] BL-10 — danh sách shop nhận phân bổ (kèm trọng số hạng) cho lưới nhập tỷ lệ % ở màn Chạy thử (đóng góp)
  r.get('/api/v1/ke-toan/phan-bo-chi-phi/shop-nhan', { preHandler: xem, schema: { tags, summary: 'Shop đang nhận phân bổ chi phí chung, kèm hạng và trọng số hạng' },
    handler: async (req) => ok((await shopVaTrongSo(db, authOf(req).tenantId)).filter((u) => u.nhanPhanBo).map((u) => ({ code: u.code, name: u.name, parentCode: u.parentCode, tierName: u.tierName, weight: u.weight }))) });
  r.get('/api/v1/ke-toan/phan-bo-chi-phi/:id', { preHandler: xem, schema: { tags, summary: 'Chi tiết lần chạy phân bổ (bảng kê)', params: idIn },
    handler: async (req) => { const a = authOf(req); return ok(await chiTiet(db, a.tenantId, req.params.id, a)); } });
  mountActions(app, phanBoActions);
}
