// [2026-12-03 06:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-083: số liệu thẻ biểu đồ BH16 — top 10 xếp giảm, tỷ trọng %, giờ đủ dải, kỳ trống (đóng góp)
import { describe, expect, it } from 'vitest';
import { duGio, kyNhanh, thanhNgang } from '../web/screens/tong-quan/bieu-do.js';

type CN = { code: string; net: number };
const pick = { key: (x: CN) => x.code, label: (x: CN) => x.code, value: (x: CN) => x.net };

describe('NT-BH-083 — BH16 thẻ biểu đồ (C2)', () => {
  it('thanh ngang xếp giảm, lấy 10 dòng đầu, thanh lớn nhất dài 100 %', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ code: `CH${String(i + 1).padStart(2, '0')}`, net: (i + 1) * 100 }));
    const t = thanhNgang(rows, pick);
    expect(t).toHaveLength(10);
    expect(t.map((x) => x.key).slice(0, 3)).toEqual(['CH12', 'CH11', 'CH10']);
    expect(t[0]!.width).toBe(100);
    expect(t[9]!.width).toBeCloseTo((300 / 1200) * 100);
  });

  it('tỷ trọng tính trên tổng cả danh sách (không chỉ top), 1 chữ số lẻ; dòng ≤ 0 không vẽ', () => {
    const t = thanhNgang([{ code: 'A', net: 200 }, { code: 'B', net: 100 }, { code: 'C', net: 0 }, { code: 'D', net: -50 }], pick, 1);
    expect(t).toEqual([{ key: 'A', label: 'A', value: 200, width: 100, share: 66.7 }]);
  });

  it('kỳ trống / toàn ≤ 0 → không có thanh', () => {
    expect(thanhNgang([], pick)).toEqual([]);
    expect(thanhNgang([{ code: 'A', net: -1 }], pick)).toEqual([]);
  });

  it('cột giờ đủ dải từ giờ bán đầu tới giờ bán cuối, giờ trống = 0', () => {
    const g = duGio([{ hour: 9, orders: 2, total: 50 }, { hour: 12, orders: 1, total: 20 }, { hour: 23, orders: 0, total: 0 }]);
    expect(g.map((x) => x.hour)).toEqual([9, 10, 11, 12]);
    expect(g[1]).toEqual({ hour: 10, orders: 0, total: 0 });
    expect(duGio([])).toEqual([]);
    expect(duGio([{ hour: 8, orders: 0, total: 0 }])).toEqual([]);
  });
});

// [2026-12-14 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: nút kỳ nhanh thẻ Bán lẻ tại quầy (BH29) (đóng góp)
describe('NT-BH-123 — kỳ nhanh thẻ Bán lẻ tại quầy', () => {
  it('hôm nay / 7 / 28 ngày tính cả hôm nay; tháng này; quý này (qua đầu năm, qua tháng)', () => {
    expect(kyNhanh('hom-nay', '2026-12-14')).toEqual({ from: '2026-12-14', to: '2026-12-14' });
    expect(kyNhanh('7-ngay', '2026-03-02')).toEqual({ from: '2026-02-24', to: '2026-03-02' });
    expect(kyNhanh('28-ngay', '2026-01-10')).toEqual({ from: '2025-12-14', to: '2026-01-10' });
    expect(kyNhanh('thang', '2026-12-14')).toEqual({ from: '2026-12-01', to: '2026-12-14' });
    expect(kyNhanh('quy', '2026-12-14')).toEqual({ from: '2026-10-01', to: '2026-12-14' });
    expect(kyNhanh('quy', '2026-02-28')).toEqual({ from: '2026-01-01', to: '2026-02-28' });
    expect(kyNhanh('nam', '2026-12-14')).toEqual({ from: '2026-01-01', to: '2026-12-14' });
  });
});
