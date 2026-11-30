// [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-069: test hàm thuần quyết toán quà theo khách / từng lần nhận (đóng góp)
import { describe, expect, it } from 'vitest';
import { LOYALTY_GIFT, filterGifts, settlementSummary } from '../api/domain/promo-cost.js';
import { costed, names } from './mau-chi-phi-km.js';

const nameOf = (k: string) => (k === LOYALTY_GIFT ? 'Đổi điểm — quà' : names(k));

describe('NT-BH-069 — quyết toán quà theo khách / từng lần nhận', () => {
  const nov = costed('2026-11-01', '2026-11-30');

  it('chi tiết kỳ 11: 4 dòng, phiếu trả là dòng âm (đơn gốc D2)', () => {
    expect(nov.map((g) => [g.refCode, g.date, g.customerCode, g.programKey, g.sku, g.qty, g.baseQty, g.retailValue, g.cost, g.kind, g.originalCode])).toEqual([
      ['D2', '2026-11-06', 'K1', 'KM-B', 'QUA1', 2, 2, 50_000, 40_000, 'sale', ''],
      ['D4', '2026-11-07', 'K2', LOYALTY_GIFT, 'QUA1', 1, 1, 25_000, 20_000, 'sale', ''],
      ['P1', '2026-11-08', 'K3', 'KM-B', 'QUA1', 1, 4, 90_000, 80_000, 'sale', ''],
      ['R1', '2026-11-10', 'K1', 'KM-B', 'QUA1', -1, -1, -25_000, -20_000, 'return', 'D2'],
    ]);
    expect(nov.every((g) => g.costMonth === '2026-11' && !g.provisional)).toBe(true);
  });
  it('tổng hợp theo khách: K1 1 lần · nhận 2 · trả 1 · thực nhận 1 · 25.000 · 20.000; K2; K3', () => {
    const r = settlementSummary(nov, 'customer', nameOf);
    const k = (c: string) => r.find((x) => x.key === c);
    expect(k('K1')).toMatchObject({ label: 'Khách Một', extra: '0909000001', times: 1, qtyIn: 2, qtyBack: 1, qtyNet: 1, retailValue: 25_000, cost: 20_000 });
    expect(k('K2')).toMatchObject({ times: 1, qtyIn: 1, qtyBack: 0, qtyNet: 1, retailValue: 25_000, cost: 20_000 });
    expect(k('K3')).toMatchObject({ times: 1, qtyIn: 4, qtyBack: 0, qtyNet: 4, retailValue: 90_000, cost: 80_000 });
  });
  it('tổng hợp theo chương trình: KM-B 2 lần · 6 · 1 · 5 · 115.000 · 100.000; Đổi điểm 1 · 1 · 0 · 1 · 25.000 · 20.000', () => {
    const r = settlementSummary(nov, 'program', nameOf);
    expect(r.find((x) => x.key === 'KM-B')).toMatchObject({ label: 'Mua 2 tặng 1', times: 2, qtyIn: 6, qtyBack: 1, qtyNet: 5, retailValue: 115_000, cost: 100_000 });
    expect(r.find((x) => x.key === LOYALTY_GIFT)).toMatchObject({ label: 'Đổi điểm — quà', times: 1, qtyIn: 1, qtyBack: 0, qtyNet: 1, retailValue: 25_000, cost: 20_000 });
  });
  it('tổng hợp theo mã quà / cửa hàng: QUA1 / CN01 3 lần · thực nhận 6 · 140.000 · 120.000', () => {
    expect(settlementSummary(nov, 'sku', nameOf)).toEqual([expect.objectContaining({ key: 'QUA1', label: 'Quà 1', times: 3, qtyNet: 6, retailValue: 140_000, cost: 120_000 })]);
    expect(settlementSummary(nov, 'shop', nameOf)).toEqual([expect.objectContaining({ key: 'CN01', times: 3, qtyNet: 6, retailValue: 140_000, cost: 120_000 })]);
  });
  it('D3 02/12 (tháng 12 chưa tính): giá vốn 20.000 tạm tính theo tháng 11', () => {
    const [d3] = costed('2026-12-01', '2026-12-31');
    expect(d3).toMatchObject({ refCode: 'D3', cost: 20_000, provisional: true, costMonth: '2026-11' });
    expect(settlementSummary([d3!], 'customer', nameOf)[0]).toMatchObject({ provisional: 1, uncosted: 0 });
  });
  it('lọc khách theo SĐT, chương trình theo tên, nguồn đổi điểm', () => {
    expect(filterGifts(nov, { customer: '0909000001' }, nameOf).map((g) => g.refCode)).toEqual(['D2', 'R1']);
    expect(filterGifts(nov, { program: 'tặng 1' }, nameOf).map((g) => g.refCode)).toEqual(['D2', 'P1', 'R1']);
    expect(filterGifts(nov, { source: 'loyalty' }, nameOf).map((g) => g.refCode)).toEqual(['D4']);
    expect(filterGifts(nov, { source: 'promo', sku: 'qua1' }, nameOf)).toHaveLength(3);
  });
  it('khách lẻ (không mã) gộp một dòng "Khách lẻ" (T5)', () => {
    const r = settlementSummary(nov.map((g) => ({ ...g, customerCode: '', customerName: '' })), 'customer', nameOf);
    expect(r).toEqual([expect.objectContaining({ key: '', label: 'Khách lẻ', times: 3, qtyNet: 6 })]);
  });
});
