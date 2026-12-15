-- [2026-12-14 09:05 AM Johnny Chu - Chu Hoàng Anh] NT-BH-123 — duyệt migration 0243 khung nhìn đọc phiếu chuyển tiền cho ca bán máy POS (giao quyền: Võ Hoàng đóng dấu thay)
-- [2026-12-14 09:05 AM Võ Hoàng] NT-BH-123 — khung nhìn đọc phiếu chuyển tiền (chi nhánh, hình thức / ngân hàng hai đầu, số tiền, lúc nhận) để "tiền két phải có" của ca trừ tiền mặt đã mang đi nộp (đóng góp)
-- =============================================================================
-- 0243 Khung nhìn đọc phiếu chuyển tiền (phiếu NT-BH-123).
--   Shop TGS bán tới tối, tiền mặt nằm trong két qua đêm; sáng hôm sau (10–11h) nhân viên mang đi nộp ngân hàng và lập Phiếu chuyển tiền
--   trên máy bán (chứng từ cash_transfer, NT-BH-054). Ca bán (module pos) tính "tiền két phải có" = đầu ca + bán tiền mặt + thu nợ tiền mặt
--   − hoàn tiền mặt, chưa trừ tiền đã mang đi → chốt ca báo thiếu oan và tự lập phiếu thiếu két. Module chỉ đọc được bizcity_read.*;
--   accounting_events không có khung nhìn, các khung nhìn sổ cái chỉ có id chi nhánh. Khung nhìn này chỉ đưa các cột ca cần.
--   Cùng khuôn 0044 / 0109 / 0239: security_invoker (RLS đơn vị của bảng gốc vẫn áp), trigger chặn ghi, COMMENT từng cột, chỉ đọc bảng gốc.
--   Không đổi bảng, không chạm sổ, không đổi định khoản.
-- =============================================================================

CREATE OR REPLACE VIEW bizcity_read.cash_transfers WITH (security_invoker = true) AS
SELECT e.tenant_id, b.code AS branch_code, e.doc_key, e.doc_no, e.doc_date, e.received_at, e.status,
       COALESCE(NULLIF(e.payload->>'fromMethodCode', ''), 'TM') AS from_method_code, NULLIF(e.payload->>'fromBankCode', '') AS from_bank_code,
       NULLIF(e.payload->>'toBranchCode', '') AS to_branch_code,
       COALESCE(NULLIF(e.payload->>'toMethodCode', ''), 'TM') AS to_method_code, NULLIF(e.payload->>'toBankCode', '') AS to_bank_code,
       abs(COALESCE((e.payload->'totals'->>'total')::numeric, e.total)) AS amount
  FROM public.accounting_events e
  JOIN public.branches b ON b.id = e.branch_id
 WHERE e.doc_type = 'cash_transfer';

COMMENT ON VIEW bizcity_read.cash_transfers IS 'Phiếu chuyển tiền (chỉ đọc, 0243) — ca bán máy POS trừ tiền mặt mang ra khỏi két. Không có tài khoản hạch toán. Đọc luôn lọc theo chi nhánh + khoảng thời gian.';
COMMENT ON COLUMN bizcity_read.cash_transfers.tenant_id IS 'Đơn vị (RLS của bảng gốc).';
COMMENT ON COLUMN bizcity_read.cash_transfers.branch_code IS 'Chi nhánh chuyển (nơi tiền đi).';
COMMENT ON COLUMN bizcity_read.cash_transfers.doc_key IS 'Khoá chứng từ nguồn.';
COMMENT ON COLUMN bizcity_read.cash_transfers.doc_no IS 'Số phiếu chuyển tiền.';
COMMENT ON COLUMN bizcity_read.cash_transfers.doc_date IS 'Ngày chứng từ.';
COMMENT ON COLUMN bizcity_read.cash_transfers.received_at IS 'Lúc kế toán nhận phiếu (máy bán lưu phiếu) — ca bán so với giờ mở / chốt ca.';
COMMENT ON COLUMN bizcity_read.cash_transfers.status IS 'Trạng thái chứng từ: pending · posted · error · cancelled (ca chỉ tính posted).';
COMMENT ON COLUMN bizcity_read.cash_transfers.from_method_code IS 'Hình thức tiền chuyển đi (vắng = TM tiền mặt, như lõi định khoản).';
COMMENT ON COLUMN bizcity_read.cash_transfers.from_bank_code IS 'Tài khoản ngân hàng chuyển đi; NULL = chuyển từ hình thức from_method_code.';
COMMENT ON COLUMN bizcity_read.cash_transfers.to_branch_code IS 'Chi nhánh nhận (trùng branch_code = chuyển trong chi nhánh, vd nộp két vào ngân hàng).';
COMMENT ON COLUMN bizcity_read.cash_transfers.to_method_code IS 'Hình thức tiền nhận (vắng = TM).';
COMMENT ON COLUMN bizcity_read.cash_transfers.to_bank_code IS 'Tài khoản ngân hàng nhận; NULL = nhận vào hình thức to_method_code.';
COMMENT ON COLUMN bizcity_read.cash_transfers.amount IS 'Số tiền chuyển (VND, dương).';

CREATE TRIGGER bizcity_read_only INSTEAD OF INSERT OR UPDATE OR DELETE ON bizcity_read.cash_transfers
  FOR EACH ROW EXECUTE FUNCTION bizcity_read.reject_write();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT SELECT ON bizcity_read.cash_transfers TO ketoan_app;
  END IF;
END $$;
