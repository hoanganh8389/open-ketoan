// [2026-12-14 02:05 PM Võ Hoàng] PHASE-047 — S047-7: một cửa import cho bộ khung chung của màn (View Framework phía app) — gồm khung kiennt (BangNho, BangO, TheDem) (đóng góp)
/**
 * Bộ khung chung của màn nghiệp vụ open-ketoan — import từ đây: `import { BangNho, hoiXacNhan, ThanhDanhSach } from '@/components/khung';`
 *
 * Danh mục chọn thành phần (cần gì → dùng gì): docs/phases/PHASE-047-VIEW-FRAMEWORK/80-BO-KHUNG-CHUNG.md.
 * Màn MỚI không tự dựng hộp thoại / `<table>` thô (SC-UI-4, R-VF-1/2): bảng nhỏ trong phiếu → `BangNho`; khối nhãn / giá trị → `BangO`;
 * xác nhận / thông báo → `hoiXacNhan` / `thongBao`; thanh danh sách → `ThanhDanhSach`; thao tác dòng → `ChucNangDong`.
 * Module (`modules/<key>/web`) KHÔNG import ở đây — module chỉ dùng `@ketoan/ui-kit` (R-BOUND, SC-MOD-1).
 * Thành phần nào trở thành chung cho nhiều app thì đi VFER lên open-silk (PHASE-047 · 50-VFER), app đổi nguồn cung, không viết bản thứ hai.
 * Tệp lẻ vẫn import thẳng được (giữ tương thích 50+ nơi đang dùng); tệp mới nên dùng cửa này.
 */
export * from './BangDong';
export * from './BangNho';
export * from './BangO';
export * from './ChipTrangThai';
export * from './ChonChungTu';
export * from './ChonDong'; // [2026-12-15 07:40 AM Võ Hoàng] PHASE-047 — S047-37: cột ô tích chọn dòng + thanh "Đã chọn N" (§3g) (đóng góp)
export * from './DauPhieu';
export * from './HopThoaiChung';
export * from './HopXacNhan';
export * from './LocCot';
export * from './LocGon';
export * from './LoiDung'; // [2026-12-14 11:48 PM Võ Hoàng] PHASE-047 S047-30 — LineGrid, ScopeSelector / ChonPhamVi, confirmDialog… của lõi qua một cửa (đóng góp)
export * from './NutMenu';
export * from './ThanhDanhSach';
export * from './TheDem';
export * from './VungChuan'; // [2026-12-15 12:35 AM Võ Hoàng] PHASE-047 S047-31 — vùng giao diện chuẩn .uxc bọc ở route (đóng góp)
