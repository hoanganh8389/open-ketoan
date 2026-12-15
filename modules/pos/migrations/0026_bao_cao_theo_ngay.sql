-- Đơn máy bán / phiếu trả — chỉ mục theo ngày bán (module pos, phiếu NT-BH-123, chốt Hoàng 14/12/2026):
-- BH16 "Bán lẻ tại quầy" (thẻ của BH29) bỏ trần 92 ngày, số do CSDL tự cộng (dashboard-sql.ts). Xem mọi chi nhánh thì lọc chỉ theo ngày —
-- chỉ mục cũ (tenant_id, branch_code, business_date) không dùng được cho khoảng ngày khi không lọc chi nhánh.
-- Chạy bằng vai trò mod_pos_owner trong schema mod_pos: không chạm bảng Core.
-- [2026-12-14 03:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-123: chỉ mục ngày bán cho báo cáo kỳ dài (giao quyền: Võ Hoàng đóng dấu thay) (đóng góp)

CREATE INDEX IF NOT EXISTS orders_date ON orders (tenant_id, business_date) WHERE status = 'completed';
CREATE INDEX IF NOT EXISTS returns_date ON returns (tenant_id, business_date);
