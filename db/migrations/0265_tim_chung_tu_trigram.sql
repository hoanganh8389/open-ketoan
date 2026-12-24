-- [2026-12-23 04:00 AM Johnny Chu - Chu Hoàng Anh] HT — duyệt migration 0265 chỉ mục tìm chứng từ (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-23 04:00 AM Nguyễn Văn Thủy] BL-25 — tìm chứng từ nhanh khi sổ lớn: số / đối tượng chứa chữ, người tham gia, nhật ký theo người (đóng góp)
-- =============================================================================
-- 0265 chỉ THÊM CHỈ MỤC, không đổi dữ liệu, không đổi quyền sổ. Quay lui: DROP INDEX.
--   business_documents  doc_no / partner_ref  gin trigram → ô "Tìm số / đối tượng" ở HT18 (ilike '%chữ%') không quét cả sổ
--                       created_by / approved_by           → lọc "Người tham gia" ở HT18
--   audit_logs          (tenant_id, actor, created_at)    → vết theo người (người này đã làm gì, lúc nào)
--   document_versions   (tenant_id, created_by)           → ai đã sửa nội dung chứng từ
-- Tạo trong giao dịch của bộ chạy migration (không CONCURRENTLY được): bản cài lớn nên chạy ngoài giờ cao điểm.
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS business_documents_no_trgm ON business_documents USING gin (doc_no gin_trgm_ops);
CREATE INDEX IF NOT EXISTS business_documents_partner_trgm ON business_documents USING gin (partner_ref gin_trgm_ops);
CREATE INDEX IF NOT EXISTS business_documents_created_by_idx ON business_documents (tenant_id, created_by);
CREATE INDEX IF NOT EXISTS business_documents_approved_by_idx ON business_documents (tenant_id, approved_by) WHERE approved_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS audit_logs_tenant_actor ON audit_logs (tenant_id, actor, created_at DESC);
CREATE INDEX IF NOT EXISTS document_versions_tenant_creator ON document_versions (tenant_id, created_by);
