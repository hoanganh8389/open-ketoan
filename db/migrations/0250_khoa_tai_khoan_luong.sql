-- [2026-12-09 06:35 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3: khoá tài khoản của bảng lương (payroll_*) cho đơn vị đang có
-- [2026-12-14 03:58 PM khanhtd] PHASE-044 — đổi số 0228 → 0246 (main đã có 0228_chuyen_kho_tra_nhan_thieu; scripts/so-tiep-theo.mjs kiem --doi-so), câu lệnh không đổi (đóng góp)
-- [2026-12-15 01:41 PM khanhtd] PHASE-044 — đổi số 0246 → 0248 (main đã có 0246_khai_thue_mat_hang, 0247_xuat_vat_dong; scripts/so-tiep-theo.mjs kiem --doi-so), câu lệnh không đổi (đóng góp)
-- [2026-12-15 01:44 PM khanhtd] PHASE-044 — đổi số 0248 → 0250 (nhánh dev đã giữ 0248; scripts/so-tiep-theo.mjs migration), câu lệnh không đổi (đóng góp)
-- Đơn vị mới nhận khoá từ gói nền vn-tt99-nen 1.2.0. Đơn vị đang có: chép đúng tài khoản của gói nền nếu tài khoản đó có trong
-- hệ thống tài khoản của đơn vị, đang dùng, là tài khoản chi tiết. Khoá đơn vị đã khai thì giữ (DO NOTHING). Thiếu tài khoản thì
-- bỏ qua; bảng lương đầu tiên sẽ báo khoá thiếu ở lỗi định khoản và kế toán khai ở Quy tắc hạch toán (ACC41).
-- Không đổi cờ theo dõi nhân viên của 334 ở đơn vị đang có (Q044-5 chỉ áp cho hệ thống tài khoản mẫu): bật cờ làm phiếu tay
-- ghi 334 phải chọn nhân viên — đơn vị tự bật ở Danh mục tài khoản khi dùng bảng lương.
INSERT INTO posting_defaults (tenant_id, key, account_code)
SELECT a.tenant_id, k.key, a.code
  FROM (VALUES
        ('payroll_payable', '33411'),
        ('payroll_expense_production', '622'),
        ('payroll_expense_production_overhead', '6271'),
        ('payroll_expense_selling', '64111'),
        ('payroll_expense_admin', '64211'),
        ('payroll_ins_bhxh', '33831'),
        ('payroll_ins_bhyt', '3384'),
        ('payroll_ins_bhtn', '3386'),
        ('payroll_kpcd', '3382'),
        ('payroll_pit', '3335'),
        ('payroll_advance', '1411')
       ) AS k(key, account_code)
  JOIN accounts a ON a.code = k.account_code AND a.is_posting AND a.is_active
ON CONFLICT (tenant_id, key) DO NOTHING;

COMMENT ON TABLE posting_defaults IS 'Tài khoản của Quy tắc hạch toán (ACC41): khoá RULE_KEYS → tài khoản chi tiết trong phạm vi đầu số. Gồm khoá payroll_* của bảng lương (PHASE-044).';
