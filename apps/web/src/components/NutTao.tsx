// [2026-11-25 Nguyễn Văn Thủy] UX TOÀN HỆ THỐNG — nút tạo mới một chỗ cố định ở mọi màn (đóng góp)
// [2026-12-07 Nguyễn Văn Thủy] VD — một kiểu nút tạo duy nhất: cùng màu, cùng cỡ; loại khác chọn ở mũi tên liền nút (thay hộp chọn / nút tách hai màu) (đóng góp)
/**
 * Nút tạo mới (lập phiếu, thêm hợp đồng, thêm mặt hàng…). Quy ước toàn hệ thống:
 *   luôn là NÚT ĐẦU TIÊN, góc trái của thanh nút ngay trên danh sách; màu chính, dấu +.
 *   Loại khác (nếu có) chọn ở mũi tên ▾ liền nút (menu); không có onClick thì cả nút mở menu.
 *   Các nút Mở / Nhân bản / In / Excel / Nạp theo sau; ô tìm dồn sang phải.
 */
import type { ReactNode } from 'react';
import { ChevronDown, Plus } from 'lucide-react';

export interface NutTaoMuc { key: string; label: ReactNode; onClick: () => void; disabled?: boolean; /** Lý do bị khoá + cách gỡ. */ title?: string }

const dong = (e: { currentTarget: HTMLElement }) => { const d = e.currentTarget.closest('details'); if (d) d.open = false; };

export function NutTao({ children, onClick, disabled, title, menu }: {
  children: ReactNode; onClick?: () => void; disabled?: boolean; title?: string; menu?: NutTaoMuc[];
}) {
  const cls = 'btn btn-sm btn-primary nut-tao';
  const ds = menu?.length ? (
    <div>{menu.map((m) => <button key={m.key} type="button" disabled={m.disabled} title={m.disabled ? m.title ?? 'Chưa có quyền lập chứng từ này — nhờ quản trị cấp quyền ở Phân quyền' : m.title} onClick={(e) => { dong(e); m.onClick(); }}>{m.label}</button>)}</div>
  ) : null;
  if (!ds) return <button type="button" className={cls} onClick={onClick} disabled={disabled} title={title}><Plus size={14} /> {children}</button>;
  if (!onClick) {
    return (
      <details className="vf-split-menu nut-tao-menu nut-tao-nhom">
        <summary className={`${cls} nut-tao-mot`} title={title} aria-disabled={disabled}><Plus size={14} /> {children} <ChevronDown size={14} /></summary>
        {ds}
      </details>
    );
  }
  return (
    <span className="nut-tao-nhom">
      <button type="button" className={`${cls} nut-tao-trai`} onClick={onClick} disabled={disabled} title={title}><Plus size={14} /> {children}</button>
      <details className="vf-split-menu nut-tao-menu">
        <summary className={`${cls} nut-tao-phai`} aria-label="Loại khác" title="Loại khác"><ChevronDown size={14} /></summary>
        {ds}
      </details>
    </span>
  );
}
