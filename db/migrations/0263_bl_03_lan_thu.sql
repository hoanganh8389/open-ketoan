-- [2026-12-20 11:32 PM Johnny Chu - Chu Hoàng Anh] BL-03 — một lần thu chỉ ghi tiền một lần khi chứng từ đến từ hai cửa
-- Đề xuất đã chốt 20/12: docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-03-DE-XUAT.md.
--   money_collections: chứng từ nào đang giữ một lần thu / hoàn tiền (mã do bên nhận tiền cấp). Chỉ mục duy nhất quyết định khi hai cửa gửi đồng thời.
--   Đây là sổ giữ mã, không phải sổ cái: dòng được thay khi chứng từ giữ mã không còn bút toán hiệu lực (huỷ, bỏ định khoản).
--   Chỉ thêm bảng; không đổi dữ liệu cũ. Đường lui: DROP TABLE money_collections.

CREATE TABLE IF NOT EXISTS money_collections (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id     bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  collection_id text   NOT NULL,
  direction     text   NOT NULL CHECK (direction IN ('in', 'out')),
  event_id      bigint NOT NULL REFERENCES accounting_events(id) ON DELETE CASCADE,
  branch_id     bigint NOT NULL,
  method_code   text   NOT NULL,
  amount        numeric(20,2) NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS money_collections_lan_thu_uq ON money_collections (tenant_id, collection_id, direction);
CREATE INDEX IF NOT EXISTS money_collections_chung_tu_idx ON money_collections (tenant_id, event_id);
COMMENT ON TABLE  money_collections IS 'Chứng từ đang giữ một lần thu / hoàn tiền theo mã lần thu (0263, BL-03)';
COMMENT ON COLUMN money_collections.id            IS 'Khoá dòng';
COMMENT ON COLUMN money_collections.tenant_id     IS 'Đơn vị';
COMMENT ON COLUMN money_collections.collection_id IS 'Mã lần thu do bên nhận tiền cấp';
COMMENT ON COLUMN money_collections.direction     IS 'in thu vào · out hoàn ra';
COMMENT ON COLUMN money_collections.event_id      IS 'Chứng từ đã ghi tiền của lần thu này';
COMMENT ON COLUMN money_collections.branch_id     IS 'Chi nhánh của chứng từ giữ mã';
COMMENT ON COLUMN money_collections.method_code   IS 'Hình thức thanh toán';
COMMENT ON COLUMN money_collections.amount        IS 'Số tiền của lần thu';
COMMENT ON COLUMN money_collections.created_at    IS 'Lúc giữ mã';

DO $$
BEGIN
  ALTER TABLE money_collections ENABLE ROW LEVEL SECURITY;
  ALTER TABLE money_collections FORCE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS tenant_isolation ON money_collections;
  CREATE POLICY tenant_isolation ON money_collections USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON money_collections TO ketoan_app;
    GRANT USAGE ON SEQUENCE money_collections_id_seq TO ketoan_app;
  END IF;
END $$;
