-- [2026-12-12 02:06 PM Johnny Chu - Chu Hoàng Anh] DATA-3-SU-KIEN — chú thích cột cho bảng cấu hình định khoản và sự kiện kế toán (R-DB-5, SC-DATA-3); chỉ COMMENT, không đổi cấu trúc / dữ liệu.
-- id, tenant_id, created_at, updated_at theo quy ước chung nên không chú thích.

COMMENT ON COLUMN closing_rules.seq IS 'Thứ tự chạy bước kết chuyển.';
COMMENT ON COLUMN closing_rules.from_account IS 'Tài khoản (đầu số) nguồn được kết chuyển.';
COMMENT ON COLUMN closing_rules.to_account IS 'Tài khoản đích nhận số kết chuyển.';
COMMENT ON COLUMN closing_rules.mode IS 'debit = kết chuyển bên Nợ (Nợ − Có), credit = bên Có (Có − Nợ), balance = hai chiều theo số dư.';
COMMENT ON COLUMN closing_rules.description IS 'Diễn giải bút toán kết chuyển.';
COMMENT ON COLUMN closing_rules.is_active IS 'Bước đang chạy.';

COMMENT ON COLUMN posting_defaults.key IS 'Khoá tài khoản ngầm định (vd receivable, cash, tax_output).';
COMMENT ON COLUMN posting_defaults.account_code IS 'Số tài khoản ứng với khoá.';

COMMENT ON COLUMN posting_reasons.code IS 'Mã lý do.';
COMMENT ON COLUMN posting_reasons.name IS 'Tên lý do.';
COMMENT ON COLUMN posting_reasons.counter_account IS 'Tài khoản đối ứng của lý do.';
COMMENT ON COLUMN posting_reasons.revenue_account IS 'Tài khoản doanh thu (khi lý do ghi doanh thu).';
COMMENT ON COLUMN posting_reasons.expense_account IS 'Tài khoản chi phí (khi lý do ghi chi phí).';
COMMENT ON COLUMN posting_reasons.cashflow_code IS 'Mã chỉ tiêu lưu chuyển tiền tệ.';
COMMENT ON COLUMN posting_reasons.is_active IS 'Lý do đang dùng.';

COMMENT ON COLUMN product_posting_groups.code IS 'Mã nhóm hạch toán.';
COMMENT ON COLUMN product_posting_groups.name IS 'Tên nhóm hạch toán.';
COMMENT ON COLUMN product_posting_groups.inventory_account IS 'Tài khoản kho.';
COMMENT ON COLUMN product_posting_groups.cogs_account IS 'Tài khoản giá vốn.';
COMMENT ON COLUMN product_posting_groups.revenue_account IS 'Tài khoản doanh thu.';
COMMENT ON COLUMN product_posting_groups.discount_account IS 'Tài khoản chiết khấu thương mại.';
COMMENT ON COLUMN product_posting_groups.sales_return_account IS 'Tài khoản hàng bán bị trả lại.';
COMMENT ON COLUMN product_posting_groups.is_default IS 'Nhóm mặc định (đúng một nhóm).';

COMMENT ON COLUMN accounting_events.source_system IS 'Hệ thống gửi sự kiện (external = chưa khai).';
COMMENT ON COLUMN accounting_events.doc_type IS 'Loại chứng từ.';
COMMENT ON COLUMN accounting_events.branch_id IS 'Chi nhánh của chứng từ.';
COMMENT ON COLUMN accounting_events.doc_no IS 'Số chứng từ.';
COMMENT ON COLUMN accounting_events.doc_date IS 'Ngày chứng từ.';
COMMENT ON COLUMN accounting_events.partner_id IS 'Đối tượng của chứng từ.';
COMMENT ON COLUMN accounting_events.invoice_no IS 'Số hoá đơn (nếu có).';
COMMENT ON COLUMN accounting_events.total IS 'Tổng tiền chứng từ.';
COMMENT ON COLUMN accounting_events.payload IS 'Nội dung gốc đúng như đã gửi (phiên bản mới nhất).';
COMMENT ON COLUMN accounting_events.status IS 'pending = chờ định khoản, posted = đã ghi sổ, error = lỗi định khoản, cancelled = đã huỷ.';
COMMENT ON COLUMN accounting_events.error_code IS 'Mã lỗi khi định khoản lỗi.';
COMMENT ON COLUMN accounting_events.error_message IS 'Thông báo lỗi khi định khoản lỗi.';
COMMENT ON COLUMN accounting_events.received_at IS 'Lúc nhận phiên bản hiện tại.';
COMMENT ON COLUMN accounting_events.posted_at IS 'Lúc ghi sổ gần nhất.';
COMMENT ON COLUMN accounting_events.warehouse_uid IS 'Phân kho (mã cơ cấu tổ chức) của chứng từ.';
COMMENT ON COLUMN accounting_events.department_uid IS 'Bộ phận (mã cơ cấu tổ chức) của chứng từ.';

COMMENT ON COLUMN accounting_event_versions.event_id IS 'Sự kiện kế toán.';
COMMENT ON COLUMN accounting_event_versions.version IS 'Số phiên bản được giữ lại.';
COMMENT ON COLUMN accounting_event_versions.payload IS 'Nội dung của phiên bản đó.';
COMMENT ON COLUMN accounting_event_versions.received_at IS 'Lúc nhận phiên bản đó.';

COMMENT ON COLUMN posting_log.event_id IS 'Sự kiện kế toán.';
COMMENT ON COLUMN posting_log.doc_type IS 'Loại chứng từ.';
COMMENT ON COLUMN posting_log.doc_no IS 'Số chứng từ.';
COMMENT ON COLUMN posting_log.version IS 'Phiên bản của sự kiện lúc thực hiện.';
COMMENT ON COLUMN posting_log.action IS 'receive, post, repost, error, cancel, cancel_request, unpost.';
COMMENT ON COLUMN posting_log.entry_ids IS 'Các bút toán ghi trong lần này.';
COMMENT ON COLUMN posting_log.reversed IS 'Số bút toán đã đảo trong lần này.';
COMMENT ON COLUMN posting_log.total IS 'Tổng tiền chứng từ lúc đó.';
COMMENT ON COLUMN posting_log.message IS 'Thông báo / lỗi của lần này.';
COMMENT ON COLUMN posting_log.actor IS 'Người thực hiện (định danh).';
