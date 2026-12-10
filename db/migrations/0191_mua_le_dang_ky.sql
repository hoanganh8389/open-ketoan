-- [2026-11-29 08:00 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration hợp đồng xuyên suốt (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.3 tài liệu 30: hồ sơ mua lẻ (HD10) theo khung HO — bật đăng ký áp dụng theo đơn vị để khai
-- hạn mức mua theo kỳ / công nợ / đặt hàng cho từng chi nhánh (hạn mức mỗi giao dịch khai ở hồ sơ). Chỉ đổi loại retail chưa bật (đóng góp)
UPDATE dimensions SET extra = extra || '{"hasApplications": true}'::jsonb
 WHERE kind = 'contract_type' AND code = 'retail' AND COALESCE((extra->>'hasApplications')::boolean, false) = false;
