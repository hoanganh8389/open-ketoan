// [2026-12-11 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-115: test phân lô theo % thời hạn còn lại (đóng góp)
import { describe, expect, it } from 'vitest';
import { classifyLot, daysUntil, shelfDays, shelfLifeOf, summarizeLots } from '../api/domain/expiry.js';

const T = '2026-12-11';

describe('NT-BH-115 — hạn dùng theo % thời hạn còn lại', () => {
  it('quy đổi thời hạn: ngày / tháng 30 / năm 365; khai thiếu → null', () => {
    expect(shelfDays({ value: 4, unit: 'day' })).toBe(4);
    expect(shelfDays({ value: 12, unit: 'month' })).toBe(360);
    expect(shelfDays({ value: 2, unit: 'year' })).toBe(730);
    expect(shelfLifeOf(4, 'day')).toEqual({ value: 4, unit: 'day' });
    expect(shelfLifeOf(null, 'day')).toBeNull();
    expect(shelfLifeOf(3, 'week')).toBeNull();
    expect(daysUntil(T, '2026-12-12')).toBe(1);
    expect(daysUntil(T, '2026-12-10')).toBe(-1);
  });

  it('ví dụ chốt C4: dâu 4 ngày còn 1 ngày (25%) cần đẩy; kẹo 12 tháng còn 2 tháng cần đẩy, còn 6 tháng còn tốt', () => {
    const dau = { value: 4, unit: 'day' as const };
    const keo = { value: 12, unit: 'month' as const };
    expect(classifyLot({ lotNo: 'D1', expDate: '2026-12-12', qty: 5 }, dau, T, 30)).toMatchObject({ daysLeft: 1, pctLeft: 25, state: 'push' });
    expect(classifyLot({ lotNo: 'D2', expDate: '2026-12-14', qty: 5 }, dau, T, 30)).toMatchObject({ daysLeft: 3, pctLeft: 75, state: 'good' });
    expect(classifyLot({ lotNo: 'K1', expDate: '2027-02-09', qty: 5 }, keo, T, 30)).toMatchObject({ daysLeft: 60, pctLeft: 16.6, state: 'push' });
    expect(classifyLot({ lotNo: 'K2', expDate: '2027-06-09', qty: 5 }, keo, T, 30)).toMatchObject({ daysLeft: 180, pctLeft: 50, state: 'good' });
  });

  it('quá hạn / không hạn / chưa khai thời hạn mặt hàng', () => {
    expect(classifyLot({ lotNo: 'X', expDate: '2026-12-01', qty: 1 }, { value: 4, unit: 'day' }, T, 30).state).toBe('expired');
    expect(classifyLot({ lotNo: '', expDate: null, qty: 1 }, { value: 4, unit: 'day' }, T, 30).state).toBe('no_expiry');
    expect(classifyLot({ lotNo: 'U', expDate: '2027-01-01', qty: 1 }, null, T, 30)).toMatchObject({ daysLeft: 21, pctLeft: null, state: 'unknown' });
  });

  it('gom theo mã: tổng tốt / đẩy / quá hạn / không hạn, hạn gần nhất còn hạn; chưa khai thời hạn thì tốt / đẩy = null; bỏ lô ≤ 0', () => {
    const lots = [
      { lotNo: 'A', expDate: '2026-12-12', qty: 4 }, { lotNo: 'B', expDate: '2026-12-14', qty: 6 },
      { lotNo: 'C', expDate: '2026-12-01', qty: 2 }, { lotNo: '', expDate: null, qty: 1 }, { lotNo: 'Z', expDate: '2026-12-20', qty: -3 },
    ];
    const r = summarizeLots(lots, { value: 4, unit: 'day' }, T, 30);
    expect(r.summary).toEqual({ qty: 13, good: 6, push: 4, expired: 2, noExpiry: 1, nearestExp: '2026-12-12', daysLeft: 1 });
    expect(r.lots.map((l) => l.lotNo)).toEqual(['C', 'A', 'B', '']);
    expect(summarizeLots(lots, null, T, 30).summary).toMatchObject({ good: null, push: null, nearestExp: '2026-12-12' });
  });
});
