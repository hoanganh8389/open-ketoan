// [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — menu lõi dựng từ Sổ chức năng, bỏ menu.ts của từng phân hệ (đóng góp)
/**
 * MENU LÕI = SỔ CHỨC NĂNG (modules/phan-quyen/so-chuc-nang/*.json): tên, mã, đường dẫn, quyền Xem của mọi màn khai ở sổ,
 * không khai ở src/phan-he/<key>/menu.ts nữa. Nhóm = phân hệ máy chủ (ẩn theo phân hệ đang bật); bố trí menu trái ở menu-gon.ts.
 * Add-in gắn thêm mục qua manifest.menu + menuParent (mặc định nhóm Hệ thống → mục "Khác" của menu trái).
 */
import { WEB_MODULES, type WebModule } from '../phan-he';
import type { MenuItem } from '@ketoan/contracts';
import { dungMenu, khoaNhom } from './so-menu';
import { SO } from './so-chuc-nang';

export { SECTION_PREFIX, isSection } from './menu-helpers';

/** Tên nhóm = tên phân hệ giao diện cùng mã, không có thì giữ mã. */
export const tenNhom = (key: string) => WEB_MODULES.find((m) => m.key === key)?.label ?? key;

/** Menu chung: mỗi phân hệ máy chủ một nhóm, mục theo thứ tự của sổ. */
export const CORE_MENU: MenuItem[] = dungMenu(SO, tenNhom);

/** Phân hệ phía giao diện (trang Tổng quan, menu điện thoại): khai ở src/phan-he/<key>/manifest.ts. */
export type AppModule = WebModule;
export const MODULES: AppModule[] = WEB_MODULES;

/** Nhóm menu của một phân hệ máy chủ (key nhóm = mod-<`module` của chức năng trong sổ>). */
export function moduleMenu(menu: MenuItem[], moduleKey: string): MenuItem[] {
  return menu.filter((g) => g.key === khoaNhom(moduleKey));
}

/** Phân hệ chứa đường dẫn; phân hệ đang chọn được ưu tiên nếu nó cũng chứa đường dẫn đó. */
export function moduleOfPath(menu: MenuItem[], pathname: string, current?: string): string | undefined {
  const match = (path?: string) => Boolean(path && (path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`)));
  const has = (key: string) => moduleMenu(menu, key).some((g) => match(g.path) || g.children?.some((c) => match(c.path)));
  if (current && has(current)) return current;
  return MODULES.find((m) => has(m.key))?.key;
}

export interface AddInManifestDto {
  id: string;
  name: string;
  version: string;
  description: string;
  menu?: MenuItem[];
  menuParent?: string;
}

/** Bỏ các mục người dùng không có quyền; nhóm cha rỗng thì bỏ luôn. */
export function filterMenu(menu: MenuItem[], can: (permission: string) => boolean): MenuItem[] {
  return menu
    .filter((m) => !m.permission || can(m.permission))
    .map((m) => (m.children ? { ...m, children: filterMenu(m.children, can) } : m))
    .filter((m) => !m.children || m.children.length > 0);
}

/** Gộp mục menu của add-in vào nhóm cha (mặc định Hệ thống). */
export function mergeAddInMenu(core: MenuItem[], addins: AddInManifestDto[]): MenuItem[] {
  const menu = core.map((m) => ({ ...m, children: m.children ? [...m.children] : undefined }));
  for (const a of addins) {
    if (!a.menu?.length) continue;
    const parent = menu.find((m) => m.key === khoaNhom(a.menuParent ?? 'he-thong')) ?? menu.find((m) => m.key === khoaNhom('he-thong'));
    parent?.children?.push(...a.menu);
  }
  return menu;
}

/** Danh sách phẳng các chức năng đã có (dùng cho ô tìm chức năng); bỏ trùng đường dẫn. */
export function flattenMenu(menu: MenuItem[]): { label: string; path: string; code?: string; group: string }[] {
  const seen = new Set<string>();
  return menu.flatMap((m) =>
    (m.children ?? [])
      .filter((c) => c.path && !seen.has(c.path) && seen.add(c.path))
      .map((c) => ({ label: c.label, path: c.path!, code: c.code, group: m.label })),
  );
}
