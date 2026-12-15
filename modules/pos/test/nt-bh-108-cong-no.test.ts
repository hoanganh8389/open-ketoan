// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: chốt ca tách Ghi nợ / Thu nợ; chia số thu nợ vào đơn cũ trước (đóng góp)
import { describe, expect, it } from 'vitest';
import { allocate } from '../api/debt.js';
import { shiftNumbers } from '../api/domain/shifts.js';

const o = (code: string, total: number, debt?: number, mode = 'cash') => ({
  code, status: 'completed', total, createdAt: '2026-12-10T02:00:00Z', payment: { mode }, ...(debt ? { debt: { amount: debt } } : {}),
});

describe('NT-BH-108 — chốt ca có ghi nợ / thu nợ', () => {
  it('phần nợ không vào két; thu nợ tiền mặt cộng vào két; chuyển khoản không', () => {
    const n = shiftNumbers({
      openingCash: 1_000_000, cashCode: 'TM', returns: [],
      orders: [o('HD1', 660_000, 460_000), o('HD2', 330_000)],
      collections: [{ method: 'TM', amount: 100_000 }, { method: 'CK', amount: 50_000 }],
    });
    expect(n.cashSales).toBe(200_000 + 330_000);
    expect(n.debtSales).toBe(460_000);
    expect(n.debtOrderCount).toBe(1);
    expect(n.cashDebtCollected).toBe(100_000);
    expect(n.expectedCash).toBe(1_000_000 + 530_000 + 100_000);
    expect(n.debtCollected.map((x) => [x.method, x.amount])).toEqual([['TM', 100_000], ['CK', 50_000]]);
  });

  it('chia số thu cũ trước, phần dư không chia về đơn', () => {
    const orders = [
      { orderId: 'a', code: 'HD1', businessDate: '2026-12-01', branchCode: 'CN01', saleDocKey: 'k1', debt: 300, collected: 100, remaining: 200 },
      { orderId: 'b', code: 'HD2', businessDate: '2026-12-02', branchCode: 'CN01', saleDocKey: 'k2', debt: 500, collected: 0, remaining: 500 },
    ];
    expect(allocate(orders, 250)).toEqual([{ orderId: 'a', code: 'HD1', saleDocKey: 'k1', amount: 200 }, { orderId: 'b', code: 'HD2', saleDocKey: 'k2', amount: 50 }]);
    expect(allocate(orders, 900).reduce((s, p) => s + p.amount, 0)).toBe(700);
  });
});
