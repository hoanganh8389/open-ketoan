-- Đơn online — luồng đầy đủ cho bot (module pos, phiếu NT-BH-109, chốt 10/12/2026 docs123/ot-chuong/04-CHOT-10-12-BOT-ONLINE.md):
-- vòng đời Mới → Đã xác nhận → Đang giao → Hoàn tất (ghi sổ lúc này) | Huỷ (khách huỷ / khách bom / shop huỷ); nhật ký từng đơn (cũng là
-- nguồn "có gì mới từ mốc X" cho bot); đoạn hội thoại với khách (chữ + ảnh) làm căn cứ; khiếu nại; yêu cầu của khách khi đơn đang giao.
-- Đơn online vẫn không phải chứng từ, không ghi sổ. Chạy bằng vai trò mod_pos_owner trong schema mod_pos: không chạm bảng Core.
-- [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109 (chốt 10/12): luồng đơn online đầy đủ (giao quyền: Võ Hoàng đóng dấu thay) (đóng góp)

ALTER TABLE online_orders DROP CONSTRAINT IF EXISTS online_orders_status_check;
ALTER TABLE online_orders ADD CONSTRAINT online_orders_status_check CHECK (status IN ('new', 'confirmed', 'shipping', 'done', 'cancelled'));
ALTER TABLE online_orders ADD COLUMN cancel_kind text CHECK (cancel_kind IN ('customer', 'bom', 'shop'));
UPDATE online_orders SET cancel_kind = 'bom' WHERE status = 'cancelled' AND cancel_kind IS NULL;
ALTER TABLE online_orders ADD COLUMN payment_notice jsonb;
ALTER TABLE online_orders ADD COLUMN status_at timestamptz NOT NULL DEFAULT now();
DROP INDEX IF EXISTS online_orders_phone;
CREATE INDEX online_orders_phone ON online_orders (tenant_id, phone, cancel_kind);
COMMENT ON COLUMN online_orders.status IS 'new = mới; confirmed = shop đã gọi xác nhận; shipping = đang giao; done = hoàn tất (đã lập đơn máy bán, ghi sổ — order_id); cancelled = huỷ (cancel_kind).';
COMMENT ON COLUMN online_orders.cancel_kind IS 'Loại huỷ: customer = khách huỷ trước khi giao (không tính bom); bom = khách không nhận hàng (tính bom); shop = shop huỷ (hết hàng…).';
COMMENT ON COLUMN online_orders.payment_notice IS 'Khách báo đã chuyển khoản trước (bot gửi): { amount, method, transactionRef, paidAt, note } — nhân viên đối chiếu lúc Hoàn tất, không tự ghi thu.';
COMMENT ON COLUMN online_orders.status_at IS 'Lúc vào trạng thái hiện tại.';

-- Nhật ký từng đơn: mọi việc bot gửi / nhân viên làm. id tăng dần = mốc "có gì mới" của bot. event_ref = mã sự kiện bot gửi (gửi lại không ghi trùng).
CREATE TABLE online_order_events (
  tenant_id   bigint      NOT NULL,
  event_id    bigint      GENERATED ALWAYS AS IDENTITY,
  online_id   text        NOT NULL,
  kind        text        NOT NULL,
  side        text        NOT NULL CHECK (side IN ('bot', 'shop')),
  data        jsonb       NOT NULL DEFAULT '{}'::jsonb,
  event_ref   text,
  actor       text        NOT NULL,
  actor_name  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, event_id)
);
CREATE UNIQUE INDEX online_order_events_ref ON online_order_events (tenant_id, event_ref) WHERE event_ref IS NOT NULL;
CREATE INDEX online_order_events_order ON online_order_events (tenant_id, online_id, event_id);
ALTER TABLE online_order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE online_order_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON online_order_events USING (public.bizcity_tenant_visible(tenant_id)) WITH CHECK (public.bizcity_tenant_visible(tenant_id));
COMMENT ON TABLE online_order_events IS 'Nhật ký đơn online (NT-BH-109): bot gửi gì, shop làm gì; event_id là mốc "có gì mới" bot hỏi lại.';
COMMENT ON COLUMN online_order_events.tenant_id IS 'Đơn vị (RLS).';
COMMENT ON COLUMN online_order_events.event_id IS 'Số thứ tự tăng dần (mốc cho bot).';
COMMENT ON COLUMN online_order_events.online_id IS 'Đơn online.';
COMMENT ON COLUMN online_order_events.kind IS 'Việc: created, updated, lines_changed, confirmed, shipping, done, cancelled, note, payment_notice, messages, complaint, complaint_updated, request, request_resolved, shop_notice.';
COMMENT ON COLUMN online_order_events.side IS 'Ai làm: bot (khách qua bot) hay shop (nhân viên).';
COMMENT ON COLUMN online_order_events.data IS 'Nội dung việc (trước / sau, lý do, kết quả…).';
COMMENT ON COLUMN online_order_events.event_ref IS 'Mã sự kiện bot gửi kèm lệnh — trùng thì không ghi lại.';
COMMENT ON COLUMN online_order_events.actor IS 'Người / khoá bot làm (actor id).';
COMMENT ON COLUMN online_order_events.actor_name IS 'Tên người / bot (ảnh chụp).';
COMMENT ON COLUMN online_order_events.created_at IS 'Lúc ghi.';

-- Ảnh / tệp bot gửi (ảnh chụp hội thoại, ảnh khiếu nại, ảnh chuyển khoản): giữ bản sao vì link ảnh Facebook hết hạn.
CREATE TABLE online_files (
  tenant_id     bigint      NOT NULL,
  file_id       text        NOT NULL,
  online_id     text        NOT NULL,
  file_name     text        NOT NULL,
  content_type  text        NOT NULL,
  bytes         bytea,
  source_url    text,
  size          integer     NOT NULL DEFAULT 0,
  sha256        text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, file_id)
);
CREATE INDEX online_files_order ON online_files (tenant_id, online_id);
ALTER TABLE online_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE online_files FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON online_files USING (public.bizcity_tenant_visible(tenant_id)) WITH CHECK (public.bizcity_tenant_visible(tenant_id));
COMMENT ON TABLE online_files IS 'Ảnh / tệp bot gửi kèm đơn online (NT-BH-109) — giữ bản sao (≤ 3 MB / tệp).';
COMMENT ON COLUMN online_files.tenant_id IS 'Đơn vị (RLS).';
COMMENT ON COLUMN online_files.file_id IS 'Id tệp (UUID).';
COMMENT ON COLUMN online_files.online_id IS 'Đơn online.';
COMMENT ON COLUMN online_files.file_name IS 'Tên tệp.';
COMMENT ON COLUMN online_files.content_type IS 'Kiểu tệp (image/jpeg…).';
COMMENT ON COLUMN online_files.bytes IS 'Nội dung tệp; trống khi chỉ có link (tải không được).';
COMMENT ON COLUMN online_files.source_url IS 'Link gốc bot gửi (nếu gửi link).';
COMMENT ON COLUMN online_files.size IS 'Số byte.';
COMMENT ON COLUMN online_files.sha256 IS 'Băm nội dung.';
COMMENT ON COLUMN online_files.created_at IS 'Lúc nhận.';

-- Đoạn hội thoại khách ↔ page (bot gửi) — căn cứ gốc để nhân viên đọc lại.
CREATE TABLE online_messages (
  tenant_id   bigint      NOT NULL,
  message_id  text        NOT NULL,
  online_id   text        NOT NULL,
  sent_at     timestamptz NOT NULL,
  sender      text        NOT NULL CHECK (sender IN ('customer', 'bot', 'staff')),
  text        text        NOT NULL DEFAULT '',
  file_id     text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, online_id, message_id)
);
CREATE INDEX online_messages_order ON online_messages (tenant_id, online_id, sent_at);
ALTER TABLE online_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE online_messages FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON online_messages USING (public.bizcity_tenant_visible(tenant_id)) WITH CHECK (public.bizcity_tenant_visible(tenant_id));
COMMENT ON TABLE online_messages IS 'Tin nhắn khách ↔ page bot gửi kèm đơn online (NT-BH-109) — chữ hoặc ảnh; gửi lại cùng message_id không ghi trùng.';
COMMENT ON COLUMN online_messages.tenant_id IS 'Đơn vị (RLS).';
COMMENT ON COLUMN online_messages.message_id IS 'Mã tin nhắn bên bot.';
COMMENT ON COLUMN online_messages.online_id IS 'Đơn online.';
COMMENT ON COLUMN online_messages.sent_at IS 'Lúc gửi tin (theo bot).';
COMMENT ON COLUMN online_messages.sender IS 'Ai nhắn: customer (khách), bot (bot / page), staff (nhân viên page).';
COMMENT ON COLUMN online_messages.text IS 'Nội dung chữ.';
COMMENT ON COLUMN online_messages.file_id IS 'Ảnh kèm (online_files).';
COMMENT ON COLUMN online_messages.created_at IS 'Lúc nhận.';

-- Khiếu nại của khách (qua bot hoặc nhân viên ghi) — nhân viên xử lý, ghi kết quả; đổi / trả / hoàn tiền đi luồng trả hàng.
CREATE TABLE online_complaints (
  tenant_id      bigint      NOT NULL,
  complaint_id   text        NOT NULL,
  online_id      text        NOT NULL,
  kind           text        NOT NULL,
  content        text        NOT NULL,
  file_ids       jsonb       NOT NULL DEFAULT '[]'::jsonb,
  status         text        NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'processing', 'resolved')),
  result         text,
  created_by     text        NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_by     text,
  updated_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, complaint_id)
);
CREATE INDEX online_complaints_order ON online_complaints (tenant_id, online_id);
CREATE INDEX online_complaints_status ON online_complaints (tenant_id, status, created_at);
ALTER TABLE online_complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE online_complaints FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON online_complaints USING (public.bizcity_tenant_visible(tenant_id)) WITH CHECK (public.bizcity_tenant_visible(tenant_id));
COMMENT ON TABLE online_complaints IS 'Khiếu nại đơn online (NT-BH-109): Mới / Đang xử lý / Đã xử lý + kết quả.';
COMMENT ON COLUMN online_complaints.tenant_id IS 'Đơn vị (RLS).';
COMMENT ON COLUMN online_complaints.complaint_id IS 'Id khiếu nại (UUID).';
COMMENT ON COLUMN online_complaints.online_id IS 'Đơn online bị khiếu nại.';
COMMENT ON COLUMN online_complaints.kind IS 'Loại: wrong_item (sai hàng), missing (thiếu), damaged (hỏng / hết hạn), late (giao chậm), attitude (thái độ), other.';
COMMENT ON COLUMN online_complaints.content IS 'Nội dung khách báo.';
COMMENT ON COLUMN online_complaints.file_ids IS 'Ảnh kèm (online_files).';
COMMENT ON COLUMN online_complaints.status IS 'new / processing / resolved.';
COMMENT ON COLUMN online_complaints.result IS 'Kết quả xử lý nhân viên ghi (báo lại khách qua bot).';
COMMENT ON COLUMN online_complaints.created_by IS 'Người / khoá bot ghi.';
COMMENT ON COLUMN online_complaints.created_at IS 'Lúc ghi.';
COMMENT ON COLUMN online_complaints.updated_by IS 'Người cập nhật gần nhất.';
COMMENT ON COLUMN online_complaints.updated_at IS 'Lúc cập nhật gần nhất.';

-- Yêu cầu của khách khi đơn đang giao (sửa thông tin / sửa hàng / huỷ): không sửa thẳng, nhân viên nhận hoặc từ chối.
CREATE TABLE online_requests (
  tenant_id    bigint      NOT NULL,
  request_id   text        NOT NULL,
  online_id    text        NOT NULL,
  kind         text        NOT NULL CHECK (kind IN ('update', 'cancel')),
  payload      jsonb       NOT NULL DEFAULT '{}'::jsonb,
  status       text        NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'accepted', 'rejected')),
  note         text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  resolved_by  text,
  resolved_at  timestamptz,
  PRIMARY KEY (tenant_id, request_id)
);
CREATE INDEX online_requests_order ON online_requests (tenant_id, online_id, status);
ALTER TABLE online_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE online_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON online_requests USING (public.bizcity_tenant_visible(tenant_id)) WITH CHECK (public.bizcity_tenant_visible(tenant_id));
COMMENT ON TABLE online_requests IS 'Yêu cầu của khách lúc đơn online đang giao (NT-BH-109): sửa / huỷ — nhân viên nhận hoặc từ chối.';
COMMENT ON COLUMN online_requests.tenant_id IS 'Đơn vị (RLS).';
COMMENT ON COLUMN online_requests.request_id IS 'Id yêu cầu (UUID).';
COMMENT ON COLUMN online_requests.online_id IS 'Đơn online.';
COMMENT ON COLUMN online_requests.kind IS 'update = sửa thông tin / hàng; cancel = khách xin huỷ.';
COMMENT ON COLUMN online_requests.payload IS 'Nội dung khách xin (trường sửa / lý do huỷ).';
COMMENT ON COLUMN online_requests.status IS 'open / accepted / rejected.';
COMMENT ON COLUMN online_requests.note IS 'Ghi chú của nhân viên khi xử lý.';
COMMENT ON COLUMN online_requests.created_at IS 'Lúc nhận.';
COMMENT ON COLUMN online_requests.resolved_by IS 'Nhân viên xử lý.';
COMMENT ON COLUMN online_requests.resolved_at IS 'Lúc xử lý.';
