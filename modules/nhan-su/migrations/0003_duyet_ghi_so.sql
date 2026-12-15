-- Nhân sự (module nhan-su, PHASE-044 B4): duyệt, khoá và ghi sổ bảng lương qua chứng từ `payroll` của Kernel (ctx.port(LEDGER).submit).
-- Chạy bằng vai trò mod_nhan_su_owner trong schema mod_nhan_su. Không tạo / sửa bảng Core, không ghi bảng sổ.
-- Trạng thái: draft (tính thử) → submitted (chờ duyệt, khoá sửa) → approved → posted (đã gửi sổ) → paid (đã chi đủ, B5); cancelled.
-- [2026-12-11 09:00 AM khanhtd] PHASE-044 — B4 (S044-6): trạng thái duyệt / ghi sổ, người tính / gửi / duyệt, khoá chứng từ sổ; nhóm chi phí, bộ phận, lương bảo mật ở hồ sơ (đóng góp)

ALTER TABLE employees ADD COLUMN cost_group text NOT NULL DEFAULT 'admin'
  CHECK (cost_group IN ('production', 'production_overhead', 'selling', 'admin'));
ALTER TABLE employees ADD COLUMN org_unit_code text;
ALTER TABLE employees ADD COLUMN confidential boolean NOT NULL DEFAULT false;
ALTER TABLE employees ADD COLUMN partner_code text;
COMMENT ON COLUMN employees.cost_group IS 'Nhóm chi phí của lương (production · production_overhead · selling · admin) — quyết tài khoản chi phí khi ghi sổ (khoá payroll_expense_<nhóm> của Kernel).';
COMMENT ON COLUMN employees.org_unit_code IS 'Mã bộ phận (chiều department trên dòng chi phí lương); trống = không gắn.';
COMMENT ON COLUMN employees.partner_code IS 'Mã của nhân viên ở danh mục đối tượng (khác mã DM04 — Q044-9): đối tượng của dòng Có khi trừ lương thu hồi / khoản trừ khác vào tài khoản bắt buộc đối tượng (1388, 338x).';
COMMENT ON COLUMN employees.confidential IS 'Nhóm lương bảo mật (quản lý cấp cao): dòng lương chỉ người có quyền nhan-su:luong-bao-mat-xem thấy số chi tiết.';

ALTER TABLE payroll_runs DROP CONSTRAINT payroll_runs_status_check;
ALTER TABLE payroll_runs ADD CONSTRAINT payroll_runs_status_check
  CHECK (status IN ('draft', 'submitted', 'approved', 'posted', 'paid', 'cancelled'));
ALTER TABLE payroll_runs ADD COLUMN computed_by text;
ALTER TABLE payroll_runs ADD COLUMN submitted_by text;
ALTER TABLE payroll_runs ADD COLUMN submitted_at timestamptz;
ALTER TABLE payroll_runs ADD COLUMN approval_levels smallint NOT NULL DEFAULT 1 CHECK (approval_levels IN (1, 2));
ALTER TABLE payroll_runs ADD COLUMN approved1_by text;
ALTER TABLE payroll_runs ADD COLUMN approved1_at timestamptz;
ALTER TABLE payroll_runs ADD COLUMN approved_by text;
ALTER TABLE payroll_runs ADD COLUMN approved_at timestamptz;
ALTER TABLE payroll_runs ADD COLUMN returned_reason text;
ALTER TABLE payroll_runs ADD COLUMN doc_key text;
ALTER TABLE payroll_runs ADD COLUMN doc_no text;
ALTER TABLE payroll_runs ADD COLUMN ledger_version integer NOT NULL DEFAULT 0;
ALTER TABLE payroll_runs ADD COLUMN ledger_status text;
ALTER TABLE payroll_runs ADD COLUMN posted_by text;
ALTER TABLE payroll_runs ADD COLUMN posted_at timestamptz;
UPDATE payroll_runs SET computed_by = updated_by;
COMMENT ON COLUMN payroll_runs.status IS 'draft (tính thử) · submitted (chờ duyệt, khoá sửa) · approved (đã duyệt) · posted (đã gửi sổ) · paid (đã chi đủ thực lĩnh) · cancelled (đã huỷ).';
COMMENT ON COLUMN payroll_runs.computed_by IS 'Người lập / tính lại bảng lần cuối (actor id) — không được duyệt bảng này (phân tách nhiệm vụ).';
COMMENT ON COLUMN payroll_runs.submitted_by IS 'Người gửi duyệt (actor id) — không được duyệt bảng này.';
COMMENT ON COLUMN payroll_runs.submitted_at IS 'Lúc gửi duyệt.';
COMMENT ON COLUMN payroll_runs.approval_levels IS 'Số cấp duyệt chụp lúc gửi duyệt (cài đặt bizcity.nhan_su.approval_levels): 1, hoặc 2 người duyệt khác nhau.';
COMMENT ON COLUMN payroll_runs.approved1_by IS 'Người duyệt cấp 1 khi bảng cần 2 cấp (actor id).';
COMMENT ON COLUMN payroll_runs.approved1_at IS 'Lúc duyệt cấp 1.';
COMMENT ON COLUMN payroll_runs.approved_by IS 'Người duyệt cuối (actor id).';
COMMENT ON COLUMN payroll_runs.approved_at IS 'Lúc duyệt cuối.';
COMMENT ON COLUMN payroll_runs.returned_reason IS 'Lý do trả lại / bỏ ghi sổ gần nhất (bảng về nháp).';
COMMENT ON COLUMN payroll_runs.doc_key IS 'docKey của chứng từ payroll trong sổ (nhan-su:payroll:<id>); một bảng một docKey suốt đời, gửi lại thì tăng phiên bản.';
COMMENT ON COLUMN payroll_runs.doc_no IS 'Số chứng từ bảng lương in trên sổ (BL-<kỳ>-<chi nhánh>).';
COMMENT ON COLUMN payroll_runs.ledger_version IS 'Phiên bản chứng từ payroll đã gửi sổ gần nhất (0 = chưa gửi).';
COMMENT ON COLUMN payroll_runs.ledger_status IS 'Trạng thái Kernel trả lần gửi / huỷ gần nhất: posted · pending (chờ định khoản ở ACC14) · unchanged · cancelled · cancel_requested.';
COMMENT ON COLUMN payroll_runs.posted_by IS 'Người ghi sổ (actor id).';
COMMENT ON COLUMN payroll_runs.posted_at IS 'Lúc ghi sổ.';
CREATE UNIQUE INDEX payroll_runs_doc_key_uq ON payroll_runs (tenant_id, doc_key) WHERE doc_key IS NOT NULL;
