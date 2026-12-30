-- [2026-12-27 11:00 AM Johnny Chu - Chu Hoàng Anh] BL-05-B2 — khung nhìn chỉ đọc số còn chờ nhận theo dòng phiếu chuyển kho (YC-L1-BL05-5), kèm phiên bản phiếu
-- =============================================================================
-- 0278 Số còn chờ của phiếu chuyển kho theo dòng (docs/dac-ta-nghiep-vu/van-hanh-chuoi/bl-05-thiet-ke.md, mục 6 YC-L1-BL05-5).
--   Hồ sơ ngoại lệ (module tra-cuu, BL-05) kiểm lại bằng cách đọc lại số còn chờ từ chứng từ gốc mỗi lần. Module chỉ đọc được bizcity_read.*
--   (data.read-views), không đọc thẳng bảng kho.
--   Cùng công thức với màn chuyển kho (apps/api/src/phan-he/kho/phieu-chuyen-kho.ts, view() › pendingQty): phiếu "shipped" / "receiving" thì
--   số còn chờ của dòng = max(0, số xuất − tổng số các lần nhận và biên bản của dòng đó, cột receipts từ 0256); trạng thái khác thì 0.
--   Test apps/api/test/bl-05-ho-so-ngoai-le-api.test.ts so khung nhìn với pendingQty của API trên cùng phiếu.
--   `version` = băm của trạng thái, dòng, các lần nhận / biên bản và điều chỉnh: đổi khi phiếu đổi những phần này, đọc lại không đổi.
--   Cùng khuôn 0232: security_invoker (RLS đơn vị của bảng gốc vẫn áp), trigger chặn ghi, COMMENT từng cột. Chỉ đọc bảng gốc, không lồng khung
--   nhìn khác. Không đổi bảng, không chạm sổ.
-- =============================================================================

CREATE OR REPLACE VIEW bizcity_read.transfer_pending_lines WITH (security_invoker = true) AS
SELECT d.tenant_id, d.id AS transfer_id, d.doc_no, d.doc_date, d.from_branch_code, d.from_warehouse, d.to_branch_code, d.to_warehouse, d.status,
       l.value ->> 'lineKey' AS line_key, l.value ->> 'sku' AS sku, COALESCE(l.value ->> 'unit', '') AS unit,
       (l.value ->> 'qty')::numeric AS qty_out,
       CASE WHEN d.status IN ('shipped', 'receiving')
            THEN GREATEST(0, (l.value ->> 'qty')::numeric - COALESCE((
              SELECT sum((rl.value ->> 'qty')::numeric)
                FROM jsonb_array_elements(COALESCE(d.receipts, '[]'::jsonb)) r(value)
                CROSS JOIN LATERAL jsonb_array_elements(COALESCE(r.value -> 'lines', '[]'::jsonb)) rl(value)
               WHERE rl.value ->> 'lineKey' = l.value ->> 'lineKey'), 0))
            ELSE 0 END AS qty_pending,
       md5(concat_ws('|', d.status, d.lines::text, COALESCE(d.receipts::text, ''), COALESCE(d.adjust::text, ''))) AS version
  FROM public.stock_transfer_docs d
 CROSS JOIN LATERAL jsonb_array_elements(d.lines) l(value);

COMMENT ON VIEW bizcity_read.transfer_pending_lines IS 'Số còn chờ nhận theo dòng phiếu chuyển kho KHO01, kèm phiên bản phiếu (chỉ đọc, 0278). Cùng công thức pendingQty của màn chuyển kho. Đọc luôn lọc theo phiếu.';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.tenant_id IS 'Đơn vị (RLS của bảng gốc).';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.transfer_id IS 'Định danh phiếu chuyển kho (stock_transfer_docs.id).';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.doc_no IS 'Số phiếu chuyển kho.';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.doc_date IS 'Ngày phiếu.';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.from_branch_code IS 'Chi nhánh xuất.';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.from_warehouse IS 'Kho xuất.';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.to_branch_code IS 'Chi nhánh nhận.';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.to_warehouse IS 'Kho nhận.';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.status IS 'Trạng thái phiếu (draft, shipped, receiving, received, rejected, cancelled).';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.line_key IS 'Khoá dòng của phiếu.';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.sku IS 'Mã hàng của dòng lúc lập phiếu.';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.unit IS 'Đơn vị tính của dòng.';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.qty_out IS 'Số xuất của dòng.';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.qty_pending IS 'Số còn chờ: số xuất trừ các lần nhận và biên bản, khi phiếu đang đi (shipped / receiving); trạng thái khác là 0.';
COMMENT ON COLUMN bizcity_read.transfer_pending_lines.version IS 'Phiên bản phiếu: băm trạng thái, dòng, các lần nhận / biên bản, điều chỉnh. Đổi khi phiếu đổi.';

CREATE TRIGGER bizcity_read_only INSTEAD OF INSERT OR UPDATE OR DELETE ON bizcity_read.transfer_pending_lines
  FOR EACH ROW EXECUTE FUNCTION bizcity_read.reject_write();

-- ── Quyền: vai trò API chỉ SELECT (module nhận quyền qua data.reads → ensureModuleDb) ────────────────────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT SELECT ON bizcity_read.transfer_pending_lines TO ketoan_app;
  END IF;
END $$;
