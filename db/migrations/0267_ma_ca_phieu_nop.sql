-- [2026-12-24 04:55 AM Johnny Chu - Chu Hoàng Anh] BL-07 — duyệt migration 0266 thêm cột mã ca vào khung nhìn đọc phiếu chuyển tiền (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-24 04:55 AM Nguyễn Văn Thủy] BL-07 — khung nhìn phiếu chuyển tiền đưa thêm mã ca bán (payload.shiftCode, L1-13) để ca bán nối đúng phiếu nộp (đóng góp)
-- [2026-12-24 06:20 AM Nguyễn Văn Thủy] BL-07 — giữ số 0266 (main liền mạch tới 0265, SC-DATA-1 cấm hở); dev có 0266_gia_tu_dong_theo_cap và BL-03 cũng giữ 0266: nhánh nào vào main sau thì đổi số + RENAMED (đóng góp)
-- =============================================================================
-- 0266 Mã ca trên khung nhìn đọc phiếu chuyển tiền (BL-07, FR41/FR42).
--   Lõi giữ `shiftCode` của phiếu nộp (L1-13, @bizcity/contracts 0.9.11) nhưng module pos chỉ đọc được bizcity_read.*.
--   Thêm MỘT cột cuối (CREATE OR REPLACE VIEW chỉ được thêm cột ở cuối). Không đổi bảng, không chạm sổ, không đổi định khoản.
--   Quay lui: chạy lại thân khung nhìn của 0243.
-- =============================================================================

CREATE OR REPLACE VIEW bizcity_read.cash_transfers WITH (security_invoker = true) AS
SELECT e.tenant_id, b.code AS branch_code, e.doc_key, e.doc_no, e.doc_date, e.received_at, e.status,
       COALESCE(NULLIF(e.payload->>'fromMethodCode', ''), 'TM') AS from_method_code, NULLIF(e.payload->>'fromBankCode', '') AS from_bank_code,
       NULLIF(e.payload->>'toBranchCode', '') AS to_branch_code,
       COALESCE(NULLIF(e.payload->>'toMethodCode', ''), 'TM') AS to_method_code, NULLIF(e.payload->>'toBankCode', '') AS to_bank_code,
       abs(COALESCE((e.payload->'totals'->>'total')::numeric, e.total)) AS amount,
       NULLIF(btrim(e.payload->>'shiftCode'), '') AS shift_code
  FROM public.accounting_events e
  JOIN public.branches b ON b.id = e.branch_id
 WHERE e.doc_type = 'cash_transfer';

COMMENT ON COLUMN bizcity_read.cash_transfers.shift_code IS 'Mã ca bán của phiếu nộp tiền (L1-13); NULL = phiếu cũ không mang mã ca (chưa nối, BL-07).';
