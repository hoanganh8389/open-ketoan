// [2026-12-29 12:07 PM Johnny Chu - Chu Hoàng Anh] L2-02 — quyền mở thêm của màn module (BH31 cho người có pos:close-day)
import { describe, expect, it } from 'vitest';
import { filterMenu } from '../layout/menu';
import { moDuoc } from './xem-them';

const quyen = (...ds: string[]) => (p: string) => ds.includes(p);

describe('L2-02: màn BH31 mở được bằng pos:report hoặc pos:close-day', () => {
  it('Cửa hàng trưởng (pos:close-day, không pos:report) mở được BH31', () => {
    expect(moDuoc(quyen('pos:close-day', 'documents:read'), 'pos:report', '/app/pos/chot-ngay')).toBe(true);
  });
  it('người có pos:report vẫn mở được như cũ', () => {
    expect(moDuoc(quyen('pos:report'), 'pos:report', '/app/pos/chot-ngay')).toBe(true);
  });
  it('thu ngân (không quyền nào) không mở được; pos:close-day không mở màn khác', () => {
    expect(moDuoc(quyen('pos:sell'), 'pos:report', '/app/pos/chot-ngay')).toBe(false);
    expect(moDuoc(quyen('pos:close-day'), 'pos:report', '/app/pos/don-ban')).toBe(false);
  });
  it('menu: chỉ mục BH31 hiện với Cửa hàng trưởng, nhóm cha giữ lại', () => {
    const menu = [{ key: 'pos', label: 'POS', children: [
      { key: 'pos-don-ban', label: 'Đơn bán', path: '/app/pos/don-ban', permission: 'pos:report' },
      { key: 'pos-chot-ngay', label: 'Chốt ngày', path: '/app/pos/chot-ngay', permission: 'pos:report' },
    ] }];
    const ra = filterMenu(menu, quyen('pos:close-day'));
    expect(ra.map((m) => m.key)).toEqual(['pos']);
    expect(ra[0]!.children!.map((m) => m.key)).toEqual(['pos-chot-ngay']);
  });
});
