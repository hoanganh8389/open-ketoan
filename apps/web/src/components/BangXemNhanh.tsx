// [2026-12-09 11:00 AM Nguyễn Văn Thủy] DÙNG CHUNG — danh sách chứng từ kiểu MH22: bấm MỘT LẦN vào dòng → khung "Xem nhanh" bên dưới hiện các dòng của chứng từ;
//   bấm HAI LẦN mới mở chứng từ. Bảng cao cố định, kéo thanh giữa để đổi chiều cao (nhớ theo trình duyệt), bấm đúp thanh: trả mặc định.
//   Màn danh sách chứng từ nào cần xem nhanh thì dùng useCaoBangKeo + KhungXemNhanh như MH11 (đóng góp)
import { useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import './bang-xem-nhanh.css';

/** Chiều cao bảng kéo được + thanh kéo. `khoa`: khoá nhớ chiều cao riêng từng màn.
 *  [2026-12-09 kiennt] NT-MH-051 — chưa kéo (cao = null): không ép chiều cao, bảng tự giãn kín phần còn lại của màn (trừ khung xem nhanh cao cố định);
 *  kéo thì nhớ chiều cao đã kéo, bấm đúp thanh: trả về tự giãn (đóng góp) */
export function useCaoBangKeo(khoa: string): { cao: number | null; maxHeight: string | undefined; vach: ReactNode } {
  const k = `ketoan.cao-bang.${khoa}`;
  const [cao, setCao] = useState<number | null>(() => { try { const n = Number(localStorage.getItem(k)); if (n >= 120) return n; } catch { /* nuot-loi: không đọc được bộ nhớ trình duyệt → tự giãn */ } return null; });
  const keo = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    // Chưa kéo lần nào: lấy chiều cao vùng bảng đang hiện làm điểm xuất phát
    // [2026-12-19 09:28 AM Võ Hoàng] PHASE-047 — S047-45 đợt 3: vùng cuộn của lưới lõi là .bz-grid-wrap (đóng góp)
    // [2026-12-21 04:49 PM Võ Hoàng] PHASE-047 — S047-45 đợt 4: lưới app đã gỡ — chỉ còn vùng cuộn .bz-grid-wrap của lưới lõi (đóng góp)
    const bang = (e.currentTarget.previousElementSibling as HTMLElement | null)?.querySelector<HTMLElement>('.bz-grid-wrap');
    const y0 = e.clientY, c0 = cao ?? bang?.offsetHeight ?? 320; let f = 0; let moi = c0;
    const move = (ev: MouseEvent) => { cancelAnimationFrame(f); f = requestAnimationFrame(() => { moi = Math.min(4000, Math.max(120, c0 + ev.clientY - y0)); setCao(moi); }); };
    const up = () => { cancelAnimationFrame(f); document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.classList.remove('xn-dang-keo'); try { localStorage.setItem(k, String(moi)); } catch { /* nuot-loi: không lưu được → lần sau tự giãn */ } };
    document.body.classList.add('xn-dang-keo');
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  };
  const vach = <div className="xn-vach" role="separator" aria-orientation="horizontal" title="Kéo lên / xuống để đổi chiều cao bảng · bấm đúp: bảng tự giãn kín màn"
    onMouseDown={keo} onDoubleClick={() => { setCao(null); try { localStorage.removeItem(k); } catch { /* nuot-loi: như trên */ } }}><span /></div>;
  return { cao, maxHeight: cao ? `${cao}px` : undefined, vach };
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
