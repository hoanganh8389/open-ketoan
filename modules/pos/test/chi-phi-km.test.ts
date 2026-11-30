// [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-068: test hàm thuần chi phí khuyến mại theo chương trình (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  LOYALTY_GIFT, LOYALTY_VOUCHER, NO_PROGRAM, costGifts, costLines, costLookup, giftProgramOf, periodsBetween, pointVoucherAmount,
  promoCostByProgram, promoCostByShop, promoCostCompare, promoCostPivot, promoCostTotals,
} from '../api/domain/promo-cost.js';
import { COSTS, POINT_VOUCHERS, USES, VOUCHERS, costed, docMap, inRange, names } from './mau-chi-phi-km.js';

const linesOf = (from: string, to: string) => costLines({
  uses: USES, gifts: costed(from, to), vouchers: inRange(VOUCHERS, from, to), pointVouchers: POINT_VOUCHERS, docs: docMap(from, to),
});

describe('NT-BH-068 — chi phí khuyến mại theo chương trình', () => {
  const nov = linesOf('2026-11-01', '2026-11-30');
  const rows = promoCostByProgram(nov, names);
  const row = (k: string) => rows.find((r) => r.key === k)!;

  it('KM-A: 1 đơn · 270.000 · giảm 30.000 · chi phí 30.000 · 11,1 %', () => {
    expect(row('KM-A')).toMatchObject({ kind: 'promo', name: 'Chiết khấu A', orders: 1, revenue: 270_000, discount: 30_000, giftQty: 0, cost: 30_000, ratio: 11.1 });
  });
  it('KM-B: 2 đơn (D2, P1) · 380.000 · 5 quà (2 − 1 + 4) · giá vốn 100.000 · 26,3 %', () => {
    expect(row('KM-B')).toMatchObject({ orders: 2, revenue: 380_000, giftQty: 5, giftCost: 100_000, cost: 100_000, ratio: 26.3, provisional: 0, uncosted: 0 });
  });
  it('voucher: mỗi đợt một dòng; voucher hãng hiện số tiền, không vào chi phí (T1)', () => {
    expect(row('V:V1')).toMatchObject({ kind: 'voucher', orders: 1, revenue: 270_000, voucherCount: 1, voucherAmount: 50_000, cost: 50_000, ratio: 18.5, brandVoucher: false });
    expect(row('V:V2')).toMatchObject({ kind: 'voucher', orders: 1, revenue: 200_000, voucherCount: 1, voucherAmount: 100_000, cost: 0, brandVoucher: true });
  });
  it('đổi điểm: quà = giá vốn quà, voucher = số đã trừ trên đơn (C4)', () => {
    expect(row(LOYALTY_GIFT)).toMatchObject({ kind: 'loyalty', orders: 1, revenue: 150_000, giftQty: 1, giftCost: 0, pointsValue: 20_000, cost: 20_000, ratio: 13.3 });
    expect(row(LOYALTY_VOUCHER)).toMatchObject({ kind: 'loyalty', orders: 1, revenue: 300_000, pointsValue: 30_000, cost: 30_000, ratio: 10 });
  });
  it('tổng kỳ 11: 5 chứng từ, doanh thu 1.100.000 (không đếm trùng đơn nhiều chương trình), chi phí 230.000, 20,9 %', () => {
    expect(promoCostTotals(nov)).toMatchObject({ orders: 5, revenue: 1_100_000, cost: 230_000, ratio: 20.9 });
    expect(rows.map((r) => r.key)).toEqual(['KM-B', 'V:V1', LOYALTY_VOUCHER, 'KM-A', LOYALTY_GIFT, 'V:V2']) // cùng chi phí: xếp theo mã;
  });
  it('kỳ 01/11–31/12: KM-B 3 đơn · 480.000 · 6 quà · 120.000 · tạm tính 1 (D3 lấy giá tháng 11)', () => {
    const r = promoCostByProgram(linesOf('2026-11-01', '2026-12-31'), names).find((x) => x.key === 'KM-B')!;
    expect(r).toMatchObject({ orders: 3, revenue: 480_000, giftQty: 6, giftCost: 120_000, provisional: 1 });
  });
  it('theo cửa hàng / chứng từ: CN01 2 đơn; D2 +2 (40.000), R1 −1 (−20.000), P1 +4 (80.000)', () => {
    expect(promoCostByShop(nov, 'KM-B')).toEqual([expect.objectContaining({ branchCode: 'CN01', orders: 2, giftQty: 5, giftCost: 100_000 })]);
    const docs = nov.filter((l) => l.rowKey === 'KM-B').map((l) => [l.refCode, l.kind, l.giftQty, l.giftCost, l.originalCode]);
    expect(docs).toEqual([['D2', 'sale', 2, 40_000, ''], ['P1', 'sale', 4, 80_000, ''], ['R1', 'return', -1, -20_000, 'D2']]);
  });
  it('theo giai đoạn: KM-B × CN01 tháng 11 = 100.000, tháng 12 = 20.000, cộng 120.000; quý 4 = 120.000', () => {
    const all = linesOf('2026-11-01', '2026-12-31');
    const p = promoCostPivot(all, { by: 'month', metric: 'cost', from: '2026-11-01', to: '2026-12-31', nameOf: names });
    expect(p.periods).toEqual(['2026-11', '2026-12']);
    expect(p.rows.find((r) => r.key === 'KM-B')).toMatchObject({ branchCode: 'CN01', values: { '2026-11': 100_000, '2026-12': 20_000 }, total: 120_000 });
    const q = promoCostPivot(all, { by: 'quarter', metric: 'cost', from: '2026-11-01', to: '2026-12-31', nameOf: names });
    expect(q.periods).toEqual(['2026-Q4']);
    expect(q.rows.find((r) => r.key === 'KM-B')).toMatchObject({ values: { '2026-Q4': 120_000 }, total: 120_000 });
    expect(promoCostPivot(all, { by: 'month', metric: 'orders', from: '2026-11-01', to: '2026-12-31', nameOf: names }).rows.find((r) => r.key === 'KM-B')!.values).toEqual({ '2026-11': 2, '2026-12': 1 });
  });
  it('so hai giai đoạn 11/2026 ↔ 12/2026: KM-B đơn 2 → 1, chi phí 100.000 → 20.000, chênh −80.000 (−80 %)', () => {
    const c = promoCostCompare(nov, linesOf('2026-12-01', '2026-12-31'), names).find((r) => r.key === 'KM-B')!;
    expect(c).toMatchObject({ orders1: 2, orders2: 1, cost1: 100_000, cost2: 20_000, costDiff: -80_000, costPct: -80, ordersDiff: -1, revenue1: 380_000, revenue2: 100_000 });
  });
  it('các kỳ: tháng qua năm, quý', () => {
    expect(periodsBetween('2026-11-15', '2027-02-03', 'month')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(periodsBetween('2026-08-01', '2027-01-31', 'quarter')).toEqual(['2026-Q3', '2026-Q4', '2027-Q1']);
  });
});

describe('NT-BH-068 — giá vốn tháng / tạm tính, dòng lệch chuẩn', () => {
  const look = costLookup([
    ...COSTS,
    { branchCode: 'CN01', year: 2026, month: 9, sku: 'QUA1', itemId: 'I-QUA1', whType: '', unitCost: 18_000 },
    { branchCode: 'CN01', year: 2026, month: 11, sku: 'QUA1', itemId: 'I-QUA1', whType: 'KKM', unitCost: 99_999 },
    { branchCode: 'CN02', year: 2027, month: 1, sku: 'QUA2', itemId: null, whType: '', unitCost: 7_000 },
  ]);
  it('tháng đã tính: đúng tháng, loại kho chung trước', () => {
    expect(look('CN01', 'QUA1', 'I-QUA1', '2026-11-20')).toEqual({ unitCost: 20_000, month: '2026-11', provisional: false });
  });
  it('tháng chưa tính: tháng gần nhất trước (T5); không có tháng trước → tháng gần nhất sau', () => {
    expect(look('CN01', 'QUA1', 'I-QUA1', '2026-10-05')).toEqual({ unitCost: 18_000, month: '2026-09', provisional: true });
    expect(look('CN01', 'QUA1', null, '2026-12-01')).toEqual({ unitCost: 20_000, month: '2026-11', provisional: true });
    expect(look('CN02', 'QUA2', null, '2026-12-01')).toEqual({ unitCost: 7_000, month: '2027-01', provisional: true });
  });
  it('mã / cửa hàng chưa có giá tháng nào → chưa có giá vốn (0, đếm uncosted)', () => {
    expect(look('CN02', 'QUA1', 'I-QUA1', '2026-11-20')).toEqual({ unitCost: null, month: null, provisional: false });
    const [g] = costGifts([{ source: 'pos', kind: 'sale', refId: 'X', refCode: 'X', originalCode: '', date: '2026-11-01', branchCode: 'CN09', customerCode: '', customerName: '', phone: '',
      programKey: 'KM-Z', sku: 'QUA9', itemId: null, name: 'Q9', unit: 'Hộp', qty: 2, baseQty: 2 }], look);
    expect(g).toMatchObject({ cost: 0, unitCost: null });
    const l = costLines({ uses: [], gifts: [g!], vouchers: [], pointVouchers: [], docs: new Map([['pos:X', { source: 'pos', refId: 'X', refCode: 'X', date: '2026-11-01', branchCode: 'CN09', total: 1000 }]]) });
    expect(promoCostByProgram(l, (k) => k)[0]).toMatchObject({ key: 'KM-Z', orders: 1, giftQty: 2, giftCost: 0, uncosted: 1 });
  });
  it('chương trình của dòng quà: mã trên dòng; lp: → đổi điểm; không có → Quà không gắn chương trình (T8)', () => {
    expect(giftProgramOf({ policyKey: 'KM-B' })).toBe('KM-B');
    expect(giftProgramOf({ giftKey: 'lp:3', policyKey: null })).toBe(LOYALTY_GIFT);
    expect(giftProgramOf({ policyKey: '' })).toBe(NO_PROGRAM);
  });
  it('voucher đổi điểm = tổng voucherDiscount − voucher TGS; không dùng voucher đổi điểm → 0', () => {
    expect(pointVoucherAmount({ usedVouchers: ['LP1'], lines: [{ voucherDiscount: 20_000 }, { voucherDiscount: 30_000 }], voucherUses: [{ kind: 'discount', amount: 20_000 }, { kind: 'payment', amount: 9_000 }] })).toBe(30_000);
    expect(pointVoucherAmount({ lines: [{ voucherDiscount: 20_000 }] })).toBe(0);
  });
  it('đơn trả cả đơn (lượt đã trả — không có trong uses): không tính đơn / tiền giảm; quà trả về vẫn trừ ở ngày trả (T9)', () => {
    const l = costLines({ uses: [], gifts: costed('2026-11-10', '2026-11-10'), vouchers: [], pointVouchers: [], docs: docMap('2026-11-10', '2026-11-10') });
    expect(promoCostByProgram(l, names)[0]).toMatchObject({ key: 'KM-B', orders: 0, revenue: 0, discount: 0, giftQty: -1, giftCost: -20_000, cost: -20_000, ratio: null });
  });
});

describe('NT-BH-068 — đơn đã trả lượt (trả cả đơn) có quà', () => {
  it('quà của đơn đã trả lượt không làm đơn được đếm lại (T9); quà +2 rồi trả −2 → 0', () => {
    const gifts = costed('2026-11-06', '2026-11-10').filter((g) => g.refId === 'D2' || g.refId === 'R1').map((g) => (g.kind === 'return' ? { ...g, qty: -2, baseQty: -2, cost: -40_000 } : g));
    const l = costLines({ uses: [], gifts, vouchers: [], pointVouchers: [], docs: docMap('2026-11-06', '2026-11-10'), released: new Set(['KM-B|pos:D2']) });
    expect(promoCostByProgram(l, names)[0]).toMatchObject({ key: 'KM-B', orders: 0, revenue: 0, giftQty: 0, giftCost: 0 });
  });
});
