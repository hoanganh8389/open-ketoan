// [2026-12-09 11:00 AM Nguyễn Văn Thủy] DÙNG CHUNG — danh sách chứng từ kiểu MH22: bấm MỘT LẦN vào dòng → khung "Xem nhanh" bên dưới hiện các dòng của chứng từ;
//   bấm HAI LẦN mới mở chứng từ. Bảng cao cố định, kéo thanh giữa để đổi chiều cao (nhớ theo trình duyệt), bấm đúp thanh: trả mặc định.
//   Màn danh sách chứng từ nào cần xem nhanh thì dùng useCaoBangKeo + KhungXemNhanh như MH11 (đóng góp)
import { useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import './bang-xem-nhanh.css';

const caoMacDinh = () => Math.max(220, Math.round(window.innerHeight * 0.32));

/** Chiều cao bảng kéo được + thanh kéo. `khoa`: khoá nhớ chiều cao riêng từng màn. */
export function useCaoBangKeo(khoa: string): { cao: number; vach: ReactNode } {
  const k = `ketoan.cao-bang.${khoa}`;
  const [cao, setCao] = useState<number>(() => { try { const n = Number(localStorage.getItem(k)); if (n >= 120) return n; } catch { /* nuot-loi: không đọc được bộ nhớ trình duyệt → mặc định */ } return caoMacDinh(); });
  const keo = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const y0 = e.clientY, c0 = cao; let f = 0; let moi = c0;
    const move = (ev: MouseEvent) => { cancelAnimationFrame(f); f = requestAnimationFrame(() => { moi = Math.min(4000, Math.max(120, c0 + ev.clientY - y0)); setCao(moi); }); };
    const up = () => { cancelAnimationFrame(f); document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.classList.remove('xn-dang-keo'); try { localStorage.setItem(k, String(moi)); } catch { /* nuot-loi: không lưu được → lần sau mặc định */ } };
    document.body.classList.add('xn-dang-keo');
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  };
  const vach = <div className="xn-vach" role="separator" aria-orientation="horizontal" title="Kéo lên / xuống để đổi chiều cao bảng · bấm đúp: trả mặc định"
    onMouseDown={keo} onDoubleClick={() => { setCao(caoMacDinh()); try { localStorage.removeItem(k); } catch { /* nuot-loi: như trên */ } }}><span /></div>;
  return { cao, vach };
}

/** Khung xem nhanh dưới bảng: tiêu đề + nội dung (bảng dòng của chứng từ đang chọn). */
export function KhungXemNhanh({ tieuDe, phu, trong, children }: { tieuDe: string; phu?: ReactNode; trong?: string; children?: ReactNode }) {
  return (
    <div className="xn-khung">
      <div className="xn-tieu-de">{tieuDe}{phu && <span className="muted"> · {phu}</span>}</div>
      {children ?? <div className="muted xn-trong">{trong ?? 'Bấm một dòng ở bảng trên để xem nhanh; bấm hai lần để mở.'}</div>}
    </div>
  );
}
