// [2026-12-12 06:00 PM khanhtd] PHASE-044 — B7: test quỹ phép, cộng dồn, phép tồn có hạn, số ngày đơn phép (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  accrualOf, balanceOf, carryExpiry, checkAdjust, entitlement, fullYears, qualifies, requestDays, type Entry,
} from '../api/domain/phep-nam.js';

describe('phép được hưởng', () => {
  it('cơ bản + 1 ngày mỗi đủ 5 năm làm việc', () => {
    expect(fullYears('2021-06-15', '2026-06-14')).toBe(4);
    expect(fullYears('2021-06-15', '2026-06-15')).toBe(5);
    expect(entitlement(12, '2021-06-15', '2026-12-31')).toEqual({ base: 12, seniority: 1, total: 13 });
    expect(entitlement(14, '2016-01-01', '2026-12-31')).toEqual({ base: 14, seniority: 2, total: 16 });
    expect(entitlement(12, '2026-04-01', '2026-12-31').total).toBe(12);
  });
  it('tháng đủ điều kiện: công hưởng lương + ốm + thai sản ≥ 50% công chuẩn', () => {
    expect(qualifies({ paidDays: 13, sickDays: 0, maternityDays: 0 }, 26)).toBe(true);
    expect(qualifies({ paidDays: 10, sickDays: 2, maternityDays: 0 }, 26)).toBe(false);
    expect(qualifies({ paidDays: 0, sickDays: 0, maternityDays: 26 }, 26)).toBe(true);
  });
  it('ví dụ §9.1: vào làm 01/4 được 12/12 × 9 = 9 ngày; cộng 1 ngày sau mỗi tháng đủ điều kiện', () => {
    let acc = 0;
    for (let n = 1; n <= 9; n++) { const d = accrualOf(12, n, acc); expect(d).toBe(1); acc += d; }
    expect(acc).toBe(9);
  });
  it('luỹ kế làm tròn đúng, cả năm đúng bằng phép được hưởng', () => {
    let acc = 0;
    const months: number[] = [];
    for (let n = 1; n <= 12; n++) { const d = accrualOf(13, n, acc); months.push(d); acc = Math.round((acc + d) * 100) / 100; }
    expect(months[0]).toBe(1.08);
    expect(acc).toBe(13);
  });
});

describe('số dư', () => {
  const carry: Entry = { kind: 'carry_in', period: null, days: 3, expiresOn: '2027-03-31' };
  it('nghỉ trong quý I trừ phép tồn trước; quá hạn phần tồn còn lại mất', () => {
    const e: Entry[] = [
      carry,
      { kind: 'accrual', period: '2027-01', days: 1, expiresOn: null }, { kind: 'used', period: '2027-01', days: 2, expiresOn: null },
      { kind: 'accrual', period: '2027-02', days: 1, expiresOn: null },
      { kind: 'accrual', period: '2027-04', days: 1, expiresOn: null }, { kind: 'used', period: '2027-04', days: 1, expiresOn: null },
    ];
    const inQ1 = balanceOf(e, '2027-03-15');
    expect([inQ1.carryUsed, inQ1.carryExpired, inQ1.carryLeft, inQ1.remaining]).toEqual([2, 0, 1, 3]);
    const after = balanceOf(e, '2027-04-30');
    expect([after.carryUsed, after.carryExpired, after.carryLeft, after.remaining]).toEqual([2, 1, 0, 2]);
  });
  it('điều chỉnh có dấu', () => {
    const b = balanceOf([{ kind: 'adjust', period: null, days: 5, expiresOn: null }, { kind: 'adjust', period: null, days: -1.5, expiresOn: null }], '2026-12-31');
    expect([b.adjust, b.remaining]).toEqual([3.5, 3.5]);
  });
  it('hạn phép tồn: cài đặt MM-DD, sai dạng thì hết quý I', () => {
    expect(carryExpiry(2027, '06-30')).toBe('2027-06-30');
    expect(carryExpiry(2027, null)).toBe('2027-03-31');
    expect(carryExpiry(2027, '13-01')).toBe('2027-03-31');
    expect(carryExpiry(2027, '02-30')).toBe('2027-03-31');
  });
});

describe('đơn phép năm', () => {
  const cal = (p: string) => ({ period: p, weeklyOff: [0], holidays: p === '2026-12' ? ['2026-12-24'] : [] });
  it('bỏ Chủ nhật và ngày lễ; vắt qua hai kỳ; bỏ kỳ đã chốt; nửa ngày 0,5', () => {
    expect(requestDays({ fromDate: '2026-12-21', toDate: '2026-12-27', halfDay: false }, cal)).toBe(5); // 24 lễ, 27 Chủ nhật
    expect(requestDays({ fromDate: '2026-11-30', toDate: '2026-12-01', halfDay: false }, cal)).toBe(2);
    expect(requestDays({ fromDate: '2026-11-30', toDate: '2026-12-01', halfDay: false }, cal, (p) => p === '2026-11')).toBe(1);
    expect(requestDays({ fromDate: '2026-12-07', toDate: '2026-12-07', halfDay: true }, cal)).toBe(0.5);
  });
  it('phiếu điều chỉnh: khác 0, ≤ 60, bước 0,5, có lý do', () => {
    expect(checkAdjust({ year: 2026, days: 5, reason: 'Số dư đầu' })).toEqual([]);
    expect(checkAdjust({ year: 2026, days: 0, reason: 'Số dư đầu' }).map((f) => f.field)).toEqual(['days']);
    expect(checkAdjust({ year: 2026, days: 1.25, reason: 'Số dư đầu' }).map((f) => f.field)).toEqual(['days']);
    expect(checkAdjust({ year: 2026, days: -2, reason: 'x' }).map((f) => f.field)).toEqual(['reason']);
  });
});
