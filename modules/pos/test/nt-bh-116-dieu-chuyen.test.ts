// [2026-12-11 11:46 AM Võ Hoàng] NGHIEM-THU — NT-BH-116: test tính hàng thiếu cho đơn tạm + gợi ý nguồn (đóng góp)
import { describe, expect, it } from 'vitest';
import { dueWithin, reserveOf, suggestTransfers, type SuggestInput } from '../api/domain/transfer-suggest.js';

const NOW = '2026-12-11T09:30:00.000Z';
const h = (x: number) => new Date(new Date(NOW).getTime() + x * 3_600_000).toISOString();
const m = (o: Record<string, Record<string, number>>) => new Map(Object.entries(o).map(([b, s]) => [b, new Map(Object.entries(s))]));
const base = (over: Partial<SuggestInput> = {}): SuggestInput => ({
  now: NOW, horizonHours: 5, coverDays: 5,
  branches: [{ code: 'TT', name: 'Tuệ Tĩnh', level: 'shop' }, { code: 'CG', name: 'Cầu Giấy', level: 'shop' }, { code: 'KT', name: 'Kho tổng', level: 'branch' }],
  orders: [
    { code: 'OL1', branch: 'TT', dueAt: h(-1), lines: [{ sku: 'TRUNG', qty: 300 }] },
    { code: 'OL2', branch: 'TT', dueAt: h(4), lines: [{ sku: 'TRUNG', qty: 50 }, { sku: 'SUA', qty: 10 }] },
    { code: 'OL3', branch: 'TT', dueAt: h(8), lines: [{ sku: 'TRUNG', qty: 1000 }] },
    { code: 'OL4', branch: 'CG', dueAt: h(1), lines: [{ sku: 'TRUNG', qty: 20 }] },
  ],
  stock: m({ TT: { TRUNG: 30, SUA: 100 }, CG: { TRUNG: 200 }, KT: { TRUNG: 500 } }),
  sold7: m({ TT: { TRUNG: 98 }, CG: { TRUNG: 70 } }),
  names: new Map([['TRUNG', { name: 'Trứng gà', unit: 'Quả' }], ['SUA', { name: 'Sữa tươi', unit: 'Hộp' }]]),
  ...over,
});

describe('NT-BH-116 — hàng thiếu cho đơn tạm', () => {
  it('đơn tới hạn trong khung: quá giờ tính ngay, ngoài khung bỏ', () => {
    expect(dueWithin(base().orders, NOW, 5).map((o) => o.code)).toEqual(['OL1', 'OL2', 'OL4']);
    expect(dueWithin(base().orders, NOW, 10).map((o) => o.code)).toEqual(['OL1', 'OL2', 'OL3', 'OL4']);
    expect(reserveOf(98, 5)).toBe(70);
    expect(reserveOf(10, 5)).toBe(8);
    expect(reserveOf(0, 5)).toBe(0);
  });

  it('thiếu = đơn tạm + dự trữ − tồn; nguồn dư nhiều trước (kho tổng), nơi xuất giữ đơn tạm + dự trữ của mình', () => {
    const rows = suggestTransfers(base());
    const trung = rows.find((r) => r.branch === 'TT' && r.sku === 'TRUNG')!;
    expect(trung).toMatchObject({ orderQty: 350, orderCodes: ['OL1', 'OL2'], sold7: 98, reserve: 70, need: 420, available: 30, short: 390, uncovered: 0, name: 'Trứng gà' });
    expect(trung.sources.map((s) => [s.branch, s.spare, s.suggest])).toEqual([['KT', 500, 390], ['CG', 130, 0]]);
    expect(trung.sources[0]!.isHub).toBe(true);
    expect(rows[0]).toBe(trung);
    expect(rows.find((r) => r.sku === 'SUA')).toMatchObject({ short: 0, sources: [] });
    expect(rows.find((r) => r.branch === 'CG')).toMatchObject({ orderQty: 20, short: 0 });
  });

  it('nguồn không đủ → chia lần lượt, phần còn lại là chưa có nguồn', () => {
    const rows = suggestTransfers(base({ horizonHours: 10, stock: m({ TT: { TRUNG: 0 }, CG: { TRUNG: 200 }, KT: { TRUNG: 500 } }) }));
    const trung = rows.find((r) => r.branch === 'TT' && r.sku === 'TRUNG')!;
    expect(trung).toMatchObject({ need: 1420, short: 1420 });
    expect(trung.sources.map((s) => s.suggest)).toEqual([500, 130]);
    expect(trung.uncovered).toBe(790);
  });

  it('dự trữ 0 ngày: chỉ tính đơn tạm', () => {
    const trung = suggestTransfers(base({ coverDays: 0 })).find((r) => r.branch === 'TT' && r.sku === 'TRUNG')!;
    expect(trung).toMatchObject({ reserve: 0, need: 350, short: 320 });
  });
});
