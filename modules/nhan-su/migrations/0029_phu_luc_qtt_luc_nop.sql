-- Nhân sự (module nhan-su, PHASE-044 G18, NT-NS-012): ghi nhận nộp 05/QTT-TNCN lưu kèm ba phụ lục 05-1, 05-2, 05-3 như lúc nộp.
-- Trước đây phụ lục luôn tính lại từ hồ sơ, nên sửa hồ sơ (MST, người phụ thuộc) sau khi nộp làm mất số đã nộp.
-- [2026-12-21 11:08 AM khanhtd] PHASE-044 — G18 / NT-NS-012: pit_declarations.annexes (đóng góp)

ALTER TABLE pit_declarations ADD COLUMN annexes jsonb;
COMMENT ON COLUMN pit_declarations.annexes IS 'Ba phụ lục 05-1, 05-2, 05-3/BK-QTT-TNCN và phần đối chiếu lúc ghi nhận nộp (chỉ kỳ năm). Trống = tờ khai quý, hoặc bản ghi nhận trước khi có cột này.';
