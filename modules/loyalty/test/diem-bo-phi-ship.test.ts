// [2026-11-30 11:25 AM Võ Hoàng] NGHIEM-THU — NT-BH-073 (Hoàng chốt 30/11 câu 3): đơn giao — sổ điểm không tính dòng phí ship (đóng góp)
import { describe, expect, it } from 'vitest';
import type { LedgerEntry } from '../api/domain/ledger.js';
import { planEarn, planReverse, shipFeeOf } from '../api/domain/settle.js';
import { PROGRAM } from './fixture.js';

// Bản chụp đơn giao như module pos gửi (pos.order.recorded): hàng 292.500 + dòng phí ship 30.000 (27.778 + 2.222), tổng 322.500.
const order = (over: Record<string, unknown> = {}) => ({
  id: 'o1', code: 'CN02BT10096', status: 'completed', total: 322_500, createdAt: '2026-11-30T03:00:00.000Z',
  customer: { id: '0909071072', name: 'Anh Minh' },
  lines: [
    { sku: '100021001', unitQty: 1, unitRatio: 1, amount: 270_833, taxAmount: 21_667 },
    { sku: 'PHISHIP', unitQty: 1, unitRatio: 1, amount: 27_778, taxAmount: 2_222 },
  ],
  delivery: { feeSku: 'PHISHIP' },
  ...over,
});

describe('NT-BH-073 — sổ điểm bỏ phí ship của đơn giao', () => {
  it('tiền dòng phí ship lấy theo mã phí ship của đơn giao', () => {
    expect(shipFeeOf(order())).toEqual({ skus: new Set(['PHISHIP']), amount: 30_000 });
    expect(shipFeeOf(order({ delivery: undefined }))).toEqual({ skus: new Set(), amount: 0 });
  });
  it('đơn giao 292.500 + ship 30.000 tích như đơn 292.500 (khớp điểm in bill); tổng đơn giữ nguyên', () => {
    const p = planEarn(PROGRAM, 2, [], order());
    const plain = planEarn(PROGRAM, 2, [], order({ total: 292_500, lines: [order().lines[0]], delivery: undefined }));
    expect(p?.points).toBe(plain?.points);
    expect(p?.meta).toMatchObject({ orderTotal: 322_500, shipFee: 30_000, earnBase: 292_500 });
  });
  it('đơn không giao: như cũ (không có shipFee)', () => {
    const p = planEarn(PROGRAM, 2, [], order({ delivery: undefined }));
    expect(p?.meta).toMatchObject({ orderTotal: 322_500 });
    expect(p?.meta).not.toHaveProperty('shipFee');
  });
  it('trả hết hàng (không trả dòng phí ship) → hoàn hết điểm của đơn giao', () => {
    const earn = { id: 'lot', kind: 'earn', points: 29, at: '2026-11-30T03:00:00.000Z', expiresAt: null, meta: { orderTotal: 322_500, earnBase: 292_500 } } as unknown as LedgerEntry & { meta: { orderTotal: number; earnBase: number } };
    expect(planReverse([earn], earn, 292_500, 0, '2026-11-30T05:00:00.000Z')?.points).toBe(29);
  });
});
