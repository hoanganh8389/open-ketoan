// [2026-12-15 01:13 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: hàm thuần ô Xuất VAT của phân hệ Bán — mặc định, kế thừa chính sách, dòng đổi cần quyền,
// phiếu giao từ đơn giữ ô (đóng góp)
import { describe, expect, it } from 'vitest';
import { deliveryLines, type OrderLine } from '../api/domain/order.js';
import { apXuatVat, daXuatHoaDon, khongCoHangXuatHd, khongVatCuaChinhSach, macDinhXuatVat } from '../api/domain/xuat-vat.js';

const cs = new Map([['CS01', khongVatCuaChinhSach({ noVatItems: ['A'], noVatGifts: ['Q'], zGifts: ['Z'] })]]);
const md = (l: { sku: string; isGift?: boolean; policyRef?: { key: string } }, maChungTu: string[] = [], khaiThue = new Map<string, boolean>()) =>
  macDinhXuatVat(l, { chinhSach: cs, maChungTu, khaiThue });

describe('NT-BH-124 — Xuất VAT phân hệ Bán (hàm thuần)', () => {
  it('mặc định: theo chính sách của dòng → chính sách của chứng từ (hàng mua) → ô Khai thuế → có tích', () => {
    expect(md({ sku: 'A', policyRef: { key: 'CS01' } })).toBe(false);
    expect(md({ sku: 'B', policyRef: { key: 'CS01' } })).toBe(true);
    expect(md({ sku: 'Q', isGift: true, policyRef: { key: 'CS01' } })).toBe(false);
    expect(md({ sku: 'Z', isGift: true, policyRef: { key: 'CS01' } })).toBe(false); // zGifts cũ = quà bỏ tích
    expect(md({ sku: 'A' }, ['CS01'])).toBe(false); // hàng mua của chương trình (không mang policyRef)
    expect(md({ sku: 'A' })).toBe(true);
    expect(md({ sku: 'K' }, [], new Map([['K', false]]))).toBe(false);
  });

  it('apXuatVat: thiếu ô nhận giá trị đáng lẽ (không tính là đổi); gửi khác giá trị đáng lẽ = đổi; lưu gọn (false hoặc bỏ khoá)', () => {
    const truoc = [{ lineKey: 'a', sku: 'A', xuatVat: false as const, policyRef: { key: 'CS01' } }, { lineKey: 'b', sku: 'B' }];
    const r = apXuatVat([
      { lineKey: 'a', sku: 'A', policyRef: { key: 'CS01' } }, // giữ đã lưu (false)
      { lineKey: 'b', sku: 'B', xuatVat: false }, // đổi: true → false
      { lineKey: 'c', sku: 'A', policyRef: { key: 'CS01' }, xuatVat: false }, // mới, đúng kế thừa
      { lineKey: 'd', sku: 'B', xuatVat: true }, // mới, đúng mặc định
    ], truoc, (l) => md(l));
    expect(r.lines.map((l) => l.xuatVat)).toEqual([false, false, false, undefined]);
    expect(r.lines[3]).not.toHaveProperty('xuatVat');
    expect(r.doi.map((l) => l.lineKey)).toEqual(['b']);
    // Dòng đổi chương trình / đổi mã: kế thừa lại, không giữ giá trị cũ.
    const r2 = apXuatVat([{ lineKey: 'a', sku: 'A' }], truoc, (l) => md(l));
    expect(r2.lines[0]).not.toHaveProperty('xuatVat');
  });

  it('khoá / hoá đơn: đã xuất hoá đơn = có số hoá đơn và đã duyệt / đã từng ghi sổ; mọi dòng bỏ tích thì không có hàng xuất hoá đơn', () => {
    expect(daXuatHoaDon({ status: 'approved', ledger_version: 1, body: { invoice: { no: 'HD1' } } })).toBe(true);
    expect(daXuatHoaDon({ status: 'draft', ledger_version: 1, body: { invoice: { no: 'HD1' } } })).toBe(true);
    expect(daXuatHoaDon({ status: 'draft', ledger_version: 0, body: { invoice: { no: 'HD1' } } })).toBe(false);
    expect(daXuatHoaDon({ status: 'approved', ledger_version: 1, body: {} })).toBe(false);
    expect(khongCoHangXuatHd([{ xuatVat: false }, { xuatVat: false }])).toBe(true);
    expect(khongCoHangXuatHd([{ xuatVat: false }, {}])).toBe(false);
  });

  it('phiếu bán của lần giao giữ đúng ô Xuất VAT của dòng đơn (tường minh)', () => {
    const l = (lineKey: string, xuatVat?: false): OrderLine => ({ lineKey, sku: lineKey, name: '', unit: 'Hộp', qty: 2, unitPrice: 10, discount: 0, amountBeforeTax: 20, taxCode: 'R08', taxAmount: 2, isGift: false, delivered: 0, held: 2, ...(xuatVat === false ? { xuatVat } : {}) });
    const out = deliveryLines([l('A', false), l('B')], [{ lineKey: 'A', qty: 1 }, { lineKey: 'B', qty: 1 }], new Map());
    expect(out.map((x) => x.xuatVat)).toEqual([false, true]);
  });
});
