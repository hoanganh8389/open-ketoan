// [2026-12-24 12:00 PM khanhtd] PHASE-044 — B12 (S044-38): test thuần đổi lượt chấm POS ra ngày công (phương án đề xuất Q-CC-1…4) (đóng góp)
import { describe, expect, it } from 'vitest';
import { posDay, type PosPunch } from '../api/domain/cham-cong-pos.js';

const p = (x: Partial<PosPunch> = {}): PosPunch => ({
  branchCode: 'CH01', checkIn: '2026-12-01T00:10:00Z', checkOut: '2026-12-01T07:05:00Z', leaveType: '', status: 'dung_gio',
  workValue: 1, overtimeMinutes: 0, workedMinutes: 420, isDeleted: false, ...x,
});

describe('posDay — đổi lượt chấm POS ra ngày công', () => {
  it('một ca đủ công ở cửa hàng nhà → X, giờ làm thêm theo phút làm thêm POS', () => {
    expect(posDay([p({ overtimeMinutes: 90 })], 'X', 'CH01')).toEqual({ kind: 'day', code: 'X', otHours: 1.5, supportBranch: null, punches: 1 });
  });
  it('Q-CC-2: hai ca nửa công cộng lại thành X; một ca nửa công → X/2', () => {
    expect(posDay([p({ workValue: 0.5 }), p({ workValue: 0.5 })], 'X', 'CH01')).toMatchObject({ kind: 'day', code: 'X' });
    expect(posDay([p({ workValue: 0.5 })], 'X', 'CH01')).toMatchObject({ kind: 'day', code: 'X/2' });
    expect(posDay([p({ workValue: 0.25, workedMinutes: 0 })], 'X', 'CH01')).toEqual({ kind: 'review', reason: 'too_little' });
    // làm dưới nửa công: điền G với giờ làm thật (trừ giờ làm thêm)
    expect(posDay([p({ workValue: 0.25, workedMinutes: 240, overtimeMinutes: 60 })], 'X', 'CH01')).toMatchObject({ kind: 'day', code: 'G', workHours: 3, otHours: 1 });
  });
  it('Q-CC-1: nghỉ có phép → P, nghỉ không phép → V', () => {
    expect(posDay([p({ leaveType: 'co_phep', checkIn: null, checkOut: null, status: 'nghi_co_phep' })], 'X', 'CH01')).toMatchObject({ code: 'P' });
    expect(posDay([p({ leaveType: 'khong_phep', checkIn: null, checkOut: null, status: 'nghi_khong_phep' })], 'X', 'CH01')).toMatchObject({ code: 'V' });
  });
  it('Q-CC-3: có vào chưa có ra → cần xem, không điền; xếp lịch mà không chấm → V', () => {
    expect(posDay([p({ checkOut: null, status: 'thieu' })], 'X', 'CH01')).toEqual({ kind: 'review', reason: 'missing_out' });
    expect(posDay([p({ checkIn: null, checkOut: null, status: 'chua_cham', workValue: 0 })], 'X', 'CH01')).toMatchObject({ kind: 'day', code: 'V' });
    expect(posDay([p({ checkOut: null, status: 'dang_lam' })], 'X', 'CH01')).toEqual({ kind: 'review', reason: 'not_finished' });
  });
  it('Q-CC-4: chấm ở cửa hàng khác → HT kèm cửa hàng được hỗ trợ; hai cửa hàng / nửa ngày hỗ trợ → cần xem', () => {
    expect(posDay([p({ branchCode: 'CH02' })], 'X', 'CH01')).toMatchObject({ kind: 'day', code: 'HT', supportBranch: 'CH02' });
    expect(posDay([p({ workValue: 0.5 }), p({ branchCode: 'CH02', workValue: 0.5 })], 'X', 'CH01')).toEqual({ kind: 'review', reason: 'two_branches' });
    expect(posDay([p({ branchCode: 'CH02', workValue: 0.5 })], 'X', 'CH01')).toEqual({ kind: 'review', reason: 'support_half' });
  });
  it('ngày nghỉ tuần / lễ có chấm: giữ N / L, toàn bộ giờ làm thành làm thêm', () => {
    expect(posDay([p({ workedMinutes: 300 })], 'N', 'CH01')).toEqual({ kind: 'day', code: 'N', otHours: 5, supportBranch: null, punches: 1 });
    expect(posDay([p({ workedMinutes: 480 })], 'L', 'CH01')).toMatchObject({ code: 'L', otHours: 8 });
  });
  it('lượt đã xoá ở POS không tính; chỉ còn lượt xoá → không có dữ liệu', () => {
    expect(posDay([p({ isDeleted: true })], 'X', 'CH01')).toEqual({ kind: 'none' });
    expect(posDay([p({ isDeleted: true }), p({ workValue: 0.5 })], 'X', 'CH01')).toMatchObject({ code: 'X/2' });
  });
  it('vừa nghỉ phép vừa có giờ làm → cần xem', () => {
    expect(posDay([p(), p({ leaveType: 'co_phep', checkIn: null, checkOut: null })], 'X', 'CH01')).toEqual({ kind: 'review', reason: 'leave_and_work' });
  });
});
