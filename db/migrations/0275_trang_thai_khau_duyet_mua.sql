-- [2026-12-26 12:20 PM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt migration 0275 trạng thái khâu duyệt chứng từ mua (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-26 12:20 PM Nguyễn Văn Thủy] HT12-CHUAN — chứng từ mua đi qua các khâu duyệt bật ở HT12 · Trình duyệt chứng từ (QT.KS.02) (đóng góp)
-- =============================================================================
-- 0275 Trạng thái khâu duyệt của chứng từ mua (purchase_documents.status).
--   Thêm 4 trạng thái giữa "Chờ duyệt" và "Đã duyệt" (khuôn vòng đời mua-hang.purchase-document ở modules/phan-quyen/permissions/mua-hang.json):
--     checked          Đã kiểm – chờ duyệt     (đơn đặt: kế toán công nợ kiểm)
--     pending_final    Chờ GĐCN duyệt          (đơn đặt vượt ngưỡng / duyệt mọi đơn)
--     received         Đã nhận hàng            (phiếu nhập: thủ kho xác nhận)
--     invoice_checked  Đã kiểm hoá đơn         (phiếu nhập: kế toán hàng hoá kiểm)
--   Chỉ nới ràng buộc, không đổi dữ liệu. Tồn kho / sổ vẫn chỉ ghi khi Duyệt (ghi sổ).
--   Đường lui: khi không còn dòng ở 4 trạng thái mới, đặt lại ràng buộc 4 trạng thái cũ.
-- =============================================================================

ALTER TABLE purchase_documents DROP CONSTRAINT IF EXISTS purchase_documents_status_check;
ALTER TABLE purchase_documents ADD CONSTRAINT purchase_documents_status_check
  CHECK (status = ANY (ARRAY['draft', 'pending_approval', 'checked', 'pending_final', 'received', 'invoice_checked', 'approved', 'cancelled']::text[]));
COMMENT ON CONSTRAINT purchase_documents_status_check ON purchase_documents IS
  'Trạng thái chứng từ mua: nháp, chờ duyệt, 4 khâu duyệt trước ghi sổ (0275: đã kiểm, chờ GĐCN, đã nhận hàng, đã kiểm hoá đơn), đã duyệt, đã huỷ.';
