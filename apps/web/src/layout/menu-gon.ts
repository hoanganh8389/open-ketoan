// [2026-11-05 11:50 PM Nguyễn Văn Thủy] MENU — bố trí gọn: nhóm theo việc, thẻ đầu trang, báo cáo gom một trang (đóng góp)
// [2026-11-11 12:00 AM Nguyễn Văn Thủy] MENU — xếp lại theo phân hệ kế toán chuẩn (Tiền mặt … Số dư ban đầu), việc chưa có ghi "đang phát triển", nhóm Phần riêng gắn thêm, Thiết lập ra khỏi menu trái (đóng góp)
// [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — bỏ bảng bố trí viết tay GON_DEFS: nhóm menu, mục bung, thẻ, báo cáo dựng từ màn khai báo (đóng góp)
/**
 * MENU GỌN dựng từ MÀN của giao diện (src/screens): nhóm menu trái = tệp screens/<nhóm>.ts; màn xếp theo section → order;
 * zone "reports" = mục báo cáo của nhóm (trang /bao-cao); `tabs` của nhóm = thẻ đầu trang; `hidden` = không hiện ở menu trái (Hệ thống mở bằng bánh răng).
 * Tên, mã, quyền Xem của từng màn cũng ở đó (menu.ts dựng, đã lọc theo quyền). Mục add-in chưa có màn khai vào mục "Khác" của Hệ thống.
 */
import type { MenuItem } from '@ketoan/contracts';
import { isSection } from './menu-helpers';
import { AREAS, SCREENS, XEM_NEN, placementsOf } from '../screens';

export interface GonResolvedSection { label?: string; items: MenuItem[]; soon?: string[] }
export interface GonGroup {
  key: string;
  label: string;
  icon: string;
  /** Mô tả và màu của ô trên trang Tổng quan. */
  description: string;
  color: string;
  /** Phân hệ ứng với nhóm: lấy sơ đồ quy trình chi tiết và thẻ Trụ cột ở trang chủ nhóm. */
  module?: string;
  homeLabel?: string;
  rieng?: boolean;
  an?: boolean;
  home: string;
  the: MenuItem[];
  sections: GonResolvedSection[];
  reports: GonResolvedSection[];
}

export const REPORT_PAGE = '/bao-cao';
export const groupHome = (key: string) => `/nhom/${key}`;
/** Nhóm Hệ thống: ở menu trái và nút bánh răng; màn chưa xếp nhóm nào cũng vào đây. */
export const THIET_LAP = 'he-thong';
export const DANG_PHAT_TRIEN = 'đang phát triển';
/** true: ẩn mọi mục "đang phát triển" khỏi menu, trang nhóm, sơ đồ; xem đủ ở trang DANG_PHAT_TRIEN_PAGE (khai ở sapCo của phân hệ trong sổ). */
export const AN_DANG_PHAT_TRIEN = true;
export const DANG_PHAT_TRIEN_PAGE = '/dang-phat-trien';

/** Màn mở được nhưng không liệt kê ở menu (anMenu: lập phiếu mở từ danh sách) mà người dùng có quyền — sơ đồ quy trình vẫn hiện nút. */
export const moDuocNgoaiMenu = (menu: MenuItem[]): string[] => {
  const flat = flatten(menu);
  return SCREENS.filter((s) => s.hidden && flat.has(s.path)).map((s) => s.path);
};

/** Mọi màn người dùng được thấy, theo đường dẫn (một màn khai ở nhiều phân hệ thì lấy lần đầu). */
function flatten(menu: MenuItem[]): Map<string, MenuItem> {
  const flat = new Map<string, MenuItem>();
  const add = (m: MenuItem) => { if (m.path && !isSection(m) && !flat.has(m.path)) flat.set(m.path, m); };
  for (const g of menu) { add(g); g.children?.forEach(add); }
  return flat;
}

/**
 * Ghép sổ với menu người dùng được thấy: bỏ màn không có quyền, màn sổ chưa xếp vào mục Khác của Hệ thống.
 * Nhóm không có màn nào người dùng mở được thì bỏ. `phanRieng` = false: bỏ nhóm Phần riêng (đơn vị không dùng lớp gắn thêm).
 */
export function buildGon(menu: MenuItem[], phanRieng = true): GonGroup[] {
  const flat = flatten(menu);
  const placed = new Set<string>(SCREENS.map((s) => s.path)); // đường dẫn chính của mọi màn đã có chỗ (bản có tham số hiện ở menu)
  const viTri = SCREENS.filter((s) => !s.hidden).flatMap(placementsOf);
  const groups: GonGroup[] = AREAS.map((p) => {
    const cua = viTri.filter((v) => v.area === p.key).sort((a, b) => a.order - b.order);
    for (const v of cua) placed.add(v.path);
    const khu = (baoCao: boolean): GonResolvedSection[] => {
      const nhom = new Map<string, MenuItem[]>();
      for (const v of cua.filter((x) => (x.zone === 'reports') === baoCao)) {
        const it = flat.get(v.path);
        if (!nhom.has(v.section)) nhom.set(v.section, []);
        if (it) nhom.get(v.section)!.push(it);
      }
      return [...nhom].map(([label, items]) => ({ label: label || undefined, items })).filter((s) => s.items.length);
    };
    return {
      key: p.key, label: p.name, icon: p.icon, description: p.description, color: p.color, module: p.module, homeLabel: p.homeLabel, rieng: p.private, an: p.hidden,
      home: groupHome(p.key),
      the: (p.tabs ?? []).flatMap((x) => { const it = flat.get(x); return it ? [it] : []; }),
      sections: khu(false),
      reports: khu(true),
    };
  });
  const khac = [...flat.values()].filter((m) => !placed.has(m.path!) && m.path !== '/');
  // [2026-12-23 11:20 AM kiennt] MENU — Hệ thống đã có mục Khác thì gộp vào, không tạo mục trùng tên (trùng key: rê sang nhóm khác còn sót mục Khác) (đóng góp)
  const heThong = groups.find((g) => g.key === THIET_LAP);
  if (khac.length && heThong) {
    const mucKhac = heThong.sections.find((s) => s.label === 'Khác');
    if (mucKhac) mucKhac.items.push(...khac);
    else heThong.sections.push({ label: 'Khác', items: khac });
  }
  // [2026-12-26 06:15 PM Nguyễn Văn Thủy] PHAN-QUYEN — nhóm chỉ có màn tra cứu chung (quyền nền) thì ẩn, trừ nhóm Danh mục; màn công khai (không gác) vẫn giữ nhóm (đóng góp)
  const coMan = (g: GonGroup) => [...g.sections, ...g.reports].some((s) => s.items.some((i) => g.key === 'danh-muc' || i.permission !== XEM_NEN));
  return groups.filter((g) => coMan(g) && (phanRieng || !g.rieng));
}

/** Nhóm hiện ở menu trái và trang Tổng quan (bỏ nhóm ẩn như Thiết lập). */
export const nhomHien = (groups: GonGroup[]) => groups.filter((g) => !g.an);

const bare = (path: string) => path.split('?')[0]!;
/** Độ khớp của một đường dẫn mục với màn đang mở: dài hơn là khớp sát hơn, 0 là không khớp. */
export const matchLen = (path: string | undefined, pathname: string) => {
  if (!path) return 0;
  const p = bare(path);
  return pathname === p || pathname.startsWith(`${p}/`) ? p.length : 0;
};

// [2026-11-11 12:00 AM Nguyễn Văn Thủy] khớp cả tham số trên địa chỉ: các mục cùng màn khác ?loai= không sáng cùng lúc (đóng góp)
/** Như matchLen nhưng xét cả tham số của mục (vd ?loai=order): mục có tham số chỉ khớp khi địa chỉ có đúng tham số đó và khớp sát hơn mục không tham số. */
export const matchHere = (path: string | undefined, pathname: string, search: string) => {
  const n = matchLen(path, pathname);
  const q = n && path ? path.split('?')[1] : undefined;
  if (!q) return n;
  const cur = new URLSearchParams(search);
  for (const [k, v] of new URLSearchParams(q)) if (cur.get(k) !== v) return 0;
  return n + 1;
};

const groupPaths = (g: GonGroup) => [g.home, ...[...g.sections, ...g.reports].flatMap((s) => s.items.map((i) => i.path))];

/** Nhóm chứa màn đang mở; nhóm đang chọn được ưu tiên nếu cũng chứa màn đó (một màn có thể ở nhiều nhóm). */
export function groupOfPath(groups: GonGroup[], pathname: string, search: string, current?: string): GonGroup | undefined {
  if (pathname === REPORT_PAGE) {
    const nhom = new URLSearchParams(search).get('nhom');
    return groups.find((g) => g.key === nhom);
  }
  const best = (g: GonGroup) => Math.max(0, ...groupPaths(g).map((p) => matchLen(p, pathname)));
  const cur = groups.find((g) => g.key === current);
  if (cur && best(cur) > 0) return cur;
  let found: GonGroup | undefined;
  for (const g of groups) if (best(g) > (found ? best(found) : 0)) found = g;
  return found;
}

/** Số màn của nhóm (nghiệp vụ và báo cáo), màn lặp tính một lần. */
export const groupCount = (g: GonGroup) => new Set([...g.sections, ...g.reports].flatMap((s) => s.items.map((i) => i.path))).size;

/** Trang chủ phân hệ cũ / nhóm cũ chuyển sang trang chủ nhóm mới (liên kết cũ, thẻ còn nhớ trong phiên). */
export const OLD_HOME_ALIASES: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries({ 'ke-toan': 'tong-hop', quy: 'tien-mat', 'mua-hang': 'mua-hang', 'ban-hang': 'ban-hang', kho: 'kho', 'danh-muc': 'danh-muc', 'tai-san': 'tscd', thue: 'thue', 'he-thong': THIET_LAP, api: THIET_LAP, dev: THIET_LAP })
      .map(([mod, nhom]) => [`/app/${mod}`, groupHome(nhom)]),
  ),
  ...Object.fromEntries(Object.entries({ tien: 'tien-mat', quy: 'tien-mat', 'tai-san': 'tscd', 'cong-no': 'phan-rieng', 'tien-ich': THIET_LAP }).map(([cu, moi]) => [groupHome(cu), groupHome(moi)])),
};
