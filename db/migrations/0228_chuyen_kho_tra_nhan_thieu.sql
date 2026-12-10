-- [2026-12-10 04:21 PM Johnny Chu - Chu Hoàng Anh] NT-KHO-014 — R-SIG-7: chủ dự án duyệt migration của kiennt (commit dcf3ed97, đóng góp): cột return_of_id nối phiếu chuyển trả phần nhận thiếu về phiếu gốc
-- [2026-12-10 05:30 PM kiennt] NT-KHO-014 — phiếu chuyển kho trả phần nhận thiếu — bên nhận nhập đủ số xuất, phần mềm lập phiếu chuyển ngược
--   (nháp) đúng lô / hạn dùng về bên chuyển; cột này nối phiếu trả về phiếu gốc (đóng góp)
ALTER TABLE stock_transfer_docs ADD COLUMN IF NOT EXISTS return_of_id bigint;
CREATE INDEX IF NOT EXISTS stock_transfer_docs_return_of ON stock_transfer_docs (tenant_id, return_of_id) WHERE return_of_id IS NOT NULL;
COMMENT ON COLUMN stock_transfer_docs.return_of_id IS 'Phiếu trả phần nhận thiếu (NT-KHO-014): id phiếu chuyển kho gốc mà phiếu này trả lại phần lệch; trống = phiếu thường.';
