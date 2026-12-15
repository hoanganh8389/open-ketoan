-- Thu nợ tại quầy máy bán (module pos, phiếu NT-BH-108, chốt 08/12/2026 mục 1): khách nợ ở đơn máy bán (công tắc BH17 "Bán ghi nợ tại máy bán")
-- trả nợ tại quầy → một phiếu thu tiền khách (customer_payment) đối trừ các phiếu bán còn nợ, cũ trước. Bảng giữ lần thu để chốt ca tách
-- "Thu nợ" (tiền mặt vào két) và để biết phần nợ còn lại của từng đơn. Số dư nợ của khách đọc ở sổ 131 (kế toán thu ở open-ketoan cũng trừ).
-- Chạy bằng vai trò mod_pos_owner trong schema mod_pos: không chạm bảng Core. Mọi bảng: tenant_id, RLS, COMMENT.
-- [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: bảng lần thu nợ tại quầy (giao quyền: Võ Hoàng đóng dấu thay) (đóng góp)

CREATE TABLE debt_collections (
  tenant_id        bigint        NOT NULL,
  collection_id    text          NOT NULL,
  branch_code      text          NOT NULL,
  partner_code     text          NOT NULL,
  partner_name     text,
  method_code      text          NOT NULL,
  amount           numeric(18,2) NOT NULL CHECK (amount > 0),
  allocations      jsonb         NOT NULL,
  doc_key          text          NOT NULL,
  created_by       text          NOT NULL,
  created_by_name  text,
  created_at       timestamptz   NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, collection_id)
);
CREATE INDEX debt_collections_branch_time ON debt_collections (tenant_id, branch_code, created_at);
CREATE INDEX debt_collections_partner ON debt_collections (tenant_id, partner_code);
ALTER TABLE debt_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE debt_collections FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON debt_collections USING (public.bizcity_tenant_visible(tenant_id)) WITH CHECK (public.bizcity_tenant_visible(tenant_id));
COMMENT ON TABLE debt_collections IS 'Lần thu nợ tại quầy máy bán (NT-BH-108): mỗi dòng một phiếu thu tiền khách đã nộp sổ, đối trừ phiếu bán còn nợ (cũ trước).';
COMMENT ON COLUMN debt_collections.tenant_id IS 'Đơn vị (RLS).';
COMMENT ON COLUMN debt_collections.collection_id IS 'Id lần thu do máy sinh (UUID) — khoá chống trùng khi máy gửi lại.';
COMMENT ON COLUMN debt_collections.branch_code IS 'Chi nhánh thu (ca của chi nhánh này cộng Thu nợ).';
COMMENT ON COLUMN debt_collections.partner_code IS 'Mã khách trên chứng từ (SĐT hoặc mã khách) — đối tượng công nợ 131.';
COMMENT ON COLUMN debt_collections.partner_name IS 'Tên khách lúc thu (ảnh chụp).';
COMMENT ON COLUMN debt_collections.method_code IS 'Hình thức thu (mã DM05: tiền mặt / chuyển khoản).';
COMMENT ON COLUMN debt_collections.amount IS 'Số tiền thu (đồng).';
COMMENT ON COLUMN debt_collections.allocations IS 'Phần đối trừ từng đơn: [{orderId, code, saleDocKey, amount}] — cũ trước.';
COMMENT ON COLUMN debt_collections.doc_key IS 'docKey phiếu thu tiền khách đã nộp: pos:<chi nhánh>:debt-receipt:<collection_id>.';
COMMENT ON COLUMN debt_collections.created_by IS 'Người thu (actor id).';
COMMENT ON COLUMN debt_collections.created_by_name IS 'Tên người thu (ảnh chụp).';
COMMENT ON COLUMN debt_collections.created_at IS 'Lúc thu (ca bán tính theo giờ này).';
