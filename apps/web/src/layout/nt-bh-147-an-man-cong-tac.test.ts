// [2026-12-25 10:04 AM Võ Hoàng] NGHIEM-THU — NT-BH-147 T12/T13: màn có công tắc tính năng đang tắt không có ở menu, ô tìm màn (đóng góp)
import { describe, expect, it } from 'vitest';
import type { MenuItem } from '@ketoan/contracts';
import { SCREENS } from '@/screens';
import { boManTat } from './menu';
import { timChucNang } from './MenuSearch';

const MENU: MenuItem[] = [
  { key: 'mod-pos', label: 'Bán hàng', children: [
    { key: 'pos-don-ban', label: 'Đơn bán máy POS', path: '/app/pos/don-ban', code: 'BH13' },
    { key: 'pos-don-online', label: 'Đơn online', path: '/app/pos/don-online', code: 'BH30' },
  ] },
  { key: 'mod-x', label: 'Nhóm chỉ có BH30', children: [{ key: 'x', label: 'Đơn online', path: '/app/pos/don-online', code: 'BH30' }] },
];
const duong = (ds: { path?: string }[]) => ds.map((x) => x.path);

describe('NT-BH-147 — BH30 đi theo công tắc BH17 "Đơn online (bot / lập tay) chờ ở máy bán"', () => {
  it('màn BH30 khai công tắc bizcity.pos.feature_online_orders', () => {
    expect(SCREENS.find((s) => s.code === 'BH30')?.feature).toBe('bizcity.pos.feature_online_orders');
  });
  it('tắt: BH30 mất khỏi menu (nhóm chỉ còn BH30 thì bỏ cả nhóm), ô tìm màn không ra theo mã / tên', () => {
    const m = boManTat(MENU, new Set(['/app/pos/don-online']));
    expect(m.map((g) => g.key)).toEqual(['mod-pos']);
    expect(duong(m[0]!.children!)).toEqual(['/app/pos/don-ban']);
    expect(timChucNang(m, 'BH30')).toEqual([]);
    expect(timChucNang(m, 'don online')).toEqual([]);
  });
  it('bật: menu như cũ, tìm ra BH30', () => {
    const m = boManTat(MENU, new Set());
    expect(m).toBe(MENU);
    expect(duong(timChucNang(m, 'BH30'))).toEqual(['/app/pos/don-online']);
  });
});
