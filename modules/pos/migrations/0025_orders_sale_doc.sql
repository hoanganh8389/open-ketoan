-- Đơn máy bán — lưu chứng từ bán đã gửi sổ (module pos, phiếu NT-BH-120, chốt Hoàng 12/12/2026):
-- "Chuyển sang bill Z" sau khi bán (order-move-to-z) gửi phiên bản mới của chính chứng từ này (thêm dòng vào extra.zLines) — lõi đảo bút toán
-- cũ rồi ghi lại, dòng sổ kho của quà mang cờ không hoá đơn (0233) → tồn Z / tồn có hoá đơn đúng. Đơn bán trước cột này: trống (chỉ đổi bản chụp như cũ).
-- Chạy bằng vai trò mod_pos_owner trong schema mod_pos: không chạm bảng Core.
-- [2026-12-12 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-120: cột chứng từ bán đã gửi sổ của đơn (giao quyền: Võ Hoàng đóng dấu thay) (đóng góp)

ALTER TABLE orders ADD COLUMN sale_doc jsonb;
COMMENT ON COLUMN orders.sale_doc IS 'Chứng từ bán đã gửi sổ (phiên bản mới nhất do máy chủ POS gửi; đơn sửa ở BH27 thì bản mới nhất ở einvoice_holds.sale_doc) — gốc để gửi phiên bản mới khi chuyển dòng sang bill Z (NT-BH-120). Trống = đơn trước NT-BH-120.';
