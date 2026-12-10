// [2026-11-30 03:34 PM Võ Hoàng] NGHIEM-THU — NT-BH-076: test hàm thuần cảnh báo cửa hàng (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  THRESHOLD_DEFAULTS, backMonth, compareRange, highStockRows, levelAtLeast, levelAtMost, parseThresholds, revenueBreakdown, riskOf, salesWindow,
  serializeThresholds, shopCells, slowRows, thresholdsFor, worst, type ShopFacts, type StockItem,
} from '../api/domain/store-alerts.js';

const T = { ...THRESHOLD_DEFAULTS };
const item = (o: Partial<StockItem>): StockItem => ({ key: o.sku ?? 'X', sku: 'X', name: '', unit: '', qty: 0, soldQty: 0, lastSale: null, price: null, ...o });
const facts = (o: Partial<ShopFacts>): ShopFacts => ({
  branchCode: 'CN01', branchName: 'CN01', sales: 0, returns: 0, prevSales: 0, prevReturns: 0, negative: 0, high: [], slow: [],
  cost: 0, prevCost: 0, cash: { count: 0, amount: 0 }, qr: 0, openShifts: 0, ...o,
});

describe('NT-BH-076 — ngưỡng chung + riêng (CB2)', () => {
  it('chung đè mặc định, riêng CN02 đè chung; dòng sai bỏ qua', () => {
    const p = parseThresholds(['revenue_drop_red=40', 'CN02:revenue_drop_yellow=5', 'chi_tieu_la=3', 'cost_ratio_red=-1', 'CN03:cost_ratio_red=abc', 12, 'return_ratio_yellow=7,5']);
    expect(p.common).toMatchObject({ revenue_drop_red: 40, revenue_drop_yellow: 15, cost_ratio_red: 15, return_ratio_yellow: 7.5, over_max_pct_yellow: 0, over_max_pct_red: 100 });
    expect(thresholdsFor(parseThresholds(['CN02:over_max_pct_red=50']), 'CN02').over_max_pct_red).toBe(50);
    expect(thresholdsFor(p, 'CN02')).toMatchObject({ revenue_drop_yellow: 5, revenue_drop_red: 40 });
    expect(thresholdsFor(p, 'CN03')).toEqual(p.common);
    expect(parseThresholds(null).common).toEqual(T);
  });
  it('ghi lại: chỉ chỉ tiêu khác mặc định (chung) / khác chung (riêng)', () => {
    expect(serializeThresholds({ revenue_drop_red: 40, cost_ratio_red: 15 }, { CN02: { revenue_drop_yellow: 5, revenue_drop_red: 40 }, CN01: {} })).toEqual(['revenue_drop_red=40', 'CN02:revenue_drop_yellow=5']);
  });
});

describe('NT-BH-076 — mức đỏ / vàng / xanh', () => {
  it('lớn hơn là xấu; 0 = tắt; null = na', () => {
    expect([levelAtLeast(30, 15, 30), levelAtLeast(15, 15, 30), levelAtLeast(14.9, 15, 30), levelAtLeast(5, 0, 1), levelAtLeast(null, 1, 2)]).toEqual(['red', 'yellow', 'green', 'red', 'na']);
    expect(levelAtLeast(100, 0, 0)).toBe('green');
  });
  it('cận date: còn ≤ 30 đỏ, ≤ 60 vàng, hết hạn đỏ', () => {
    expect([levelAtMost(30, 60, 30), levelAtMost(45, 60, 30), levelAtMost(61, 60, 30), levelAtMost(-3, 60, 30)]).toEqual(['red', 'yellow', 'green', 'red']);
  });
  it('mức nặng nhất; điểm rủi ro = đỏ × 2 + vàng', () => {
    expect(worst(['green', 'yellow', 'na'])).toBe('yellow');
    expect(worst([])).toBe('green');
    expect(riskOf({ a: { level: 'red' }, b: { level: 'yellow' }, c: { level: 'red' }, d: { level: 'green' } })).toEqual({ red: 2, yellow: 1, risk: 5 });
  });
});

describe('NT-BH-076 — kỳ so cùng kỳ tháng trước', () => {
  it('lùi một tháng, giữ cuối tháng', () => {
    expect(backMonth('2026-11-30')).toBe('2026-10-31');
    expect(backMonth('2026-03-31')).toBe('2026-02-28');
    expect(backMonth('2026-03-30')).toBe('2026-02-28');
    expect(backMonth('2026-01-15')).toBe('2025-12-15');
    expect(compareRange('2026-11-01', '2026-11-30')).toEqual({ from: '2026-10-01', to: '2026-10-31' });
  });
  it('cửa sổ đọc bán hàng đủ ngưỡng chậm bán đỏ', () => {
    expect(salesWindow('2026-11-01', '2026-11-30', T)).toEqual({ from: '2026-10-01', to: '2026-11-30' });
    expect(salesWindow('2026-09-01', '2026-11-30', T).from).toBe('2026-09-01');
  });
});

describe('NT-BH-076 — tồn cao, chậm bán (CB3)', () => {
  it('đủ bán = tồn ÷ bán bình quân ngày; > 60 vàng, > 120 đỏ; đúng 60 không báo; mã không bán thuộc chậm bán', () => {
    const rows = highStockRows([
      item({ sku: 'CAO076', qty: 100, soldQty: 30, price: 10_000 }), // 1 / ngày → 100 ngày
      item({ sku: 'RATCAO', qty: 130, soldQty: 30 }), // 130 ngày
      item({ sku: 'DUNG60', qty: 60, soldQty: 30 }), // đúng 60
      item({ sku: 'KHONGBAN', qty: 50, soldQty: 0 }),
    ], 30, T);
    expect(rows.map((r) => [r.sku, r.coverDays, r.level, r.value])).toEqual([['RATCAO', 130, 'red', null], ['CAO076', 100, 'yellow', 1_000_000]]);
    expect(rows[1]!.perDay).toBe(1);
  });
  it('chậm bán: ≥ 30 vàng, ≥ 60 đỏ; chưa bán trong cửa sổ → đỏ, số ngày trống', () => {
    const rows = slowRows([
      item({ sku: 'CHAM076', qty: 10, lastSale: '2026-10-16', price: 5_000 }), // 45 ngày
      item({ sku: 'CU', qty: 2, lastSale: null }),
      item({ sku: 'MOI', qty: 2, lastSale: '2026-11-20' }),
      item({ sku: 'HET', qty: 0, lastSale: null }),
    ], '2026-11-30', T);
    expect(rows.map((r) => [r.sku, r.idleDays, r.level, r.value])).toEqual([['CU', null, 'red', null], ['CHAM076', 45, 'yellow', 50_000]]);
  });
});

describe('NT-BH-076 — các ô của một cửa hàng (§4)', () => {
  it('CN01: doanh thu −46 % đỏ, trả 10 % đỏ, tồn âm đỏ, chi phí 16,7 % (+80 %) đỏ, lệch két 300.000 vàng, QR 2 vàng', () => {
    const c = shopCells(facts({ sales: 600_000, returns: 60_000, prevSales: 1_000_000, negative: 1, cost: 90_000, prevCost: 50_000, cash: { count: 1, amount: 300_000 }, qr: 2 }), T);
    expect(c.revenue).toMatchObject({ level: 'red', value: -46 });
    expect(c.returns).toMatchObject({ level: 'red', value: 10 });
    expect(c.negative).toMatchObject({ level: 'red', value: 1 });
    expect(c.cost).toMatchObject({ level: 'red', value: 16.7 });
    expect(c.cash).toMatchObject({ level: 'yellow', value: 300_000, count: 1 });
    expect(c.qr).toMatchObject({ level: 'yellow', value: 2 });
    expect(c.shift.level).toBe('green');
    expect(riskOf(c)).toEqual({ red: 4, yellow: 2, risk: 10 });
  });
  it('CN02: −10 % xanh theo chung, vàng theo ngưỡng riêng 5 %', () => {
    const f = facts({ sales: 900_000, prevSales: 1_000_000 });
    expect(shopCells(f, T).revenue).toMatchObject({ level: 'green', value: -10 });
    expect(shopCells(f, thresholdsFor(parseThresholds(['CN02:revenue_drop_yellow=5']), 'CN02')).revenue.level).toBe('yellow');
  });
  it('chi phí chỉ tăng ≥ 30 % mà tỉ lệ thấp → vàng; sổ không đọc được → na; kỳ so 0 → "chưa có kỳ so"', () => {
    expect(shopCells(facts({ sales: 10_000_000, cost: 400_000, prevCost: 300_000 }), T).cost).toMatchObject({ level: 'yellow', value: 4 });
    expect(shopCells(facts({ sales: 10_000_000, cost: null, prevCost: null }), T).cost.level).toBe('na');
    expect(shopCells(facts({ sales: 500_000 }), T).revenue).toMatchObject({ level: 'green', value: null, text: 'chưa có kỳ so' });
  });
  it('ca mở từ hôm trước → đỏ; lệch két tổng ≥ 500.000 → đỏ', () => {
    const c = shopCells(facts({ openShifts: 1, cash: { count: 2, amount: 600_000 } }), T);
    expect([c.shift.level, c.cash.level]).toEqual(['red', 'red']);
  });
});

describe('NT-BH-076 — chi tiết doanh thu theo kênh / nhóm', () => {
  it('gom kỳ này / kỳ so, phần giảm nhiều nhất lên đầu', () => {
    const rows = revenueBreakdown([
      { by: 'channel', key: 'TAI_QUAY', amount: 500_000, prev: false }, { by: 'channel', key: 'TAI_QUAY', amount: 600_000, prev: true },
      { by: 'channel', key: 'ZALO', amount: 40_000, prev: false }, { by: 'channel', key: 'ZALO', amount: 400_000, prev: true },
      { by: 'group', key: 'SUA', amount: 540_000, prev: false }, { by: 'group', key: 'SUA', amount: 1_000_000, prev: true },
    ], (by, k) => `${by}:${k}`);
    expect(rows.map((r) => [r.key, r.current, r.previous, r.diff, r.change])).toEqual([
      ['ZALO', 40_000, 400_000, -360_000, -90], ['TAI_QUAY', 500_000, 600_000, -100_000, -16.7], ['SUA', 540_000, 1_000_000, -460_000, -46],
    ]);
  });
});
