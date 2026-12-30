// [2026-12-12 11:20 AM khanhtd] PHASE-044 — B6 (S044-8): test thuần lịch kỳ, mã công, tổng hợp công, đơn từ (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  checkCalendar, checkDay, checkRequest, compEarned, compUsed, datesOf, dayKind, defaultDayCode, otMonthHours, overOtWarn, requestEffects, standardDaysOf, summarize, weekday,
  type Calendar, type DayRow,
} from '../api/domain/cham-cong.js';
import { shiftHours } from '../api/cham-cong.js';

// Tháng 12/2026: 31 ngày, 01 là Thứ ba, Chủ nhật 6/13/20/27, Thứ bảy 5/12/19/26. Ngày 24 (Thứ năm) giả làm ngày lễ trong test.
const CAL: Calendar = { period: '2026-12', weeklyOff: [0], holidays: ['2026-12-24'] };
const day = (date: string, code: DayRow['code'], extra: Partial<DayRow> = {}): DayRow => ({ date, code, halfCode: null, otHours: 0, nightHours: 0, otNightHours: 0, ...extra });

describe('lịch kỳ', () => {
  it('ngày trong kỳ, thứ, công chuẩn mặc định', () => {
    expect(datesOf('2026-12')).toHaveLength(31);
    expect(datesOf('2028-02')).toHaveLength(29);
    expect(weekday('2026-12-06')).toBe(0);
    expect(standardDaysOf('2026-12', [0])).toBe(27);
    expect(standardDaysOf('2026-12', [0, 6])).toBe(23);
  });
  it('mã mặc định: lễ > nghỉ tuần > ngày thường', () => {
    expect(defaultDayCode('2026-12-24', CAL)).toBe('L');
    expect(defaultDayCode('2026-12-06', CAL)).toBe('N');
    expect(defaultDayCode('2026-12-07', CAL)).toBe('X');
    expect(dayKind('2026-12-24', { ...CAL, weeklyOff: [4] })).toBe('holiday');
  });
  it('kiểm lịch: công chuẩn, ngày nghỉ tuần, ngày lễ ngoài kỳ', () => {
    expect(checkCalendar({ period: '2026-12', standardDays: 27, weeklyOff: [0], holidays: ['2026-12-24'] })).toEqual([]);
    const codes = checkCalendar({ period: '2026-12', standardDays: 40, weeklyOff: [7, 7], holidays: ['2027-01-01'] }).map((f) => f.code);
    expect(codes).toEqual(['NS_CC_STANDARD', 'NS_CC_WEEKLY_OFF', 'NS_CC_HOLIDAY']);
  });
});

describe('kiểm ngày công', () => {
  const base = { shiftCode: null, otHours: 0, nightHours: 0, otNightHours: 0 };
  it('mã L ngoài ngày lễ, làm thêm ngày vắng, giờ đêm sai', () => {
    expect(checkDay({ ...base, date: '2026-12-07', code: 'L' }, CAL, 'd').map((f) => f.code)).toEqual(['NS_CC_NOT_HOLIDAY']);
    expect(checkDay({ ...base, date: '2026-12-07', code: 'RO', otHours: 2 }, CAL, 'd').map((f) => f.code)).toEqual(['NS_CC_OT_NO_WORK']);
    expect(checkDay({ ...base, date: '2026-12-07', code: 'X', otHours: 2, otNightHours: 3, nightHours: 3 }, CAL, 'd').map((f) => f.code)).toEqual(['NS_CC_OT_NIGHT']);
    expect(checkDay({ ...base, date: '2026-12-07', code: 'X', otHours: 2, otNightHours: 2, nightHours: 1 }, CAL, 'd')[0]!.field).toBe('d.nightHours');
  });
  it('chia đôi: không chia ngày nghỉ, không trùng mã; X ngày nghỉ chỉ cảnh báo', () => {
    expect(checkDay({ ...base, date: '2026-12-06', code: 'N', halfCode: 'X' }, CAL, 'd')[0]!.code).toBe('NS_CC_HALF');
    expect(checkDay({ ...base, date: '2026-12-07', code: 'X', halfCode: 'X' }, CAL, 'd')[0]!.code).toBe('NS_CC_HALF');
    expect(checkDay({ ...base, date: '2026-12-07', code: 'X/2', halfCode: 'P' }, CAL, 'd')[0]!.code).toBe('NS_CC_HALF');
    expect(checkDay({ ...base, date: '2026-12-07', code: 'TS', halfCode: 'X' }, CAL, 'd')[0]!.code).toBe('NS_CC_HALF');
    const w = checkDay({ ...base, date: '2026-12-06', code: 'X' }, CAL, 'd');
    expect(w.map((f) => [f.code, f.level])).toEqual([['NS_CC_WORK_ON_OFF', 'warn']]);
  });
});

describe('tổng hợp công', () => {
  it('hưởng lương X X/2 P L R HT, không lương RO Ô TS V, nửa ngày, làm thêm theo loại ngày của lịch', () => {
    const a = summarize([
      day('2026-12-01', 'X', { otHours: 2 }),
      day('2026-12-02', 'P'),
      day('2026-12-03', 'X', { halfCode: 'RO' }),
      day('2026-12-04', 'Ô'),
      day('2026-12-09', 'X/2'),
      day('2026-12-10', 'HT'),
      day('2026-12-11', 'TS'),
      day('2026-12-05', 'V'),
      day('2026-12-06', 'N', { otHours: 8, nightHours: 2, otNightHours: 2 }),
      day('2026-12-07', 'R'),
      day('2026-12-08', 'X', { halfCode: 'P' }),
      day('2026-12-24', 'L', { otHours: 4 }),
    ], CAL);
    expect(a).toEqual({
      paidDays: 7, hourlyHours: 0, unpaidDays: 3.5, annualDays: 1.5, sickDays: 1, maternityDays: 1, holidayDays: 1,
      otWeekday: 2, otWeekend: 8, otHoliday: 4, nightHours: 2, otNightHours: 2, otEligWeekday: 2, otEligWeekend: 8, otEligHoliday: 4,
    });
  });
});

describe('đơn từ', () => {
  it('kiểm đầu vào', () => {
    const r = { kind: 'annual' as const, fromDate: '2026-12-07', toDate: '2026-12-08', halfDay: false, hours: 0, nightHours: 0 };
    expect(checkRequest(r)).toEqual([]);
    expect(checkRequest({ ...r, toDate: '2026-12-01' }).map((f) => f.code)).toContain('NS_DT_DATES');
    expect(checkRequest({ ...r, halfDay: true }).map((f) => f.code)).toEqual(['NS_DT_ONE_DAY']);
    expect(checkRequest({ ...r, kind: 'ot', fromDate: '2026-12-07', toDate: '2026-12-07' }).map((f) => f.code)).toEqual(['NS_DT_HOURS']);
    expect(checkRequest({ ...r, hours: 2 }).map((f) => f.code)).toEqual(['NS_DT_HOURS']);
    expect(checkRequest({ ...r, kind: 'maternity', toDate: r.fromDate, halfDay: true }).map((f) => f.code)).toEqual(['NS_DT_HALF']);
  });
  it('đơn nghỉ bỏ qua ngày nghỉ tuần / lễ; nửa ngày = X + mã đơn; làm thêm cộng giờ', () => {
    const eff = requestEffects({ kind: 'annual', fromDate: '2026-12-04', toDate: '2026-12-08', halfDay: false, hours: 0, nightHours: 0 }, CAL);
    expect(eff.map((e) => e.date)).toEqual(['2026-12-04', '2026-12-05', '2026-12-07', '2026-12-08']);
    expect(eff[0]!.set).toEqual({ code: 'P', halfCode: null });
    const half = requestEffects({ kind: 'unpaid', fromDate: '2026-12-07', toDate: '2026-12-07', halfDay: true, hours: 0, nightHours: 0 }, CAL);
    expect(half[0]!.set).toEqual({ code: 'X', halfCode: 'RO' });
    expect(requestEffects({ kind: 'paid', fromDate: '2026-12-24', toDate: '2026-12-24', halfDay: false, hours: 0, nightHours: 0 }, CAL)).toEqual([]);
    const ot = requestEffects({ kind: 'ot', fromDate: '2026-12-06', toDate: '2026-12-06', halfDay: false, hours: 6, nightHours: 1 }, CAL);
    expect(ot).toEqual([{ date: '2026-12-06', addOt: { hours: 6, nightHours: 1 } }]);
    // Đơn vắt qua hai kỳ: mỗi kỳ chỉ nhận ngày của kỳ đó
    expect(requestEffects({ kind: 'sick', fromDate: '2026-11-30', toDate: '2026-12-01', halfDay: false, hours: 0, nightHours: 0 }, CAL).map((e) => e.date)).toEqual(['2026-12-01']);
  });
});

describe('ca làm việc', () => {
  it('giờ làm = ra − vào − nghỉ; ca qua đêm', () => {
    expect(shiftHours('08:00', '17:00', 60)).toBe(8);
    expect(shiftHours('22:00', '06:00', 30)).toBe(7.5);
    expect(shiftHours('08:00', '08:30', 60)).toBeLessThan(0);
  });
});

// [2026-12-29 02:10 PM khanhtd] PHASE-044 — cảnh báo đỏ giờ làm thêm trong tháng (mốc NSU09, mặc định 35) (đóng góp)
describe('cảnh báo giờ làm thêm trong tháng', () => {
  it('cộng làm thêm ngày thường, nghỉ tuần, lễ; vượt mốc mới đỏ, đúng bằng mốc chưa đỏ, mốc 0 không cảnh báo', () => {
    const a = summarize([day('2026-12-01', 'X', { otHours: 20 }), day('2026-12-06', 'N', { otHours: 10.5 }), day('2026-12-24', 'L', { otHours: 5 })], CAL);
    expect(otMonthHours(a)).toBe(35.5);
    expect(overOtWarn(35.5, 35)).toBe(true);
    expect(overOtWarn(35, 35)).toBe(false);
    expect(overOtWarn(80, 0)).toBe(false);
  });
});

// [2026-12-29 04:27 PM khanhtd] PHASE-044 — nghỉ bù (đóng góp)
describe('làm theo giờ (G)', () => {
  const base = { shiftCode: null, otHours: 0, nightHours: 0, otNightHours: 0 };
  it('G 3 giờ = 0,375 công với 8 giờ/ngày; phần còn lại không tính vắng', () => {
    const a = summarize([day('2026-12-01', 'G', { workHours: 3 }), day('2026-12-02', 'X')], CAL, 8);
    expect(a.paidDays).toBe(1.375);
    expect(a.hourlyHours).toBe(3);
    expect(a.unpaidDays).toBe(0);
    expect(summarize([day('2026-12-01', 'G', { workHours: 10 })], CAL, 8).paidDays).toBe(1);
  });
  it('G thiếu giờ, G vào Chủ nhật, mã khác có giờ làm đều bị chặn', () => {
    expect(checkDay({ ...base, date: '2026-12-07', code: 'G' }, CAL, 'd').map((f) => f.code)).toEqual(['NS_CC_G_HOURS']);
    expect(checkDay({ ...base, date: '2026-12-07', code: 'G', workHours: 3 }, CAL, 'd')).toEqual([]);
    expect(checkDay({ ...base, date: '2026-12-06', code: 'G', workHours: 3 }, CAL, 'd').length).toBeGreaterThan(0);
    expect(checkDay({ ...base, date: '2026-12-07', code: 'X', workHours: 3 }, CAL, 'd').map((f) => f.code)).toEqual(['NS_CC_G_HOURS']);
  });
});

describe('nghỉ bù', () => {
  it('đơn làm thêm tính nghỉ bù không ghi vào bảng công; tính tiền thì cộng giờ', () => {
    const r = { kind: 'ot' as const, fromDate: '2026-12-05', toDate: '2026-12-05', halfDay: false, hours: 4, nightHours: 0 };
    expect(requestEffects({ ...r, otMode: 'comp' }, CAL)).toEqual([]);
    expect(requestEffects({ ...r, otMode: 'pay' }, CAL)).toEqual([{ date: '2026-12-05', addOt: { hours: 4, nightHours: 0 } }]);
    expect(requestEffects(r, CAL)).toHaveLength(1);
  });
  it('quỹ: giờ × tỷ lệ; đơn Nghỉ bù trừ ngày đi làm × giờ / ngày, bỏ nghỉ tuần và lễ; NB hưởng lương', () => {
    expect(compEarned(4, 1.5)).toBe(6);
    expect(compUsed({ fromDate: '2026-12-21', toDate: '2026-12-27', halfDay: false }, 8, ['2026-12-24'])).toBe(40); // 21..26 trừ lễ 24, CN 27
    expect(compUsed({ fromDate: '2026-12-22', toDate: '2026-12-22', halfDay: true }, 8)).toBe(4);
    expect(compUsed({ fromDate: '2026-12-27', toDate: '2026-12-27', halfDay: true }, 8)).toBe(0);
    expect(requestEffects({ kind: 'comp', fromDate: '2026-12-22', toDate: '2026-12-22', halfDay: false, hours: 0, nightHours: 0 }, CAL)).toEqual([{ date: '2026-12-22', set: { code: 'NB', halfCode: null } }]);
    expect(summarize([day('2026-12-22', 'NB'), day('2026-12-23', 'X', { halfCode: 'NB' })], CAL).paidDays).toBe(2);
  });
});
