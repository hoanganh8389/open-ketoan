-- Đơn online — phản hồi của khách, fanpage / nhân viên trực page, hàng đợi Chờ chia (module pos; phiếu NT-BH-145, NT-BH-146, NT-BH-147, Hoàng chốt 25/12/2026).
-- NT-BH-145: mốc "đã xem" — việc phía khách (bot) ghi sau mốc là chưa xem, máy bán tô dấu "Khách vừa …". Đơn cũ lấy mốc = việc cuối hiện có.
-- NT-BH-146: tên fanpage + tên nhân viên trực page bot gửi kèm lúc chốt đơn (không bắt buộc).
-- NT-BH-147: đơn Chờ chia = branch_code rỗng (máy bán chưa thấy); người điều phối chia cho cửa hàng, ghi giờ chia + người chia; cửa hàng bot đã báo giá.
-- Chạy bằng vai trò mod_pos_owner trong schema mod_pos: không chạm bảng Core.
-- [2026-12-25 09:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-145 / 146 / 147: cột mốc đã xem, page / nhân viên trực, chia đơn (giao quyền: Võ Hoàng đóng dấu thay) (đóng góp)

ALTER TABLE online_orders ADD COLUMN seen_event_id bigint NOT NULL DEFAULT 0;
ALTER TABLE online_orders ADD COLUMN page_name text;
ALTER TABLE online_orders ADD COLUMN agent_name text;
ALTER TABLE online_orders ADD COLUMN quote_branch text;
ALTER TABLE online_orders ADD COLUMN assigned_at timestamptz;
ALTER TABLE online_orders ADD COLUMN assigned_by_name text;

UPDATE online_orders o SET seen_event_id = coalesce((SELECT max(e.event_id) FROM online_order_events e WHERE e.online_id = o.online_id), 0);

CREATE INDEX online_orders_waiting ON online_orders (tenant_id, created_at) WHERE branch_code = '';

COMMENT ON COLUMN online_orders.branch_code IS 'Cửa hàng nhận đơn (máy bán của shop này thấy đơn). Rỗng = Chờ chia (NT-BH-147): người điều phối chưa chia cho cửa hàng nào.';
COMMENT ON COLUMN online_orders.seen_event_id IS 'Mốc đã xem (NT-BH-145): việc phía khách (bot) có event_id lớn hơn là chưa xem — máy bán đặt mốc khi mở chi tiết đơn.';
COMMENT ON COLUMN online_orders.page_name IS 'Tên / mã fanpage bot gửi kèm lúc chốt đơn (NT-BH-146); trống = bot không gửi.';
COMMENT ON COLUMN online_orders.agent_name IS 'Tên nhân viên trực page đã chốt đơn với khách (NT-BH-146); trống = bot không gửi.';
COMMENT ON COLUMN online_orders.quote_branch IS 'Cửa hàng bot đã báo giá khi gửi đơn vào hàng đợi Chờ chia (NT-BH-147).';
COMMENT ON COLUMN online_orders.assigned_at IS 'Lúc người điều phối chia / chuyển đơn cho cửa hàng gần nhất (NT-BH-147).';
COMMENT ON COLUMN online_orders.assigned_by_name IS 'Người chia / chuyển đơn gần nhất (NT-BH-147).';
COMMENT ON COLUMN online_order_events.kind IS 'Việc: created, updated, lines_changed, confirmed, shipping, done, cancelled, note, payment_notice, messages, complaint, complaint_updated, request, request_resolved, shop_notice, rescheduled (hẹn lại, NT-BH-114), assigned (chia / chuyển cửa hàng, NT-BH-147).';
