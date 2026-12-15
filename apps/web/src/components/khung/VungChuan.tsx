// [2026-12-15 12:35 AM Võ Hoàng] PHASE-047 S047-31 — vùng giao diện chuẩn `.uxc` bọc cả một phân hệ ở route: mọi màn trong vùng cùng chữ 13px, ô 28px, nút, đầu bảng như MH11 (chuan.css của dòng UXMH, dùng nguyên trạng) (đóng góp)
/**
 * VÙNG GIAO DIỆN CHUẨN — dùng làm route bố cục (không có `path`) bao các route của một phân hệ:
 *   `<Route element={<VungChuan />}> …các route của phân hệ… </Route>`
 * `display: contents`: không sinh hộp bố cục (màn dựa vào chiều cao / flex của khung thẻ giữ nguyên), nhưng phần tử con vẫn
 * nằm trong `.uxc` nên luật `.uxc …` của chuan.css áp được. Thông số chuẩn: docs/cap-nhat-ux/17-mua-hang-chuan.md.
 */
import { Outlet } from 'react-router-dom';

export function VungChuan() {
  return (
    <div className="uxc vung-chuan" style={{ display: 'contents' }}>
      <Outlet />
    </div>
  );
}
