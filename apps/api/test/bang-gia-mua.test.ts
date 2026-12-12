// [2026-12-11 09:30 PM Nguyễn Văn Thủy] BGM — kiểm thử Bảng giá mua (MH38): mỗi tình huống so sánh giá NCC theo hợp đồng (đóng góp)
/**
 * Bảng giá mua: so sánh giá mua giữa các NCC tại một đơn vị, ngày áp dụng, SL dự kiến.
 * Các tình huống người kiểm thử: giá thấp nhất, giá gồm thuế quy về chưa thuế, CK bậc SL + khoảng SL, hợp đồng hết / chưa hiệu lực / chưa duyệt,
 * giá riêng đơn vị (không dùng thay cho nhau, đơn vị con dùng giá cấp trên), dòng giá hết hiệu lực, hai hợp đồng cùng thoả mãn, chưa có giá,
 * quy đổi ĐVT, gom đơn theo NCC + hợp đồng.
 */
import { describe, expect, it } from 'vitest';
import { computeDoc, giaNoiBo, gomDonDat, oSoSanh, soSanhMotNcc, type BoiCanhSoSanh, type HopDongSoSanh, type Policy, type SupplierProduct } from '@bizcity/mua-hang-domain';

const gia = (o: Partial<SupplierProduct>): SupplierProduct => ({ sku: 'SUA1', unit: 'Hộp', price: 100_000, priceIncludesVat: false, warnPct: 0, isActive: true, validFrom: '2026-01-01', taxCode: 'V08', ...o });
const hd = (o: Partial<HopDongSoSanh>): HopDongSoSanh => ({ code: 'HD1', partnerCode: 'N1', status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', branchCodes: [], ...o });
const ctx = (o: Partial<BoiCanhSoSanh>): BoiCanhSoSanh => ({
  rows: [], contracts: [], policies: [], units: { SUA1: [{ unit: 'Hộp', ratio: 1, isDefault: true }, { unit: 'Thùng', ratio: 24 }] },
  branch: 'CN1', branchUp: ['CN1', 'CTY'], date: '2026-12-11', tenDv: (c) => ({ CN1: 'CN Hà Nội', CN2: 'CN Phú Thọ' } as Record<string, string>)[c] ?? c, ...o,
});
const o1 = (c: BoiCanhSoSanh, ncc: string, qty = 1, unit = 'Hộp') => oSoSanh(soSanhMotNcc(c, 'SUA1', ncc, qty, unit));

describe('Bảng giá mua — so sánh giá NCC theo hợp đồng', () => {
  it('TH1: ba NCC giá khác nhau → mỗi ô ra đúng giá, nhận ra giá thấp nhất', () => {
    const c = ctx({
      rows: [gia({ partnerCode: 'N1', contractCode: 'HD1', price: 100_000 }), gia({ partnerCode: 'N2', contractCode: 'HD2', price: 95_000 }), gia({ partnerCode: 'N3', contractCode: 'HD3', price: 98_500 })],
      contracts: [hd({ code: 'HD1' }), hd({ code: 'HD2', partnerCode: 'N2' }), hd({ code: 'HD3', partnerCode: 'N3' })],
    });
    const net = ['N1', 'N2', 'N3'].map((n) => o1(c, n).net);
    expect(net).toEqual([100_000, 95_000, 98_500]);
    expect(Math.min(...(net as number[]))).toBe(95_000);
    expect(o1(c, 'N2').contractCode).toBe('HD2');
  });

  it('TH2: giá khai gồm thuế 108.000 (8%) → so sánh theo giá chưa thuế 100.000', () => {
    const c = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1', price: 108_000, priceIncludesVat: true })], contracts: [hd({})] });
    expect(o1(c, 'N1')).toMatchObject({ code: 'ok', base: 100_000, net: 100_000 });
  });

  it('TH3: CK bậc số lượng của hợp đồng — SL 10 không CK, SL 60 CK 3% (khoảng 50 – 99), SL 250 CK 7% (≥ 200)', () => {
    const tier: Policy = { id: 'p1', code: 'CK-BAC', kind: 'qty_tier', name: 'Bậc SL', isActive: true, validFrom: '2026-01-01', scope: { partnerCode: 'N1', sku: 'SUA1', contractCode: 'HD1' },
      rule: { tiers: [{ from: 0, pct: 0 }, { from: 50, pct: 3 }, { from: 100, pct: 5 }, { from: 200, pct: 7 }] } };
    const c = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1' })], contracts: [hd({})], policies: [tier] });
    expect(o1(c, 'N1', 10)).toMatchObject({ ckPct: 0, net: 100_000 });
    expect(o1(c, 'N1', 60)).toMatchObject({ ckPct: 3, net: 97_000, khoangSL: '50 – 99' });
    expect(o1(c, 'N1', 250)).toMatchObject({ ckPct: 7, net: 93_000, khoangSL: '≥ 200' });
  });

  it('TH3b: hợp đồng tách bạch — CK khai chung cho NCC (không gắn hợp đồng) không áp vào giá theo hợp đồng', () => {
    const chung: Policy = { id: 'p2', code: 'CK-NCC', kind: 'qty_tier', name: 'Bậc SL chung', isActive: true, validFrom: '2026-01-01', scope: { partnerCode: 'N1', sku: 'SUA1' },
      rule: { tiers: [{ from: 0, pct: 10 }] } };
    const c = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1' })], contracts: [hd({})], policies: [chung] });
    expect(o1(c, 'N1', 60)).toMatchObject({ ckPct: 0, net: 100_000, khoangSL: '' });
  });

  it('TH4: hợp đồng hết hiệu lực trước ngày áp dụng → loại, ghi rõ ngày hết hạn', () => {
    const c = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1' })], contracts: [hd({ endDate: '2026-11-30' })] });
    const k = o1(c, 'N1');
    expect(k.code).toBe('het_hieu_luc');
    expect(k.fix).toContain('30/11/2026');
  });

  it('TH5: hợp đồng chưa duyệt (nháp / chờ duyệt) → giá chưa dùng để đặt hàng', () => {
    for (const status of ['draft', 'pending', 'cancelled']) {
      const c = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1' })], contracts: [hd({ status })] });
      expect(o1(c, 'N1').code).toBe('chua_duyet');
    }
  });

  it('TH6: hợp đồng chưa tới ngày hiệu lực → loại, nhắc chọn ngày từ ngày bắt đầu', () => {
    const c = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1' })], contracts: [hd({ startDate: '2027-01-01', endDate: '2027-12-31' })] });
    expect(o1(c, 'N1')).toMatchObject({ code: 'chua_hieu_luc' });
  });

  it('TH7: giá riêng của chi nhánh khác không dùng cho CN đang xem; giá Công ty áp mọi đơn vị; giá riêng CN ưu tiên hơn giá Công ty', () => {
    const rieng = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1', branchCode: 'CN2' })], contracts: [hd({})] });
    const k = o1(rieng, 'N1');
    expect(k.code).toBe('khong_ap_dung_dv');
    expect(k.msg).toContain('CN Hà Nội');
    const chung = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1', price: 100_000 })], contracts: [hd({})] });
    expect(o1(chung, 'N1').net).toBe(100_000);
    const uuTien = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1', price: 100_000 }), gia({ partnerCode: 'N1', contractCode: 'HD1', price: 96_000, branchCode: 'CN1' })], contracts: [hd({})] });
    expect(o1(uuTien, 'N1').net).toBe(96_000);
  });

  it('TH8: hợp đồng chỉ áp cho chi nhánh khác → không áp dụng tại CN đang xem', () => {
    const c = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1' })], contracts: [hd({ branchCodes: ['CN2'] })] });
    expect(o1(c, 'N1').code).toBe('khong_ap_dung_dv');
  });

  it('TH9: dòng giá hết hiệu lực tại ngày áp dụng → "Giá không hiệu lực tại ngày", liệt kê khoảng đã khai', () => {
    const c = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1', validFrom: '2026-01-01', validTo: '2026-06-30' })], contracts: [hd({})] });
    const k = o1(c, 'N1');
    expect(k.code).toBe('gia_khong_hieu_luc');
    expect(k.fix).toContain('30/06/2026');
  });

  it('TH10: một NCC có hai hợp đồng cùng cho giá hợp lệ → không tự chọn, đánh dấu "Nhiều hợp đồng cùng thoả mãn"', () => {
    const c = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1', price: 100_000 }), gia({ partnerCode: 'N1', contractCode: 'HD9', price: 99_000 })], contracts: [hd({}), hd({ code: 'HD9' })] });
    const kq = soSanhMotNcc(c, 'SUA1', 'N1', 1, 'Hộp');
    expect(kq.map((x) => x.code)).toEqual(['nhieu_hop_dong', 'nhieu_hop_dong']);
    expect(oSoSanh(kq).code).toBe('nhieu_hop_dong');
    // Lọc theo một hợp đồng (Bộ lọc nâng cao) → còn một giá, chọn được
    const loc = { ...c, rows: c.rows.filter((r) => r.contractCode === 'HD9') };
    expect(o1(loc, 'N1')).toMatchObject({ code: 'ok', net: 99_000, contractCode: 'HD9' });
  });

  it('TH11: NCC chưa có giá theo hợp đồng / giá không theo hợp đồng → "Chưa có giá"', () => {
    const c = ctx({ rows: [gia({ partnerCode: 'N1' })], contracts: [hd({})] });
    expect(o1(c, 'N1').code).toBe('chua_co_gia');
    expect(o1(c, 'N2').code).toBe('chua_co_gia');
  });

  it('TH12: giá khai theo Thùng (24 Hộp) → hỏi theo Hộp ra giá Hộp; ĐVT chưa khai quy đổi → báo khác ĐVT', () => {
    const c = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1', unit: 'Thùng', price: 2_400_000 })], contracts: [hd({})] });
    expect(o1(c, 'N1', 1, 'Hộp')).toMatchObject({ code: 'ok', net: 100_000 });
    expect(o1(c, 'N1', 1, 'Thùng')).toMatchObject({ code: 'ok', net: 2_400_000 });
    const khong = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1', unit: 'Lốc', price: 400_000 })], contracts: [hd({})] });
    expect(o1(khong, 'N1', 1, 'Hộp').code).not.toBe('ok');
  });

  it('TH14: dòng giá thuộc hợp đồng người xem không có quyền (không có trong danh sách hợp đồng) → ẩn, không so sánh', () => {
    const c = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD-AN', price: 50_000 })], contracts: [] });
    const k = o1(c, 'N1');
    expect(k.code).toBe('khong_du_quyen');
    expect(k.net).toBeUndefined();
  });

  it('TH15: không áp dụng tại đơn vị → gợi ý các đơn vị có giá; giá gồm thuế được đánh dấu đã quy đổi', () => {
    const c = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1', branchCode: 'CN2' })], contracts: [hd({})] });
    expect(o1(c, 'N1').dvCo).toEqual(['CN2']);
    const v = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1', price: 108_000, priceIncludesVat: true })], contracts: [hd({})] });
    expect(o1(v, 'N1').gomThue).toBe(true);
  });

  it('TH13: gom đơn đặt — mỗi (NCC, hợp đồng) một đơn, cùng NCC khác hợp đồng tách đơn', () => {
    const g = gomDonDat([
      { sku: 'A', partnerCode: 'N1', contractCode: 'HD1' }, { sku: 'B', partnerCode: 'N1', contractCode: 'HD1' },
      { sku: 'C', partnerCode: 'N1', contractCode: 'HD9' }, { sku: 'D', partnerCode: 'N2', contractCode: 'HD2' },
    ]);
    expect(g.map((x) => `${x.partnerCode}|${x.contractCode}:${x.dong.map((d) => d.sku).join('')}`)).toEqual(['N1|HD1:AB', 'N1|HD9:C', 'N2|HD2:D']);
  });

  // ---- Giá mua nội bộ so với NCC (yêu cầu 20)
  const nb = (o: Partial<Parameters<typeof giaNoiBo>[3]> = {}) => ({ partners: ['NB1', 'NB2'], rows: [], last: [], ...o });
  const lan = (o: Partial<{ sku: string; partnerCode: string; branchCode: string; unit: string; price: number; docNo: string; docDate: string }>) =>
    ({ sku: 'SUA1', partnerCode: 'NB1', branchCode: 'CN1', unit: 'Hộp', price: 90_000, docNo: 'NM1', docDate: '2026-12-01', ...o });

  it('TH16: giá nội bộ — ưu tiên bảng giá của đơn vị nội bộ (lấy mức thấp nhất, quy về chưa thuế)', () => {
    const k = giaNoiBo(ctx({}), 'SUA1', 'Hộp', nb({ rows: [gia({ partnerCode: 'NB1', price: 97_200, priceIncludesVat: true }), gia({ partnerCode: 'NB2', price: 95_000 })], last: [lan({ price: 50_000 })] }));
    expect(k).toMatchObject({ gia: 90_000, nguon: 'bang_gia', partnerCode: 'NB1' });
  });

  it('TH17: chưa có bảng giá nội bộ → giá phiếu nhập nội bộ gần nhất, chi nhánh đang xem trước, quy đổi ĐVT', () => {
    const k = giaNoiBo(ctx({}), 'SUA1', 'Thùng', nb({ last: [lan({ branchCode: 'CN9', price: 80_000, docDate: '2026-12-05', docNo: 'NM9' }), lan({ price: 90_000, docNo: 'NM1' })] }));
    expect(k).toMatchObject({ gia: 2_160_000, nguon: 'phieu_nhap', docNo: 'NM1' });
  });

  it('TH18: phiếu nhập nội bộ sau ngày áp dụng không tính; không có nguồn → không có giá nội bộ', () => {
    expect(giaNoiBo(ctx({}), 'SUA1', 'Hộp', nb({ last: [lan({ docDate: '2026-12-20' })] }))).toBeNull();
    expect(giaNoiBo(ctx({}), 'SUA1', 'Hộp', nb({ partners: [] , last: [lan({})] }))).toBeNull();
  });
// [2026-12-12 10:40 PM Nguyễn Văn Thủy] BGM — ca tester 12/12: giá HĐ có số lẻ + CK theo mã → đơn tạo từ MH38 giữ đúng giá HĐ, sau CK không lệch (đóng góp)
  it('TH-CK-LE: giá HĐ 16.666,67 + CK mã 10% → giá gốc giữ số lẻ, sau CK 15.000; đơn 1.000 hộp = 15.000.000 chưa thuế', () => {
    const ck: Policy = { id: 'p9', code: 'CK-MA', kind: 'item_discount', name: 'CK theo mã', isActive: true, validFrom: '2026-01-01', scope: { partnerCode: 'N1', contractCode: 'HD1' },
      rule: { items: [{ sku: 'SUA1', pct: 10 }] } };
    const c = ctx({ rows: [gia({ partnerCode: 'N1', contractCode: 'HD1', price: 16_666.67 })], contracts: [hd({})], policies: [ck] });
    const k = o1(c, 'N1', 1000);
    expect(k).toMatchObject({ code: 'ok', base: 16_666.67, ckPct: 10 });
    expect(k.net).toBeCloseTo(15_000, 2);
    const kq = computeDoc({ id: 'x', kind: 'order', status: 'draft', docNo: '', docDate: '2026-12-11', branchCode: 'CN1', partnerCode: 'N1', contractCode: 'HD1', priceIncludesVat: false,
      lines: [{ lineKey: 'l1', sku: 'SUA1', name: '', unit: 'Hộp', qty: 1000, price: k.base!, taxCode: 'V08', lineType: 'buy' }] } as never, c.policies, { units: c.units });
    expect(kq.lines[0]).toMatchObject({ gross: 16_666_670, lineDiscount: 1_666_667, beforeTax: 15_000_003 });
  });
});
