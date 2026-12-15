// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — màn cần chỗ rộng (báo cáo biểu đồ) khai đường dẫn ở đây: đang xem màn đó thì menu trái
//   tự thu gọn, sang thẻ / màn khác thì về như người dùng đã để. Khai theo đường dẫn vì thẻ được giữ (ẩn chứ không gỡ) khi đổi thẻ (đóng góp)
const DUONG = new Set<string>();
export const manThuGon = {
  /** Gọi một lần ở tệp của màn (cấp module). */
  them: (duong: string) => { DUONG.add(duong); },
  co: (duong: string) => DUONG.has(duong),
};
