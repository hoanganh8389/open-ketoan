// [2026-12-23 11:02 PM Võ Hoàng] NGHIEM-THU — chốt 23/12 mục 11: áp riêng / ưu tiên + thời gian giao cho bảng cảnh báo trùng (đóng góp)
import { describe, expect, it } from 'vitest';
import { stackOf, windowMeet } from '../api/domain/promo.js';

describe('chốt 23/12 mục 11 — cờ áp riêng và thời gian giao của chương trình trùng', () => {
  it('stackOf: exclusive true mới là áp riêng; ưu tiên mặc định 0', () => {
    expect(stackOf({ exclusive: true, priority: 5 })).toEqual({ exclusive: true, priority: 5 });
    expect(stackOf({ exclusive: 'true', priority: 'x' })).toEqual({ exclusive: false, priority: 0 });
    expect(stackOf(null)).toEqual({ exclusive: false, priority: 0 });
  });
  it('windowMeet: từ = ngày muộn hơn, đến = ngày sớm hơn, không hạn = null', () => {
    expect(windowMeet({ from: '2026-12-01', to: '2026-12-31' }, { from: '2026-12-10', to: null })).toEqual({ overlapFrom: '2026-12-10', overlapTo: '2026-12-31' });
    expect(windowMeet({ from: '2026-12-01', to: null }, { from: '', to: null })).toEqual({ overlapFrom: '2026-12-01', overlapTo: null });
    expect(windowMeet({ from: '2026-12-05', to: '2026-12-20' }, { from: '2026-12-01', to: '2026-12-15' })).toEqual({ overlapFrom: '2026-12-05', overlapTo: '2026-12-15' });
  });
});
