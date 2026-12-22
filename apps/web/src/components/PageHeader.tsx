// [2026-11-06 01:10 AM Nguyễn Văn Thủy] MENU — mô tả dưới tiêu đề chuyển thành chú thích rê chuột để đỡ chữ
// [2026-12-19 10:29 AM Võ Hoàng] PHASE-047 — rà soát toàn bộ màn (Q-RS-1, Q-RS-2): đầu trang vẽ thành thanh nút biểu tượng khuôn MH11 (Làm mới · Xuất · In · Cột · Hướng dẫn), tên màn chỉ hiện khi in; lưới chính của màn nối Xuất / Cột vào đây (đóng góp)
/**
 * Đầu trang theo khuôn MH11: một hàng nút biểu tượng (việc riêng của màn · Làm mới · Xuất Excel · In · Thiết lập cột · Hướng dẫn).
 * Mô tả ngắn: biểu tượng i (rê chuột). Tên màn + mã chỉ hiện khi in (đầu trang in có tên đơn vị, cuối trang có ô chữ ký); trên màn hình tên nằm ở thẻ màn.
 * Xuất / Cột có khi màn có đúng một lưới chính và không có thanh nút riêng (khung/BangChinh). Nút "In" (in màn đang xem theo khổ giấy) và nút "Hướng dẫn"
 * mở tài liệu sử dụng của chính màn này (docs/huong-dan/<helpKey>.md). Màn danh mục có dữ liệu gốc thì thêm nút
 * "Khôi phục dữ liệu chuẩn" (DEFAULT_DATA_SCREENS).
 */
import { useState, type ReactNode } from 'react';
import { HelpCircle, Info, Printer, RefreshCw } from 'lucide-react';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { useAppMenu } from '@/layout/useAppMenu';
import { useAuth } from '@/lib/auth';
import { chucNangCua } from '@/layout/so-chuc-nang';
import { HelpDrawer } from './HelpDrawer';
import { taiLaiNeuCoBanMoi } from '@/lib/banMoi';
import { DEFAULT_DATA_SCREENS, RestoreDefaultsButton } from '@/features/flow/DefaultDataPages';
import { NutBang, NutBieuTuong } from './khung/HopThoaiChung';
import { useBangCuaThanh } from './khung/BangChinh';
import { useT } from '@bizcity/web-shell/i18n';

export function PageHeader({ title, code, subtitle, note, actions, helpKey, helpExtra }: { title: string; code?: string; subtitle?: string; /** Dòng luôn hiện dưới tiêu đề, dành cho thông tin theo dữ liệu đang xem. */ note?: string; actions?: ReactNode; helpKey?: string; /** Phần riêng của màn hiện trong ngăn Hướng dẫn, dưới thẻ hướng dẫn. */ helpExtra?: ReactNode }) {
  const [help, setHelp] = useState(false);
  // [2026-11-26 06:40 PM Nguyễn Văn Thủy] UX — mọi màn có nút Nạp (tải lại số liệu mới nhất từ máy chủ); màn đã có nút Nạp riêng (.btn-nap) thì nút này ẩn (theme.css) (đóng góp)
  const qc = useQueryClient();
  const dangNap = useIsFetching() > 0;
  const { user } = useAuth();
  // Tên, mã của màn khai ở Sổ chức năng (một nơi): khớp đúng đường dẫn đang mở thì dùng.
  const pathname = useLocation().pathname;
  const cn = chucNangCua(pathname);
  const t = cn && { label: cn.ten, code: cn.ma };
  // [2026-11-17 kiennt] tiêu đề, mã đồng nhất với menu: màn có trong menu thì lấy tên + mã ở menu (đóng góp)
  const menu = useAppMenu();
  const { t: chu, locale } = useT();
  // [2026-12-20 12:42 AM Võ Hoàng] PHASE-047 — I18N đợt 3: ngoài tiếng Việt, tên màn lấy ở mục menu đã dịch cùng đường dẫn (useAppMenu); tiếng Việt giữ tên ở sổ (đóng góp)
  const m = t && locale === 'vi' ? undefined : menu.flatMap((g) => [g, ...(g.children ?? [])]).find((x) => x.path === pathname);
  if (t) { title = m?.label ?? t.label; code = t.code ?? code; } else if (m) { title = m.label; code = code ?? m.code; } // mã của màn giữ nguyên (dùng tra nút Khôi phục dữ liệu chuẩn)
  // Lưới chính duy nhất của màn (khung/BangChinh): Xuất / Cột nằm trên thanh này khi màn không có thanh nút riêng.
  const bang = useBangCuaThanh(1);
  const lamMoi = () => void taiLaiNeuCoBanMoi().then((moi) => { if (!moi) void qc.invalidateQueries({ type: 'active' }); });
  return (
    <div className="page-header">
      {/* Chỉ hiện khi in (Q-RS-2): tên đơn vị, tên màn ở đầu trang. Trên màn hình tên màn nằm ở thẻ màn / thanh chức năng. */}
      <div className="print-org">{user?.tenant.name}</div>
      <div className="page-title-khoi">
        <div className="page-title">
          <h1>{title}</h1>
          {code && <span className="code">{code}</span>}
        </div>
      </div>
      {/* Khuôn MH11 (Q-RS-1): một hàng nút biểu tượng bên phải; việc riêng của màn (actions) đứng đầu hàng. */}
      <div className="ct-toolbar dau-trang-thanh">
        {note && <span className="page-sub">{note}</span>}
        <span className="ct-toolbar-phai page-actions">
          {actions}
          {code && DEFAULT_DATA_SCREENS[code] && <RestoreDefaultsButton datasetKey={DEFAULT_DATA_SCREENS[code]!.key} title={DEFAULT_DATA_SCREENS[code]!.title} />}
          <NutBieuTuong ten={chu('ui.refresh')} className="nut-nap-man" onClick={lamMoi}><RefreshCw size={16} className={dangNap ? 'spin' : undefined} /></NutBieuTuong>
          {bang && <NutBang b={bang} cot={false} />}
          {/* Màn có nút In trên thanh công cụ (cạnh Xuất) thì nút này ẩn — xem .nut-in-man ở theme.css. */}
          {code && <NutBieuTuong ten={chu('ui.print')} className="nut-in-man" onClick={() => window.print()}><Printer size={16} /></NutBieuTuong>}
          {bang && <NutBang b={bang} xuat={false} />}
          {helpKey && <NutBieuTuong ten={chu('ui.help')} className="btn-help" onClick={() => setHelp(true)}><HelpCircle size={16} /></NutBieuTuong>}
          {subtitle && <span className="btn btn-sm btn-icon page-info" data-tip={subtitle} aria-label={subtitle} tabIndex={0}><Info size={16} /></span>}
        </span>
      </div>
      {help && helpKey && <HelpDrawer guideKey={helpKey} onClose={() => setHelp(false)} extra={helpExtra} />}
    </div>
  );
}
