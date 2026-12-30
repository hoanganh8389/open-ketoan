// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — gom màn của mọi nhóm menu: menu trái, tên màn, trang phân hệ, Bàn làm việc đọc từ đây (đóng góp)
/**
 * ============================================================================================================================
 * MÀN CỦA GIAO DIỆN (SCREENS) — gom các tệp screens/<nhóm menu>.ts
 * ----------------------------------------------------------------------------------------------------------------------------
 * Thêm màn: khai vào tệp nhóm menu (path, code, chỗ menu, actions → mã quyền); mã quyền phải có ở modules/phan-quyen/permissions.
 * Trang dùng: useScreenActions('<id màn>') → { create: true, approve: false, … } theo quyền của người đăng nhập (lib/screenActions.ts).
 * Hàm thuần, import tĩnh (vite.config.ts dùng chung để xuất /erp-menu.json).
 * ============================================================================================================================
 */
import type { MenuItem } from '@ketoan/contracts';
import type { Area, AreaFile, Placement, Screen } from './types';
import { traCuu } from './tra-cuu';
import { tienMat } from './tien-mat';
import { tienGui } from './tien-gui';
import { muaHang } from './mua-hang';
import { banHang } from './ban-hang';
import { kho } from './kho';
import { ccdc } from './ccdc';
import { tscd } from './tscd';
import { nhanSu } from './nhan-su';
import { thue } from './thue';
import { tongHop } from './tong-hop';
import { nganSach } from './ngan-sach';
import { phanTich } from './phan-tich';
import { danhMuc } from './danh-muc';
import { soDu } from './so-du';
import { phanRieng } from './phan-rieng';
import { heThong } from './he-thong';

export type * from './types';

// ─── Dữ liệu ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const AREA_FILES: readonly AreaFile[] = [traCuu, tienMat, tienGui, muaHang, banHang, kho, ccdc, tscd, nhanSu, thue, tongHop, nganSach, phanTich, danhMuc, soDu, phanRieng, heThong].sort((a, b) => a.area.order - b.area.order);
/** Nhóm menu trái theo thứ tự. */
export const AREAS: readonly Area[] = AREA_FILES.map((f) => f.area);
/** Mọi màn đang dùng (bỏ màn đã ngừng). */
export const SCREENS: readonly Screen[] = AREA_FILES.flatMap((f) => f.screens).filter((s) => s.status !== 'retired');

const byId = new Map(SCREENS.map((s) => [s.id, s]));
const byPath = new Map<string, Screen>();
for (const s of SCREENS) for (const p of [s.path, s.menuPath]) if (p && !byPath.has(p)) byPath.set(p, s);
export const screenById = (id: string): Screen | undefined => byId.get(id);
/** Màn của một đường dẫn (khớp đúng, kể cả tham số). */
export const screenByPath = (path: string): Screen | undefined => byPath.get(path);

// ─── Quyền ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Quyền để THẤY màn: nút read; danh mục chưa khai read → catalog:read; public / không khai → ai đăng nhập cũng thấy. */
export const viewPermission = (s: Screen): string | undefined => s.actions.read?.permission ?? (s.kind === 'catalog' ? 'catalog:read' : undefined);
// [2026-12-26 06:15 PM Nguyễn Văn Thủy] PHAN-QUYEN — màn tra cứu chung (quyền nền ai cũng có) không tính là phần việc của vị trí (đóng góp)
/** Quyền xem nền: mọi thành viên đều có để tra danh mục trong form. Màn chỉ gác bằng quyền này là màn tra cứu chung. */
export const XEM_NEN = 'catalog:read';
/** Màn thuộc phần việc của người dùng: có khoá xem riêng, hoặc làm được một thao tác ghi trên màn. Màn ẩn không tính. */
export const laManCuaToi = (s: Screen, co: (p: string) => boolean): boolean => {
  if (s.hidden) return false;
  const xem = viewPermission(s);
  if (xem && xem !== XEM_NEN) return co(xem);
  return Object.values(s.actions).some((a) => a.kind !== 'read' && !!a.permission && a.permission !== XEM_NEN && co(a.permission));
};

// ─── Menu ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Mọi chỗ hiện của màn (chỗ chính trước), kèm đường dẫn và tên mục menu. */
export const placementsOf = (s: Screen): (Placement & { path: string; name: string })[] => [
  { area: s.area, section: s.section, order: s.order, zone: s.zone, path: s.menuPath ?? s.path, name: s.menuName ?? s.name },
  ...(s.alsoIn ?? []).map((p) => ({ ...p, path: p.path ?? s.path, name: p.name ?? s.name })),
];
/** Khoá nhóm menu của một phân hệ máy chủ (bản dịch: `<module>:menu.group`, phân hệ lõi `man:mod_<module>`). */
export const moduleGroupKey = (module: string): string => `mod-${module}`;

/** Menu theo phân hệ máy chủ (để ẩn theo phân hệ đang bật), bỏ màn off-menu; mỗi đường dẫn một mục. */
export function buildMenu(groupName: (module: string) => string = (m) => m): MenuItem[] {
  const groups = new Map<string, MenuItem[]>();
  const seen = new Set<string>();
  for (const s of SCREENS.filter((x) => x.status !== 'off-menu')) {
    const key = s.menuKey ?? s.id;
    const permission = viewPermission(s);
    // Đường dẫn chính cũng là một mục (mở được, có quyền) dù menu hiện bản có tham số (menuPath).
    placementsOf(s).concat({ area: s.area, section: s.section, order: s.order, path: s.path, name: s.name }).forEach((p, i) => {
      if (seen.has(p.path)) return;
      seen.add(p.path);
      const item: MenuItem & { labelKey?: string } = {
        key: p.menuKey ?? (i ? `${key}@${p.path}` : key), label: p.name, path: p.path, code: s.code,
        ...(permission && { permission }), ...(s.i18nKey && p.name === s.name && { labelKey: s.i18nKey }),
      };
      groups.set(s.module, [...(groups.get(s.module) ?? []), item]);
    });
  }
  return [...groups].map(([module, children]) => ({ key: moduleGroupKey(module), label: groupName(module), children }));
}
