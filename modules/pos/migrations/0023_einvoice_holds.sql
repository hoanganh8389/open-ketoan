-- Hoá đơn POS chờ kế toán phát hành (module pos, phiếu NT-BH-110, chốt 08/12/2026 mục 3 + 11/12/2026 — Ớt Chuông): công tắc BH17 bật thì máy bán
-- không phát hành tại quầy; đơn vào hàng chờ, kế toán xem / sửa (sửa tự do: dòng, hàng, quà, bill Z, giá, số lượng — sổ sửa theo, chênh lệch ghi
-- phiếu thu thêm / chi trả lại) rồi bấm Phát hành → sự kiện sang website phát hành bằng plugin hoá đơn Viettel, website báo kết quả về.
-- Chạy bằng vai trò mod_pos_owner trong schema mod_pos: không chạm bảng Core. Mọi bảng: tenant_id, RLS, COMMENT.
-- [2026-12-11 04:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: bảng hàng chờ phát hành hoá đơn (giao quyền: Võ Hoàng đóng dấu thay) (đóng góp)

CREATE TABLE einvoice_holds (
  tenant_id        bigint        NOT NULL,
  order_id         text          NOT NULL,
  branch_code      text          NOT NULL,
  order_code       text          NOT NULL,
  business_date    date          NOT NULL,
  status           text          NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'issuing', 'issued', 'error')),
  kind             text          NOT NULL DEFAULT 'sale' CHECK (kind IN ('sale', 'exchange')),
  sale_doc         jsonb         NOT NULL,
  ledger_version   integer       NOT NULL DEFAULT 1,
  total            numeric(18,2) NOT NULL,
  paid_total       numeric(18,2) NOT NULL,
  buyer            jsonb,
  edits            jsonb         NOT NULL DEFAULT '[]'::jsonb,
  request_version  integer,
  invoice_no       text,
  lookup_code      text,
  error            text,
  requested_by     text,
  requested_at     timestamptz,
  issued_at        timestamptz,
  created_at       timestamptz   NOT NULL DEFAULT now(),
  updated_at       timestamptz   NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, order_id)
);
CREATE INDEX einvoice_holds_day ON einvoice_holds (tenant_id, business_date, branch_code, status);
CREATE INDEX einvoice_holds_open ON einvoice_holds (tenant_id, branch_code, business_date) WHERE status IN ('waiting', 'error');
ALTER TABLE einvoice_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE einvoice_holds FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON einvoice_holds USING (public.bizcity_tenant_visible(tenant_id)) WITH CHECK (public.bizcity_tenant_visible(tenant_id));
COMMENT ON TABLE einvoice_holds IS 'Hoá đơn POS chờ kế toán phát hành (NT-BH-110, BH27): mỗi đơn máy bán một dòng khi công tắc BH17 bật; sửa / phát hành ở BH27.';
COMMENT ON COLUMN einvoice_holds.tenant_id IS 'Đơn vị (RLS).';
COMMENT ON COLUMN einvoice_holds.order_id IS 'Id đơn máy bán (mod_pos.orders.order_id).';
COMMENT ON COLUMN einvoice_holds.branch_code IS 'Cửa hàng của đơn.';
COMMENT ON COLUMN einvoice_holds.order_code IS 'Số phiếu đơn (ảnh chụp).';
COMMENT ON COLUMN einvoice_holds.business_date IS 'Ngày bán — cảnh báo cuối ngày theo ngày này.';
COMMENT ON COLUMN einvoice_holds.status IS 'waiting = chờ phát hành; issuing = đã gửi website, chờ kết quả; issued = đã phát hành (invoice_no); error = website báo lỗi (phát hành lại được).';
COMMENT ON COLUMN einvoice_holds.kind IS 'sale = đơn bán (sửa được); exchange = đơn mới của lần đổi hàng (khoá sửa — gắn phiếu trả, chỉ phát hành).';
COMMENT ON COLUMN einvoice_holds.sale_doc IS 'Chứng từ bán đã nộp sổ (phiên bản ledger_version) — gốc để sửa: dòng không đổi giữ nguyên (lô, chương trình), dòng đổi dựng lại theo danh mục.';
COMMENT ON COLUMN einvoice_holds.ledger_version IS 'Phiên bản chứng từ bán trên sổ (sửa = nộp lại cùng mã chứng từ, phiên bản + 1; lõi đảo + ghi lại).';
COMMENT ON COLUMN einvoice_holds.total IS 'Tổng tiền đơn hiện tại (sau sửa).';
COMMENT ON COLUMN einvoice_holds.paid_total IS 'Tổng đã thu của khách cho đơn (lúc bán + thu thêm − chi trả lại qua các lần sửa).';
COMMENT ON COLUMN einvoice_holds.buyer IS 'Người mua trên hoá đơn kế toán sửa (tên, MST, địa chỉ, email); trống = theo đơn.';
COMMENT ON COLUMN einvoice_holds.edits IS 'Nhật ký sửa: [{at, by, byName, reason, before{total,lines}, after{total,lines}, settle{kind,methodCode,amount,docKey,status}}].';
COMMENT ON COLUMN einvoice_holds.request_version IS 'Phiên bản bản sao đơn (mod_pos.orders.version) gửi kèm yêu cầu phát hành — website chỉ phát hành khi bản sao đã tới phiên bản này.';
COMMENT ON COLUMN einvoice_holds.invoice_no IS 'Số hoá đơn website báo về.';
COMMENT ON COLUMN einvoice_holds.lookup_code IS 'Mã tra cứu hoá đơn website báo về.';
COMMENT ON COLUMN einvoice_holds.error IS 'Câu lỗi website báo về (status = error).';
COMMENT ON COLUMN einvoice_holds.requested_by IS 'Người bấm Phát hành (actor id).';
COMMENT ON COLUMN einvoice_holds.requested_at IS 'Lúc bấm Phát hành gần nhất.';
COMMENT ON COLUMN einvoice_holds.issued_at IS 'Lúc website báo phát hành xong.';
COMMENT ON COLUMN einvoice_holds.created_at IS 'Lúc vào hàng chờ (lúc bán).';
COMMENT ON COLUMN einvoice_holds.updated_at IS 'Lúc đổi gần nhất.';
