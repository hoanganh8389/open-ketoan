-- [2026-12-12 10:33 PM Johnny Chu - Chu Hoàng Anh] DATA-3-CORE — chú thích cột cho bảng nền chứng từ, kho, thuế, tài sản, đơn vị tính, mẫu in (R-DB-5, SC-DATA-3); chỉ COMMENT, không đổi cấu trúc / dữ liệu.
-- id, tenant_id, created_at, updated_at theo quy ước chung nên không chú thích.

COMMENT ON COLUMN asset_allocations.asset_id IS 'Thẻ tài sản (assets.id).';
COMMENT ON COLUMN asset_allocations.line_no IS 'Số thứ tự dòng phân bổ của tài sản.';
COMMENT ON COLUMN asset_allocations.percent IS 'Tỷ lệ phân bổ (%), lớn hơn 0 và không quá 100.';
COMMENT ON COLUMN asset_allocations.expense_account IS 'Số hiệu tài khoản chi phí của dòng phân bổ.';
COMMENT ON COLUMN asset_allocations.cost_item_code IS 'Mã khoản mục chi phí.';
COMMENT ON COLUMN asset_allocations.department_code IS 'Mã bộ phận chịu chi phí.';
COMMENT ON COLUMN asset_allocations.contract_code IS 'Mã hợp đồng.';
COMMENT ON COLUMN asset_allocations.seri_item_id IS 'Định danh đối tượng (ULID) của thẻ tài sản (assets.seri_item_id).';

COMMENT ON COLUMN asset_categories.code IS 'Mã loại tài sản.';
COMMENT ON COLUMN asset_categories.name IS 'Tên loại tài sản.';
COMMENT ON COLUMN asset_categories.expense_account IS 'Số hiệu tài khoản chi phí mặc định của loại.';
COMMENT ON COLUMN asset_categories.useful_life_months IS 'Số tháng sử dụng mặc định khi thêm thẻ.';
COMMENT ON COLUMN asset_categories.is_active IS 'false = ngừng dùng.';

COMMENT ON COLUMN asset_depreciations.asset_id IS 'Thẻ tài sản (assets.id).';
COMMENT ON COLUMN asset_depreciations.year IS 'Năm trích.';
COMMENT ON COLUMN asset_depreciations.month IS 'Tháng trích (1–12).';
COMMENT ON COLUMN asset_depreciations.event_id IS 'Bút toán đã ghi của lần trích (accounting_events.id).';
COMMENT ON COLUMN asset_depreciations.computed_at IS 'Lúc tính.';
COMMENT ON COLUMN asset_depreciations.override_reason IS 'Lý do sửa tay số trích.';
COMMENT ON COLUMN asset_depreciations.override_by IS 'Người sửa tay.';
COMMENT ON COLUMN asset_depreciations.override_at IS 'Lúc sửa tay.';
COMMENT ON COLUMN asset_depreciations.seri_item_id IS 'Định danh đối tượng (ULID) của thẻ tài sản (assets.seri_item_id).';

COMMENT ON COLUMN asset_events.asset_id IS 'Thẻ tài sản (assets.id).';
COMMENT ON COLUMN asset_events.event_date IS 'Ngày sự kiện.';
COMMENT ON COLUMN asset_events.doc_no IS 'Số phiếu.';
COMMENT ON COLUMN asset_events.payload IS 'Nội dung theo loại sự kiện (JSON).';
COMMENT ON COLUMN asset_events.note IS 'Ghi chú.';
COMMENT ON COLUMN asset_events.created_by IS 'Người lập.';
COMMENT ON COLUMN asset_events.seri_item_id IS 'Định danh đối tượng (ULID) của thẻ tài sản (assets.seri_item_id).';

COMMENT ON COLUMN assets.code IS 'Mã thẻ tài sản.';
COMMENT ON COLUMN assets.name IS 'Tên tài sản.';
COMMENT ON COLUMN assets.kind IS 'fixed_asset = tài sản cố định; tool = công cụ dụng cụ; prepaid = chi phí trả trước.';
COMMENT ON COLUMN assets.category_id IS 'Loại tài sản (asset_categories.id).';
COMMENT ON COLUMN assets.branch_id IS 'Chi nhánh (branches.id).';
COMMENT ON COLUMN assets.unit IS 'Đơn vị tính.';
COMMENT ON COLUMN assets.quantity IS 'Số lượng.';
COMMENT ON COLUMN assets.acquired_date IS 'Ngày mua / ghi tăng.';
COMMENT ON COLUMN assets.original_cost IS 'Nguyên giá, lớn hơn 0.';
COMMENT ON COLUMN assets.useful_life_months IS 'Số tháng khấu hao / phân bổ.';
COMMENT ON COLUMN assets.asset_account IS 'Số hiệu tài khoản nguyên giá.';
COMMENT ON COLUMN assets.depreciation_account IS 'Số hiệu tài khoản ghi Có khi trích (hao mòn hoặc chờ phân bổ).';
COMMENT ON COLUMN assets.expense_account IS 'Số hiệu tài khoản chi phí khi trích.';
COMMENT ON COLUMN assets.cost_item_code IS 'Mã khoản mục chi phí.';
COMMENT ON COLUMN assets.department_code IS 'Mã bộ phận sử dụng.';
COMMENT ON COLUMN assets.disposed_date IS 'Ngày ghi giảm; bắt buộc khi status = disposed.';
COMMENT ON COLUMN assets.note IS 'Ghi chú.';
COMMENT ON COLUMN assets.contract_code IS 'Mã hợp đồng.';

COMMENT ON COLUMN authority_invoices.direction IS 'output = bán ra; input = mua vào.';
COMMENT ON COLUMN authority_invoices.seller_tax_code IS 'Mã số thuế người bán.';
COMMENT ON COLUMN authority_invoices.seller_name IS 'Tên người bán.';
COMMENT ON COLUMN authority_invoices.buyer_tax_code IS 'Mã số thuế người mua.';
COMMENT ON COLUMN authority_invoices.buyer_name IS 'Tên người mua.';
COMMENT ON COLUMN authority_invoices.invoice_form IS 'Ký hiệu mẫu số hoá đơn.';
COMMENT ON COLUMN authority_invoices.invoice_date IS 'Ngày hoá đơn.';
COMMENT ON COLUMN authority_invoices.total_before_tax IS 'Tổng tiền trước thuế.';
COMMENT ON COLUMN authority_invoices.total_tax IS 'Tổng tiền thuế GTGT.';
COMMENT ON COLUMN authority_invoices.total_amount IS 'Tổng tiền thanh toán.';
COMMENT ON COLUMN authority_invoices.status IS 'valid / replaced / adjusted / cancelled.';
COMMENT ON COLUMN authority_invoices.check_result IS 'Kết quả kiểm tra trên cổng, nguyên văn.';
COMMENT ON COLUMN authority_invoices.source IS 'Nguồn tải: excel hoặc xml.';
COMMENT ON COLUMN authority_invoices.file_name IS 'Tên tệp đã tải lên.';
COMMENT ON COLUMN authority_invoices.reference_doc_key IS 'Khoá chứng từ tham chiếu liên quan, nếu có.';
COMMENT ON COLUMN authority_invoices.imported_by IS 'Người tải lên.';
COMMENT ON COLUMN authority_invoices.imported_at IS 'Lúc tải lên.';

COMMENT ON COLUMN cit_returns.year IS 'Năm quyết toán.';
COMMENT ON COLUMN cit_returns.status IS 'draft = nháp; final = đã chốt.';
COMMENT ON COLUMN cit_returns.values IS 'Toàn bộ chỉ tiêu tờ khai (JSON).';
COMMENT ON COLUMN cit_returns.manual IS 'Các chỉ tiêu kế toán nhập tay (JSON).';
COMMENT ON COLUMN cit_returns.updated_by IS 'Người sửa gần nhất.';

COMMENT ON COLUMN document_signatures.signer IS 'Người ký: user:<id> hoặc apikey:<id>.';
COMMENT ON COLUMN document_signatures.signer_name IS 'Họ tên người ký lúc ký.';
COMMENT ON COLUMN document_signatures.signed_at IS 'Lúc ký.';
COMMENT ON COLUMN document_signatures.revoked_at IS 'Lúc thu hồi chữ ký; NULL = còn hiệu lực.';
COMMENT ON COLUMN document_signatures.revoked_by IS 'Người thu hồi.';

COMMENT ON COLUMN inventory_costs.year IS 'Năm.';
COMMENT ON COLUMN inventory_costs.month IS 'Tháng (1–12).';
COMMENT ON COLUMN inventory_costs.sku IS 'Mã hàng.';
COMMENT ON COLUMN inventory_costs.opening_qty IS 'Số lượng tồn đầu tháng.';
COMMENT ON COLUMN inventory_costs.opening_value IS 'Giá trị tồn đầu tháng.';
COMMENT ON COLUMN inventory_costs.in_value IS 'Giá trị nhập đưa vào công thức đơn giá.';
COMMENT ON COLUMN inventory_costs.closing_qty IS 'Số lượng tồn cuối tháng.';
COMMENT ON COLUMN inventory_costs.closing_value IS 'Giá trị tồn cuối tháng.';
COMMENT ON COLUMN inventory_costs.computed_at IS 'Lúc tính.';

COMMENT ON COLUMN inventory_movements.event_id IS 'Sự kiện kế toán của chứng từ nguồn (accounting_events.id).';
COMMENT ON COLUMN inventory_movements.branch_id IS 'Chi nhánh (branches.id).';
COMMENT ON COLUMN inventory_movements.doc_type IS 'Loại chứng từ nguồn.';
COMMENT ON COLUMN inventory_movements.doc_date IS 'Ngày chứng từ.';
COMMENT ON COLUMN inventory_movements.line_no IS 'Số dòng trong chứng từ.';
COMMENT ON COLUMN inventory_movements.sku IS 'Mã hàng (ảnh chụp tại ngày chứng từ).';
COMMENT ON COLUMN inventory_movements.name IS 'Tên hàng trên dòng.';
COMMENT ON COLUMN inventory_movements.unit IS 'Đơn vị tính.';
COMMENT ON COLUMN inventory_movements.warehouse_code IS 'Mã kho.';
COMMENT ON COLUMN inventory_movements.department_uid IS 'Định danh bất biến phòng ban pb_… nếu có.';

COMMENT ON COLUMN long_term_balances.as_of IS 'Ngày lập báo cáo tài chính.';
COMMENT ON COLUMN long_term_balances.account_code IS 'Số hiệu tài khoản của số dư.';
COMMENT ON COLUMN long_term_balances.partner_id IS 'Đối tượng (partners.id); NULL = không theo đối tượng.';
COMMENT ON COLUMN long_term_balances.amount IS 'Phần dài hạn của số dư, lớn hơn 0.';
COMMENT ON COLUMN long_term_balances.note IS 'Ghi chú.';

COMMENT ON COLUMN payment_requests.request_no IS 'Số đề nghị thanh toán.';
COMMENT ON COLUMN payment_requests.request_date IS 'Ngày đề nghị.';
COMMENT ON COLUMN payment_requests.branch_code IS 'Mã chi nhánh.';
COMMENT ON COLUMN payment_requests.partner_id IS 'Đối tượng (partners.id); NULL = không theo đối tượng.';
COMMENT ON COLUMN payment_requests.amount IS 'Số tiền đề nghị, lớn hơn 0.';
COMMENT ON COLUMN payment_requests.due_date IS 'Hạn thanh toán.';
COMMENT ON COLUMN payment_requests.method IS 'cash = tiền mặt; bank = chuyển khoản.';
COMMENT ON COLUMN payment_requests.description IS 'Nội dung đề nghị.';
COMMENT ON COLUMN payment_requests.source_ref IS 'Tham chiếu nguồn của đề nghị.';
COMMENT ON COLUMN payment_requests.contract_schedule_id IS 'Kỳ thanh toán hợp đồng (contract_schedules.id), nếu từ hợp đồng.';
COMMENT ON COLUMN payment_requests.status IS 'draft / submitted / approved1 / approved / rejected / paid / cancelled.';
COMMENT ON COLUMN payment_requests.created_by IS 'Người lập.';
COMMENT ON COLUMN payment_requests.created_by_name IS 'Họ tên người lập.';
COMMENT ON COLUMN payment_requests.submitted_at IS 'Lúc gửi duyệt.';
COMMENT ON COLUMN payment_requests.approved1_by IS 'Người duyệt cấp 1.';
COMMENT ON COLUMN payment_requests.approved1_at IS 'Lúc duyệt cấp 1.';
COMMENT ON COLUMN payment_requests.approved2_by IS 'Người duyệt cấp 2.';
COMMENT ON COLUMN payment_requests.approved2_at IS 'Lúc duyệt cấp 2.';
COMMENT ON COLUMN payment_requests.rejected_by IS 'Người từ chối.';
COMMENT ON COLUMN payment_requests.rejected_reason IS 'Lý do từ chối.';
COMMENT ON COLUMN payment_requests.paid_event_id IS 'Bút toán đã chi (accounting_events.id).';
COMMENT ON COLUMN payment_requests.branch_uid IS 'Định danh bất biến chi nhánh / shop cn_….';
COMMENT ON COLUMN payment_requests.department_uid IS 'Định danh bất biến phòng ban pb_… nếu có.';

COMMENT ON COLUMN print_template_settings.updated_by IS 'Người sửa gần nhất.';

COMMENT ON COLUMN reference_documents.kind IS 'Loại chứng từ nguồn: đơn đặt, báo giá, phiếu nhập / xuất, trả hàng, hoá đơn mua / bán, khác.';
COMMENT ON COLUMN reference_documents.doc_key IS 'Khoá chứng từ ở hệ thống gửi.';
COMMENT ON COLUMN reference_documents.doc_no IS 'Số chứng từ.';
COMMENT ON COLUMN reference_documents.doc_date IS 'Ngày chứng từ.';
COMMENT ON COLUMN reference_documents.partner_id IS 'Đối tượng (partners.id); NULL = không theo đối tượng.';
COMMENT ON COLUMN reference_documents.branch_code IS 'Mã chi nhánh.';
COMMENT ON COLUMN reference_documents.total IS 'Tổng tiền.';
COMMENT ON COLUMN reference_documents.due_date IS 'Hạn thanh toán.';
COMMENT ON COLUMN reference_documents.description IS 'Diễn giải.';
COMMENT ON COLUMN reference_documents.source_system IS 'Hệ thống gửi chứng từ.';
COMMENT ON COLUMN reference_documents.payload IS 'Nội dung chứng từ nhận được (JSON).';
COMMENT ON COLUMN reference_documents.used_event_id IS 'Bút toán đã lập từ chứng từ này (accounting_events.id).';
COMMENT ON COLUMN reference_documents.received_at IS 'Lúc nhận.';
COMMENT ON COLUMN reference_documents.branch_uid IS 'Định danh bất biến chi nhánh / shop cn_….';
COMMENT ON COLUMN reference_documents.department_uid IS 'Định danh bất biến phòng ban pb_… nếu có.';

COMMENT ON COLUMN risky_taxpayers.tax_code IS 'Mã số thuế.';
COMMENT ON COLUMN risky_taxpayers.name IS 'Tên người nộp thuế.';
COMMENT ON COLUMN risky_taxpayers.risk IS 'stopped = ngừng hoạt động; absconded = bỏ địa chỉ kinh doanh; suspended = tạm ngừng; high_risk = rủi ro cao; other = khác.';
COMMENT ON COLUMN risky_taxpayers.source IS 'Nguồn thông tin cảnh báo.';
COMMENT ON COLUMN risky_taxpayers.note IS 'Ghi chú.';
COMMENT ON COLUMN risky_taxpayers.updated_by IS 'Người sửa gần nhất.';

COMMENT ON COLUMN tax_info_patches.event_id IS 'Chứng từ được bổ sung (accounting_events.id).';
COMMENT ON COLUMN tax_info_patches.deductible IS 'Có được khấu trừ thuế không.';
COMMENT ON COLUMN tax_info_patches.payment_ref IS 'Chứng từ thanh toán.';
COMMENT ON COLUMN tax_info_patches.note IS 'Ghi chú.';
COMMENT ON COLUMN tax_info_patches.updated_by IS 'Người sửa gần nhất.';

COMMENT ON COLUMN tax_invoice_lines.tax_invoice_id IS 'Hoá đơn (tax_invoices.id).';
COMMENT ON COLUMN tax_invoice_lines.line_no IS 'Số thứ tự dòng.';
COMMENT ON COLUMN tax_invoice_lines.sku IS 'Mã hàng trên dòng (ảnh chụp).';
COMMENT ON COLUMN tax_invoice_lines.name IS 'Tên hàng hoá, dịch vụ.';
COMMENT ON COLUMN tax_invoice_lines.unit IS 'Đơn vị tính.';
COMMENT ON COLUMN tax_invoice_lines.qty IS 'Số lượng.';
COMMENT ON COLUMN tax_invoice_lines.amount_before_tax IS 'Tiền trước thuế của dòng.';
COMMENT ON COLUMN tax_invoice_lines.tax_code IS 'Mã thuế (tax_codes.code).';
COMMENT ON COLUMN tax_invoice_lines.tax_rate IS 'Thuế suất (%).';
COMMENT ON COLUMN tax_invoice_lines.report_group IS 'Nhóm chỉ tiêu trên bảng kê, tờ khai.';
COMMENT ON COLUMN tax_invoice_lines.tax_amount IS 'Tiền thuế GTGT của dòng.';

COMMENT ON COLUMN tax_invoices.branch_id IS 'Chi nhánh (branches.id).';
COMMENT ON COLUMN tax_invoices.direction IS 'output = bán ra; input = mua vào.';
COMMENT ON COLUMN tax_invoices.doc_type IS 'Loại chứng từ nguồn.';
COMMENT ON COLUMN tax_invoices.doc_no IS 'Số chứng từ.';
COMMENT ON COLUMN tax_invoices.doc_date IS 'Ngày chứng từ.';
COMMENT ON COLUMN tax_invoices.invoice_no IS 'Số hoá đơn.';
COMMENT ON COLUMN tax_invoices.invoice_serial IS 'Ký hiệu hoá đơn.';
COMMENT ON COLUMN tax_invoices.invoice_form IS 'Ký hiệu mẫu số hoá đơn.';
COMMENT ON COLUMN tax_invoices.invoice_date IS 'Ngày hoá đơn.';
COMMENT ON COLUMN tax_invoices.status IS 'valid / replaced / adjusted / cancelled.';
COMMENT ON COLUMN tax_invoices.partner_id IS 'Đối tượng (partners.id); NULL = không theo đối tượng.';
COMMENT ON COLUMN tax_invoices.buyer_name IS 'Tên đối tác trên hoá đơn: người mua (bán ra) hoặc người bán (mua vào).';
COMMENT ON COLUMN tax_invoices.buyer_tax_code IS 'Mã số thuế của đối tác: người mua (bán ra) hoặc người bán (mua vào).';
COMMENT ON COLUMN tax_invoices.buyer_address IS 'Địa chỉ của đối tác: người mua (bán ra) hoặc người bán (mua vào).';
COMMENT ON COLUMN tax_invoices.total_before_tax IS 'Tổng tiền trước thuế.';
COMMENT ON COLUMN tax_invoices.total_tax IS 'Tổng tiền thuế GTGT.';
COMMENT ON COLUMN tax_invoices.sign IS '1 = cộng; -1 = trừ (hàng bán trả lại, điều chỉnh giảm).';
COMMENT ON COLUMN tax_invoices.payment_ref IS 'Chứng từ thanh toán.';
COMMENT ON COLUMN tax_invoices.department_uid IS 'Định danh bất biến phòng ban pb_… nếu có.';

COMMENT ON COLUMN taxpayer_profiles.data IS 'Thông tin người nộp thuế in trên tờ khai (JSON).';
COMMENT ON COLUMN taxpayer_profiles.updated_by IS 'Người sửa gần nhất.';

COMMENT ON COLUMN unit_names.note IS 'Ghi chú.';
COMMENT ON COLUMN unit_names.created_by IS 'Người tạo.';
COMMENT ON COLUMN unit_names.updated_by IS 'Người sửa gần nhất.';

COMMENT ON COLUMN vat_returns.period_kind IS 'month = theo tháng; quarter = theo quý.';
COMMENT ON COLUMN vat_returns.year IS 'Năm.';
COMMENT ON COLUMN vat_returns.period IS 'Tháng (1–12) hoặc quý (1–4) theo period_kind.';
COMMENT ON COLUMN vat_returns.status IS 'draft = nháp; final = đã chốt.';
COMMENT ON COLUMN vat_returns.values IS 'Toàn bộ chỉ tiêu tờ khai (JSON).';
COMMENT ON COLUMN vat_returns.manual IS 'Các chỉ tiêu kế toán nhập tay (JSON).';
COMMENT ON COLUMN vat_returns.updated_by IS 'Người sửa gần nhất.';

COMMENT ON COLUMN voucher_recurrence_runs.recurrence_id IS 'Bút toán lặp (voucher_recurrences.id).';
COMMENT ON COLUMN voucher_recurrence_runs.period IS 'Kỳ đã sinh phiếu, dạng YYYY-MM.';
COMMENT ON COLUMN voucher_recurrence_runs.document_id IS 'Phiếu kế toán đã sinh (accounting_events.id).';
COMMENT ON COLUMN voucher_recurrence_runs.created_by IS 'Người sinh.';

COMMENT ON COLUMN voucher_recurrences.template_code IS 'Mã bút toán mẫu (voucher_templates.code).';
COMMENT ON COLUMN voucher_recurrences.name IS 'Tên lịch lặp.';
COMMENT ON COLUMN voucher_recurrences.frequency IS 'monthly = hằng tháng; quarterly = hằng quý; yearly = hằng năm.';
COMMENT ON COLUMN voucher_recurrences.start_month IS 'Tháng bắt đầu, dạng YYYY-MM.';
COMMENT ON COLUMN voucher_recurrences.end_month IS 'Tháng kết thúc, dạng YYYY-MM.';
COMMENT ON COLUMN voucher_recurrences.is_active IS 'false = tạm dừng.';
COMMENT ON COLUMN voucher_recurrences.updated_by IS 'Người sửa gần nhất.';

COMMENT ON COLUMN voucher_templates.code IS 'Mã bút toán mẫu.';
COMMENT ON COLUMN voucher_templates.name IS 'Tên bút toán mẫu.';
COMMENT ON COLUMN voucher_templates.doc_type IS 'receipt / payment / bank_receipt / bank_payment / manual.';
COMMENT ON COLUMN voucher_templates.is_active IS 'false = ngừng dùng.';
COMMENT ON COLUMN voucher_templates.updated_by IS 'Người sửa gần nhất.';
