-- Đơn online — Hẹn lại (module pos, phiếu NT-BH-114, chốt 11/12/2026 docs123/ot-chuong/06-RA-SOAT-BOT-09-12.md mục 3 câu C5):
-- nhân viên gọi khách, khách hẹn giờ khác → ghi giờ hẹn + ghi chú trên đơn; đơn GIỮ trạng thái (Mới / Đã xác nhận), không tính bom.
-- Bot nhận việc "rescheduled" qua "có gì mới từ mốc X" / webhook để nhắn khách. Giờ hẹn cũng là mốc khung giờ của màn điều chuyển (NT-BH-116).
-- Chạy bằng vai trò mod_pos_owner trong schema mod_pos: không chạm bảng Core.
-- [2026-12-11 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-114: cột giờ hẹn + ghi chú hẹn của đơn online (giao quyền: Võ Hoàng đóng dấu thay) (đóng góp)

ALTER TABLE online_orders ADD COLUMN appointment_at timestamptz;
ALTER TABLE online_orders ADD COLUMN appointment_note text;
COMMENT ON COLUMN online_orders.appointment_at IS 'Giờ hẹn lại với khách (nhân viên ghi khi bấm Hẹn lại, NT-BH-114); trống = chưa hẹn. Đơn giữ trạng thái.';
COMMENT ON COLUMN online_orders.appointment_note IS 'Ghi chú của lần hẹn lại gần nhất (vd khách bận, gọi lại sau 17h).';
COMMENT ON COLUMN online_order_events.kind IS 'Việc: created, updated, lines_changed, confirmed, shipping, done, cancelled, note, payment_notice, messages, complaint, complaint_updated, request, request_resolved, shop_notice, rescheduled (hẹn lại, NT-BH-114).';
