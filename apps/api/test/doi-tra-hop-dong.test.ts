// [2026-12-12 09:30 AM Nguyễn Văn Thủy] DOITRA — kiểm thử kiểm soát đổi trả theo hợp đồng (yêu cầu 12) (đóng góp)
/**
 * Tình huống người kiểm thử: tỷ lệ còn trong mức / vượt mức (kèm số tiền vượt), từng nhãn hàng vượt dù cả hợp đồng chưa vượt,
 * chỉ tính phiếu đã duyệt cùng hợp đồng, phiếu đổi hàng, giá gồm VAT, CK dòng, quá hạn đổi trả, date hàng trả (tối thiểu / cận date /
 * thiếu HSD), không theo hợp đồng, chưa nhập hàng.
 */
import { describe, expect, it } from 'vitest';
import { kiemDoiTra, type PLine } from '@bizcity/mua-hang-domain';

type P = Parameters<typeof kiemDoiTra>[0];
const dong = (o: Partial<PLine>): PLine => ({ lineKey: Math.random().toString(36).slice(2), sku: 'A1', name: 'A1', unit: 'Hộp', qty: 1, price: 0, taxCode: '8', lineType: 'buy', brandCode: 'NA', ...o });
const phieu = (kind: P['kind'], lines: PLine[], o: Partial<P> = {}): P => ({ id: Math.random().toString(36).slice(2), kind, status: 'approved', docDate: '2026-12-01', contractCode: 'HD1', priceIncludesVat: false, lines, ...o });
const nhap = (gia: number, brandCode = 'NA', o: Partial<P> = {}) => phieu('receipt', [dong({ qty: 1, price: gia, brandCode })], o);
const tra = (gia: number, brandCode = 'NA', o: Partial<P> = {}) => phieu('return', [dong({ qty: 1, price: gia, brandCode })], o);
const moi = (gia: number, brandCode = 'NA', o: Partial<P> = {}) => tra(gia, brandCode, { status: 'draft', docDate: '2026-12-10', ...o });

describe('Kiểm soát đổi trả theo hợp đồng', () => {
  it('TH1: còn trong mức — tóm tắt đã trả 15% / tối đa 20%, còn được trả 500.000, không vượt', () => {
    const kq = kiemDoiTra(moi(500_000), [nhap(10_000_000), tra(1_000_000)], { returnPct: 20 });
    expect(kq.vuot).toEqual([]);
    expect(kq.tomTat).toContain('15%');
    expect(kq.tomTat).toContain('còn được trả 500.000');
  });

  it('TH2: vượt mức — báo tỷ lệ 25% và số tiền vượt 500.000', () => {
    const kq = kiemDoiTra(moi(1_500_000), [nhap(10_000_000), tra(1_000_000)], { returnPct: 20 });
    expect(kq.vuot).toHaveLength(1);
    expect(kq.vuot[0]).toContain('25%');
    expect(kq.vuot[0]).toContain('vượt 500.000');
    expect(kq.tomTat).toContain('còn được trả 0');
  });

  it('TH3: đúng bằng mức tối đa 20% — không tính là vượt', () => {
    expect(kiemDoiTra(moi(2_000_000), [nhap(10_000_000)], { returnPct: 20 }).vuot).toEqual([]);
  });

  it('TH4: hợp đồng nhiều nhãn — nhãn A trả 24% vượt dù cả hợp đồng mới 12%', () => {
    const kq = kiemDoiTra(moi(1_200_000, 'A'), [nhap(5_000_000, 'A'), nhap(5_000_000, 'B')], { returnPct: 20 }, { tenNhan: (c) => `Nhãn-${c}` });
    expect(kq.vuot).toHaveLength(1);
    expect(kq.vuot[0]).toContain('Nhãn-A');
    expect(kq.vuot[0]).toContain('24%');
    expect(kq.tomTat).toContain('cả hợp đồng 12%');
  });

  it('TH5: trả nhãn chưa từng nhập theo hợp đồng → báo vượt', () => {
    const kq = kiemDoiTra(moi(100_000, 'C'), [nhap(5_000_000, 'A'), nhap(5_000_000, 'B')], { returnPct: 20 });
    expect(kq.vuot[0]).toContain('chưa nhập hàng');
  });

  it('TH6: chỉ tính phiếu ĐÃ DUYỆT của CÙNG hợp đồng (nháp, hợp đồng khác không tính)', () => {
    const kq = kiemDoiTra(moi(1_000_000), [nhap(10_000_000), nhap(90_000_000, 'NA', { contractCode: 'HD2' }), nhap(90_000_000, 'NA', { status: 'draft' }), tra(5_000_000, 'NA', { status: 'draft' })], { returnPct: 20 });
    expect(kq.tomTat).toContain('10%');
    expect(kq.vuot).toEqual([]);
  });

  it('TH7: phiếu đổi hàng — dòng trả đi tính là trả, dòng nhận về tính là nhập', () => {
    const doi = phieu('exchange', [dong({ price: 1_000_000, dir: 'out' }), dong({ price: 1_000_000, dir: 'in' })]);
    const kq = kiemDoiTra(moi(500_000), [nhap(9_000_000), doi], { returnPct: 20 });
    expect(kq.tomTat).toContain('15%'); // (1.000.000 + 500.000) / (9.000.000 + 1.000.000)
  });

  it('TH8: giá gồm VAT và CK dòng quy về chưa thuế sau CK ở cả hai phía', () => {
    const kq = kiemDoiTra(moi(1_080_000, 'NA', { priceIncludesVat: true }), [phieu('receipt', [dong({ qty: 10, price: 1_000_000, discountPct: 0 })]), phieu('receipt', [dong({ qty: 1, price: 2_000_000, discountAmt: 1_000_000 })])], { returnPct: 20 });
    expect(kq.tomTat).toContain('9,1%'); // 1.000.000 / 11.000.000
  });

  it('TH9: trả quá số ngày đổi trả kể từ phiếu nhập gốc', () => {
    const goc = nhap(10_000_000, 'NA', { docDate: '2026-11-01' });
    const kq = kiemDoiTra(moi(100_000, 'NA', { refIds: [goc.id!] }), [goc], { returnDays: 30 });
    expect(kq.vuot[0]).toContain('sau 39 ngày');
  });

  it('TH10: date hàng trả — còn ít hơn mức tối thiểu, còn nhiều hơn mức cận date, trong khoảng thì đạt', () => {
    const d = (expDate: string) => phieu('return', [dong({ price: 100_000, expDate, lotNo: 'L1' })], { status: 'draft', docDate: '2026-12-10' });
    expect(kiemDoiTra(d('2027-02-08'), [nhap(10_000_000)], { returnDateMin: 90 }).vuot[0]).toContain('còn 60 ngày');
    expect(kiemDoiTra(d('2027-02-08'), [nhap(10_000_000)], { returnDateMax: 30 }).vuot[0]).toContain('không quá 30 ngày');
    expect(kiemDoiTra(d('2026-12-30'), [nhap(10_000_000)], { returnDateMax: 30 }).vuot).toEqual([]);
  });

  it('TH11: date hàng trả — dòng chưa ghi hạn dùng thì nhắc ghi', () => {
    const kq = kiemDoiTra(moi(100_000), [nhap(10_000_000)], { returnDateMin: 30 });
    expect(kq.vuot[0]).toContain('chưa ghi hạn dùng');
  });

  it('TH12: phiếu không theo hợp đồng / hợp đồng không khai điều kiện → không kiểm, không tóm tắt', () => {
    expect(kiemDoiTra(moi(5_000_000, 'NA', { contractCode: undefined }), [nhap(1_000_000)], { returnPct: 20 })).toEqual({ tomTat: '', vuot: [] });
    expect(kiemDoiTra(moi(5_000_000), [nhap(1_000_000)], {})).toEqual({ tomTat: '', vuot: [] });
  });

  it('TH13: hợp đồng chưa có hàng nhập đã duyệt → chỉ nhắc, không chặn', () => {
    const kq = kiemDoiTra(moi(100_000), [], { returnPct: 20 });
    expect(kq.vuot).toEqual([]);
    expect(kq.tomTat).toContain('chưa có hàng nhập');
  });

  it('TH14: phiếu đang sửa (đã có trong danh sách) không bị tính hai lần', () => {
    const p = moi(1_000_000, 'NA', { status: 'approved' });
    const kq = kiemDoiTra(p, [nhap(10_000_000), p], { returnPct: 20 });
    expect(kq.tomTat).toContain('10%');
  });

  // [2026-12-12 02:00 AM Nguyễn Văn Thủy] DOITRA — % riêng từng nhãn, giới hạn số lượng từng mã (đóng góp)
  it('TH20: % riêng nhãn — A khai 30% (trả 24% không vượt), B theo mức chung 20% (trả 25% vượt)', () => {
    const kq = kiemDoiTra(phieu('return', [dong({ price: 1_200_000, brandCode: 'A' }), dong({ price: 1_250_000, brandCode: 'B' })], { status: 'draft', docDate: '2026-12-10' }),
      [nhap(5_000_000, 'A'), nhap(5_000_000, 'B')], { returnPct: 20, returnBrandPct: { A: 30 } });
    expect(kq.vuot).toHaveLength(1);
    expect(kq.vuot[0]).toContain('B');
    expect(kq.vuot[0]).toContain('25%');
  });

  it('TH21: % riêng nhãn khi không có mức chung — nhãn không khai thì không giới hạn', () => {
    const kq = kiemDoiTra(phieu('return', [dong({ price: 1_000_000, brandCode: 'A' }), dong({ price: 4_000_000, brandCode: 'B' })], { status: 'draft', docDate: '2026-12-10' }),
      [nhap(5_000_000, 'A'), nhap(5_000_000, 'B')], { returnBrandPct: { A: 10 } });
    expect(kq.vuot).toHaveLength(1);
    expect(kq.vuot[0]).toContain('A');
    expect(kq.tomTat).toContain('không giới hạn');
  });

  it('TH22: số lượng trả tối đa 10% từng mã — quy Thùng → Lon (1 thùng = 24 lon)', () => {
    const tiLe = (_s: string, u: string) => (u === 'Thùng' ? 24 : 1);
    const vao = phieu('receipt', [dong({ sku: 'S1', unit: 'Thùng', qty: 10, price: 240_000 })]);
    const ok = kiemDoiTra(phieu('return', [dong({ sku: 'S1', unit: 'Lon', qty: 24, price: 10_000 })], { status: 'draft', docDate: '2026-12-10' }), [vao], { returnQtyPct: 10 }, { tiLe, dvtGoc: () => 'Lon' });
    expect(ok.vuot).toEqual([]);
    const qua = kiemDoiTra(phieu('return', [dong({ sku: 'S1', unit: 'Thùng', qty: 1, price: 240_000 }), dong({ sku: 'S1', unit: 'Lon', qty: 1, price: 10_000 })], { status: 'draft', docDate: '2026-12-10' }), [vao], { returnQtyPct: 10 }, { tiLe, dvtGoc: () => 'Lon' });
    expect(qua.vuot).toHaveLength(1);
    expect(qua.vuot[0]).toContain('S1');
    expect(qua.vuot[0]).toContain('24 Lon');
  });

  it('TH23: số lượng — mã chưa nhập theo hợp đồng thì báo', () => {
    const kq = kiemDoiTra(phieu('return', [dong({ sku: 'S9', qty: 1, price: 10_000 })], { status: 'draft', docDate: '2026-12-10' }), [nhap(1_000_000)], { returnQtyPct: 10 });
    expect(kq.vuot.join(' ')).toContain('S9');
  });
});
