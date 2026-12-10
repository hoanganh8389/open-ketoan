-- Đơn online chờ ở máy bán (module pos, phiếu NT-BH-109, chốt 08/12/2026 mục 2 + 09/12 đợt 2 mục 3 — Ớt Chuông): bot Facebook (khoá riêng) hoặc
-- nhân viên lập tay một đơn chờ; thu ngân bấm "Ra đơn" đưa ra màn bán, thanh toán thì đơn máy bán mang id đơn chờ → đóng đơn chờ cùng giao dịch.
-- Huỷ (khách bom hàng): không lên sổ, lưu lý do; đếm số lần bom theo SĐT để cảnh báo khi khách đặt lại. Đơn chờ không phải chứng từ, không ghi sổ.
-- Chạy bằng vai trò mod_pos_owner trong schema mod_pos: không chạm bảng Core. Mọi bảng: tenant_id, RLS, COMMENT.
-- [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109: bảng đơn online chờ (giao quyền: Võ Hoàng đóng dấu thay) (đóng góp)

CREATE TABLE online_orders (
  tenant_id        bigint        NOT NULL,
  online_id        text          NOT NULL,
  code             text          NOT NULL,
  branch_code      text          NOT NULL,
  source           text          NOT NULL,
  external_ref     text,
  customer_name    text          NOT NULL DEFAULT '',
  phone            text          NOT NULL DEFAULT '',
  address          text          NOT NULL DEFAULT '',
  note             text          NOT NULL DEFAULT '',
  ship_fee         numeric(18,2) NOT NULL DEFAULT 0 CHECK (ship_fee >= 0),
  lines            jsonb         NOT NULL,
  status           text          NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'done', 'cancelled')),
  order_id         text,
  order_code       text,
  cancel_reason    text,
  cancelled_by     text,
  cancelled_at     timestamptz,
  created_by       text          NOT NULL,
  created_by_name  text,
  created_at       timestamptz   NOT NULL DEFAULT now(),
  updated_at       timestamptz   NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, online_id)
);
CREATE UNIQUE INDEX online_orders_code ON online_orders (tenant_id, code);
CREATE UNIQUE INDEX online_orders_external ON online_orders (tenant_id, source, external_ref) WHERE external_ref IS NOT NULL;
CREATE INDEX online_orders_branch_status ON online_orders (tenant_id, branch_code, status, created_at);
CREATE INDEX online_orders_phone ON online_orders (tenant_id, phone) WHERE status = 'cancelled';
ALTER TABLE online_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE online_orders FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON online_orders USING (public.bizcity_tenant_visible(tenant_id)) WITH CHECK (public.bizcity_tenant_visible(tenant_id));
COMMENT ON TABLE online_orders IS 'Đơn online chờ ở máy bán (NT-BH-109): bot / nhân viên lập, thu ngân Ra đơn → đơn máy bán; huỷ = khách bom hàng (không lên sổ).';
COMMENT ON COLUMN online_orders.tenant_id IS 'Đơn vị (RLS).';
COMMENT ON COLUMN online_orders.online_id IS 'Id đơn chờ (UUID).';
COMMENT ON COLUMN online_orders.code IS 'Mã đơn chờ hiện cho người dùng: OL<yyMMdd><4 số> (duy nhất trong đơn vị).';
COMMENT ON COLUMN online_orders.branch_code IS 'Cửa hàng nhận đơn (máy bán của shop này thấy đơn).';
COMMENT ON COLUMN online_orders.source IS 'Nguồn: mã kênh bán của bot (DM Kênh bán) hoặc "tay" = nhân viên lập tay.';
COMMENT ON COLUMN online_orders.external_ref IS 'Mã đơn bên bot — bot gửi lại cùng mã thì không tạo đơn thứ hai.';
COMMENT ON COLUMN online_orders.customer_name IS 'Tên khách (bot gửi / nhân viên nhập).';
COMMENT ON COLUMN online_orders.phone IS 'SĐT khách — đếm số lần bom hàng theo SĐT.';
COMMENT ON COLUMN online_orders.address IS 'Địa chỉ giao (trống = khách đến lấy).';
COMMENT ON COLUMN online_orders.note IS 'Ghi chú của khách / bot.';
COMMENT ON COLUMN online_orders.ship_fee IS 'Phí ship bot báo (đồng) — máy bán điền sẵn vào đơn giao khi Ra đơn.';
COMMENT ON COLUMN online_orders.lines IS 'Dòng hàng: [{sku, name, unitName, qty, price}] — giá bot báo chỉ để đối chiếu; bán theo bảng giá cửa hàng + CTKM.';
COMMENT ON COLUMN online_orders.status IS 'new = chờ; done = đã ra đơn và thanh toán (order_id); cancelled = huỷ (khách bom hàng).';
COMMENT ON COLUMN online_orders.order_id IS 'Đơn máy bán đã lập từ đơn chờ (khi done).';
COMMENT ON COLUMN online_orders.order_code IS 'Số phiếu đơn máy bán (ảnh chụp).';
COMMENT ON COLUMN online_orders.cancel_reason IS 'Lý do huỷ (khách bom hàng…).';
COMMENT ON COLUMN online_orders.cancelled_by IS 'Người huỷ (actor id).';
COMMENT ON COLUMN online_orders.cancelled_at IS 'Lúc huỷ.';
COMMENT ON COLUMN online_orders.created_by IS 'Người / khoá bot lập đơn (actor id).';
COMMENT ON COLUMN online_orders.created_by_name IS 'Tên người / bot lập (ảnh chụp).';
COMMENT ON COLUMN online_orders.created_at IS 'Lúc lập.';
COMMENT ON COLUMN online_orders.updated_at IS 'Lúc đổi trạng thái gần nhất.';
