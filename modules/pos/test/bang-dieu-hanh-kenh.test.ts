// [2026-11-30 03:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-075: test hàm thuần bảng điều hành theo kênh (kỳ so, % thay đổi, gộp kênh, lãi gộp tạm tính) (đóng góp)
import { describe, expect, it } from 'vitest';
import { channelDashboard, compareRange, daysOf, factCost, pctChange, type DashFact, type DashLine } from '../api/domain/channel-dashboard.js';
import { SEED_CHANNELS, type Channel } from '../api/domain/channels.js';
import { costLookup } from '../api/domain/promo-cost.js';
import { dashboard, type OrderSnap } from '../api/domain/shifts.js';

const CHANNELS: Channel[] = SEED_CHANNELS.map((c) => ({ ...c, active: true }));
// Giá vốn tháng 10/2026 của SUA = 150.000 (tháng 9 và 11 chưa tính); QUA = 20.000 tháng 10.
const COST = costLookup([
  { branchCode: 'CN01', year: 2026, month: 10, sku: 'SUA', itemId: null, whType: '', unitCost: 150_000 },
  { branchCode: 'CN01', year: 2026, month: 10, sku: 'QUA', itemId: null, whType: '', unitCost: 20_000 },
]);
const sua = (n: number): DashLine => ({ sku: 'SUA', name: 'Sữa', itemId: null, baseQty: n, amount: 216_000 * n, net: 200_000 * n, isGift: false });
const sale = (refId: string, date: string, channel: string, customerCode: string, n: number, extra: Partial<DashFact> = {}): DashFact => ({
  source: 'pos', kind: 'sale', refId, date, branchCode: 'CN01', channel, customerCode, revenue: 216_000 * n, discount: 0, returns: 0, netBeforeTax: 200_000 * n, lines: [sua(n)], ...extra,
});
const ret = (refId: string, date: string, channel: string, customerCode: string, n: number): DashFact => ({
  source: 'pos', kind: 'return', refId, date, branchCode: 'CN01', channel, customerCode, revenue: 0, discount: 0, returns: 216_000 * n, netBeforeTax: -200_000 * n, lines: [sua(-n)],
});
// Kỳ 01–20/10 (giá vốn đã tính); kỳ so cùng kỳ tháng trước 01–20/09.
const FACTS: DashFact[] = [
  sale('O1', '2026-10-05', 'GAN_SHOP', 'K1', 2),
  sale('O2', '2026-10-06', 'TMDT_SHOPEE', 'K2', 1),
  sale('O3', '2026-10-07', 'TMDT_SHOPEE', '', 1),
  ret('R1', '2026-10-08', 'GAN_SHOP', 'K1', 1),
];
const PREV: DashFact[] = [sale('P1', '2026-09-15', 'tai_quay', 'K2', 1)];
const FIRST = new Map([['K1', '2026-10-05'], ['K2', '2026-09-15']]);
const RANGE = { from: '2026-10-01', to: '2026-10-20' };
const dash = (over: Partial<Parameters<typeof channelDashboard>[0]> = {}) => channelDashboard({
  facts: FACTS, prevFacts: PREV, channels: CHANNELS, costOf: COST, firstDates: FIRST, range: RANGE, prevRange: compareRange(RANGE.from, RANGE.to, 'month'), ...over,
});

describe('NT-BH-075 — kỳ so sánh (KB2)', () => {
  it('cùng kỳ tháng trước: 01–28/11 → 01–28/10; cả tháng 11 → cả tháng 10; 31/03 → 29/02 (năm nhuận); 30/04 → 31/03 (cuối tháng)', () => {
    expect(compareRange('2026-11-01', '2026-11-28', 'month')).toEqual({ from: '2026-10-01', to: '2026-10-28' });
    expect(compareRange('2026-11-01', '2026-11-30', 'month')).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(compareRange('2028-03-31', '2028-03-31', 'month')).toEqual({ from: '2028-02-29', to: '2028-02-29' });
    expect(compareRange('2026-04-30', '2026-04-30', 'month')).toEqual({ from: '2026-03-31', to: '2026-03-31' });
    expect(compareRange('2026-01-05', '2026-01-20', 'month')).toEqual({ from: '2025-12-05', to: '2025-12-20' });
  });
  it('kỳ liền trước cùng độ dài: 01–28/11 → 04–31/10 (ví dụ đề xuất KB2)', () => {
    expect(compareRange('2026-11-01', '2026-11-28', 'prev')).toEqual({ from: '2026-10-04', to: '2026-10-31' });
    expect(compareRange('2026-11-30', '2026-11-30', 'prev')).toEqual({ from: '2026-11-29', to: '2026-11-29' });
  });
  it('cùng kỳ năm trước: 01–28/11/2026 → 01–28/11/2025; 29/02/2028 → 28/02/2027', () => {
    expect(compareRange('2026-11-01', '2026-11-28', 'year')).toEqual({ from: '2025-11-01', to: '2025-11-28' });
    expect(compareRange('2028-02-29', '2028-02-29', 'year')).toEqual({ from: '2027-02-28', to: '2027-02-28' });
  });
  it('% thay đổi 1 số lẻ; kỳ so = 0 → null; số ngày gồm hai đầu', () => {
    expect(pctChange(820, 760)).toBe(7.9);
    expect(pctChange(820, 700)).toBe(17.1);
    expect(pctChange(100, 0)).toBeNull();
    expect(pctChange(0, 200)).toBe(-100);
    expect(daysOf('2026-08-01', '2026-10-31')).toBe(92);
    expect(daysOf('2026-08-01', '2026-11-30')).toBe(122);
  });
});

describe('NT-BH-075 — bảng điều hành theo kênh', () => {
  const d = dash();
  const row = (c: string) => d.channels.find((x) => x.code === c)!;

  it('thẻ số: thuần 648.000 (kỳ so 216.000, ↑ 200 %) · 3 đơn · đơn TB 288.000 · 2 khách · 1 khách mới · % online 66,7 · lãi gộp 150.000 (25 %)', () => {
    expect(d.kpi).toMatchObject({
      orders: 3, revenue: 864_000, returns: 216_000, net: 648_000, avgOrder: 288_000, customers: 2, newCustomers: 1,
      onlineNet: 432_000, onlineShare: 66.7, netBeforeTax: 600_000, cost: 450_000, grossProfit: 150_000, margin: 25, provisional: 0, uncosted: 0,
    });
    expect(d.prevKpi).toMatchObject({ orders: 1, net: 216_000, customers: 1, newCustomers: 1 });
    expect(d.change).toMatchObject({ net: 200, orders: 200, customers: 100, newCustomers: 0, onlineShare: 66.7 });
  });
  it('Gần shop: 1 đơn · 432.000 · trả 216.000 · thuần 216.000 · giá vốn 150.000 · lãi gộp 50.000 · kỳ so 0 % (đơn cũ "tai_quay" = Gần shop)', () => {
    expect(row('GAN_SHOP')).toMatchObject({
      name: 'Gần shop', kind: 'offline', orders: 1, revenue: 432_000, returns: 216_000, net: 216_000, avgOrder: 432_000, customers: 1, newCustomers: 1,
      netBeforeTax: 200_000, cost: 150_000, grossProfit: 50_000, margin: 25, share: 33.3, prevNet: 216_000, netChange: 0,
    });
  });
  it('TMĐT-Shopee: 2 đơn · thuần 432.000 · đơn TB 216.000 · 1 khách (khách lẻ không đếm) · kỳ so 0 → "mới"; xếp trước Gần shop', () => {
    expect(row('TMDT_SHOPEE')).toMatchObject({ kind: 'online', orders: 2, net: 432_000, avgOrder: 216_000, customers: 1, newCustomers: 0, grossProfit: 100_000, share: 66.7, prevNet: 0, netChange: null });
    expect(d.channels.map((c) => c.code)).toEqual(['TMDT_SHOPEE', 'GAN_SHOP']);
  });
  it('top mặt hàng + cửa hàng của kênh; theo ngày đủ 20 ngày, tách online / offline (trước trừ trả)', () => {
    expect(row('GAN_SHOP').top).toEqual([{ sku: 'SUA', name: 'Sữa', qty: 2, revenue: 432_000 }]);
    expect(row('GAN_SHOP').shops).toEqual([{ branchCode: 'CN01', orders: 1, revenue: 432_000, returns: 216_000, net: 216_000, grossProfit: 50_000 }]);
    expect(d.byDay).toHaveLength(20);
    expect(d.byDay.filter((x) => x.online || x.offline)).toEqual([
      { date: '2026-10-05', online: 0, offline: 432_000 }, { date: '2026-10-06', online: 216_000, offline: 0 }, { date: '2026-10-07', online: 216_000, offline: 0 },
    ]);
  });
  it('lọc kind=online: chỉ Shopee · thuần 432.000 · % online 100', () => {
    const o = dash({ kind: 'online' });
    expect(o.channels.map((c) => c.code)).toEqual(['TMDT_SHOPEE']);
    expect(o.kpi).toMatchObject({ net: 432_000, orders: 2, onlineShare: 100 });
  });
  it('kênh chỉ có ở kỳ so vẫn hiện (số kỳ này 0, ↓ 100 %)', () => {
    const z = dash({ facts: FACTS.filter((f) => f.channel !== 'GAN_SHOP') });
    expect(z.channels.find((c) => c.code === 'GAN_SHOP')).toMatchObject({ orders: 0, net: 0, prevNet: 216_000, netChange: -100, avgOrder: null });
  });
  it('phiếu BH10 cộng cùng kênh; khách mua hai kênh đếm ở cả hai dòng, dòng tổng một lần', () => {
    const pb: DashFact = { ...sale('P-BH10', '2026-10-09', 'TMDT_SHOPEE', 'K1', 1), source: 'phieu-ban', discount: 10_000 };
    const x = dash({ facts: [...FACTS, pb] });
    expect(x.channels.find((c) => c.code === 'TMDT_SHOPEE')).toMatchObject({ orders: 3, customers: 2, newCustomers: 1, discount: 10_000 });
    expect(x.kpi).toMatchObject({ customers: 2, newCustomers: 1, orders: 4 });
  });
});

describe('NT-BH-075 — giá vốn bình quân tháng / tạm tính (dùng costLookup của NT-BH-068)', () => {
  it('tháng đã tính: không tạm tính; tháng sau chưa tính: tạm tính theo tháng gần nhất; mã không có giá: chưa có giá vốn', () => {
    expect(factCost(sale('A', '2026-10-05', 'GAN_SHOP', '', 2), COST)).toEqual({ cost: 300_000, provisional: 0, uncosted: 0 });
    expect(factCost(sale('B', '2026-11-30', 'GAN_SHOP', '', 1), COST)).toEqual({ cost: 150_000, provisional: 1, uncosted: 0 });
    const gift: DashLine = { sku: 'QUA', name: 'Quà', itemId: null, baseQty: 1, amount: 0, net: 0, isGift: true };
    const other: DashLine = { sku: 'LA', name: 'Lạ', itemId: null, baseQty: 1, amount: 10_000, net: 10_000, isGift: false };
    expect(factCost(sale('C', '2026-10-05', 'GAN_SHOP', '', 1, { lines: [sua(1), gift, other] }), COST)).toEqual({ cost: 170_000, provisional: 0, uncosted: 1 });
  });
  it('kỳ tháng 11 (chưa tính giá vốn): lãi gộp 50.000 · tạm tính 1', () => {
    const r = channelDashboard({
      facts: [sale('O4', '2026-11-30', 'GAN_SHOP', 'K1', 1)], prevFacts: [], channels: CHANNELS, costOf: COST, firstDates: FIRST,
      range: { from: '2026-11-01', to: '2026-11-30' }, prevRange: { from: '2026-10-01', to: '2026-10-31' },
    });
    expect(r.kpi).toMatchObject({ grossProfit: 50_000, provisional: 1, newCustomers: 0, customers: 1 });
  });
});

// [2026-11-30 03:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-075 T6 (Hoàng chốt 30/11): máy bán hiện thuần theo kênh = doanh thu − trả hàng (kênh đơn gốc) (đóng góp)
describe('NT-BH-075 T6 — tổng quan máy bán: trả hàng + thuần theo kênh', () => {
  const o = (code: string, saleSource: string, total: number): OrderSnap => ({ code, status: 'completed', total, createdAt: '2026-11-05T03:00:00Z', saleSource, payment: { mode: 'cash' } });
  it('Zalo bán 650.000 trả 325.000 → thuần 325.000; kênh chỉ có trả trong kỳ vẫn có dòng (0 đơn, thuần âm); phiếu trả không mang kênh không chia', () => {
    const d = dashboard({
      from: '2026-11-01', to: '2026-11-30', cashCode: 'TM',
      orders: [o('D1', 'ZALO', 325_000), o('D2', 'ZALO', 325_000), o('D3', '', 216_000)],
      returns: [
        { refundMethod: 'TM', refundTotal: 325_000, saleSource: 'ZALO' },
        { refundMethod: 'TM', refundTotal: 100_000, saleSource: 'TMDT_SHOPEE' },
        { refundMethod: 'TM', refundTotal: 50_000 },
      ],
    });
    expect(d.bySaleSource).toEqual([
      { code: 'ZALO', name: 'ZALO', orders: 2, total: 650_000, returns: 325_000, net: 325_000 },
      { code: 'GAN_SHOP', name: 'GAN_SHOP', orders: 1, total: 216_000, returns: 0, net: 216_000 },
      { code: 'TMDT_SHOPEE', name: 'TMDT_SHOPEE', orders: 0, total: 0, returns: 100_000, net: -100_000 },
    ]);
    expect(d).toMatchObject({ returnTotal: 475_000, net: 391_000 });
  });
});
