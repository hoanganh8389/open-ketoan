-- [2026-12-04 10:40 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration phiếu ghép mã hàng NCC (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-04 10:40 PM Nguyễn Văn Thủy] HD — PHIẾU GHÉP MÃ HÀNG NCC (docs/nghiep-vu/39 GĐ3, "huấn luyện" mã):
-- Hàng NCC chưa ghép (mã tạm, 0204) → đề nghị ghép vào mã mình + ĐVT mình tương ứng ĐVT NCC (tỉ lệ lấy theo ĐVT của mặt hàng) → NGƯỜI KHÁC duyệt.
-- Duyệt: ghi "đã học" (hoá đơn sau tự nhận mã mình); tồn đang ở mã tạm từng kho chuyển sang mã mình × tỉ lệ, cùng giá trị, cùng TK kho
-- (phiếu điều chỉnh kho hai chiều, mục đích GHÉP MÃ); mã tạm chuyển "đã ghép". Từ chối: về "chờ ghép". (đóng góp)
ALTER TABLE supplier_items DROP CONSTRAINT IF EXISTS supplier_items_status_check;
ALTER TABLE supplier_items ADD CONSTRAINT supplier_items_status_check CHECK (status IN ('cho_ghep', 'cho_duyet', 'da_ghep'));
ALTER TABLE supplier_items ADD COLUMN IF NOT EXISTS proposed_sku text;
ALTER TABLE supplier_items ADD COLUMN IF NOT EXISTS proposed_unit text;
ALTER TABLE supplier_items ADD COLUMN IF NOT EXISTS proposed_ratio numeric(18,6);
ALTER TABLE supplier_items ADD COLUMN IF NOT EXISTS proposed_by text;
ALTER TABLE supplier_items ADD COLUMN IF NOT EXISTS proposed_at timestamptz;
ALTER TABLE supplier_items ADD COLUMN IF NOT EXISTS note text NOT NULL DEFAULT '';
ALTER TABLE supplier_items ADD COLUMN IF NOT EXISTS reclass_docs jsonb NOT NULL DEFAULT '[]'::jsonb;
COMMENT ON COLUMN supplier_items.proposed_sku IS 'Đề nghị ghép: mã mình (chờ người khác duyệt)';
COMMENT ON COLUMN supplier_items.proposed_unit IS 'Đề nghị ghép: ĐVT mình tương ứng 1 ĐVT NCC';
COMMENT ON COLUMN supplier_items.proposed_ratio IS 'Đề nghị ghép: tỉ lệ ĐVT đó về ĐVT nhỏ nhất của mã mình';
COMMENT ON COLUMN supplier_items.proposed_by IS 'Người đề nghị ghép (người duyệt phải khác)';
COMMENT ON COLUMN supplier_items.proposed_at IS 'Lúc đề nghị ghép';
COMMENT ON COLUMN supplier_items.note IS 'Ghi chú đề nghị / lý do từ chối';
COMMENT ON COLUMN supplier_items.reclass_docs IS 'Phiếu chuyển mã trong kho sinh khi duyệt ghép (số phiếu, kho, số lượng, giá trị)';
