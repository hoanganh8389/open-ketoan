// [2026-12-26 12:45 AM Võ Hoàng] L2-H9 — ca mốc cắt ngày theo chi nhánh (BL-30-HOI-TU-LANE-2.md §4, chủ chốt 25/12: giờ +07:00 cố định) (đóng góp)
import { describe, expect, it } from 'vitest';
import { DAY_CUTOFF_DEFAULT, VN_TZ_OFFSET_MINUTES, businessDateAt, dayCutoffMinutes } from '../api/domain/day-cutoff.js';
import { todayVn } from '../api/read.js';

/** 01:30 sáng ngày 15 giờ Việt Nam = 18:30 ngày 14 giờ UTC. */
const BILL_0130_NGAY_15 = '2026-12-14T18:30:00Z';

describe('L2-H9 — mốc cắt ngày bizcity.pos.day_cutoff theo chi nhánh', () => {
  it('L2-H9 chi nhánh đặt mốc cắt 04:00: bill 01:30 sáng ngày 15 thuộc ngày kinh doanh 14', () => {
    expect(businessDateAt(BILL_0130_NGAY_15, '04:00')).toBe('2026-12-14');
  });

  it('L2-H9 chi nhánh khác để 00:00: cùng giờ đó thuộc ngày 15', () => {
    expect(businessDateAt(BILL_0130_NGAY_15, '00:00')).toBe('2026-12-15');
  });

  it('L2-H9 ranh giới mốc cắt: 03:59 còn ngày trước, đúng 04:00 sang ngày mới', () => {
    expect(businessDateAt('2026-12-14T20:59:00Z', '04:00')).toBe('2026-12-14');
    expect(businessDateAt('2026-12-14T21:00:00Z', '04:00')).toBe('2026-12-15');
  });

  it('L2-H9 tính theo giờ Việt Nam cố định +07:00, không theo 00:00 UTC', () => {
    expect(VN_TZ_OFFSET_MINUTES).toBe(420);
    // 23:30 UTC ngày 14 = 06:30 sáng ngày 15 giờ Việt Nam
    expect(businessDateAt('2026-12-14T23:30:00Z', '00:00')).toBe('2026-12-15');
  });

  it('L2-H9 chưa cấu hình (trống) giữ hành vi hiện tại: trùng todayVn() ở mọi giờ', () => {
    expect(DAY_CUTOFF_DEFAULT).toBe('00:00');
    const start = Date.parse('2026-12-14T00:00:00Z');
    for (let m = 0; m < 48 * 60; m += 17) {
      const at = start + m * 60_000;
      expect(businessDateAt(at, undefined)).toBe(todayVn(at));
      expect(businessDateAt(at, null)).toBe(todayVn(at));
      expect(businessDateAt(at, '')).toBe(todayVn(at));
      expect(businessDateAt(new Date(at), DAY_CUTOFF_DEFAULT)).toBe(todayVn(at));
    }
  });

  it('L2-H9 đọc mốc cắt HH:MM thành số phút sau 00:00', () => {
    expect(dayCutoffMinutes('00:00')).toBe(0);
    expect(dayCutoffMinutes('04:00')).toBe(240);
    expect(dayCutoffMinutes('23:59')).toBe(1439);
    expect(dayCutoffMinutes(' 05:30 ')).toBe(330);
    expect(dayCutoffMinutes(undefined)).toBe(0);
  });

  it('L2-H9 mốc cắt sai khuôn không lặng lẽ về 00:00 (ngày chứng từ ảnh hưởng ghi sổ)', () => {
    for (const bad of ['24:00', '4:00', '04:60', 'abc', '04-00', 240, true]) {
      expect(() => dayCutoffMinutes(bad)).toThrow(RangeError);
    }
  });
});
