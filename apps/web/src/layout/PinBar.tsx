/**
 * Thanh trên cùng: hai mục cố định (Tổng quan, Báo cáo) và các màn người dùng đã ghim từ menu trái (nút ghim cạnh mỗi mục).
 * Bấm để mở; nút × bỏ ghim.
 */
import { HayDungTop } from './ThemNhanh';
import { NavLink } from 'react-router-dom';
import { BarChart3, Home, LayoutDashboard, Workflow, X } from 'lucide-react';
import type { MenuItem } from '@ketoan/contracts';
import { usePins } from './pins';
import { useT } from '@bizcity/web-shell/i18n';

export function PinBar({ menu }: { menu: MenuItem[] }) {
  const { pins, toggle } = usePins();
  const { t } = useT();
  const flat = menu.flatMap((m) => [m, ...(m.children ?? [])]).filter((m) => m.path);
  const items = pins.map((k) => flat.find((m) => m.key === k)).filter((m): m is MenuItem => Boolean(m));
  return (
    <nav className="pinbar" aria-label="Menu cố định và chức năng đã ghim">
      {/* [2026-12-22 11:50 PM Nguyễn Văn Thủy] KHUNG-ERP — Bàn làm việc ở "/", Tổng quan chuyển sang /tong-quan (đóng góp) */}
      <NavLink to="/" end className="pinbar-co-dinh"><Home size={15} /> Bàn làm việc</NavLink>
      <NavLink to="/tong-quan" className="pinbar-co-dinh"><LayoutDashboard size={15} /> Tổng quan</NavLink>
      {/* [2026-12-23 03:40 AM Nguyễn Văn Thủy] BL-25 — Sơ đồ ERP: cả hệ thống trên một màn (đóng góp) */}
      <NavLink to="/so-do-erp" className="pinbar-co-dinh"><Workflow size={15} /> {t('ketoan:erp.title')}</NavLink>
      <NavLink to="/bao-cao" className="pinbar-co-dinh"><BarChart3 size={15} /> Báo cáo</NavLink>
      <HayDungTop menu={menu} />
      {items.map((m) => (
        <span key={m.key} className="pinbar-item">
          <NavLink to={m.path!} end title={m.code ? `${m.label} (${m.code})` : m.label}>
            {m.label}{m.code && <small>{m.code}</small>}
          </NavLink>
          <button type="button" title="Bỏ ghim" onClick={() => toggle(m.key)}><X size={11} /></button>
        </span>
      ))}
    </nav>
  );
}
