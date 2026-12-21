-- [2026-12-21 02:30 PM Johnny Chu - Chu Hoàng Anh] HT — duyệt migration 0263 vết giá vốn trên từng phiếu (giao quyền: Nguyễn Văn Thủy)
-- [2026-12-21 10:00 AM Nguyễn Văn Thủy] HT — vết giá vốn trên từng phiếu: mỗi lần tính ghi / ghi đè bút toán giá vốn của phiếu nào, số trước, số sau (đóng góp)
-- =============================================================================
-- 0263 chỉ THÊM BẢNG cogs_fill_trace. Giá vốn nay nằm trên từng phiếu: bút toán doc_type 'cogs' gắn event_id = phiếu, dòng cost_fill;
--      tính lại ghi đè số tiền qua ledger_fill_cost_lines (0091), không đảo. Bảng này là vết để biết phiếu thuộc lần tính nào:
--        mode 'post'   = lần đầu ghi bút toán giá vốn cho phiếu
--             'fill'   = ghi đè số tiền (không đảo)
--             'repost' = đổi cấu trúc dòng (tài khoản, mã) nên đảo bút toán giá vốn cũ, ghi mới
--             'manual' = người dùng sửa tay giá vốn trên phiếu (run_id NULL); lần tính sau vẫn ghi đè
--      Lần tính cuối của một phiếu = run_id lớn nhất. Không đổi sổ, không đổi quyền sổ. Quay lui: DROP TABLE.
-- =============================================================================

CREATE TABLE IF NOT EXISTS cogs_fill_trace (
  id            bigserial PRIMARY KEY,
  tenant_id     bigint NOT NULL,
  run_id        bigint REFERENCES costing_runs(id),
  branch_id     bigint NOT NULL,
  event_id      bigint NOT NULL,
  entry_id      bigint NOT NULL,
  mode          text NOT NULL CHECK (mode IN ('post', 'fill', 'repost', 'manual')),
  amount_before numeric(18, 2) NOT NULL DEFAULT 0,
  amount_after  numeric(18, 2) NOT NULL DEFAULT 0,
  note          text NOT NULL DEFAULT '',
  actor         text NOT NULL DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cogs_fill_trace_event ON cogs_fill_trace (tenant_id, event_id, run_id DESC);
CREATE INDEX IF NOT EXISTS cogs_fill_trace_run ON cogs_fill_trace (run_id);
COMMENT ON TABLE cogs_fill_trace IS 'Vết giá vốn trên phiếu theo lần tính (0263): lần tính nào ghi / ghi đè bút toán giá vốn của phiếu nào, số trước / sau.';
COMMENT ON COLUMN cogs_fill_trace.id IS 'Khoá dòng vết';
COMMENT ON COLUMN cogs_fill_trace.tenant_id IS 'Bản cài (tenant) sở hữu dòng vết';
COMMENT ON COLUMN cogs_fill_trace.run_id IS 'Lần tính giá vốn (costing_runs) đã ghi / ghi đè; NULL khi người dùng sửa tay';
COMMENT ON COLUMN cogs_fill_trace.branch_id IS 'Chi nhánh của bút toán giá vốn';
COMMENT ON COLUMN cogs_fill_trace.event_id IS 'Phiếu (sự kiện chứng từ) mang bút toán giá vốn';
COMMENT ON COLUMN cogs_fill_trace.entry_id IS 'Bút toán giá vốn (ledger_entries, doc_type cogs) bị ghi / ghi đè';
COMMENT ON COLUMN cogs_fill_trace.mode IS 'Cách ghi: post lần đầu, fill ghi đè số tiền, repost đảo và ghi lại vì đổi cấu trúc dòng, manual sửa tay';
COMMENT ON COLUMN cogs_fill_trace.amount_before IS 'Tổng giá vốn của bút toán trước lần ghi này';
COMMENT ON COLUMN cogs_fill_trace.amount_after IS 'Tổng giá vốn của bút toán sau lần ghi này';
COMMENT ON COLUMN cogs_fill_trace.note IS 'Ghi chú (lý do sửa tay hoặc ghi chú lần tính)';
COMMENT ON COLUMN cogs_fill_trace.actor IS 'Người thực hiện (mã người dùng hoặc hệ thống)';
COMMENT ON COLUMN cogs_fill_trace.created_at IS 'Thời điểm ghi vết';

ALTER TABLE cogs_fill_trace ENABLE ROW LEVEL SECURITY;
ALTER TABLE cogs_fill_trace FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON cogs_fill_trace;
CREATE POLICY tenant_isolation ON cogs_fill_trace USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT SELECT, INSERT ON cogs_fill_trace TO ketoan_app;
    GRANT USAGE ON SEQUENCE cogs_fill_trace_id_seq TO ketoan_app;
  END IF;
END $$;
