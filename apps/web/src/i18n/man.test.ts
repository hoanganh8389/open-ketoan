// [2026-12-20 12:43 AM Võ Hoàng] PHASE-047 — I18N đợt 3: tên màn / menu theo ngôn ngữ — vi đúng tên đang hiện, en dịch đủ, khoá không thừa (đóng góp)
import { describe, expect, it } from 'vitest';
import { makeT } from '@bizcity/web-shell/i18n';
import type { MenuItem } from '@ketoan/contracts';
import { boChu, CHU_MAN, CHU_MODULE } from './chu';
import { dichMenu, khoaMan, tenMucDich, type MucMenu } from '@/layout/dichMenu';

// Menu module (import.meta.glob ở sdk-modules.ts) chỉ gom khi có window: dựng menu như trên trình duyệt.
(globalThis as { window?: unknown }).window ??= globalThis;
const { CORE_MENU } = await import('@/layout/menu');

const { catalogs } = boChu('vi');
const tVi = makeT('vi', catalogs);
const tEn = makeT('en', catalogs);
const phang = (ds: MenuItem[], nhom?: string): { m: MucMenu; nhom: string }[] =>
  ds.flatMap((m) => [{ m, nhom: nhom ?? m.key }, ...phang(m.children ?? [], nhom ?? m.key)]);
const tatCa = phang(CORE_MENU);
// Module chưa khai labelKey (đang có người giữ): tên giữ tiếng Việt ở mọi ngôn ngữ.
const CHUA_DICH = new Set(['mod-nhan-su', 'mod-tra-cuu']);

describe('danh mục tên màn (vùng man)', () => {
  it('vi và en cùng khoá, không ô trống', () => {
    expect(Object.keys(CHU_MAN.en).sort()).toEqual(Object.keys(CHU_MAN.vi).sort());
    for (const [k, v] of Object.entries(CHU_MAN.en)) expect(v.trim(), k).not.toBe('');
    for (const [mod, m] of Object.entries(CHU_MODULE)) {
      expect(Object.keys(m.en).sort(), mod).toEqual(Object.keys(m.vi).sort());
      for (const [k, v] of Object.entries(m.en)) expect(v.trim(), `${mod}:${k}`).not.toBe('');
    }
  });

  it('mọi mục menu có tên trong danh mục, và tên vi đúng tên đang hiện', () => {
    const thieu: string[] = [];
    const lech: string[] = [];
    for (const { m, nhom } of tatCa) {
      if (CHUA_DICH.has(nhom)) continue;
      const s = tenMucDich(m, tVi);
      if (s === undefined) thieu.push(m.key);
      else if (s !== m.label) lech.push(`${m.key}: "${s}" ≠ "${m.label}"`);
    }
    expect(thieu).toEqual([]);
    expect(lech).toEqual([]);
  });

  it('danh mục không có khoá thừa (mục menu đã bỏ thì bỏ khoá)', () => {
    const dung = new Set(tatCa.flatMap(({ m }) => [khoaMan(m.key), ...(m.code ? [`${khoaMan(m.key)}.${m.code.toLowerCase()}`] : [])]));
    expect(Object.keys(CHU_MAN.vi).filter((k) => !dung.has(`man:${k}`))).toEqual([]);
  });

  it('module khai labelKey cho mọi mục menu của mình', () => {
    // Màn của module SDK nằm dưới /app/<module>/: bản dịch ở catalog của module (khoaDich trong Sổ chức năng → labelKey).
    const thieu = tatCa.filter(({ m, nhom }) => m.path?.startsWith('/app/') && !CHUA_DICH.has(nhom) && !m.labelKey && !m.key.includes('@')).map(({ m }) => m.key);
    expect(thieu).toEqual([]);
  });
});

describe('dichMenu', () => {
  it('tiếng Việt: trả nguyên menu', () => {
    expect(dichMenu(CORE_MENU, tVi, 'vi')).toBe(CORE_MENU);
  });

  it('tiếng Anh: mục lõi, mục trùng key, nhóm và mục module đều dịch; menu gốc không đổi', () => {
    const en = phang(dichMenu(CORE_MENU, tEn, 'en'));
    const ten = (path: string) => en.find(({ m }) => m.path === path)?.m.label;
    expect(ten('/kho/chuyen-kho')).toBe('Stock transfer');
    expect(ten('/bao-cao/chuyen-kho')).toBe('Internal transfer ledger');
    // [2026-12-30 08:58 AM Nguyễn Văn Thủy] VFER-D1 — mục Đơn bán máy POS (BH13) đã gộp vào Bán hàng (Đ3): không còn mục menu riêng (đóng góp)
    expect(en.find(({ m }) => m.key === 'mod-pos')?.m.label).toBe('POS retail');
    expect(en.filter(({ m, nhom }) => !CHUA_DICH.has(nhom) && /[ăâđêôơưạảãáàặẳẵắằậẩẫấầẹẻẽéèệểễếềịỉĩíìọỏõóòộổỗốồợởỡớờụủũúùựửữứừỵỷỹýỳ]/i.test(m.label)).map(({ m }) => m.key)).toEqual([]);
    expect(phang(CORE_MENU).map(({ m }) => m.label)).toEqual(tatCa.map(({ m }) => m.label));
  });

  it('mục lạ (add-in, ứng dụng kết nối) giữ tên', () => {
    expect(dichMenu([{ key: 'app-khac', label: 'Ứng dụng X', path: '/ung-dung/khac' }], tEn, 'en')[0]?.label).toBe('Ứng dụng X');
  });
});
