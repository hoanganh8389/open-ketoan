// [2026-12-04 kiennt] NT-MH-048 — BẢNG NHỎ trong các phần của phiếu (tiến độ giao, đối soát, bút toán, phân bổ, giá vốn…): bảng chung DataGrid kiểu gọn,
//   cao theo nội dung (không tự co theo màn), không chân "Tổng số" (đang lọc vẫn có nút Bỏ lọc) — một chỗ khai, mọi phần dùng chung (đóng góp)
import { DataGrid, type DataGridProps } from '@/components/DataGrid';

export function BangNho<T>(p: Omit<DataGridProps<T>, 'gon' | 'khongChan' | 'maxHeight'>) {
  return <DataGrid<T> {...p} gon khongChan maxHeight="none" />;
}
