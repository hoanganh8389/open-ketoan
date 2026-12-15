// [2026-12-05 01:10 AM Nguyễn Văn Thủy] MH22 — tệp lắp ráp: màn THẺ TÀI SẢN (phân hệ tai-san) cho phân hệ khác mở điền sẵn, vd Mua hàng › Xử lý hoá đơn đầu vào
//   chọn mục đích TSCĐ / CCDC / chờ phân bổ → mở thẻ, Ghi thẻ lập luôn chứng từ ghi tăng theo hoá đơn (ranh giới phân hệ SC-MOD-1: đi qua gốc phan-he) (đóng góp)
export { AssetForm as TheTaiSan, type AssetKind, type GhiTangTuHoaDon } from './tai-san/assets/AssetPages';
// [2026-12-08 11:00 PM Nguyễn Văn Thủy] TS — hộp khai thẻ nhanh từ phiếu mua (chọn nhóm một lần cho cả phiếu) (đóng góp)
export { KhaiTheNhanh, type DongKhaiThe } from './tai-san/assets/KhaiTheNhanh';
