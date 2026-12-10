-- [2026-12-05 09:12 AM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration thêm loại hàng Chi phí trả trước (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-05 09:12 AM Nguyễn Văn Thủy] HD — KHAI MỘT CHỖ: CCDC, tài sản, chi phí trả trước đều là MẶT HÀNG trong bảng mặt hàng chung;
--   loại hàng quyết định mục đích mua vào (tài khoản ở mục đích, 0201). Mục đích MUA-CPTT (chờ phân bổ) đã có nhưng chưa loại hàng
--   nào trỏ tới → thêm loại CP-TRA-TRUOC cho đơn vị có MUA-CPTT mà chưa loại nào trỏ tới. Đơn vị tạo sau: scheme.routes.ts ensurePrepaidType. (đóng góp)
INSERT INTO item_classes (tenant_id, kind, code, name, nature, purchase_purpose_code, created_by, updated_by)
SELECT p.tenant_id, 'type', 'CP-TRA-TRUOC', 'Chi phí trả trước', 'service', 'MUA-CPTT', 'system', 'system'
FROM stock_purposes p
WHERE p.code = 'MUA-CPTT'
  AND NOT EXISTS (SELECT 1 FROM item_classes ic WHERE ic.tenant_id = p.tenant_id AND ic.kind = 'type'
                  AND (ic.purchase_purpose_code = 'MUA-CPTT' OR ic.code = 'CP-TRA-TRUOC'))
ON CONFLICT (tenant_id, kind, code) DO NOTHING;
