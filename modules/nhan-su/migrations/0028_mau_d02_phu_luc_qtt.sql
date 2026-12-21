-- Nhân sự (module nhan-su, PHASE-044 G04 / G18; NT-NS-001, NT-NS-012): ba ô hồ sơ mà mẫu in của cơ quan BHXH và cơ quan thuế yêu cầu —
-- D02-LT (QĐ 366/QĐ-BHXH) cột (2) ngày sinh, cột (3) chức danh; phụ lục 05-3/BK-QTT-TNCN chỉ tiêu [10] ngày sinh người phụ thuộc.
-- Cả ba không bắt buộc: trống thì ô trên mẫu để trống, điền tay.
-- [2026-12-21 10:30 AM khanhtd] PHASE-044 — G04 / G18: employees.birth_date, employees.job_title, dependents.birth_date (đóng góp)

ALTER TABLE employees ADD COLUMN birth_date date;
COMMENT ON COLUMN employees.birth_date IS 'Ngày sinh của nhân viên (in ở D02-LT cột 2). Trống = chưa khai.';
ALTER TABLE employees ADD COLUMN job_title text CHECK (job_title IS NULL OR length(job_title) <= 255);
COMMENT ON COLUMN employees.job_title IS 'Chức vụ, chức danh nghề, nghề nghiệp, nơi làm việc (in ở D02-LT cột 3). Trống = chưa khai.';
ALTER TABLE dependents ADD COLUMN birth_date date;
COMMENT ON COLUMN dependents.birth_date IS 'Ngày sinh người phụ thuộc (in ở phụ lục 05-3/BK-QTT-TNCN chỉ tiêu [10]). Trống = chưa khai.';
