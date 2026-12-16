// [2026-12-02 04:22 PM kiennt] NT-MH-039 — hộp xác nhận chung (thay hộp hỏi mặc định của trình duyệt): cùng khung hộp thoại chung,
//   hộp nhỏ, câu hỏi ngắn, nút chính + Huỷ ở chân; Enter = đồng ý, Esc = huỷ; nổi trên mọi hộp thoại đang mở (đóng góp)
// [2026-12-02 05:13 PM kiennt] NT-MH-039 — chuyển từ phân hệ Mua hàng ra components/khung để mọi màn dùng chung (đóng góp)
/**
 * HỘP XÁC NHẬN CHUNG — gọi như hàm, trả Promise:
 *  - `hoiXacNhan({ tieuDe, noiDung, dongY?, nguyHiem? })` → true / false (thay window.confirm)
 *  - `hoiNhap({ tieuDe, nhan, toiThieu?, dongY?, nguyHiem? })` → chuỗi đã nhập / null (thay window.prompt; `toiThieu` = số ký tự ít nhất)
 *  - `thongBao({ tieuDe, noiDung })` → đóng là xong (thay window.alert)
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './khung.css';
// [2026-12-14 11:45 PM Võ Hoàng] PHASE-047 S047-30 — hoiXacNhan / thongBao vẽ bằng hộp thoại lõi (DialogHost gắn ở App.tsx qua KhungLoiGoc): giữ tiêu điểm trong hộp, trả tiêu điểm về nút đã bấm, xếp chồng đúng thứ tự.
//   Giữ nguyên chữ ký và câu mặc định; hoiNhap vẫn dùng hộp riêng dưới đây vì cần `toiThieu` (promptDialog của lõi chỉ có `required`) (đóng góp)
import { alertDialog, confirmDialog } from '@bizcity/web-shell/dialog-host';
import { useT } from '@bizcity/web-shell/i18n';

type Hoi = { tieuDe: string; noiDung?: ReactNode; dongY?: string; huy?: string | false; nguyHiem?: boolean; nhap?: { nhan: string; toiThieu?: number } };

function mo<T>(hoi: Hoi, ket: (dongY: boolean, chu: string) => T): Promise<T> {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    const xong = (dongY: boolean, chu = '') => { root.unmount(); host.remove(); resolve(ket(dongY, chu)); };
    root.render(<HopXacNhan hoi={hoi} xong={xong} />);
  });
}

function HopXacNhan({ hoi, xong }: { hoi: Hoi; xong: (dongY: boolean, chu?: string) => void }) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const [chu, setChu] = useState('');
  const [loi, setLoi] = useState('');
  const nutChinh = useRef<HTMLButtonElement>(null);
  const oNhap = useRef<HTMLTextAreaElement>(null);
  const dongY = () => {
    if (hoi.nhap?.toiThieu && chu.trim().length < hoi.nhap.toiThieu) { setLoi(`Ít nhất ${hoi.nhap.toiThieu} ký tự`); oNhap.current?.focus(); return; }
    xong(true, chu.trim());
  };
  useEffect(() => {
    (hoi.nhap ? oNhap.current : nutChinh.current)?.focus();
    const phim = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); xong(false); }
      else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.stopPropagation(); dongY(); }
    };
    window.addEventListener('keydown', phim, true);
    return () => window.removeEventListener('keydown', phim, true);
  });
  return (
    <div className="modal-mask hop-xn-mask" onMouseDown={(e) => e.target === e.currentTarget && xong(false)}>
      <div className="modal hop-xn" role="alertdialog" aria-modal="true" aria-label={hoi.tieuDe}>
        <div className="modal-head">{hoi.tieuDe}<button type="button" className="modal-x" onClick={() => xong(false)} aria-label={t('ui.close')}>✕</button></div>
        <div className="hop-xn-than">
          {hoi.noiDung && <div className="hop-xn-chu">{hoi.noiDung}</div>}
          {hoi.nhap && <label className="field">
            <span>{hoi.nhap.nhan}</span>
            <textarea ref={oNhap} className="input" rows={3} value={chu} onChange={(e) => { setChu(e.target.value); setLoi(''); }} />
            {loi && <small className="hop-xn-loi">{loi}</small>}
          </label>}
        </div>
        <div className="modal-foot">
          <button ref={nutChinh} type="button" className={`btn ${hoi.nguyHiem ? 'btn-danger' : 'btn-primary'}`} onClick={dongY}>{hoi.dongY ?? 'Đồng ý'}</button>
          {hoi.huy !== false && <button type="button" className="btn" onClick={() => xong(false)}>{hoi.huy ?? 'Huỷ'}</button>}
        </div>
      </div>
    </div>
  );
}

export const hoiXacNhan = (h: { tieuDe: string; noiDung: ReactNode; dongY?: string; huy?: string; nguyHiem?: boolean }) =>
  confirmDialog({ title: h.tieuDe, body: h.noiDung, danger: h.nguyHiem, confirmLabel: h.dongY ?? 'Đồng ý', cancelLabel: h.huy ?? 'Huỷ' });
export const hoiNhap = (h: { tieuDe: string; nhan: string; toiThieu?: number; noiDung?: ReactNode; dongY?: string; nguyHiem?: boolean }) =>
  mo({ ...h, nhap: { nhan: h.nhan, toiThieu: h.toiThieu } }, (ok, chu) => (ok ? chu : null));
export const thongBao = (h: { tieuDe: string; noiDung: ReactNode }) => alertDialog({ title: h.tieuDe, body: h.noiDung, closeLabel: 'Đóng' });
