// [2026-12-24 11:25 AM kiennt] NT-HT-007 — GĐ3: Nhập mua trên điện thoại — dòng theo mã quét, tổng tiền, kiểm phiếu, thân phiếu nhập MH11 (đóng góp)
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
import { TAX_RATE, defaultUnitFor, priceFor, type ProductUnit, type SupplierProduct } from '@bizcity/mua-hang-domain';
import { maThueMoi } from '@/lib/thueGtgt';
import { roundPrice } from '@/lib/format';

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
export const tienDong = (l: Pick<DongNhap, 'qty' | 'price'>) => Math.round(l.qty * l.price);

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

export type LoiNhap = 'chua_ncc' | 'chua_dong' | 'so_luong' | 'chua_thue' | 'han_dung' | 'hoa_don';

/** Lỗi chặn gửi (thứ tự hiện) + mã các dòng đơn giá 0 (cảnh báo, vẫn gửi được). */
export function kiemNhap(d: DauPhieu, lines: DongNhap[]): { loi: LoiNhap[]; gia0: string[] } {
  const loi: LoiNhap[] = [];
  if (!d.partnerCode) loi.push('chua_ncc');
  if (!lines.length) loi.push('chua_dong');
  if (lines.some((l) => !(l.qty > 0))) loi.push('so_luong');
  // dòng mua chưa có thuế suất: máy chủ chặn khi phân tích / ghi sổ (line_no_tax) ⇒ chặn sớm, chọn tay trên dòng
  if (lines.some((l) => l.lineType === 'buy' && !l.taxCode)) loi.push('chua_thue');
  if (lines.some((l) => l.expDate && !/^\d{4}-\d{2}-\d{2}$/.test(l.expDate))) loi.push('han_dung');
  if (d.invoice && (!d.invoice.no.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(d.invoice.date))) loi.push('hoa_don');
  return { loi, gia0: lines.filter((l) => l.lineType === 'buy' && !(l.price > 0)).map((l) => l.sku) };
}

/** Thân phiếu nhập mua gửi máy chủ (cùng khuôn với bản máy tính). id có ⇒ sửa phiếu nháp đã ghi. */
export function thanNhap(d: DauPhieu, lines: DongNhap[], id?: string) {
  const hd = d.invoice?.no.trim() ? { no: d.invoice.no.trim(), ...(d.invoice.serial?.trim() ? { serial: d.invoice.serial.trim() } : {}), date: d.invoice.date } : undefined;
  return {
    ...(id ? { id } : {}),
    kind: 'receipt' as const,
    status: 'draft' as const,
    docNo: '',
    docDate: d.docDate,
    branchCode: d.branchCode,
    workBranchCode: d.branchCode,
    partnerCode: d.partnerCode,
    priceIncludesVat: d.priceIncludesVat,
    ...(d.warehouseCode ? { warehouseCode: d.warehouseCode } : {}),
    ...(hd ? { invoice: hd, invoicePlan: { mode: 'with_goods' as const } } : { invoicePlan: { mode: 'later' as const } }),
    ...(d.note?.trim() ? { note: d.note.trim() } : {}),
    lines: lines.map((l) => ({ lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, price: l.price, taxCode: l.taxCode, lineType: l.lineType, ...(l.lotNo?.trim() ? { lotNo: l.lotNo.trim() } : {}), ...(l.expDate ? { expDate: l.expDate } : {}) })),
  };
}
