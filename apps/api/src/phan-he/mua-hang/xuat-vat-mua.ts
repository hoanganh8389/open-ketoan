// @bizcity-layer D modules/mua-hang
// [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: ô "Xuất VAT" trên dòng đơn đặt mua / phiếu mua (đặc tả kế toán 11/12, BR-01…07) —
// thay cột Z (TACHZ). Một trường `xuatVat` trên dòng: thiếu / true = có hoá đơn, kê khai GTGT đầu vào; false = không hoá đơn — dòng tách
// sang phiếu số + "Z" (ô Hoá đơn = Z, không vào bảng kê / tờ khai đầu vào). Luật và câu báo chép từ phan-he/thue/xuat-vat.ts (đóng góp)
import { sql } from 'kysely';
import { invoicesOf, ngayCT, policiesFor, xuatVatTheoChinhSach, type PDoc, type PLine, type Policy } from '@bizcity/mua-hang-domain';
import type { Db } from '../../db/client.js';
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import type { StoredDoc } from './store.js';

/*
 * Luật chung của ô Xuất VAT — CHÉP ĐÚNG từ apps/api/src/phan-he/thue/xuat-vat.ts (phân hệ không import phân hệ khác — SC-MOD-1, SC-LAYER-2;
 * module phieu-ban cũng chép như vậy). Phép thử nt-bh-124-xuat-vat-mua.test.ts so hai bản phải trùng.
 */
export const XUAT_VAT_PERMISSION = 'thue:bo-tich-xuat-vat';
export const MSG_XUAT_VAT_KHONG_QUYEN = 'Bạn không có quyền thay đổi Xuất VAT. Vui lòng liên hệ quản trị hệ thống.';
export const MSG_XUAT_VAT_DA_KHOA = 'Không thể thay đổi Xuất VAT do chứng từ đã xuất hóa đơn/kê khai thuế.';
/** Dòng có xuất VAT không: thiếu trường = có (BR-02). */
export const coXuatVat = (l: { xuatVat?: boolean | null }) => l.xuatVat !== false;
/** Dòng đổi ô Xuất VAT so với giá trị "đáng lẽ" (dòng cũ: đã lưu; dòng mới: macDinh) — người không có quyền chỉ được để như vậy (BR-06). */
export function dongDoiXuatVat<L extends { lineKey: string; xuatVat?: boolean | null }>(
  sau: readonly L[], truoc: readonly L[] | null, macDinh: (l: L) => boolean = () => true,
): L[] {
  const cu = new Map((truoc ?? []).map((l) => [l.lineKey, coXuatVat(l)]));
  return sau.filter((l) => coXuatVat(l) !== (cu.has(l.lineKey) ? cu.get(l.lineKey) : macDinh(l)));
}

/** Loại chứng từ mang ô Xuất VAT trên dòng: đơn đặt mua, phiếu mua (nhập mua). */
export const LOAI_XUAT_VAT: readonly PDoc['kind'][] = ['order', 'receipt'];

/**
 * Phiếu KHÔNG HOÁ ĐƠN thật (số đuôi "Z"): phiếu mua ô Hoá đơn = Z, quà NCC / tự mua không VAT, xuất quà — mọi dòng `xuatVat: false`.
 * "Nhận hoá đơn sau" chưa có hoá đơn cũng mang số đuôi Z nhưng là tạm (hàng có hoá đơn, chờ về) — dòng giữ Xuất VAT như người lập chọn.
 */
export function phieuKhongHoaDon(d: Pick<PDoc, 'kind' | 'gift' | 'invoicePlan'>): boolean {
  if (d.kind === 'gift_out') return true;
  if (d.kind === 'gift_in') return !d.gift?.hasVat;
  return d.kind === 'receipt' && (d.invoicePlan?.mode === 'none' || (Boolean(d.gift) && !d.gift?.hasVat));
}

/**
 * Xuất VAT "đáng lẽ" của dòng MỚI (US-HANG0-03 AC5, BR-05; chốt 15/12): dòng phiếu nhập lập từ đơn đặt → theo dòng của đơn;
 * không thì kế thừa chính sách mua đang áp cho phiếu (bản của ngày chứng từ); không chính sách nào khai mã → ô Khai thuế của mặt hàng
 * (products.declare_tax — chỉ mã gửi thuế mà người dùng bỏ tích; mã đuôi Z không đổi nghĩa cũ ở phiếu mua); không có nữa → có tích (BR-02). Trả kèm mã chính sách đã cho giá trị (báo cáo hàng không xuất VAT đọc lại).
 */
export async function macDinhXuatVat(trx: Db, tenantId: string, doc: PDoc, policies: Policy[], docs: StoredDoc[]): Promise<(l: PLine) => { xuatVat: boolean; policy?: string }> {
  const donDat = new Map<string, { xuatVat: boolean; policy?: string }>();
  for (const d of docs) if (d.kind === 'order' && (doc.refIds ?? []).includes(d.id)) for (const l of d.lines) donDat.set(l.lineKey, { xuatVat: coXuatVat(l), policy: l.chinhSachXuatVat });
  const skus = [...new Set(doc.lines.map((l) => l.sku).filter(Boolean))];
  // Chỉ ô Khai thuế người dùng bỏ tích ở DM10 (mã thường gửi thuế). Mã đuôi Z / không gửi thuế (send_to_tax = false, 0246 ép declare_tax = false)
  // giữ nghĩa cũ ở phiếu mua (0246: "phiếu mua giữ nghĩa cũ") — dòng vẫn mặc định có tích, phiếu tự chọn ô Hoá đơn / bỏ tích dòng.
  const khaiThue = new Map(skus.length ? (await sql<{ sku: string; declare_tax: boolean | null; send_to_tax: boolean | null }>`
    SELECT sku, declare_tax, send_to_tax FROM products WHERE tenant_id = ${tenantId} AND sku = ANY(${skus}::text[])`.execute(trx)).rows
    .map((r) => [r.sku, !(r.send_to_tax !== false && r.declare_tax === false)]) : []);
  const dung = policiesFor(doc, policies);
  const ctx = { date: ngayCT(doc), partnerCode: doc.partnerCode, branchCode: doc.branchCode, contractCode: doc.contractCode || undefined };
  return (l) => {
    if (l.refLineKey && donDat.has(l.refLineKey)) return donDat.get(l.refLineKey)!;
    const cs = l.sku ? xuatVatTheoChinhSach(dung, { ...ctx, brandCode: l.brandCode ?? doc.brandCode, sku: l.sku }) : undefined;
    if (cs) return cs;
    return { xuatVat: khaiThue.get(l.sku) ?? true };
  };
}

/** Kỳ chứa một trong các ngày đã có tờ khai GTGT lưu chính thức (status final) — phạm vi toàn đơn vị hoặc có chi nhánh này. */
export async function kyDaKeKhai(trx: Db, tenantId: string, branchCode: string, ngay: string[]): Promise<boolean> {
  const ds = [...new Set(ngay.filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)))];
  if (!ds.length) return false;
  const r = await sql<{ n: number }>`
    SELECT 1 AS n FROM vat_returns v, unnest(${ds}::date[]) AS d(ngay)
     WHERE v.tenant_id = ${tenantId} AND v.status = 'final'
       AND (v.scope = '' OR ${branchCode} = ANY(string_to_array(v.scope, ',')))
       AND d.ngay >= make_date(v.year, CASE WHEN v.period_kind = 'quarter' THEN (v.period - 1) * 3 + 1 ELSE v.period END, 1)
       AND d.ngay < make_date(v.year, CASE WHEN v.period_kind = 'quarter' THEN (v.period - 1) * 3 + 1 ELSE v.period END, 1)
                    + (CASE WHEN v.period_kind = 'quarter' THEN interval '3 months' ELSE interval '1 month' END)
     LIMIT 1`.execute(trx);
  return r.rows.length > 0;
}

/**
 * Khoá ô Xuất VAT (BR-07, US-HANG0-01 AC6 phía mua): chứng từ đã có hoá đơn và đã ghi sổ (đang điều chỉnh phiếu đã duyệt có hoá đơn —
 * phiếu đã duyệt thì vốn không sửa được), hoặc ngày chứng từ / ngày hoá đơn thuộc kỳ đã lưu tờ khai GTGT chính thức.
 */
export async function khoaXuatVat(trx: Db, tenantId: string, cur: StoredDoc): Promise<boolean> {
  const hoaDon = invoicesOf(cur);
  if (hoaDon.length && (cur.status === 'approved' || Boolean(cur.adjust))) return true;
  if (cur.kind !== 'receipt') return false;
  return kyDaKeKhai(trx, tenantId, cur.branchCode, [cur.docDate, ...hoaDon.map((h) => h.date ?? '')]);
}

/**
 * Áp ô Xuất VAT lên dòng trước khi lưu (gọi trong giao dịch lưu chứng từ):
 *  - phiếu không hoá đơn thật (số + "Z") → mọi dòng `xuatVat: false`, không xét quyền (theo ô Hoá đơn của phiếu);
 *  - phiếu vừa rời trạng thái không hoá đơn (gắn / đánh dấu đã nhận hoá đơn) → dòng cũ về mặc định (có hoá đơn);
 *  - dòng mới không gửi ô → điền giá trị kế thừa (macDinhXuatVat); dòng cũ không gửi → giữ giá trị đã lưu;
 *  - dòng đổi so với giá trị đáng lẽ: chứng từ khoá → 409 MSG_XUAT_VAT_DA_KHOA; người không có quyền thue:bo-tich-xuat-vat → 403 (BR-06).
 * `boKiem`: lượt lưu nội bộ không do người dùng đổi ô (tách hàng không xuất VAT sang phiếu Z).
 * Sau hàm này mọi dòng của đơn đặt / phiếu mua mang `xuatVat` true / false tường minh; chứng từ loại khác bỏ trường.
 */
export async function apXuatVat(trx: Db, auth: AuthContext, doc: PDoc, cur: StoredDoc | undefined, policies: Policy[], docs: StoredDoc[], opts: { boKiem?: boolean } = {}): Promise<void> {
  if (phieuKhongHoaDon(doc)) { for (const l of doc.lines) l.xuatVat = false; return; }
  if (!LOAI_XUAT_VAT.includes(doc.kind)) { for (const l of doc.lines) delete l.xuatVat; return; }
  const roiZ = Boolean(cur && phieuKhongHoaDon(cur));
  const truoc = cur && !roiZ ? cur.lines : null;
  const daLuu = new Map((truoc ?? []).map((l) => [l.lineKey, coXuatVat(l)]));
  const macDinh = await macDinhXuatVat(trx, auth.tenantId, doc, policies, docs);
  const cuTheoKhoa = new Map((cur?.lines ?? []).map((l) => [l.lineKey, l]));
  for (const l of doc.lines) {
    if (roiZ && cuTheoKhoa.has(l.lineKey)) delete l.xuatVat;
    const cu = cuTheoKhoa.get(l.lineKey);
    if (cu) { if (!l.chinhSachXuatVat && cu.chinhSachXuatVat) l.chinhSachXuatVat = cu.chinhSachXuatVat; }
    else { const m = macDinh(l); if (m.policy) l.chinhSachXuatVat = m.policy; else delete l.chinhSachXuatVat; }
    if (l.xuatVat === undefined || l.xuatVat === null) l.xuatVat = daLuu.has(l.lineKey) ? daLuu.get(l.lineKey)! : macDinh(l).xuatVat;
  }
  const doi = dongDoiXuatVat(doc.lines, truoc, (l) => macDinh(l).xuatVat);
  if (doi.length && !opts.boKiem) {
    if (cur && (await khoaXuatVat(trx, auth.tenantId, cur))) throw Errors.conflict(MSG_XUAT_VAT_DA_KHOA);
    if (!auth.permissions.has(XUAT_VAT_PERMISSION as never)) throw Errors.forbidden(MSG_XUAT_VAT_KHONG_QUYEN);
  }
  for (const l of doc.lines) l.xuatVat = coXuatVat(l);
}

/** Mặc định Xuất VAT của các dòng chưa chọn (form hiện ô đúng giá trị máy chủ sẽ lưu) — phân tích phiếu đang nhập trả kèm. */
export async function xuatVatMacDinhDong(trx: Db, tenantId: string, doc: PDoc, policies: Policy[], docs: StoredDoc[]): Promise<Record<string, boolean>> {
  if (!LOAI_XUAT_VAT.includes(doc.kind) || phieuKhongHoaDon(doc)) return {};
  const can = doc.lines.filter((l) => l.xuatVat === undefined || l.xuatVat === null);
  if (!can.length) return {};
  const macDinh = await macDinhXuatVat(trx, tenantId, doc, policies, docs);
  return Object.fromEntries(can.map((l) => [l.lineKey, macDinh(l).xuatVat]));
}

/** Các mã bỏ tích Xuất VAT trong bảng mặt hàng của chính sách mua (CK theo mã, mua X tặng Y). */
const maBoTich = (kind: string | undefined, rule: Record<string, unknown> | undefined): Set<string> =>
  new Set((kind === 'item_discount' || kind === 'promo_gift') && Array.isArray(rule?.items)
    ? (rule!.items as { sku?: string; xuatVat?: boolean | null }[]).filter((i) => i.xuatVat === false).map((i) => String(i.sku ?? '')) : []);

/**
 * [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: Chính sách mua — đổi ô Xuất VAT của mã (thêm mã bỏ tích, tích lại mã đang bỏ tích) cần quyền
 * thue:bo-tich-xuat-vat (BR-06, quyền chung Mua và Bán); không quyền → 403 câu của đặc tả. Sửa chính sách không đổi phiếu đã lưu (dòng phiếu lưu giá trị) (đóng góp)
 */
export function kiemQuyenXuatVatChinhSach(auth: AuthContext, truoc: { kind?: string; rule?: Record<string, unknown> } | undefined, sau: { kind: string; rule: Record<string, unknown> }): void {
  const a = maBoTich(truoc?.kind, truoc?.rule), b = maBoTich(sau.kind, sau.rule);
  const doi = [...a].some((x) => !b.has(x)) || [...b].some((x) => !a.has(x));
  if (doi && !auth.permissions.has(XUAT_VAT_PERMISSION as never)) throw Errors.forbidden(MSG_XUAT_VAT_KHONG_QUYEN);
}
