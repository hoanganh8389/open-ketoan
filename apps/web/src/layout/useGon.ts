// [2026-11-05 11:50 PM Nguyễn Văn Thủy] MENU — nhóm menu gọn theo quyền, phân hệ đang bật và màn đang mở (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { MenuItem } from '@ketoan/contracts';
import { useEnabledModules } from './useAppMenu';
import { buildGon, groupOfPath, type GonGroup } from './menu-gon';
import { usePhanRieng } from '@/lib/phanRieng';
import { useBoCuc } from './so-chuc-nang';
import { khoaNhom } from './so-menu';

// [2026-11-10 11:30 PM Nguyễn Văn Thủy] PHASE-026 — tắt lý do hạch toán thì ẩn màn Lý do – Tài khoản, Mặt hàng – Tài khoản khỏi menu (đóng góp)
// [2026-11-21 kiennt] NT-MH-005 — MH01 (danh sách NCC mua hàng) không lên menu, kể cả mục Khác: NCC ở DM13; đường dẫn vẫn mở được (đóng góp)
const REASON_PATHS = new Set(['/cau-hinh/ly-do', '/cau-hinh/nhom-hach-toan']);
const dropPaths = (items: MenuItem[], drop: Set<string>): MenuItem[] => items.filter((m) => !m.path || !drop.has(m.path)).map((m) => (m.children ? { ...m, children: dropPaths(m.children, drop) } : m));

const KEY = 'ketoan.gon';
const read = () => { try { return localStorage.getItem(KEY) ?? undefined; } catch { return undefined; } };

/** Nhóm menu người dùng được thấy: chỉ màn thuộc phân hệ đang bật. */
export function useGonGroups(menu: MenuItem[]): GonGroup[] {
  const enabled = useEnabledModules();
  const phanRieng = usePhanRieng();
  const so = useBoCuc();
  return useMemo(() => {
    // Nhóm menu = phân hệ máy chủ của chức năng (sổ): phân hệ tắt ở đơn vị thì màn của nó ẩn; Hệ thống luôn có.
    const visible = menu.filter((g) => !enabled || g.key === khoaNhom('he-thong') || enabled.has(g.key.replace(/^mod-/, '')));
    return buildGon(dropPaths(visible, REASON_PATHS), so, phanRieng);
  }, [menu, enabled, phanRieng, so]);
}

/** Nhóm đang làm việc: tự theo màn đang mở, nhớ theo máy để màn nằm ở nhiều nhóm không nhảy nhóm. */
export function useGon(menu: MenuItem[]) {
  const groups = useGonGroups(menu);
  const { pathname, search } = useLocation();
  const [current, setCurrent] = useState(read);
  const choose = (key: string) => { setCurrent(key); try { localStorage.setItem(KEY, key); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — chỉ mất phần ghi nhớ giao diện */ } };
  const active = groupOfPath(groups, pathname, search, current);
  useEffect(() => { if (active && active.key !== current) choose(active.key); }, [active?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { groups, active, choose };
}
