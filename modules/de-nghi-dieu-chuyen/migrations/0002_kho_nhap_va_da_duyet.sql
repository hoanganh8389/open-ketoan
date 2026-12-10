-- [2026-12-10 kiennt] NGHIEM-THU — NT-KHO-013: kho nhập của đề nghị; "approved" nay là Đã duyệt (chưa lập phiếu chuyển kho), chỗ "đang lập" không đổi trạng thái (đóng góp)
ALTER TABLE phieu ADD COLUMN to_warehouse_code text NOT NULL DEFAULT '';
COMMENT ON COLUMN phieu.to_warehouse_code IS 'Kho nhập của chi nhánh nhận (NT-KHO-013). Trống = kho mặc định của chi nhánh nhận lúc lập phiếu chuyển kho (đề nghị cũ, máy bán không gửi).';
COMMENT ON COLUMN phieu.status IS 'pending = chờ duyệt · approved = đã duyệt, chưa lập phiếu chuyển kho · converted = đã lập phiếu chuyển kho (nháp hoặc đã xuất) · rejected = từ chối · cancelled = người lập huỷ.';
COMMENT ON COLUMN phieu.intent IS 'Chỗ "đang lập KHO01": { by, byName, at } — người khác lập cùng lúc bị chặn; quá 2 phút tự hết. Không đổi trạng thái (NT-KHO-013).';
COMMENT ON COLUMN phieu.transfer IS 'Phiếu chuyển kho KHO01 lập từ đề nghị: { id, docNo, status } — lập ở trạng thái nháp (NT-KHO-013).';
