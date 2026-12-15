// [2026-12-04 kiennt] NT-MH-048 — BẢNG CHIA Ô NHÃN / GIÁ TRỊ và NÚT NHỎ TRONG Ô, dùng chung cho các khối khai báo của phiếu (Hạn trả, CK thanh toán, Đối soát…):
//   <BangO><DongO label="Hạn trả">…<NutO loai="them" …/></DongO></BangO>. Ngoài BangO, DongO là một dòng nhãn + ô thường (màn chính sách) (đóng góp)
import type { ReactNode } from 'react';
import { Plus, X } from 'lucide-react';

/** Khung bảng chia ô: mỗi DongO là một dòng (ô nhãn nền xám bên trái · ô giá trị bên phải). */
export function BangO({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`bang-o ${className}`.trim()}>{children}</div>;
}

/** Một dòng nhãn / giá trị. */
export function DongO({ label, children }: { label: string; children?: ReactNode }) {
  return <div className="row o-dong" style={{ gap: 8, alignItems: 'center', marginBottom: 6 }}><span className="o-nhan" style={{ width: 170, fontSize: 13 }}>{label}</span><span className="o-gt">{children}</span></div>;
}

/** Nút nhỏ trong ô: `them` (+, đặt riêng / thêm), `bo` (×, bỏ), hoặc chữ ngắn (`chu`). Ẩn khi `an` (vd phiếu đang xem). */
export function NutO({ loai, title, onClick, chu, an }: { loai: 'them' | 'bo' | 'chu'; title: string; onClick: () => void; chu?: string; an?: boolean }) {
  if (an) return null;
  return (
    <button type="button" className={`o-nut${loai === 'bo' ? ' o-nut-bo' : loai === 'chu' ? ' o-nut-chu' : ''}`} title={title} aria-label={title} onClick={onClick}>
      {loai === 'them' ? <Plus size={13} /> : loai === 'bo' ? <X size={13} /> : chu}
    </button>
  );
}
