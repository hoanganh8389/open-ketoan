-- [2026-11-29 08:00 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration hợp đồng xuyên suốt (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.1 tài liệu 30: TÁCH HẠN MỨC của đăng ký áp dụng hợp đồng (đóng góp)
--   credit_limit    = hạn mức CÔNG NỢ (dư nợ phải trả của đơn vị theo hợp đồng tại thời điểm lập phiếu)
--   purchase_limit  = hạn mức MUA HÀNG theo kỳ (tổng giá trị nhập trong tuần / tháng — purchase_period)
--   order_limit     = hạn mức ĐẶT HÀNG (đơn đặt đã duyệt chưa nhận + đang chờ duyệt)
-- Hạn mức THỰC HIỆN HỢP ĐỒNG = giá trị hợp đồng khi "Hạn mức cứng" (ở hợp đồng, không ở đây).
-- Dữ liệu GĐ5: credit_period tuần / tháng thực chất là hạn mức mua theo kỳ → chuyển sang purchase_limit; credit_period giữ cột, không dùng nữa.

ALTER TABLE contract_applications ADD COLUMN IF NOT EXISTS purchase_limit numeric(20, 2);
ALTER TABLE contract_applications ADD COLUMN IF NOT EXISTS purchase_period text NOT NULL DEFAULT 'month';
ALTER TABLE contract_applications ADD COLUMN IF NOT EXISTS order_limit numeric(20, 2);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contract_applications_purchase_period_check') THEN
    ALTER TABLE contract_applications ADD CONSTRAINT contract_applications_purchase_period_check CHECK (purchase_period IN ('week', 'month', 'quarter'));
  END IF;
END $$;

UPDATE contract_applications
   SET purchase_limit = credit_limit, purchase_period = credit_period, credit_limit = NULL, credit_period = 'none'
 WHERE credit_period IN ('week', 'month') AND purchase_limit IS NULL;

COMMENT ON COLUMN contract_applications.credit_limit IS 'Hạn mức công nợ: dư nợ phải trả của đơn vị theo hợp đồng.';
COMMENT ON COLUMN contract_applications.credit_period IS 'KHÔNG DÙNG từ 0190 (đã chuyển sang purchase_period).';
COMMENT ON COLUMN contract_applications.purchase_limit IS 'Hạn mức mua hàng theo kỳ (purchase_period): tổng giá trị nhập trong kỳ.';
COMMENT ON COLUMN contract_applications.order_limit IS 'Hạn mức đặt hàng: giá trị đơn đặt chưa nhận + đang chờ duyệt.';
COMMENT ON COLUMN contract_applications.purchase_period IS 'Kỳ của hạn mức mua hàng: week · month · quarter.';
