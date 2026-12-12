// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
/** Phân hệ Mua hàng — bộ máy tính dùng chung (máy chủ + giao diện) và 25 phép thử theo tài liệu yêu cầu. */
export * from './engine.js';
export * from './kich-ban.js';
export * from './ma-hang.js';
export * from './dat-hang.js';
export * from './gia-mua.js';
export * from './khuyen-mai.js';
export * from './ton-max.js';
export * from './hoa-don.js';
export * from './hoa-don-xml.js';
export * from './ap-rieng-chong.js'; // [2026-11-20 khanhtd] TRA-CUU — dò chương trình áp riêng chồng nhau (đóng góp)
export * from './don-hoa-don.js'; // [2026-11-20 khanhtd] MUA-HANG — đơn đặt theo dõi hoá đơn (đóng góp)
export * from './nhieu-hoa-don.js'; // [2026-11-21 Nguyễn Văn Thủy] phiếu nhập nhiều hoá đơn (đóng góp)
export * from './kich-hoat.js';
export * from './han-dung.js'; // [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng → tự tính HSD (đóng góp)
export * from './so-sanh-gia.js'; // [2026-12-11 07:30 PM Nguyễn Văn Thủy] BGM — so sánh giá mua giữa NCC theo hợp đồng (đóng góp)
export * from './doi-tra.js'; // [2026-12-12 09:00 AM Nguyễn Văn Thủy] DOITRA — kiểm soát đổi trả theo hợp đồng (đóng góp)
export * from './ke-hoach-hop-dong.js'; // [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — kế hoạch giá trị hợp đồng theo tháng / quý (đóng góp)
export * from './han-muc-tuan.js'; // [2026-12-11 04:00 PM Nguyễn Văn Thủy] HMTUAN — hạn mức nhãn phân bổ chi nhánh theo tuần (đóng góp)
