// [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — menu lõi dựng từ màn của giao diện (src/screens), bỏ menu.ts của từng phân hệ (đóng góp)
/**
 * MENU LÕI = MÀN CỦA GIAO DIỆN (src/screens/<nhóm menu>.ts): tên, mã, đường dẫn, quyền Xem của mọi màn,
 * không khai ở src/phan-he/<key>/menu.ts nữa. Nhóm = phân hệ máy chủ (ẩn theo phân hệ đang bật); bố trí menu trái ở menu-gon.ts.
 * Add-in gắn thêm mục qua manifest.menu + menuParent (mặc định nhóm Hệ thống → mục "Khác" của menu trái).
 */
import { WEB_MODULES, type WebModule } from '../phan-he';
import type { MenuItem } from '@ketoan/contracts';
import { moDuoc } from '../phan-he/xem-them';
import { buildMenu, moduleGroupKey } from '../screens';

export { SECTION_PREFIX, isSection } from './menu-helpers';

/** Tên nhóm = tên phân hệ giao diện cùng mã, không có thì giữ mã. */
export const tenNhom = (key: string) => WEB_MODULES.find((m) => m.key === key)?.label ?? key;

/** Menu chung: mỗi phân hệ máy chủ một nhóm, mục theo thứ tự khai ở src/screens. */
export const CORE_MENU: MenuItem[] = buildMenu(tenNhom);

/** Phân hệ phía giao diện (trang Tổng quan, menu điện thoại): khai ở src/phan-he/<key>/manifest.ts. */
export type AppModule = WebModule;
export const MODULES: AppModule[] = WEB_MODULES;

/** Nhóm menu của một phân hệ máy chủ (key nhóm = mod-<`module` của màn>). */
export function moduleMenu(menu: MenuItem[], moduleKey: string): MenuItem[] {
  return menu.filter((g) => g.key === moduleGroupKey(moduleKey));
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
    .filter((m) => moDuoc(can, m.permission, m.path)) // [2026-12-29 12:07 PM Johnny Chu - Chu Hoàng Anh] L2-02 — màn có quyền mở thêm (XEM_THEM)
    .map((m) => (m.children ? { ...m, children: filterMenu(m.children, can) } : m))
    .filter((m) => !m.children || m.children.length > 0);
}

// [2026-12-25 10:04 AM Võ Hoàng] NGHIEM-THU — NT-BH-147: bỏ màn có công tắc tính năng đang tắt (đóng góp)
/** Bỏ các mục có đường dẫn trong `tat` (màn có công tắc tính năng đang tắt); nhóm cha rỗng thì bỏ luôn. */
export function boManTat(menu: MenuItem[], tat: ReadonlySet<string>): MenuItem[] {
  if (!tat.size) return menu;
  return menu
    .filter((m) => !m.path || !tat.has(m.path))
    .map((m) => (m.children ? { ...m, children: boManTat(m.children, tat) } : m))
    .filter((m) => !m.children || m.children.length > 0);
}

/** Gộp mục menu của add-in vào nhóm cha (mặc định Hệ thống). */
export function mergeAddInMenu(core: MenuItem[], addins: AddInManifestDto[]): MenuItem[] {
  const menu = core.map((m) => ({ ...m, children: m.children ? [...m.children] : undefined }));
  for (const a of addins) {
    if (!a.menu?.length) continue;
    const parent = menu.find((m) => m.key === moduleGroupKey(a.menuParent ?? 'he-thong')) ?? menu.find((m) => m.key === moduleGroupKey('he-thong'));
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
