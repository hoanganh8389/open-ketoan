-- [2026-12-12 10:06 PM Johnny Chu - Chu Hoàng Anh] DATA-3-DANH-MUC — chú thích cột cho bảng nền danh mục (R-DB-5, SC-DATA-3); chỉ COMMENT, không đổi cấu trúc / dữ liệu.
-- id, tenant_id, created_at, updated_at theo quy ước chung nên không chú thích.

COMMENT ON COLUMN accounts.code IS 'Số hiệu tài khoản (vd 111, 1311), duy nhất trong đơn vị.';
COMMENT ON COLUMN accounts.name IS 'Tên tài khoản.';
COMMENT ON COLUMN accounts.parent_code IS 'Số hiệu tài khoản cấp trên; NULL = tài khoản cấp 1.';
COMMENT ON COLUMN accounts.level IS 'Cấp của tài khoản trong cây (1 = cấp 1).';
COMMENT ON COLUMN accounts.is_posting IS 'true = tài khoản chi tiết, được ghi sổ; false = tài khoản tổng hợp.';
COMMENT ON COLUMN accounts.track_cost_item IS 'Theo dõi theo khoản mục chi phí.';
COMMENT ON COLUMN accounts.track_department IS 'Theo dõi theo bộ phận / phòng ban.';
COMMENT ON COLUMN accounts.track_contract IS 'Theo dõi theo hợp đồng.';
COMMENT ON COLUMN accounts.track_employee IS 'Theo dõi theo nhân viên.';
COMMENT ON COLUMN accounts.track_cashflow IS 'Theo dõi theo chỉ tiêu lưu chuyển tiền tệ.';
COMMENT ON COLUMN accounts.is_active IS 'false = ngừng dùng.';

COMMENT ON COLUMN bank_accounts.code IS 'Mã tài khoản ngân hàng của đơn vị, duy nhất trong đơn vị.';
COMMENT ON COLUMN bank_accounts.bank_name IS 'Tên ngân hàng.';
COMMENT ON COLUMN bank_accounts.bank_branch IS 'Chi nhánh ngân hàng.';
COMMENT ON COLUMN bank_accounts.account_no IS 'Số tài khoản tại ngân hàng.';
COMMENT ON COLUMN bank_accounts.holder IS 'Tên chủ tài khoản.';
COMMENT ON COLUMN bank_accounts.currency IS 'Loại tiền của tài khoản (mặc định VND).';
COMMENT ON COLUMN bank_accounts.note IS 'Ghi chú.';
COMMENT ON COLUMN bank_accounts.is_active IS 'false = ngừng dùng.';
COMMENT ON COLUMN bank_accounts.bank_address IS 'Địa chỉ ngân hàng.';
COMMENT ON COLUMN bank_accounts.bank_phone IS 'Điện thoại ngân hàng.';

COMMENT ON COLUMN cash_plans.period IS 'Tháng kế hoạch, dạng YYYY-MM.';
COMMENT ON COLUMN cash_plans.branch_id IS 'Chi nhánh của khoản dự kiến; NULL = không theo chi nhánh.';
COMMENT ON COLUMN cash_plans.direction IS 'Chiều tiền: in = thu, out = chi.';
COMMENT ON COLUMN cash_plans.cost_item_code IS 'Mã khoản mục thu / chi, nếu có.';
COMMENT ON COLUMN cash_plans.partner_id IS 'Đối tượng liên quan; NULL = không theo đối tượng.';
COMMENT ON COLUMN cash_plans.due_date IS 'Ngày dự kiến thu / chi.';
COMMENT ON COLUMN cash_plans.description IS 'Diễn giải.';
COMMENT ON COLUMN cash_plans.amount IS 'Số tiền dự kiến, không âm.';
COMMENT ON COLUMN cash_plans.source IS 'Nguồn của dòng: manual = nhập tay, debt = từ công nợ đến hạn, contract = từ lịch thanh toán hợp đồng.';
COMMENT ON COLUMN cash_plans.updated_by IS 'Người sửa gần nhất.';

COMMENT ON COLUMN contract_schedules.contract_code IS 'Mã hợp đồng.';
COMMENT ON COLUMN contract_schedules.seq IS 'Số thứ tự kỳ thanh toán trong hợp đồng, từ 1.';
COMMENT ON COLUMN contract_schedules.due_date IS 'Ngày đến hạn của kỳ.';
COMMENT ON COLUMN contract_schedules.amount IS 'Số tiền phải thanh toán của kỳ, không âm.';
COMMENT ON COLUMN contract_schedules.description IS 'Diễn giải.';
COMMENT ON COLUMN contract_schedules.status IS 'Trạng thái kỳ: pending = chờ, paid = đã thanh toán, cancelled = đã huỷ.';
COMMENT ON COLUMN contract_schedules.paid_date IS 'Ngày đã thanh toán; NULL = chưa.';
COMMENT ON COLUMN contract_schedules.updated_by IS 'Người sửa gần nhất.';

COMMENT ON COLUMN cost_norms.period IS 'Tháng áp định mức, dạng YYYY-MM.';
COMMENT ON COLUMN cost_norms.branch_id IS 'Chi nhánh áp định mức; NULL = chung.';
COMMENT ON COLUMN cost_norms.cost_item_code IS 'Mã khoản mục chi phí.';
COMMENT ON COLUMN cost_norms.amount IS 'Số tiền định mức của tháng, không âm.';
COMMENT ON COLUMN cost_norms.note IS 'Ghi chú.';
COMMENT ON COLUMN cost_norms.updated_by IS 'Người sửa gần nhất.';
COMMENT ON COLUMN cost_norms.department_uid IS 'Định danh bất biến của phòng ban áp định mức, nếu có.';

COMMENT ON COLUMN dimensions.kind IS 'Loại chiều: contract, project, department, cost_item, employee, case, capital_source, cash_item (mục thu / chi)…';
COMMENT ON COLUMN dimensions.code IS 'Mã giá trị, duy nhất theo (đơn vị, loại).';
COMMENT ON COLUMN dimensions.name IS 'Tên giá trị.';
COMMENT ON COLUMN dimensions.parent_code IS 'Mã cha cùng loại (cây phân cấp).';
COMMENT ON COLUMN dimensions.note IS 'Ghi chú.';
COMMENT ON COLUMN dimensions.extra IS 'Thuộc tính riêng theo loại chiều (JSON).';
COMMENT ON COLUMN dimensions.is_active IS 'false = ngừng dùng.';
COMMENT ON COLUMN dimensions.created_by IS 'Người tạo.';
COMMENT ON COLUMN dimensions.updated_by IS 'Người sửa gần nhất.';

COMMENT ON COLUMN item_classes.kind IS 'Loại phân lớp hàng: brand = nhãn, industry = ngành, group = nhóm hàng, type = loại hàng.';
COMMENT ON COLUMN item_classes.code IS 'Mã phân lớp, duy nhất theo (đơn vị, loại).';
COMMENT ON COLUMN item_classes.name IS 'Tên phân lớp.';
COMMENT ON COLUMN item_classes.parent_code IS 'Mã cha cùng loại (cây phân cấp).';
COMMENT ON COLUMN item_classes.is_active IS 'false = ngừng dùng.';
COMMENT ON COLUMN item_classes.created_by IS 'Người tạo.';
COMMENT ON COLUMN item_classes.updated_by IS 'Người sửa gần nhất.';
COMMENT ON COLUMN item_classes.full_name IS 'Tên đầy đủ.';
COMMENT ON COLUMN item_classes.note IS 'Ghi chú.';

COMMENT ON COLUMN partner_groups.code IS 'Mã nhóm đối tượng.';
COMMENT ON COLUMN partner_groups.name IS 'Tên nhóm.';
COMMENT ON COLUMN partner_groups.parent_code IS 'Mã nhóm cha; NULL = nhóm gốc.';
COMMENT ON COLUMN partner_groups.note IS 'Ghi chú.';
COMMENT ON COLUMN partner_groups.is_active IS 'false = ngừng dùng.';

COMMENT ON COLUMN partners.code IS 'Mã đối tượng, duy nhất trong đơn vị — khoá để module tham chiếu.';
COMMENT ON COLUMN partners.name IS 'Tên đối tượng.';
COMMENT ON COLUMN partners.kind IS 'Loại chính: customer / supplier / employee / internal / other.';
COMMENT ON COLUMN partners.tax_code IS 'Mã số thuế.';
COMMENT ON COLUMN partners.address IS 'Địa chỉ — dữ liệu cá nhân (PII, STD-DATA-10).';
COMMENT ON COLUMN partners.email IS 'Email — dữ liệu cá nhân (PII, STD-DATA-10).';
COMMENT ON COLUMN partners.note IS 'Ghi chú.';
COMMENT ON COLUMN partners.bank_account_holder IS 'Tên chủ tài khoản ngân hàng của đối tượng — dữ liệu cá nhân (PII, STD-DATA-10).';
COMMENT ON COLUMN partners.fax IS 'Số fax.';
COMMENT ON COLUMN partners.website IS 'Trang web.';
COMMENT ON COLUMN partners.birth_date IS 'Ngày sinh — dữ liệu cá nhân (PII, STD-DATA-10).';
COMMENT ON COLUMN partners.gender IS 'Giới tính: male / female; rỗng = không khai — dữ liệu cá nhân (PII, STD-DATA-10).';
COMMENT ON COLUMN partners.alias IS 'Tên gọi khác.';
COMMENT ON COLUMN partners.is_prospect IS 'true = khách tiềm năng, chưa phát sinh giao dịch.';
COMMENT ON COLUMN partners.customer_type IS 'personal = cá nhân, business = tổ chức; rỗng = không khai.';

COMMENT ON COLUMN payment_methods.code IS 'Mã phương thức (vd TM tiền mặt, CK chuyển khoản).';
COMMENT ON COLUMN payment_methods.name IS 'Tên phương thức.';
COMMENT ON COLUMN payment_methods.account_code IS 'Số hiệu tài khoản kế toán ghi nhận tiền của phương thức này.';
COMMENT ON COLUMN payment_methods.is_receivable IS 'true = tiền chưa về (ví, cổng thanh toán): ghi nhận phải thu đối tác.';
COMMENT ON COLUMN payment_methods.is_active IS 'false = ngừng dùng.';
COMMENT ON COLUMN payment_methods.note IS 'Ghi chú.';
COMMENT ON COLUMN payment_methods.sort_order IS 'Thứ tự hiển thị.';

COMMENT ON COLUMN price_list_branches.branch_code IS 'Mã chi nhánh áp bảng giá.';
COMMENT ON COLUMN price_list_branches.price_list_code IS 'Mã bảng giá (price_lists.code).';

COMMENT ON COLUMN price_lists.code IS 'Mã bảng giá, duy nhất trong đơn vị.';
COMMENT ON COLUMN price_lists.name IS 'Tên bảng giá.';
COMMENT ON COLUMN price_lists.is_company IS 'true = bảng giá công ty, dùng làm giá so ở lưới giá.';
COMMENT ON COLUMN price_lists.is_active IS 'false = ngừng dùng.';
COMMENT ON COLUMN price_lists.note IS 'Ghi chú.';

COMMENT ON COLUMN product_prices.price_list_code IS 'Mã bảng giá (price_lists.code).';
COMMENT ON COLUMN product_prices.sku IS 'Mã hàng (products.sku).';
COMMENT ON COLUMN product_prices.unit IS 'Đơn vị tính của giá (product_units.unit).';
COMMENT ON COLUMN product_prices.price IS 'Giá theo đơn vị tính; NULL = chưa khai giá.';
COMMENT ON COLUMN product_prices.note IS 'Ghi chú.';

COMMENT ON COLUMN product_units.sku IS 'Mã hàng (products.sku).';
COMMENT ON COLUMN product_units.weight_kg IS 'Khối lượng của một đơn vị tính (kg).';
COMMENT ON COLUMN product_units.note IS 'Ghi chú.';

COMMENT ON COLUMN products.sku IS 'Mã hàng theo SKU_RULE, duy nhất trong đơn vị — khoá để module tham chiếu.';
COMMENT ON COLUMN products.name IS 'Tên mặt hàng.';
COMMENT ON COLUMN products.unit IS 'Đơn vị tính chính.';
COMMENT ON COLUMN products.posting_group_code IS 'Nhóm hạch toán (product_posting_groups).';
COMMENT ON COLUMN products.tax_out_code IS 'Mã thuế GTGT đầu ra mặc định (tax_codes.code).';
COMMENT ON COLUMN products.tax_in_code IS 'Mã thuế GTGT đầu vào mặc định (tax_codes.code).';
COMMENT ON COLUMN products.is_active IS 'false = ngừng dùng.';
COMMENT ON COLUMN products.image_url IS 'Đường dẫn ảnh mặt hàng.';
COMMENT ON COLUMN products.description IS 'Mô tả.';
COMMENT ON COLUMN products.weight_kg IS 'Khối lượng của một đơn vị tính chính (kg).';
COMMENT ON COLUMN products.origin IS 'Xuất xứ.';
COMMENT ON COLUMN products.updated_by IS 'Người sửa gần nhất.';

COMMENT ON COLUMN tax_codes.code IS 'Mã thuế (vd R08, R10, KCT).';
COMMENT ON COLUMN tax_codes.name IS 'Tên mã thuế.';
COMMENT ON COLUMN tax_codes.rate IS 'Thuế suất (%).';
COMMENT ON COLUMN tax_codes.is_active IS 'false = ngừng dùng.';
