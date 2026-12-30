// [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-137: chia thu nợ trả ship trước; chốt ca tách ship đã thu / ship nợ (đóng góp)
import { describe, expect, it } from 'vitest';
import { allocate, allocationOf, receiptLines, type DebtOrder } from '../api/debt.js';
import { shiftNumbers } from '../api/domain/shifts.js';

const base = { businessDate: '2026-12-24', branchCode: 'CN01', collected: 0 };
const v1: DebtOrder = { ...base, orderId: 'a', code: 'HD1', saleDocKey: 'sale-a', debt: 330, remaining: 330, ship: 30, shipRemaining: 30, shipDocKey: 'shk-a' };
const old: DebtOrder = { ...base, orderId: 'b', code: 'HD2', saleDocKey: 'sale-b', debt: 200, remaining: 200 };

describe('NT-BH-137 — thu nợ đơn ship ghi nợ', () => {
  it('một phần: trả ship trước, rồi hàng; dòng phiếu thu trỏ -SHK rồi phiếu bán', () => {
    expect(allocationOf(v1, 10)).toEqual({ orderId: 'a', code: 'HD1', saleDocKey: 'sale-a', amount: 10, ship: 10, shipDocKey: 'shk-a' });
    const parts = allocate([v1, old], 400);
    expect(parts).toEqual([
      { orderId: 'a', code: 'HD1', saleDocKey: 'sale-a', amount: 330, ship: 30, shipDocKey: 'shk-a' },
      { orderId: 'b', code: 'HD2', saleDocKey: 'sale-b', amount: 70 },
    ]);
    expect(receiptLines(parts, 5)).toEqual([
      { lineKey: '1', amount: 30, invoiceDocKey: 'shk-a' },
      { lineKey: '2', amount: 300, invoiceDocKey: 'sale-a' },
      { lineKey: '3', amount: 70, invoiceDocKey: 'sale-b' },
      { lineKey: '4', amount: 5 },
    ]);
  });

  it('đơn không có -SHK (phiếu kế toán không lập được) → cả phần thu trỏ phiếu bán', () => {
    const noShk: DebtOrder = { ...v1, shipDocKey: undefined };
    expect(receiptLines([allocationOf(noShk, 50)], 0)).toEqual([{ lineKey: '1', amount: 50, invoiceDocKey: 'sale-a' }]);
  });

  it('chốt ca: "Tiền ship thu hộ" chỉ phần đã thu; phần ship nợ nằm trong Ghi nợ; két đúng', () => {
    const n = shiftNumbers({
      openingCash: 0, cashCode: 'TM', returns: [],
      orders: [{ code: 'HD1', status: 'completed', total: 300, createdAt: '2026-12-24T02:00:00Z', payment: { mode: 'cash' }, debt: { amount: 310 }, shipCollect: { amount: 30, debt: 10 } }],
    });
    expect(n.shipCollected).toBe(20);
    expect(n.debtSales).toBe(310);
    expect(n.cashSales).toBe(20);
    expect(n.expectedCash).toBe(20);
  });
});
