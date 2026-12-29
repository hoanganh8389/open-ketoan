// [2026-11-13 Nguyễn Văn Thủy] menu điện thoại dùng đúng bộ nhóm của menu trái (Tiền mặt … Báo cáo), không còn bộ phân hệ cũ (đóng góp)
/**
 * Menu trên điện thoại / máy tính bảng dọc (màn ≤ 900px): nút ☰ ở thanh trên mở khung trượt từ bên trái.
 * Cùng một bố trí với menu trái của máy tính (menu-gon): Thường dùng, các nhóm Tiền mặt, Tiền gửi, Mua hàng… → mục con, Báo cáo.
 * Bấm một nhóm thì bung các mục; bấm mục thì mở màn và đóng khung. Trên màn rộng không hiện.
 */
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, ChevronDown, ChevronRight, X } from 'lucide-react';
import type { MenuItem } from '@ketoan/contracts';
import { DANG_PHAT_TRIEN, DANG_PHAT_TRIEN_PAGE, matchHere, nhomHien, REPORT_PAGE, type GonGroup } from './menu-gon';
import { useAuth } from '@/lib/auth';
import { GonIcon } from './SideNav';
import { HayDungNav } from './ThemNhanh';
import { useT } from '@bizcity/web-shell/i18n';

export function MobileNav({ menu, groups, active, onChoose, onClose }: {
  menu: MenuItem[]; groups: GonGroup[]; active?: GonGroup; onChoose: (key: string) => void; onClose: () => void;
}) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  // [2026-12-26 03:42 PM Nguyễn Văn Thủy] PHAN-QUYEN — mục "Đang phát triển" (lộ trình màn) chỉ cho người cài đặt hệ thống, nhân viên nghiệp vụ không thấy (đóng góp)
  const xemLoTrinh = useAuth().can('settings:write');
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [open, setOpen] = useState<string | null>(active?.key ?? null);
  const go = (groupKey: string | null, path: string) => { if (groupKey) onChoose(groupKey); navigate(path); onClose(); };
  const here = (path?: string) => matchHere(path, pathname, search) > 0;
  return (
    <>
      <div className="mnav-mask" onClick={onClose} />
      <nav className="mnav" aria-label="Menu">
        <div className="mnav-head">
          <b>Menu</b>
          <button type="button" className="btn btn-sm btn-ghost" onClick={onClose} aria-label="Đóng menu"><X size={18} /></button>
        </div>
        <div className="mnav-body" onClick={(e) => { if ((e.target as HTMLElement).closest('a.gd-hay-item')) onClose(); }}>
          <HayDungNav menu={menu} collapsed={false} />
          {nhomHien(groups).map((g) => (
            <div key={g.key} className="mnav-group">
              <button type="button" className={`mnav-group-head${active?.key === g.key ? ' cur' : ''}`} onClick={() => setOpen((x) => (x === g.key ? null : g.key))}>
                {open === g.key ? <ChevronDown size={15} /> : <ChevronRight size={15} />}<GonIcon name={g.icon} size={16} /><span>{g.label}</span>
              </button>
              {open === g.key && (
                <>
                  <button type="button" className={`mnav-item ${pathname === g.home ? 'active' : ''}`} onClick={() => go(g.key, g.home)}><span>{g.homeLabel ?? 'Tổng quan'}</span></button>
                  {g.sections.map((s, i) => (
                    <div key={s.label ?? i}>
                      {s.label && <div className="mnav-section">{s.label}</div>}
                      {s.items.map((m) => (
                        <button key={m.key} type="button" className={`mnav-item ${here(m.path) ? 'active' : ''}`} onClick={() => go(g.key, m.path!)}>
                          <span>{m.label}</span>{m.code && <small className="gon-fly-code">{m.code}</small>}
                        </button>
                      ))}
                      {s.soon?.map((label) => <div key={label} className="mnav-item disabled" title={`${label} — ${DANG_PHAT_TRIEN}, chưa dùng được`}><span>{label}</span><small>{DANG_PHAT_TRIEN}</small></div>)}
                    </div>
                  ))}
                  {g.reports.length > 0 && <button type="button" className="mnav-item" onClick={() => go(g.key, `${REPORT_PAGE}?nhom=${g.key}`)}><span>{t('ketoan:field.report')}</span></button>}
                </>
              )}
            </div>
          ))}
          <button type="button" className={`mnav-item top ${pathname === REPORT_PAGE ? 'active' : ''}`} onClick={() => go(null, REPORT_PAGE)}><BarChart3 size={16} /><span style={{ flex: 1 }}>{t('ketoan:field.report')}</span></button>
          {xemLoTrinh && <button type="button" className={`mnav-item top ${pathname === DANG_PHAT_TRIEN_PAGE ? 'active' : ''}`} onClick={() => go(null, DANG_PHAT_TRIEN_PAGE)}><BarChart3 size={16} /><span style={{ flex: 1 }}>Đang phát triển</span></button>}
        </div>
      </nav>
    </>
  );
}
// [2026-12-11 11:19 PM Johnny Chu - Chu Hoàng Anh] UI-1-HE-THONG — R-BLOCK-1: nút / ô bị chặn nói vì sao và cách gỡ (title theo đúng điều kiện chặn)
