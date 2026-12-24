// [2026-12-24 11:30 AM kiennt] NT-HT-007 — GĐ3: Nhập mua trên điện thoại — điền dòng như bản máy tính, quét lại cộng số, tổng, kiểm phiếu, thân phiếu MH11 (đóng góp)
import { describe, expect, it } from 'vitest';
import type { SupplierProduct } from '@bizcity/mua-hang-domain';
import { dienDong, dongCoSan, kiemNhap, thanNhap, themDong, tongNhap, type DauPhieu, type DongNhap, type MatHangDm } from './nhapMua';

const mh = (sku: string, x: Partial<MatHangDm> = {}): MatHangDm => ({ sku, name: `Sữa ${sku}`, unit: 'Lon', taxInCode: '8', ...x });
const gia = (sku: string, x: Partial<SupplierProduct> = {}): SupplierProduct => ({ sku, unit: 'Thùng', price: 1_080_000, priceIncludesVat: true, warnPct: 0, isActive: true, partnerCode: 'NCC1', ...x });
const units = { A: [{ unit: 'Lon', ratio: 1, isDefault: true }, { unit: 'Thùng', ratio: 24, isPurchaseDefault: true }] };
const ctx = { partnerCode: 'NCC1', docDate: '2026-12-24', branchCodes: ['07001', 'HN'], priceIncludesVat: true };
const dong = (sku: string, x: Partial<DongNhap> = {}): DongNhap => ({ lineKey: sku, sku, name: sku, unit: 'Lon', qty: 1, price: 10_000, taxCode: '8', lineType: 'buy', ...x });
const dau = (x: Partial<DauPhieu> = {}): DauPhieu => ({ docDate: '2026-12-24', branchCode: '07001', warehouseCode: '07001-KHH', partnerCode: 'NCC1', priceIncludesVat: true, ...x });

describe('NT-HT-007 GĐ3 — Nhập mua: điền dòng khi quét mã', () => {
  it('ĐVT mua mặc định + giá NCC đúng ĐVT + thuế của dòng giá (mã cũ đổi sang mã đang dùng)', () => {
    const l = dienDong(mh('A'), { rows: [gia('A', { taxCode: 'V10' })], units }, ctx, 'k1');
    expect(l).toMatchObject({ unit: 'Thùng', price: 1_080_000, taxCode: '10', lineType: 'buy', qty: 1 });
  });
  it('đổi ĐVT của dòng ⇒ giá quy theo tỉ lệ ĐVT', () => {
    expect(dienDong(mh('A'), { rows: [gia('A')], units }, ctx, 'k1', 'lon')).toMatchObject({ unit: 'Lon', price: 45_000 });
  });
  it('phiếu giá chưa thuế ⇒ quy đổi đơn giá gồm thuế về chưa thuế theo thuế suất', () => {
    const l = dienDong(mh('A'), { rows: [gia('A')], units }, { ...ctx, priceIncludesVat: false }, 'k1');
    expect(l.taxCode).toBe('8');
    expect(l.price).toBe(1_000_000);
  });
  it('không có giá ⇒ đơn giá 0, thuế theo mặt hàng; hàng quà ⇒ dòng tặng 0đ', () => {
    expect(dienDong(mh('B'), { rows: [], units: {} }, ctx, 'k')).toMatchObject({ unit: 'Lon', price: 0, taxCode: '8', lineType: 'buy' });
    expect(dienDong(mh('Q', { typeCode: 'QUA' }), { rows: [gia('Q', { unit: 'Lon' })], units: {} }, ctx, 'k')).toMatchObject({ price: 0, lineType: 'gift_consumer' });
  });
  it('giá của NCC khác / chi nhánh khác không dùng', () => {
    expect(dienDong(mh('A'), { rows: [gia('A', { partnerCode: 'NCC2' }), gia('A', { partnerCode: null, branchCode: '07009' })], units }, ctx, 'k').price).toBe(0);
  });
});

describe('NT-HT-007 GĐ3 — Nhập mua: quét lại, tổng', () => {
  it('quét lại cùng mã cùng ĐVT ⇒ cộng số; dòng đã ghi lô hoặc khác ĐVT ⇒ thêm dòng', () => {
    let ds = themDong([], dong('A'));
    ds = themDong(ds, dong('a', { lineKey: 'x' }));
    expect(ds).toHaveLength(1);
    expect(ds[0]!.qty).toBe(2);
    ds = themDong(ds, dong('A', { lineKey: 'y', unit: 'Thùng' }));
    expect(ds).toHaveLength(2);
    const coLo = [dong('B', { lotNo: 'L1' })];
    expect(themDong(coLo, dong('B', { lineKey: 'z' }))).toHaveLength(2);
    expect(dongCoSan(coLo, 'b')).toBeUndefined();
    expect(dongCoSan(ds, ' a ')?.lineKey).toBe('A');
  });
  it('tổng theo loại giá: gồm thuế tách ngược, chưa thuế cộng thêm', () => {
    const ds = [dong('A', { qty: 2, price: 108_000 }), dong('B', { qty: 1, price: 50_000, taxCode: 'KCT' })];
    expect(tongNhap(ds, true)).toEqual({ soDong: 2, soLuong: 3, truocThue: 250_000, thue: 16_000, tong: 266_000 });
    expect(tongNhap(ds, false)).toEqual({ soDong: 2, soLuong: 3, truocThue: 266_000, thue: 17_280, tong: 283_280 });
  });
});

describe('NT-HT-007 GĐ3 — Nhập mua: kiểm phiếu và thân phiếu', () => {
  it('chặn: chưa NCC, chưa dòng, số lượng ≤ 0, dòng mua chưa thuế, hạn dùng sai dạng, hoá đơn thiếu số / ngày; đơn giá 0 chỉ cảnh báo', () => {
    expect(kiemNhap(dau({ partnerCode: '' }), []).loi).toEqual(['chua_ncc', 'chua_dong']);
    expect(kiemNhap(dau(), [dong('A', { qty: 0 }), dong('B', { expDate: '24/12/2026', taxCode: '' }), dong('Q', { taxCode: '', lineType: 'gift_consumer' })]).loi).toEqual(['so_luong', 'chua_thue', 'han_dung']);
    expect(kiemNhap(dau({ invoice: { no: ' ', date: '2026-12-24' } }), [dong('A')]).loi).toEqual(['hoa_don']);
    const k = kiemNhap(dau(), [dong('A', { price: 0 }), dong('Q', { price: 0, lineType: 'gift_consumer' })]);
    expect(k.loi).toEqual([]);
    expect(k.gia0).toEqual(['A']);
  });
  it('thân phiếu: phiếu nhập (receipt) của chi nhánh đang làm; hoá đơn có số ⇒ đi cùng hàng, không ⇒ nhận sau; lô / hạn gửi khi có', () => {
    const b = thanNhap(dau({ note: '  giao sáng  ' }), [dong('A', { lotNo: ' L1 ', expDate: '2027-06-30' }), dong('B')]);
    expect(b).toMatchObject({ kind: 'receipt', status: 'draft', branchCode: '07001', workBranchCode: '07001', partnerCode: 'NCC1', warehouseCode: '07001-KHH', priceIncludesVat: true, invoicePlan: { mode: 'later' }, note: 'giao sáng' });
    expect(b).not.toHaveProperty('id');
    expect(b.lines[0]).toEqual({ lineKey: 'A', sku: 'A', name: 'A', unit: 'Lon', qty: 1, price: 10_000, taxCode: '8', lineType: 'buy', lotNo: 'L1', expDate: '2027-06-30' });
    expect(b.lines[1]).not.toHaveProperty('lotNo');
    const c = thanNhap(dau({ warehouseCode: '', invoice: { no: ' 123 ', serial: '', date: '2026-12-23' } }), [dong('A')], '55');
    expect(c).toMatchObject({ id: '55', invoice: { no: '123', date: '2026-12-23' }, invoicePlan: { mode: 'with_goods' } });
    expect(c).not.toHaveProperty('warehouseCode');
    expect((c as { invoice?: object }).invoice).not.toHaveProperty('serial');
  });
});
