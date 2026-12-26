// [2026-12-21 05:40 PM kiennt] BL-08 — độ đủ dữ liệu từng cửa hàng: cửa hàng chưa gửi nêu đúng số; nhận bù xong số đếm tăng 1, doanh thu tăng đúng bằng ca đó (đóng góp)
/**
 * BL-08 (FR21, M01 / M07). Cửa hàng phải gửi ngày D = đơn vị còn hoạt động đã từng mở ca POS tính tới D. Đã gửi ngày D = có ca ĐÃ CHỐT
 * mở trong ngày D (giờ Việt Nam). Doanh thu ngày D = cộng tổng của các ca đã chốt; cửa hàng chưa gửi ghi "Chưa nhận" (null), không ghi 0.
 * Dữ liệu giả.
 */
import { describe, expect, it } from 'vitest';
import { dataCompleteness, type CompletenessShift, type CompletenessStore } from '../api/domain/data-completeness.js';

const D = '2026-12-20';
const STORES: CompletenessStore[] = [
  { code: 'CH01', name: 'CH Một', isActive: true },
  { code: 'CH02', name: 'CH Hai', isActive: true },
  { code: 'CH03', name: 'CH Ba', isActive: true },
  { code: 'KHO', name: 'Kho tổng', isActive: true }, // không bán: không mở ca → không phải gửi
  { code: 'CH09', name: 'CH đã đóng', isActive: false },
];
// 08:00 giờ Việt Nam = 01:00 UTC.
const ca = (id: string, branchCode: string, day: string, total: number, closed = true): CompletenessShift => ({
  shiftId: id, branchCode, status: closed ? 'closed' : 'open', openedAt: `${day}T01:00:00.000Z`, closedAt: closed ? `${day}T14:00:00.000Z` : null, total: closed ? total : null,
});
const BASE: CompletenessShift[] = [
  ca('S1', 'CH01', D, 5_000_000),
  ca('S2', 'CH02', D, 3_000_000),
  ca('S3', 'CH03', '2026-12-19', 2_500_000), // CH03 hôm qua có bán, hôm nay chưa gửi
  ca('S9', 'CH09', D, 9_000_000), // đơn vị đã ngừng hoạt động: không tính
];

describe('BL-08 — độ đủ dữ liệu từng cửa hàng', () => {
  it('UAT21: một cửa hàng chưa gửi → nêu đúng 1 cửa hàng; số tổng chưa gồm nơi đó; cửa hàng chưa gửi ghi Chưa nhận (null), không ghi 0', () => {
    const r = dataCompleteness({ date: D, stores: STORES, shifts: BASE });
    expect(r).toMatchObject({ date: D, expected: 3, sent: 2, missingCount: 1, revenue: 8_000_000 });
    expect(r.missing.map((m) => m.code)).toEqual(['CH03']);
    const ch03 = r.stores.find((s) => s.code === 'CH03')!;
    expect(ch03).toMatchObject({ status: 'missing', revenue: null, closedShifts: 0 });
    expect(r.stores.map((s) => s.code)).not.toContain('KHO');
    expect(r.stores.map((s) => s.code)).not.toContain('CH09');
  });

  it('UAT21: nhận bù ca của CH03 → số đã gửi tăng 1, doanh thu tăng đúng bằng tổng ca đó, không còn cửa hàng chưa gửi', () => {
    const truoc = dataCompleteness({ date: D, stores: STORES, shifts: BASE });
    const sau = dataCompleteness({ date: D, stores: STORES, shifts: [...BASE, ca('S4', 'CH03', D, 1_750_000)] });
    expect(sau.sent - truoc.sent).toBe(1);
    expect(sau.revenue - truoc.revenue).toBe(1_750_000);
    expect(sau.missingCount).toBe(0);
    expect(sau.stores.find((s) => s.code === 'CH03')).toMatchObject({ status: 'sent', revenue: 1_750_000, closedShifts: 1 });
  });

  it('ca đang mở chưa tính là đã gửi; chốt xong mới tính', () => {
    const mo = dataCompleteness({ date: D, stores: STORES, shifts: [...BASE, ca('S4', 'CH03', D, 0, false)] });
    expect(mo).toMatchObject({ sent: 2, missingCount: 1, revenue: 8_000_000 });
    expect(mo.stores.find((s) => s.code === 'CH03')).toMatchObject({ status: 'missing', openShifts: 1 });
  });

  it('ngày theo giờ Việt Nam: ca mở 23:30 ngày 19 (16:30 UTC) thuộc ngày 19, ca mở 00:30 ngày 20 (17:30 UTC ngày 19) thuộc ngày 20', () => {
    const shifts: CompletenessShift[] = [
      { shiftId: 'A', branchCode: 'CH01', status: 'closed', openedAt: '2026-12-19T16:30:00.000Z', closedAt: '2026-12-19T16:50:00.000Z', total: 100 },
      { shiftId: 'B', branchCode: 'CH02', status: 'closed', openedAt: '2026-12-19T17:30:00.000Z', closedAt: '2026-12-19T18:00:00.000Z', total: 200 },
    ];
    const r = dataCompleteness({ date: D, stores: STORES.slice(0, 2), shifts });
    expect(r.stores.map((s) => [s.code, s.status])).toEqual([['CH01', 'missing'], ['CH02', 'sent']]);
    expect(r.revenue).toBe(200);
  });

  // [2026-12-21 09:55 PM Johnny Chu - Chu Hoàng Anh] BL-08 — đổi quy tắc: trước đây nơi im lặng quá 30 ngày rời danh sách và không ai được báo (open-silk L-234)
  // [2026-12-22 02:26 PM Johnny Chu - Chu Hoàng Anh] FL-SO — open-silk đổi số bài học L-229 → L-234 (#904)
  it('cửa hàng chỉ có ca cũ hơn 30 ngày → vẫn phải gửi và bị báo thiếu', () => {
    const r = dataCompleteness({ date: D, stores: STORES.slice(0, 1), shifts: [ca('X', 'CH01', '2026-11-20', 100)] });
    expect(r).toMatchObject({ expected: 1, sent: 0, missingCount: 1 });
    const r2 = dataCompleteness({ date: D, stores: STORES.slice(0, 1), shifts: [ca('X', 'CH01', '2026-11-21', 100)] });
    expect(r2).toMatchObject({ expected: 1, missingCount: 1 });
  });

  it('giờ nhận cuối = lúc chốt muộn nhất trong cửa sổ; danh sách xếp chưa gửi trước, rồi theo mã', () => {
    const r = dataCompleteness({ date: D, stores: STORES, shifts: BASE });
    expect(r.stores.map((s) => s.code)).toEqual(['CH03', 'CH01', 'CH02']);
    expect(r.stores.find((s) => s.code === 'CH03')!.lastReceivedAt).toBe('2026-12-19T14:00:00.000Z');
  });
  // [2026-12-26 07:55 PM Johnny Chu - Chu Hoàng Anh] BL-08-NOI — chi tiết ca × hình thức thanh toán, không bù trừ giữa ca
  it('ca × hình thức: mỗi ca đã chốt giữ tiền từng hình thức; tổng cửa hàng và tổng bảng cộng theo mã hình thức; ca đang mở và cửa hàng chưa gửi không có tiền', () => {
    const tm = (amount: number) => ({ method: 'TM', name: 'Tiền mặt', amount }), ck = (amount: number) => ({ method: 'CK', name: 'Chuyển khoản', amount });
    const shifts: CompletenessShift[] = [
      { ...ca('A', 'CH01', D, 700_000), byPayment: [tm(500_000), ck(200_000)] },
      { ...ca('B', 'CH01', D, 300_000), openedAt: `${D}T08:00:00.000Z`, byPayment: [ck(300_000)] },
      { ...ca('C', 'CH01', D, 0, false), openedAt: `${D}T12:00:00.000Z` },
      { ...ca('E', 'CH02', D, 400_000), byPayment: [tm(400_000)] },
      ca('F', 'CH03', '2026-12-19', 1),
    ];
    const r = dataCompleteness({ date: D, stores: STORES, shifts });
    const ch01 = r.stores.find((s) => s.code === 'CH01')!;
    expect(ch01.shifts.map((x) => [x.shiftId, x.status, x.byPayment.map((m) => `${m.method}=${m.amount}`).join(',')])).toEqual([
      ['A', 'closed', 'TM=500000,CK=200000'], ['B', 'closed', 'CK=300000'], ['C', 'open', ''],
    ]);
    expect(ch01.byPayment).toEqual([ck(500_000), tm(500_000)]);
    expect(r.stores.find((s) => s.code === 'CH03')).toMatchObject({ status: 'missing', byPayment: [], shifts: [] });
    expect(r.byPayment).toEqual([tm(900_000), ck(500_000)]);
    expect(r.byPayment.reduce((a, m) => a + m.amount, 0)).toBe(r.revenue);
  });
});
