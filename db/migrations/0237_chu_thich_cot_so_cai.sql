-- [2026-12-12 02:01 PM Johnny Chu - Chu Hoàng Anh] DATA-3-SO-CAI — chú thích cột cho bảng sổ cái / công nợ (R-DB-5, SC-DATA-3); chỉ COMMENT, không đổi cấu trúc / dữ liệu.
-- id, tenant_id, created_at, updated_at theo quy ước chung nên không chú thích.

COMMENT ON COLUMN ledger_entries.branch_id IS 'Chi nhánh của bút toán.';
COMMENT ON COLUMN ledger_entries.period_id IS 'Kỳ kế toán chứa ngày ghi sổ.';
COMMENT ON COLUMN ledger_entries.doc_type IS 'Loại chứng từ nguồn.';
COMMENT ON COLUMN ledger_entries.doc_no IS 'Số chứng từ nguồn.';
COMMENT ON COLUMN ledger_entries.invoice_no IS 'Số hoá đơn (nếu có).';
COMMENT ON COLUMN ledger_entries.doc_date IS 'Ngày trên chứng từ.';
COMMENT ON COLUMN ledger_entries.posting_date IS 'Ngày ghi sổ; quyết định kỳ kế toán.';
COMMENT ON COLUMN ledger_entries.reason_code IS 'Lý do / mục đích định khoản (nếu chứng từ có).';
COMMENT ON COLUMN ledger_entries.partner_id IS 'Đối tượng chính của bút toán.';
COMMENT ON COLUMN ledger_entries.description IS 'Diễn giải.';
COMMENT ON COLUMN ledger_entries.total IS 'Tổng số tiền bút toán = tổng các dòng Nợ.';
COMMENT ON COLUMN ledger_entries.status IS 'posted = đang hiệu lực; reversed = đã có bút toán đảo.';
COMMENT ON COLUMN ledger_entries.created_by IS 'Người ghi sổ (định danh).';

COMMENT ON COLUMN ledger_lines.entry_id IS 'Bút toán chứa dòng.';
COMMENT ON COLUMN ledger_lines.branch_id IS 'Chi nhánh (chép từ bút toán để lọc nhanh).';
COMMENT ON COLUMN ledger_lines.posting_date IS 'Ngày ghi sổ (chép từ bút toán để lọc nhanh).';
COMMENT ON COLUMN ledger_lines.line_no IS 'Số thứ tự dòng trong bút toán.';
COMMENT ON COLUMN ledger_lines.account_code IS 'Số tài khoản.';
COMMENT ON COLUMN ledger_lines.debit IS 'Số tiền ghi Nợ; âm chỉ có ở bút toán đảo.';
COMMENT ON COLUMN ledger_lines.credit IS 'Số tiền ghi Có; âm chỉ có ở bút toán đảo.';
COMMENT ON COLUMN ledger_lines.partner_id IS 'Đối tượng của dòng (khi tài khoản theo dõi đối tượng).';
COMMENT ON COLUMN ledger_lines.tax_code IS 'Mã loại thuế của dòng thuế.';
COMMENT ON COLUMN ledger_lines.product_sku IS 'Mã hàng (dòng hàng hoá, giá vốn).';
COMMENT ON COLUMN ledger_lines.description IS 'Diễn giải dòng.';
COMMENT ON COLUMN ledger_lines.source_line_key IS 'Khoá của dòng chứng từ sinh ra dòng bút toán (nếu có).';

COMMENT ON COLUMN ledger_links.link_type IS 'reversal = đảo, return = trả hàng, adjustment = điều chỉnh, gift = quà tặng, replacement = thay thế.';
COMMENT ON COLUMN ledger_links.reason IS 'Lý do liên kết.';
COMMENT ON COLUMN ledger_links.created_by IS 'Người tạo liên kết (định danh).';

COMMENT ON COLUMN ledger_balances_daily.branch_id IS 'Chi nhánh.';
COMMENT ON COLUMN ledger_balances_daily.account_code IS 'Số tài khoản.';
COMMENT ON COLUMN ledger_balances_daily.posting_date IS 'Ngày ghi sổ.';
COMMENT ON COLUMN ledger_balances_daily.partner_id IS 'Đối tượng; 0 = không theo đối tượng.';
COMMENT ON COLUMN ledger_balances_daily.debit IS 'Cộng phát sinh Nợ trong ngày.';
COMMENT ON COLUMN ledger_balances_daily.credit IS 'Cộng phát sinh Có trong ngày.';

COMMENT ON COLUMN debt_items.event_id IS 'Sự kiện kế toán (chứng từ) sinh ra khoản công nợ.';
COMMENT ON COLUMN debt_items.partner_id IS 'Đối tượng công nợ.';
COMMENT ON COLUMN debt_items.account_code IS 'Tài khoản công nợ.';
COMMENT ON COLUMN debt_items.amount IS 'Số tiền gốc của khoản.';
COMMENT ON COLUMN debt_items.settled_amount IS 'Số đã đối trừ; còn lại = amount − settled_amount.';
COMMENT ON COLUMN debt_items.branch_id IS 'Chi nhánh phát sinh.';
COMMENT ON COLUMN debt_items.doc_no IS 'Số chứng từ.';
COMMENT ON COLUMN debt_items.doc_date IS 'Ngày chứng từ.';
COMMENT ON COLUMN debt_items.department_uid IS 'Bộ phận (mã cơ cấu tổ chức) của khoản.';

COMMENT ON COLUMN debt_allocations.debit_item_id IS 'Khoản ghi Nợ được đối trừ.';
COMMENT ON COLUMN debt_allocations.credit_item_id IS 'Khoản ghi Có dùng để đối trừ.';
COMMENT ON COLUMN debt_allocations.amount IS 'Số tiền đối trừ.';
COMMENT ON COLUMN debt_allocations.alloc_date IS 'Ngày đối trừ.';
COMMENT ON COLUMN debt_allocations.note IS 'Ghi chú.';
COMMENT ON COLUMN debt_allocations.created_by IS 'Người đối trừ (định danh).';

COMMENT ON COLUMN document_sequences.doc_type IS 'Dãy số: loại phiếu, hoặc ledger:entry cho số bút toán.';
COMMENT ON COLUMN document_sequences.year IS 'Năm của dãy số; số bắt đầu lại từ 1 mỗi năm.';
COMMENT ON COLUMN document_sequences.last_no IS 'Số đã cấp gần nhất.';
