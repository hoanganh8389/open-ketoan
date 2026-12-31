// [2026-12-24 11:23 AM kiennt] NT-HT-007 — GĐ3: Nhập mua trên điện thoại — điền dòng như bản máy tính, quét lại cộng số, tổng, kiểm phiếu, thân phiếu MH11 (đóng góp)
import { describe, expect, it } from 'vitest';
import type { SupplierProduct } from '@bizcity/mua-hang-domain';
import type { StoredDoc } from '@/phan-he/mua-hang/du-lieu';
import { buocGhiSo, dangDuyet, dienDong, doiDong, dongCoSan, hangCanLo, hienNo, khoangKy, khoangThang, kiemGui, kiemNhap, noTheoHan, noTheoNgay, phieuCuaCn, suaDuocTrenDt, thangGanDay, thanHoiLo, thanNhap, themDong, thieuLo, tongNhap, tuPhieu, type DauPhieu, type DongNhap, type MatHangDm } from './nhapMua';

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
    const c = thanNhap(dau({ warehouseCode: '', invoice: { no: ' 123 ', serial: '', date: '2026-12-23' } }), [dong('A')], { id: '55', lines: [] });
    expect(c).toMatchObject({ id: '55', invoice: { no: '123', date: '2026-12-23' }, invoicePlan: { mode: 'with_goods' } });
    expect(c).not.toHaveProperty('warehouseCode');
    expect((c as { invoice?: object }).invoice).not.toHaveProperty('serial');
  });
});

// [2026-12-24 02:53 PM kiennt] NT-HT-007 — danh sách theo tháng, sửa tiếp phiếu nháp giữ nguyên ô điện thoại không hiện (đóng góp)
describe('NT-HT-007 — Nhập mua: danh sách và sửa tiếp', () => {
  const phieu = (x: object = {}) => ({
    id: '9', docNo: 'PN009', kind: 'receipt', status: 'draft', docDate: '2026-12-20', branchCode: '07001', workBranchCode: '07001', warehouseCode: '07001-KHH', partnerCode: 'NCC1', priceIncludesVat: true,
    receivedDate: '2026-12-20', dueDate: '2027-01-20', lines: [{ ...dong('A'), lineNote: 'giữ', discountPct: 5 }, dong('B')], ...x,
  }) as unknown as StoredDoc;
  it('sửa tiếp: ô không hiện trên điện thoại (hạn trả, ghi chú dòng, chiết khấu) giữ nguyên, phần đã sửa ghi đè', () => {
    const g = phieu();
    const { dau: d, lines } = tuPhieu(g);
    const than = thanNhap({ ...d, note: 'ghi chú mới' }, lines.filter((l) => l.sku === 'A').map((l) => ({ ...l, qty: 7 })), g) as unknown as Record<string, unknown>;
    expect(than).toMatchObject({ docNo: 'PN009', dueDate: '2027-01-20', note: 'ghi chú mới', lines: [{ sku: 'A', qty: 7, lineNote: 'giữ', discountPct: 5 }] });
    expect(than.lines).toHaveLength(1);
  });
  it('chỉ sửa trên điện thoại phiếu nháp / chờ duyệt thường', () => {
    expect(suaDuocTrenDt(phieu())).toBe(true);
    expect(suaDuocTrenDt(phieu({ status: 'pending_approval' }))).toBe(true);
    for (const x of [{ status: 'approved' }, { adjust: { mode: 'x' } }, { orderDiscount: { pct: 3 } }, { buyMode: 'service' }, { kind: 'return' }]) expect(suaDuocTrenDt(phieu(x))).toBe(false);
  });
  it('tháng gần đây qua năm, khoảng ngày của tháng, phiếu đúng chi nhánh mới trước', () => {
    expect(thangGanDay('2027-01-15', 3)).toEqual(['2027-01', '2026-12', '2026-11']);
    expect(khoangThang('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    const ds = [phieu({ id: '1', docDate: '2026-12-01' }), phieu({ id: '2' }), phieu({ id: '3', branchCode: '07002' }), phieu({ id: '4', daXoa: true })];
    expect(phieuCuaCn(ds, '07001').map((d) => d.id)).toEqual(['2', '1']);
  });
});

// [2026-12-24 05:13 PM kiennt] NT-HT-007 — số ngày nợ ↔ hạn thanh toán, kỳ 3 tháng (đóng góp)
describe('NT-HT-007 — Nhập mua: thanh toán, kỳ', () => {
  it('gõ số ngày nợ ⇒ ra hạn; chọn hạn ⇒ ra số ngày; hạn trước ngày nhập ⇒ 0 ngày; rơi vào ngày nghỉ thì sang ngày làm việc kế tiếp (luật chung của máy tính)', () => {
    expect(hienNo(dau({ term: noTheoNgay('28') }))).toEqual({ ngay: '28', han: '2027-01-21' });
    expect(hienNo(dau({ term: noTheoHan(dau(), '2027-01-21') }))).toEqual({ ngay: '28', han: '2027-01-21' });
    expect(hienNo(dau({ term: noTheoNgay('30') }))).toEqual({ ngay: '30', han: '2027-01-25' }); // 23/01 là thứ Bảy
    expect(hienNo(dau({ term: noTheoHan(dau(), '2026-12-01') }))).toEqual({ ngay: '0', han: '2026-12-24' });
    expect(noTheoNgay('')).toBeNull();
    expect(noTheoHan(dau(), '')).toBeNull();
    expect(hienNo(dau())).toEqual({ ngay: '', han: '' });
  });
  it('thân phiếu: có ghi tay thì gửi điều khoản, xoá ghi tay thì bỏ điều khoản cũ, không đụng thì giữ của phiếu gốc', () => {
    const goc = { id: '1', lines: [], term: noTheoNgay('15')! };
    expect(thanNhap(dau({ term: noTheoNgay('30') }), [dong('A')])).toMatchObject({ term: { days: 30 } });
    expect(thanNhap(dau({ term: null }), [dong('A')], goc)).not.toHaveProperty('term');
    expect(thanNhap(dau(), [dong('A')], goc)).toMatchObject({ term: { days: 15 } });
  });
  it('kỳ 3 tháng gần đây qua năm; kỳ một tháng', () => {
    expect(khoangKy('3t', '2027-01-15')).toEqual({ from: '2026-11-01', to: '2027-01-31' });
    expect(khoangKy('2026-12', '2027-01-15')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
});

// [2026-12-30 04:38 PM kiennt] NT-HT-007 — sát bản vẽ đợt 2: quét liên tục, sửa nháp cũ, điều kiện gửi duyệt (đóng góp)
describe('NT-HT-007 — Nhập mua: quét liên tục không mất phần đang gõ', () => {
  it('đang gõ lô ở một dòng rồi quét tiếp: dòng cũ giữ nguyên lô, hạn, đơn giá; mã khác thêm dòng, mã đã ghi lô thành dòng mới', () => {
    let ds = themDong([], dong('A'));
    ds = doiDong(ds, 'A', { lotNo: 'L1', expDate: '2027-06-30', price: 12_345, qty: 5 });
    ds = themDong(ds, dong('B'));
    ds = themDong(ds, dong('A', { lineKey: 'A2' }));
    ds = themDong(ds, dong('A', { lineKey: 'A3' }));
    expect(ds.map((l) => [l.lineKey, l.qty, l.lotNo, l.expDate, l.price])).toEqual([['A', 5, 'L1', '2027-06-30', 12_345], ['B', 1, undefined, undefined, 10_000], ['A2', 2, undefined, undefined, 10_000]]);
  });
  it('sửa nháp cũ, quét thêm mã: dòng cũ giữ ghi chú, chiết khấu; phiếu giữ đơn đặt, hợp đồng, hoá đơn, điều khoản', () => {
    const g = { id: '9', revision: 2, kind: 'receipt', status: 'draft', docNo: 'PN009', docDate: '2026-12-24', branchCode: '07001', warehouseCode: '07001-KHH', partnerCode: 'NCC1', priceIncludesVat: true,
      refIds: ['77'], contractCode: 'HD1', invoice: { no: '12', serial: '1C26TAA', date: '2026-12-24', total: 5 }, invoicePlan: { mode: 'with_goods' }, term: noTheoNgay('15'),
      lines: [{ lineKey: 'cu', sku: 'A', name: 'A', unit: 'Lon', qty: 1, price: 10_000, taxCode: '8', lineType: 'buy', lotNo: 'L1', expDate: '2027-06-30', lineNote: 'giữ', discountPct: 5 }] } as unknown as StoredDoc;
    const { dau: d, lines } = tuPhieu(g);
    const than = thanNhap(d, themDong(lines, dong('A', { lineKey: 'moi' })), g) as unknown as { lines: unknown[] };
    expect(than).toMatchObject({ refIds: ['77'], contractCode: 'HD1', invoice: { no: '12', serial: '1C26TAA', total: 5 }, term: { days: 15 } });
    expect(than.lines).toEqual([expect.objectContaining({ lineKey: 'cu', lotNo: 'L1', expDate: '2027-06-30', lineNote: 'giữ', discountPct: 5 }), expect.objectContaining({ lineKey: 'moi', qty: 1 })]);
  });
});

describe('NT-HT-007 — Nhập mua: điều kiện Gửi duyệt', () => {
  const o = { nhanSau: false, nhieuHd: false, canLo: new Set<string>() };
  const hd = { no: '0001234', serial: '1C26TAA', date: '2026-12-24' };
  it('không tích Nhận sau ⇒ đủ ký hiệu, số, ngày; tích Nhận sau hoặc phiếu nhiều hoá đơn ⇒ không đòi', () => {
    for (const invoice of [undefined, { ...hd, serial: ' ' }, { ...hd, no: '' }, { ...hd, date: '' }]) expect(kiemGui(dau({ invoice }), [dong('A')], o)).toEqual(['hd_bat_buoc']);
    expect(kiemGui(dau({ invoice: hd }), [dong('A')], o)).toEqual([]);
    expect(kiemGui(dau(), [dong('A')], { ...o, nhanSau: true })).toEqual([]);
    expect(kiemGui(dau({ invoice: { ...hd, serial: '' } }), [dong('A')], { ...o, nhieuHd: true })).toEqual([]);
  });
  it('lô, hạn dùng chỉ đòi ở mặt hàng máy chủ báo theo dõi lô; Ghi nháp không bị chặn', () => {
    const lines = [dong('a', { lineKey: '1' }), dong('B', { lineKey: '2' }), dong('A', { lineKey: '3', lotNo: 'L1', expDate: '2027-06-30' })];
    const than = thanHoiLo(dau(), lines);
    expect(than.lines.map((l) => [l.lineKey, l.lotNo, l.expDate])).toEqual([['1', undefined, undefined], ['2', undefined, undefined]]);
    const canLo = hangCanLo(than, [{ code: 'lot_missing', lineKey: '1' }, { code: 'price_last', lineKey: '2' }]);
    expect(lines.map((l) => thieuLo(l, canLo))).toEqual([true, false, false]);
    expect(thieuLo({ ...lines[2]!, expDate: undefined }, canLo)).toBe(true);
    expect(kiemGui(dau(), lines, { ...o, nhanSau: true, canLo })).toEqual(['thieu_lo']);
    expect(kiemNhap(dau(), lines).loi).toEqual([]);
  });
});

// [2026-12-31 08:30 AM kiennt] NT-HT-007 — phiếu nhập qua khâu Nhận hàng, Kiểm hoá đơn rồi mới ghi sổ (đóng góp)
describe('NT-HT-007 — Nhập mua: khâu duyệt trước ghi sổ', () => {
  const co = (...q: string[]) => (x: string) => q.includes(x);
  it('không bật khâu nào ⇒ ghi sổ ngay ở phiếu chờ duyệt', () => {
    expect(buocGhiSo(null, co())).toBe('ghi');
    expect(buocGhiSo(undefined, co())).toBe('ghi');
  });
  it('còn khâu trước ⇒ chưa ghi sổ, kể cả người có mọi quyền', () => {
    expect(buocGhiSo({ hanhDong: 'confirm', ten: 'Nhận hàng', quyen: 'a' }, () => true)).toBe('cho_khau');
    expect(buocGhiSo({ hanhDong: 'invoice-check', ten: 'Kiểm hoá đơn', quyen: 'a' }, () => true)).toBe('cho_khau');
    expect(buocGhiSo({ hanhDong: 'khau', ten: 'Khâu thêm', quyen: 'a' }, () => true)).toBe('cho_khau');
  });
  it('tới khâu cuối ⇒ cần đúng quyền của khâu', () => {
    const cuoi = { hanhDong: 'approve', ten: 'Duyệt cuối, ghi sổ', quyen: 'mua-hang:receipt-post' };
    expect(buocGhiSo(cuoi, co('mua-hang:receipt-post'))).toBe('ghi');
    expect(buocGhiSo(cuoi, co('mua-hang:document-approve'))).toBe('thieu_quyen');
  });
  it('phiếu ở khâu giữa vẫn tính là chờ duyệt', () => {
    expect(['draft', 'pending_approval', 'received', 'invoice_checked', 'approved', 'cancelled'].filter(dangDuyet)).toEqual(['pending_approval', 'received', 'invoice_checked']);
  });
});
