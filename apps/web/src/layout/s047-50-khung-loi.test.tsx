// [2026-12-22 02:17 PM Võ Hoàng] S047-50 — test viết trước mã: ô tìm chức năng dùng searchMenu của nav-kit (kết quả như cũ), thẻ dùng hàm thuần của dock-kit, kho cửa sổ là createDockStore của lõi, chữ của khung qua t(), thẻ hiện trạng thái và lý do từ máy chủ (đóng góp)
import { describe, expect, it, vi } from 'vitest';

// Bộ nhớ trình duyệt và cửa sổ giả (môi trường test là node), như bl-21.
vi.hoisted(() => {
  const m = new Map<string, string>();
  const kho = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k) };
  const g = globalThis as Record<string, unknown>;
  g.localStorage = kho;
  g.sessionStorage = kho;
  const win: Record<string, unknown> = { addEventListener: () => undefined, removeEventListener: () => undefined, location: { pathname: '/' } };
  win.parent = win;
  g.window = win;
  g.document = { addEventListener: () => undefined, visibilityState: 'visible' };
});

import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider, makeT } from '@bizcity/web-shell/i18n';
import type { MenuItem } from '@ketoan/contracts';
import { boChu } from '@/i18n/chu';
import { CORE_MENU, flattenMenu } from './menu';
import { dichMenu, type MucMenu } from './dichMenu';
import { MenuSearch, timChucNang } from './MenuSearch';
import { dongCacThe, tenTheTu } from './TabWorkspace';
import { coPhieuDo, khoCuaSo, restoreDock } from './WindowDock';
import { CHU_KHUNG } from './khung-messages';
import { ChipTrangThaiThe, datTrangThaiThe, docTrangThaiThe, trangThaiTuLyDo } from '@/lib/trang-thai-the';
import { MemoryRouter } from 'react-router-dom';

/** Bản tìm cũ (trước S047-50), đông cứng làm mốc so: kết quả mới phải y hệt. */
function timCu(items: MenuItem[], text: string, toiDa = 8) {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const q = fold(text.trim());
  if (!q) return [];
  const goc = new Map<string, string>();
  for (const m of items) for (const c of (m.children ?? []) as MucMenu[]) if (c.path && c.labelGoc && !goc.has(c.path)) goc.set(c.path, c.labelGoc);
  const digits = /^\d+$/.test(q);
  return flattenMenu(items)
    .filter((x) => { const code = fold(x.code ?? ''); return digits ? code.replace(/^\D+/, '').startsWith(q) : code.includes(q) || fold(x.label).includes(q) || fold(goc.get(x.path) ?? '').includes(q); })
    .sort((a, b) => (digits ? (a.code ?? '').length - (b.code ?? '').length : 0))
    .slice(0, toiDa);
}
const tEn = makeT('en', boChu('en').catalogs);
const tVi = makeT('vi', boChu('vi').catalogs);
const MENU_VI = dichMenu(CORE_MENU, tVi, 'vi');
const MENU_EN = dichMenu(CORE_MENU, tEn, 'en');
const CAU = ['kho', 'thue', 'hoa don', '6', '65', '1', 'acc', 'mua', 'chuyển kho', 'stock', 'sổ', 'ban hang', 'zzz', 'KHO0', ' phiếu '];

describe('S047-50 — ô tìm chức năng dùng searchMenu của lõi, kết quả như cũ', () => {
  it('S047-50 tìm menu: mọi câu tra cho cùng kết quả, cùng thứ tự với bản cũ (tiếng Việt và tiếng Anh)', () => {
    for (const menu of [MENU_VI, MENU_EN]) for (const q of CAU) expect(timChucNang(menu, q), q).toEqual(timCu(menu, q));
  });
  it('S047-50 tìm menu: "kho" ra đúng 8 kết quả (giới hạn như cũ)', () => {
    expect(timChucNang(MENU_VI, 'kho')).toHaveLength(8);
    expect(timChucNang(MENU_VI, 'kho', 3)).toHaveLength(3);
  });
  it('S047-50 ô tìm gọi searchMenu của @bizcity/web-shell/nav-kit, không giữ bản lọc riêng', () => {
    const src = readFileSync(new URL('./MenuSearch.tsx', import.meta.url), 'utf8');
    expect(src).toMatch(/import \{[^}]*searchMenu[^}]*\} from '@bizcity\/web-shell\/nav-kit'/);
    expect(src).not.toMatch(/normalize\('NFD'\)/);
  });
  it('S047-50 ô tìm theo ngôn ngữ: chữ gợi ý, nhãn đọc màn hình qua t()', () => {
    const ve = (locale: 'vi' | 'en') => renderToStaticMarkup(h(I18nProvider, { initial: boChu(locale) }, h(MemoryRouter, null, h(MenuSearch, { items: MENU_VI }))));
    expect(ve('vi')).toContain('placeholder="Tìm chức năng (Ctrl+K)"');
    expect(ve('en')).toContain('placeholder="Find a function (Ctrl+K)"');
    expect(ve('en')).toContain('aria-label="Find a function by code or name"');
  });
});

describe('S047-50 — thẻ dùng hàm thuần của dock-kit, hành vi như cũ', () => {
  const the = (...p: string[]) => p.map((pathname, i) => ({ pathname, search: i === 2 ? '?x=1' : '', key: i }));
  it('S047-50 đóng thẻ đang xem: sang thẻ bên phải, hết thì bên trái, không còn thì về Tổng quan; giữ tham số của thẻ đích', () => {
    expect(dongCacThe(the('/a', '/b', '/c'), (t) => t.pathname !== '/b', '/b')).toEqual({ tabs: the('/a', '/b', '/c').filter((t) => t.pathname !== '/b'), dong: ['/b'], toi: '/c?x=1' });
    expect(dongCacThe(the('/a', '/b'), (t) => t.pathname !== '/b', '/b').toi).toBe('/a');
    expect(dongCacThe(the('/a'), () => false, '/a').toi).toBe('/');
    expect(dongCacThe(the('/a', '/b'), (t) => t.pathname !== '/b', '/a').toi).toBeUndefined();
  });
  it('S047-50 đang xem màn chưa thành thẻ (hộp hỏi khi đủ thẻ): đóng thẻ khác thì về Tổng quan như cũ', () => {
    expect(dongCacThe(the('/a', '/b'), (t) => t.pathname !== '/a', '/cho').toi).toBe('/');
  });
  it('S047-50 tên thẻ: tên của màn; màn con lấy tên màn cha + phần đuôi; không có thì không đặt tên', () => {
    const titles = new Map([['/', { label: 'Tổng quan' }], ['/mua-hang/nha-cung-cap', { label: 'Nhà cung cấp', code: 'MH05' }]]);
    expect(tenTheTu(titles, '/mua-hang/nha-cung-cap/NC%20001')).toEqual({ label: 'Nhà cung cấp · NC 001', code: 'MH05' });
    expect(tenTheTu(titles, '/')).toEqual({ label: 'Tổng quan' });
    expect(tenTheTu(titles, '/khong-co')).toBeUndefined();
  });
  it('S047-50 thẻ không còn tự viết moveTab / closeTabs / bỏ lệnh mở: dùng của dock-kit', () => {
    const src = readFileSync(new URL('./TabWorkspace.tsx', import.meta.url), 'utf8');
    expect(src).toMatch(/from '@bizcity\/web-shell\/dock-kit'/);
    expect(src).not.toMatch(/rest\.splice\(after/);
    expect(src).not.toMatch(/function boLenhMo/);
  });
});

describe('S047-50 — kho cửa sổ thanh dưới là createDockStore của lõi', () => {
  it('S047-50 cửa sổ chưa lưu ⇒ màn có phiếu dở; mở lại theo khoá; gỡ thì hết', () => {
    let moLai = 0;
    khoCuaSo.add({ id: 'w1', key: 'mh:9', label: 'Phiếu mua', tab: '/mua-hang/tong-hop?moi=order', minimized: true, dirty: true, minimize: () => undefined, restore: () => { moLai++; }, close: () => undefined });
    expect(coPhieuDo('/mua-hang/tong-hop')).toBe(true);
    restoreDock('mh:9');
    expect(moLai).toBe(1);
    khoCuaSo.remove('w1');
    expect(coPhieuDo('/mua-hang/tong-hop')).toBe(false);
  });
  it('S047-50 kho cửa sổ không tự viết danh sách / thứ tự / phát tin riêng', () => {
    const src = readFileSync(new URL('./WindowDock.tsx', import.meta.url), 'utf8');
    expect(src).toMatch(/createDockStore\(\)/);
    expect(src).not.toMatch(/^let wins: Win\[\]/m);
  });
});

describe('S047-50 — chữ của khung qua t(), thẻ hiện trạng thái từ máy chủ', () => {
  it('S047-50 vùng chữ khung: vi và en đủ khoá như nhau, đã nạp vào bộ chữ của app', () => {
    expect(Object.keys(CHU_KHUNG.en).sort()).toEqual(Object.keys(CHU_KHUNG.vi).sort());
    expect(tEn('khung:the.dong')).toBe(CHU_KHUNG.en['the.dong']);
    expect(tVi('khung:the.dong_khac')).toBe('Đóng các thẻ khác');
  });
  it('S047-50 lý do máy chủ (code, message, hint) ⇒ trạng thái thẻ: nhãn, lý do, bước tiếp, mã', () => {
    const tt = trangThaiTuLyDo({ code: 'STORE_DAY_NOT_POSTED', message: 'Ngày đã đóng nhưng chưa chuyển sổ.', hint: 'Nhờ kế toán trưởng cấp quyền chuyển.', help_code: 'SD-02' }, 'Đã đóng · Chưa chuyển');
    expect(tt).toEqual({ nhan: 'Đã đóng · Chưa chuyển', lyDo: 'Ngày đã đóng nhưng chưa chuyển sổ.', buocTiep: 'Nhờ kế toán trưởng cấp quyền chuyển.', ma: 'STORE_DAY_NOT_POSTED', muc: 'canh-bao' });
    expect(trangThaiTuLyDo({ code: 'X', message: 'Lỗi' }).nhan).toBe('X');
  });
  it('S047-50 màn đặt trạng thái cho thẻ của mình; bỏ thì hết', () => {
    datTrangThaiThe('/ban-hang/ngay', { nhan: 'Chờ ghi sổ', lyDo: 'Kernel chưa trả kết quả', muc: 'thong-tin' });
    expect(docTrangThaiThe('/ban-hang/ngay')?.nhan).toBe('Chờ ghi sổ');
    datTrangThaiThe('/ban-hang/ngay', undefined);
    expect(docTrangThaiThe('/ban-hang/ngay')).toBeUndefined();
  });
  it('S047-50 chip trên thẻ: có chữ (không chỉ màu), lý do + bước tiếp trong chú thích và chữ cho trình đọc màn hình, kèm mã', () => {
    const s = renderToStaticMarkup(h(ChipTrangThaiThe, { tt: { nhan: 'Đã đóng · Chưa chuyển', lyDo: 'Chưa có quyền chuyển', buocTiep: 'Nhờ kế toán trưởng', ma: 'SD-02', muc: 'canh-bao' } }));
    expect(s).toContain('>Đã đóng · Chưa chuyển<');
    expect(s).toContain('title="Chưa có quyền chuyển — Nhờ kế toán trưởng (SD-02)"');
    expect(s).toMatch(/<span class="ws-tab-sr"[^>]*>Chưa có quyền chuyển — Nhờ kế toán trưởng \(SD-02\)<\/span>/);
    expect(s).toContain('badge-warn');
  });
});
