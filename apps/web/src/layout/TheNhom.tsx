// [2026-11-05 11:50 PM Nguyễn Văn Thủy] MENU — thẻ đầu trang của nhóm đang làm việc (đóng góp)
/**
 * Dải thẻ của nhóm đang làm việc: chuyển giữa các màn chính trong nhóm bằng một lần bấm. Thẻ cuối là Báo cáo của nhóm.
 * Nhóm không khai thẻ (Danh mục, Hệ thống…) thì không hiện dải này.
 */
import { Link, useLocation } from 'react-router-dom';
import { matchHere, matchLen, REPORT_PAGE, type GonGroup } from './menu-gon';
import { useT } from '@bizcity/web-shell/i18n';

export function TheNhom({ group }: { group?: GonGroup }) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const { pathname, search } = useLocation();
  if (!group?.the.length) return null;
  const links = [
    { key: 'home', label: group.homeLabel ?? 'Tổng quan', path: group.home, title: `Trang chủ ${group.label}` },
    ...group.the.map((m) => ({ key: m.key, label: m.label, path: m.path!, code: m.code, title: m.code ? `${m.label} (${m.code})` : m.label })),
  ];
  const reportPaths = group.reports.flatMap((s) => s.items);
  const best = Math.max(0, ...links.map((l) => matchHere(l.path, pathname, search)));
  const onReport = pathname === REPORT_PAGE || (best === 0 && reportPaths.some((m) => matchLen(m.path, pathname) > 0));
  return (
    <nav className="gon-the" aria-label={`Màn của nhóm ${group.label}`}>
      {links.map((l) => <Link key={l.key} to={l.path} title={l.title} className={best > 0 && matchHere(l.path, pathname, search) === best ? 'active' : ''}>{l.label}{'code' in l && l.code && <small className="gon-the-code">{l.code}</small>}</Link>)} {/* [2026-11-17 Nguyễn Văn Thủy] mã màn cạnh tên (đóng góp) */}
      {reportPaths.length > 0 && <Link to={`${REPORT_PAGE}?nhom=${group.key}`} title={`Các báo cáo của nhóm ${group.label}`} className={onReport ? 'active' : ''}>{t('ketoan:field.report')}</Link>}
    </nav>
  );
}
