// [2026-12-14 10:40 PM Võ Hoàng] NGHIEM-THU — NT-DM-025: tuỳ chọn thêm của trình nhập Excel cho loại nhập "tất cả hoặc không" (đơn giá DM14) —
// tách tệp riêng để không sửa nhapExcel.ts (đang trong phạm vi giữ chỗ UXMH); loại nhập khác không khai thì trình nhập chạy như cũ (đóng góp)
import type { ReactNode } from 'react';
import type { NhapDong, NhapLoai } from './nhapExcel';

export interface NhapLoaiChan extends NhapLoai {
  /** Còn dòng không hợp lệ thì không cho ghi cả tệp (mặc định: ghi các dòng hợp lệ). */
  chanKhiLoi?: boolean;
  /** Chữ trên nút ghi (mặc định "Nhập N dòng hợp lệ"). */
  nutGhi?: string;
  /** Dòng nói rõ nơi ghi ở đầu trình nhập (vd "Bảng đích: Bảng giá công ty (BGCTY)"). */
  dich?: string;
  /** Gom các dòng lỗi thành danh sách cần đi khai (vd mã chưa có ở DM10) — hiện ngay trên bảng kết quả, có nút chép. */
  tongHopLoi?: (rows: NhapDong[]) => { nhan: string; ma: string[] }[];
  // [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 — cảnh báo không chặn trước khi ghi (vd giá bán thấp hơn giá nhập): tính ở bước kiểm tra (đóng góp)
  /** Cảnh báo không chặn, tính sau bước kiểm tra: có thì hiện dòng nhắc ở bước kiểm tra và hỏi lại (hộp `hop`) khi bấm ghi — xong(true) = vẫn ghi. */
  canhBaoGhi?: () => { nhac?: ReactNode; hop: (xong: (ghi: boolean) => void) => ReactNode } | null;
}
