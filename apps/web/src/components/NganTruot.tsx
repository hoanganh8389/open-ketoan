/**
 * NGĂN TRƯỢT BÊN PHẢI — dùng chung cho các việc phụ của một chứng từ đang mở (phân bổ chiết khấu, chọn / phân bổ chi phí,
 * nhật ký, trả tiền…).
 *  - Mở chiếm nửa màn hình bên phải; phần còn lại phủ mờ để vẫn nhìn thấy phiếu bên dưới.
 *  - Bấm ra ngoài KHÔNG đóng (tránh mất số đang nhập); chỉ nút X hoặc nút ở chân (Huỷ / Thực hiện) mới đóng.
 *  - Nút ⤢ trượt ngăn ra toàn màn hình; bấm lại thu về nửa màn.
 *  - Nhiều ngăn chồng nhau được: ngăn mở sau nằm trên.
 */
// [2026-12-13 Nguyễn Văn Thủy] UXMH — ngăn trượt nửa màn phải, phóng toàn màn, bấm nền không đóng (đóng góp)
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minimize2, X } from 'lucide-react';
import './ngan-truot.css';

let tang = 0;

export function NganTruot({ title, onClose, children, footer, rong = 'nua', toanManLuc, help }: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Nút ở chân (vd Huỷ / Thực hiện). Bỏ trống = không có chân. */
  footer?: ReactNode;
  /** Bề rộng lúc mở: nua = ~55% màn, hep = ~40%. */
  rong?: 'nua' | 'hep';
  /** Mở thẳng toàn màn. */
  toanManLuc?: boolean;
  /** Nút ? bên cạnh tiêu đề (hướng dẫn ngắn khi rê chuột). */
  help?: string;
}) {
  const [toan, setToan] = useState(Boolean(toanManLuc));
  const [z] = useState(() => 2600 + 2 * ++tang); // trên thanh cửa sổ dưới đáy (2500)
  const [vao, setVao] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => setVao(true)); return () => { cancelAnimationFrame(t); tang = Math.max(0, tang - 1); }; }, []);
  // vẽ ra thẳng body: không bị khung phiếu (lớp riêng) hay thanh bên / thanh đáy che
  return createPortal(
    <>
      <div className="nt-mask" style={{ zIndex: z }} aria-hidden onMouseDown={(e) => e.stopPropagation()} />
      <aside className={`nt${toan ? ' nt-toan' : ''}${rong === 'hep' ? ' nt-hep' : ''}${vao ? ' nt-vao' : ''}`} style={{ zIndex: z + 1 }} role="dialog" aria-modal="true">
        <div className="nt-dau">
          <h2>{title}</h2>
          <div className="nt-nut">
            {help && <span className="nt-hoi" title={help}>?</span>}
            <button type="button" className="nt-icon" onClick={() => setToan((x) => !x)} title={toan ? 'Thu về nửa màn hình' : 'Mở rộng toàn màn hình'} aria-label={toan ? 'Thu nhỏ' : 'Phóng to'}>
              {toan ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            <button type="button" className="nt-icon" onClick={onClose} title="Đóng" aria-label="Đóng"><X size={18} /></button>
          </div>
        </div>
        <div className="nt-than">{children}</div>
        {footer && <div className="nt-chan">{footer}</div>}
      </aside>
    </>,
    document.body,
  );
}
