// [2026-12-22 09:05 PM Võ Hoàng] S047-54 — thanh trên dùng chung của MH11 (ThanhDanhSach) và màn báo cáo (ReportSideLayout): một chỗ quy định bố cục và thứ tự nút (đóng góp)
/**
 * THANH TRÊN — bộ khung một hàng của khuôn MH11, dùng chung cho màn danh sách (`ThanhDanhSach`) và màn báo cáo
 * (`ReportSideLayout` / `FilterLayout`). Thành phần này chỉ xếp chỗ, không tự dựng nút: nơi gọi đưa từng nút vào đúng ô.
 *   Trái: `chiNhanh` · `ky` · `trai` (chỉ cảnh báo động; ô lọc phụ để trong ngăn Bộ lọc).
 *   Phải, thứ tự cố định như MH11: `dau` (việc chính: Xem báo cáo…) · `them` · `thaoTac` · `lamMoi` · `nhapExcel` · `xuat`
 *     · `inDs` · `boLocCuaToi` · `boLoc` (phễu) · `cot` · `huongDan`.
 * Ô nào không đưa thì không có. `lop` thêm lớp riêng của nơi gọi (vd `rp-ct` cho báo cáo).
 */
import type { ReactNode } from 'react';
import './khung.css';

export interface OThanhTren {
  chiNhanh?: ReactNode; ky?: ReactNode; trai?: ReactNode;
  dau?: ReactNode; them?: ReactNode; thaoTac?: ReactNode; lamMoi?: ReactNode; nhapExcel?: ReactNode; xuat?: ReactNode;
  inDs?: ReactNode; boLocCuaToi?: ReactNode; boLoc?: ReactNode; cot?: ReactNode; huongDan?: ReactNode;
}

/** Thứ tự ô bên phải của thanh MH11 (test so thứ tự này giữa danh sách và báo cáo). */
export const THU_TU_PHAI = ['dau', 'them', 'thaoTac', 'lamMoi', 'nhapExcel', 'xuat', 'inDs', 'boLocCuaToi', 'boLoc', 'cot', 'huongDan'] as const;

export function ThanhTren({ o, lop, role, children }: { o: OThanhTren; lop?: string; role?: string; /** Phần nổi kèm thanh (ngăn hướng dẫn…), vẽ sau hàng nút. */ children?: ReactNode }) {
  return (
    <div className={`ct-toolbar${lop ? ` ${lop}` : ''}`} {...(role ? { role } : {})}>
      {o.chiNhanh && <span className="ct-chi-nhanh">{o.chiNhanh}</span>}
      {o.ky}
      {o.trai}
      <span className="ct-toolbar-phai">
        {THU_TU_PHAI.map((k) => (o[k] ? <ONut key={k} k={k}>{o[k]}</ONut> : null))}
      </span>
      {children}
    </div>
  );
}

/** Bọc mỏng không sinh DOM: chỉ để giữ khoá React theo tên ô. */
function ONut({ children }: { k: string; children: ReactNode }) { return <>{children}</>; }
