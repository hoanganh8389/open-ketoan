// [2026-11-30 02:23 PM Võ Hoàng] NGHIEM-THU — NT-BH-074: hoàn điểm không tính tiền dòng phí ship (đóng góp)
import { describe, expect, it } from 'vitest';
import type { LedgerEntry } from '../api/domain/ledger.js';
import { planReverse, refundForPoints } from '../api/domain/settle.js';

// Đơn giao SUA400 × 2 (648.000) + ship 30.000 = 678.000, tích 64 điểm trên 648.000 (NT-BH-073).
const earn = { id: 'lot', kind: 'earn', points: 64, at: '2026-11-30T03:00:00.000Z', expiresAt: null, meta: { orderTotal: 678_000, shipFee: 30_000, earnBase: 648_000 } } as unknown as LedgerEntry & { meta: { orderTotal: number; earnBase: number } };
const plain = { ...earn, meta: { orderTotal: 678_000 } } as unknown as LedgerEntry & { meta: { orderTotal: number } };
const now = '2026-11-30T05:00:00.000Z';
const hoan = (refundTotal: number, ship: number, before = 0, e: typeof earn | typeof plain = earn) => planReverse([e], e, refundForPoints(e, refundTotal, ship), before, now)?.points ?? 0;

describe('NT-BH-074 — hoàn điểm khi trả hàng không tính dòng phí ship', () => {
  it('tiền hoàn điểm = tiền trả − tiền dòng phí ship khi dòng tích có earnBase; không âm', () => {
    expect(refundForPoints(earn, 354_000, 30_000)).toBe(324_000);
    expect(refundForPoints(earn, 30_000, 30_000)).toBe(0);
    expect(refundForPoints(earn, 30_000, 40_000)).toBe(0);
    expect(refundForPoints(earn, 324_000, 0)).toBe(324_000);
    expect(refundForPoints(plain, 354_000, 30_000)).toBe(354_000);
  });
  it('trả riêng dòng phí ship → 0 điểm (trước sửa 2)', () => {
    expect(hoan(30_000, 30_000)).toBe(0);
    expect(planReverse([earn], earn, 30_000, 0, now)?.points).toBe(2);
  });
  it('trả cả đơn (hàng + ship) → hoàn đủ 64', () => {
    expect(hoan(678_000, 30_000)).toBe(64);
  });
  it('trả SUA400 × 1 + ship → 32 (trước sửa 34); trả nốt SUA400 × 1 → 32', () => {
    expect(hoan(354_000, 30_000)).toBe(32);
    expect(planReverse([earn], earn, 354_000, 0, now)?.points).toBe(34);
    expect(hoan(324_000, 0, 324_000)).toBe(32);
  });
  it('dòng tích không có earnBase (tích trước NT-BH-073, phí ship đã tính điểm) → như cũ trên cả tiền trả', () => {
    expect(hoan(354_000, 30_000, 0, plain)).toBe(33);
  });
});
