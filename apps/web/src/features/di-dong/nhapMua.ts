// [2026-12-24 11:22 AM kiennt] NT-HT-007 — GĐ3: Nhập mua trên điện thoại — dòng theo mã quét, tổng tiền, kiểm phiếu, thân phiếu nhập MH11 (đóng góp)
/**
 * ============================================================================================================================
 * NHẬP MUA TRÊN ĐIỆN THOẠI — hàm thuần (không gọi API), khoá bằng nt-ht-007-nhap-mua.test.ts
 * ----------------------------------------------------------------------------------------------------------------------------
 * Phiếu điện thoại là phiếu nhập mua (kind 'receipt') của MH11, gửi cùng lệnh POST /api/v1/purchase/documents: máy chủ tự tính
 * tiền, kiểm chính sách, ghi lý do nhập ngoài đơn mặc định. Ở đây chỉ:
 *  - điền dòng khi quét / gõ mã: tên, ĐVT mặc định mua, đơn giá gợi ý, thuế — cùng luật chọn mã của bản máy tính (pickSku);
 *  - quét lại cùng mã (cùng ĐVT, chưa ghi lô) ⇒ cộng 1 vào dòng có sẵn thay vì thêm dòng;
 *  - kiểm trước khi gửi: NCC, ít nhất một dòng, số lượng > 0, dòng mua có thuế suất, hạn dùng đúng dạng; đơn giá 0 chỉ là cảnh báo.
 * ============================================================================================================================
 */
import { TAX_RATE, daysBetween, defaultUnitFor, dueDateFor, priceFor, termBaseDate, type PaymentTerm, type ProductUnit, type SupplierProduct } from '@bizcity/mua-hang-domain';
import { maThueMoi } from '@/lib/thueGtgt';
import { roundPrice } from '@/lib/format';
import type { StoredDoc } from '@/phan-he/mua-hang/du-lieu';

export interface DongNhap {
  lineKey: string;
  sku: string;
  name: string;
  unit: string;
  qty: number;
  price: number;
  taxCode: string;
  lineType: 'buy' | 'gift_consumer';
  lotNo?: string;
  expDate?: string;
  /** Chiết khấu dòng của phiếu đang sửa (nhập ở bản máy tính) — chỉ để tính tiền hiện trên màn. */
  discountPct?: number;
  discountAmt?: number;
}

export interface MatHangDm { sku: string; name: string; unit: string; taxInCode: string | null; variantCode?: string; typeCode?: string | null; sendToTax?: boolean }

export interface DauPhieu {
  docDate: string;
  branchCode: string;
  warehouseCode: string;
  partnerCode: string;
  priceIncludesVat: boolean;
  /** Hoá đơn đi cùng hàng (có số) hay nhận sau. */
  invoice?: { no: string; serial?: string; date: string };
  note?: string;
  ngayChungTu?: string;
  nguoiGiao?: string;
  nvMua?: string;
  /** Điều khoản nợ ghi tay trên phiếu; null = bỏ ghi tay, để máy chủ lấy theo nhà cung cấp / hợp đồng. */
  term?: PaymentTerm | null;
}

/** Hàng quà / khuyến mại (biến thể KM, loại QUA, không gửi lên thuế) ⇒ dòng tặng 0đ — như bản máy tính. */
export const laHangTang = (p: Pick<MatHangDm, 'variantCode' | 'typeCode' | 'sendToTax'>) => p.variantCode === 'promo' || p.typeCode === 'QUA' || p.sendToTax === false;

/** Dòng mới cho một mã (hoặc đổi ĐVT của dòng: donVi): ĐVT mua mặc định, đơn giá cố định (NCC / chung) quy về loại giá của phiếu, thuế theo dòng giá → mặt hàng. */
export function dienDong(p: MatHangDm, sp: { rows: SupplierProduct[]; units: Record<string, ProductUnit[]> }, ctx: { partnerCode: string; docDate: string; branchCodes: string[]; priceIncludesVat: boolean }, lineKey: string, donVi?: string): DongNhap {
  const us = sp.units[p.sku] ?? [];
  const unit = (donVi && us.find((u) => u.unit.toLowerCase() === donVi.toLowerCase())?.unit) || defaultUnitFor(us, sp.rows, ctx.partnerCode, p.sku, p.unit);
  if (laHangTang(p)) return { lineKey, sku: p.sku, name: p.name, unit, qty: 1, price: 0, taxCode: maThueMoi(p.taxInCode), lineType: 'gift_consumer' };
  const fixed = priceFor(sp.rows, { date: ctx.docDate, partnerCode: ctx.partnerCode || undefined, sku: p.sku, unit, branchCodes: ctx.branchCodes }, us);
  const taxCode = (fixed ? maThueMoi(fixed.row.taxCode) : '') || maThueMoi(p.taxInCode);
  const rate = TAX_RATE[taxCode] ?? 0;
  const price = !fixed ? 0 : fixed.row.priceIncludesVat === ctx.priceIncludesVat ? fixed.price : fixed.row.priceIncludesVat ? roundPrice(fixed.price / (1 + rate / 100)) : roundPrice(fixed.price * (1 + rate / 100));
  return { lineKey, sku: p.sku, name: p.name, unit, qty: 1, price, taxCode, lineType: 'buy' };
}

/** Quét lại mã đã có (cùng ĐVT, cùng loại dòng, chưa ghi lô) ⇒ cộng số lượng; khác ⇒ thêm dòng cuối. */
export function themDong(lines: DongNhap[], dong: DongNhap): DongNhap[] {
  const i = lines.findIndex((l) => l.sku.toUpperCase() === dong.sku.toUpperCase() && l.unit === dong.unit && l.lineType === dong.lineType && !l.lotNo);
  if (i < 0) return [...lines, dong];
  return lines.map((l, j) => (j === i ? { ...l, qty: l.qty + dong.qty } : l));
}

/** Dòng đang có của một mã (để quét lần hai chỉ cộng 1 mà không phải tra lại danh mục). */
export const dongCoSan = (lines: DongNhap[], sku: string) => lines.find((l) => l.sku.toUpperCase() === sku.trim().toUpperCase() && !l.lotNo);

export const doiDong = (lines: DongNhap[], key: string, p: Partial<DongNhap>) => lines.map((l) => (l.lineKey === key ? { ...l, ...p } : l));
export const boDong = (lines: DongNhap[], key: string) => lines.filter((l) => l.lineKey !== key);

/** Tiền một dòng (theo loại giá của phiếu). */
export const tienDong = (l: Pick<DongNhap, 'qty' | 'price' | 'discountPct' | 'discountAmt'>) => {
  const g = Math.round(l.qty * l.price);
  return g - Math.min(g, Math.round((g * Math.min(100, l.discountPct ?? 0)) / 100) + Math.round(l.discountAmt ?? 0));
};

/** Tổng phiếu: tiền hàng chưa thuế, thuế, tổng thanh toán — để xem trên điện thoại; số ghi sổ do máy chủ tính. */
export function tongNhap(lines: DongNhap[], priceIncludesVat: boolean): { soDong: number; soLuong: number; truocThue: number; thue: number; tong: number } {
  let truocThue = 0;
  let thue = 0;
  for (const l of lines) {
    const tien = tienDong(l);
    const r = (TAX_RATE[l.taxCode] ?? 0) / 100;
    const truoc = priceIncludesVat ? Math.round(tien / (1 + r)) : tien;
    truocThue += truoc;
    thue += priceIncludesVat ? tien - truoc : Math.round(tien * r);
  }
  return { soDong: lines.length, soLuong: lines.reduce((s, l) => s + l.qty, 0), truocThue, thue, tong: truocThue + thue };
}

export type LoiNhap = 'ngay' | 'chua_ncc' | 'chua_dong' | 'so_luong' | 'chua_thue' | 'han_dung' | 'hoa_don';

/** Lỗi chặn gửi (thứ tự hiện) + mã các dòng đơn giá 0 (cảnh báo, vẫn gửi được). */
export function kiemNhap(d: DauPhieu, lines: DongNhap[]): { loi: LoiNhap[]; gia0: string[] } {
  const loi: LoiNhap[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.docDate)) loi.push('ngay');
  if (!d.partnerCode) loi.push('chua_ncc');
  if (!lines.length) loi.push('chua_dong');
  if (lines.some((l) => !(l.qty > 0))) loi.push('so_luong');
  // dòng mua chưa có thuế suất: máy chủ chặn khi phân tích / ghi sổ (line_no_tax) ⇒ chặn sớm, chọn tay trên dòng
  if (lines.some((l) => l.lineType === 'buy' && !l.taxCode)) loi.push('chua_thue');
  if (lines.some((l) => l.expDate && !/^\d{4}-\d{2}-\d{2}$/.test(l.expDate))) loi.push('han_dung');
  if (d.invoice && (!d.invoice.no.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(d.invoice.date))) loi.push('hoa_don');
  return { loi, gia0: lines.filter((l) => l.lineType === 'buy' && !(l.price > 0)).map((l) => l.sku) };
}

// [2026-12-30 04:38 PM kiennt] NT-HT-007 — điều kiện riêng của Gửi duyệt: đủ hoá đơn hoặc Nhận sau, đủ lô / hạn dùng với hàng theo dõi lô; Ghi nháp không chặn (đóng góp)
export type LoiGui = 'hd_bat_buoc' | 'thieu_lo';
const khoaLo = (l: { sku: string; lineType: string }) => `${l.sku.toUpperCase()}|${l.lineType}`;
/** Dòng thuộc hàng phải theo dõi lô mà chưa đủ số lô và hạn dùng. */
export const thieuLo = (l: DongNhap, canLo: ReadonlySet<string>) => canLo.has(khoaLo(l)) && !(l.lotNo?.trim() && l.expDate);
export const phaiCoLo = (l: DongNhap, canLo: ReadonlySet<string>) => canLo.has(khoaLo(l));
export function kiemGui(d: DauPhieu, lines: DongNhap[], o: { nhanSau: boolean; nhieuHd: boolean; canLo: ReadonlySet<string> }): LoiGui[] {
  const h = d.invoice;
  const duHd = !!h && !!h.no.trim() && !!h.serial?.trim() && /^\d{4}-\d{2}-\d{2}$/.test(h.date);
  // nhiều hoá đơn: sửa ở bản máy tính, không chặn ở đây
  return [...(!o.nhanSau && !o.nhieuHd && !duHd ? ['hd_bat_buoc' as const] : []), ...(lines.some((l) => thieuLo(l, o.canLo)) ? ['thieu_lo' as const] : [])];
}
/** Phiếu gửi phân tích để hỏi hàng nào phải nhập lô: mỗi mặt hàng một dòng, bỏ lô / hạn đang gõ để máy chủ báo đủ. */
export function thanHoiLo(d: DauPhieu, lines: DongNhap[], goc?: Goc) {
  const than = thanNhap(d, lines, goc);
  const co = new Set<string>();
  return { ...than, lines: than.lines.filter((l) => l.sku && !co.has(khoaLo(l)) && co.add(khoaLo(l))).map((l) => ({ ...l, qty: l.qty > 0 ? l.qty : 1, lotNo: undefined, expDate: undefined })) };
}
/** Kết quả phân tích → các mặt hàng phải nhập lô (cùng luật chính sách với bản máy tính). */
export function hangCanLo(than: { lines: { lineKey: string; sku: string; lineType: string }[] }, checks: readonly { code: string; lineKey?: string }[]): ReadonlySet<string> {
  const thieu = new Set(checks.filter((c) => c.code === 'lot_missing').map((c) => c.lineKey));
  return new Set(than.lines.filter((l) => thieu.has(l.lineKey)).map(khoaLo));
}

// [2026-12-24 02:43 PM kiennt] NT-HT-007 — danh sách, chi tiết, sửa tiếp phiếu nháp: đọc phiếu về form và ghép phần sửa lên phiếu gốc (đóng góp)
type Goc = Partial<StoredDoc> & Pick<StoredDoc, 'id' | 'lines'>;
const hoaDonDau = (g: Pick<StoredDoc, 'invoice' | 'invoices'>) => g.invoices?.[0] ?? g.invoice;

/** Phiếu nháp / chờ duyệt sửa được trên điện thoại (sửa phiếu chờ duyệt thì phiếu về nháp): phiếu nhập thường. Phiếu đang điều chỉnh, có chiết khấu đơn, số sửa tay theo hoá đơn, hàng giao nhiều nơi… sửa ở bản máy tính. */
export function suaDuocTrenDt(d: StoredDoc): boolean {
  return d.kind === 'receipt' && (d.status === 'draft' || d.status === 'pending_approval') && !d.adjust && !d.adjustOf && !d.daXoa && !d.invoiceFix
    && !(d.orderDiscount?.pct || d.orderDiscount?.amount) && !d.discountMode?.value && !d.receiveBranches?.length && d.buyMode !== 'service'
    && d.lines.every((l) => (l.lineType === 'buy' || l.lineType === 'gift_consumer') && !(l as { invoiceFix?: unknown }).invoiceFix && !l.dir && !l.branchCode && !l.assetCodes?.length && l.xuatVat !== false);
}

/** Phiếu đã lưu → đầu phiếu + dòng của form điện thoại. */
export function tuPhieu(d: StoredDoc): { dau: DauPhieu; lines: DongNhap[] } {
  const hd = hoaDonDau(d);
  return {
    dau: {
      docDate: d.docDate, branchCode: d.branchCode, warehouseCode: d.warehouseCode ?? '', partnerCode: d.partnerCode, priceIncludesVat: d.priceIncludesVat,
      ...(hd ? { invoice: { no: hd.no, serial: hd.serial, date: hd.date ?? d.docDate } } : {}), note: d.note, ngayChungTu: d.ngayChungTu, nguoiGiao: d.nguoiGiao, nvMua: d.nvMua, ...(d.term ? { term: d.term } : {}),
    },
    lines: d.lines.map((l) => ({
      lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, price: l.price, taxCode: maThueMoi(l.taxCode), lineType: l.lineType === 'buy' ? 'buy' : 'gift_consumer',
      lotNo: l.lotNo, expDate: l.expDate, discountPct: l.discountPct, discountAmt: l.discountAmt,
    })),
  };
}

/**
 * Thân phiếu nhập mua gửi máy chủ (cùng khuôn với bản máy tính). `goc` có ⇒ sửa phiếu nháp: máy chủ thay cả phiếu, nên mọi ô điện thoại
 * không hiện (đơn đặt gắn kèm, điều khoản, mục đích, ghi chú dòng…) phải giữ từ phiếu gốc; dòng ghép theo lineKey.
 */
export function thanNhap(d: DauPhieu, lines: DongNhap[], goc?: Goc) {
  const chu = (x?: string) => x?.trim() || undefined;
  const hd = d.invoice?.no.trim() ? { no: d.invoice.no.trim(), ...(chu(d.invoice.serial) ? { serial: chu(d.invoice.serial) } : {}), date: d.invoice.date } : undefined;
  const cu = new Map((goc?.lines ?? []).map((l) => [l.lineKey, l]));
  const dau0 = goc ? hoaDonDau(goc) : undefined;
  const hdDoi = (dau0?.no ?? '') !== (hd?.no ?? '') || (dau0?.serial ?? '') !== (hd?.serial ?? '') || (!!hd && (dau0?.date ?? goc?.docDate) !== hd.date);
  const phanHd = goc && !hdDoi ? {} : {
    ...(hd ? { invoice: boTrong({ ...dau0, ...hd, serial: hd.serial }), invoicePlan: { mode: 'with_goods' as const } } : { invoice: undefined, invoicePlan: { mode: 'later' as const } }),
    ...(goc?.invoices?.length ? { invoices: [...(hd ? [boTrong({ ...goc.invoices[0]!, ...hd, serial: hd.serial })] : []), ...goc.invoices.slice(1)] } : {}),
  };
  const than = {
    ...(goc ?? {}),
    kind: 'receipt' as const,
    status: 'draft' as const,
    docNo: goc?.docNo ?? '',
    docDate: d.docDate,
    branchCode: d.branchCode,
    workBranchCode: goc ? goc.workBranchCode : d.branchCode,
    partnerCode: d.partnerCode,
    priceIncludesVat: d.priceIncludesVat,
    warehouseCode: chu(d.warehouseCode),
    ...phanHd,
    ...(goc?.receivedDate && goc.receivedDate === goc.docDate ? { receivedDate: d.docDate } : {}),
    note: chu(d.note),
    ngayChungTu: chu(d.ngayChungTu),
    nguoiGiao: chu(d.nguoiGiao),
    nvMua: chu(d.nvMua),
    ...(d.term === undefined ? {} : { term: d.term ?? undefined }),
    lines: lines.map((l) => boTrong({ ...cu.get(l.lineKey), lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, price: l.price, taxCode: l.taxCode, lineType: l.lineType, lotNo: chu(l.lotNo), expDate: l.expDate || undefined })),
  };
  return boTrong(than);
}
/** Bỏ ô không có giá trị (không gửi `undefined`). */
function boTrong<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

export const TRANG_THAI_PHIEU = ['draft', 'pending_approval', 'approved', 'cancelled'] as const;
export type TrangThaiPhieu = (typeof TRANG_THAI_PHIEU)[number];

// [2026-12-31 08:30 AM kiennt] NT-HT-007 — phiếu nhập đi qua các khâu duyệt (Nhận hàng, Kiểm hoá đơn) trước khi ghi sổ (đóng góp)
/** Đã gửi duyệt, chưa ghi sổ: kể cả phiếu đang ở khâu giữa. */
export const dangDuyet = (s: string): boolean => s === 'pending_approval' || s === 'received' || s === 'invoice_checked';
/** Khâu kế tiếp do máy chủ tính (GET …/documents/:id trả kèm `duyet.tiep`); null = đơn vị không bật khâu nào. */
export interface KhauTiep { hanhDong: string; ten: string; quyen?: string }
/** Phiếu đã gửi duyệt: ghi sổ được ngay, còn chờ khâu trước, hoặc tới khâu cuối mà người xem thiếu quyền của khâu. */
export function buocGhiSo(tiep: KhauTiep | null | undefined, can: (q: string) => boolean): 'ghi' | 'cho_khau' | 'thieu_quyen' {
  if (!tiep) return 'ghi';
  if (tiep.hanhDong !== 'approve') return 'cho_khau';
  return !tiep.quyen || can(tiep.quyen) ? 'ghi' : 'thieu_quyen';
}

/** Phiếu nhập của chi nhánh đang làm (máy chủ không lọc chi nhánh), bỏ phiếu đã xoá; mới trước. */
export const phieuCuaCn = (ds: readonly StoredDoc[], cn: string) => ds.filter((d) => d.branchCode === cn && !d.daXoa).sort((a, b) => b.docDate.localeCompare(a.docDate) || Number(b.id) - Number(a.id));

/** `n` tháng gần nhất kể từ tháng của `homNay` (YYYY-MM, mới trước). */
export function thangGanDay(homNay: string, n = 12): string[] {
  const goc = Number(homNay.slice(0, 4)) * 12 + Number(homNay.slice(5, 7)) - 1;
  return Array.from({ length: n }, (_, i) => `${Math.floor((goc - i) / 12)}-${String(((goc - i) % 12) + 1).padStart(2, '0')}`);
}
/** Ngày đầu – cuối của tháng YYYY-MM. */
export function khoangThang(thang: string): { from: string; to: string } {
  const cuoi = new Date(Date.UTC(Number(thang.slice(0, 4)), Number(thang.slice(5, 7)), 0)).getUTCDate();
  return { from: `${thang}-01`, to: `${thang}-${cuoi}` };
}

// [2026-12-24 05:12 PM kiennt] NT-HT-007 — thanh toán trên phiếu: số ngày nợ và hạn thanh toán đổi qua lại; kỳ "3 tháng gần đây" (đóng góp)
type MocNo = Pick<DauPhieu, 'docDate' | 'ngayChungTu' | 'invoice'>;
const DIEU_KHOAN = (days: number): PaymentTerm => ({ basis: 'receipt_date', days, workingDays: false, dayType: 'calendar' });
/** Số ngày nợ và hạn thanh toán để hiện; điều khoản theo ngày cố định của tháng… chỉ hiện hạn. */
export function hienNo(d: MocNo & Pick<DauPhieu, 'term'>): { ngay: string; han: string } {
  if (!d.term) return { ngay: '', han: '' };
  const don = !d.term.monthDay && !d.term.payDays?.length && d.term.basis !== 'fixed' && d.term.basis !== 'immediate' && d.term.basis !== 'prepay';
  return { ngay: don ? String(d.term.days) : '', han: dueDateFor(d.term, d) ?? '' };
}
/** Gõ số ngày nợ; để trống = theo nhà cung cấp. */
export const noTheoNgay = (s: string): PaymentTerm | null => (/^\d{1,3}$/.test(s.trim()) ? DIEU_KHOAN(Number(s)) : null);
/** Chọn hạn thanh toán → số ngày nợ tính từ ngày nhập (không trước ngày nhập). */
export const noTheoHan = (d: MocNo, han: string): PaymentTerm | null => (/^\d{4}-\d{2}-\d{2}$/.test(han) ? DIEU_KHOAN(Math.max(0, daysBetween(termBaseDate(DIEU_KHOAN(0), d), han))) : null);

export const KY_3_THANG = '3t';
/** Khoảng ngày của một kỳ: tháng YYYY-MM hoặc 3 tháng gần đây (từ đầu tháng thứ ba tới cuối tháng này). */
export const khoangKy = (ky: string, homNay: string): { from: string; to: string } =>
  (ky === KY_3_THANG ? { from: khoangThang(thangGanDay(homNay, 3)[2]!).from, to: khoangThang(homNay.slice(0, 7)).to } : khoangThang(ky));
