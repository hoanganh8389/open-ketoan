-- Nhân sự (module nhan-su, PHASE-044 B12, NT-NS-018): ngày công lấy từ lượt chấm POS mang nguồn `pos`. Ngày nguồn `pos` được ghi đè ở lần
-- "Lấy công từ POS" sau; ngày người chấm đã sửa (`manual`) hay từ đơn đã duyệt (`request`) thì không.
-- [2026-12-24 11:20 AM khanhtd] PHASE-044 — B12 (S044-38): timesheet_days.source thêm 'pos' (đóng góp)

ALTER TABLE timesheet_days DROP CONSTRAINT timesheet_days_source_check;
ALTER TABLE timesheet_days ADD CONSTRAINT timesheet_days_source_check CHECK (source IN ('auto', 'manual', 'request', 'pos'));
COMMENT ON COLUMN timesheet_days.source IS 'auto = lịch mặc định; manual = người chấm sửa; request = từ đơn đã duyệt; pos = lấy từ lượt chấm công POS (ghi đè được ở lần lấy sau).';
