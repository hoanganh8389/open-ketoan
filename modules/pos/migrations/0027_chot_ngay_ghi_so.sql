-- Ghi sổ sau khi chốt ngày (module pos, tài liệu docs/nghiep-vu/68): chứng từ máy bán (bán, trả, huỷ, phiếu kèm) vào hàng chờ theo
-- cửa hàng × ngày bán; chốt ngày kiểm lỗi rồi nộp sổ từng chứng từ đúng thứ tự (giữ truy vết từng đơn). Ngày đã chốt: chứng từ đến muộn ghi sổ ngay.
-- Chạy bằng vai trò mod_pos_owner trong schema mod_pos: không chạm bảng Core. Mọi bảng: tenant_id, RLS, COMMENT.
-- [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — hàng chờ ghi sổ + biên bản chốt ngày POS (giao quyền: Thủy đóng dấu thay) (đóng góp)

CREATE TABLE cho_ghi_so (
  tenant_id      bigint      NOT NULL,
  doc_key        text        NOT NULL,
  branch_code    text        NOT NULL,
  business_date  date        NOT NULL,
  doc_type       text        NOT NULL,
  doc_no         text        NOT NULL,
  version        integer     NOT NULL DEFAULT 1,
  doc            jsonb       NOT NULL,
  thu_tu         bigserial   NOT NULL,
  trang_thai     text        NOT NULL DEFAULT 'cho' CHECK (trang_thai IN ('cho', 'da-ghi', 'loi', 'huy')),
  loi            text,
  ly_do_huy      text,
  nguoi_lap      text,
  ghi_luc        timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, doc_key)
);
CREATE INDEX cho_ghi_so_ngay ON cho_ghi_so (tenant_id, branch_code, business_date, trang_thai);
ALTER TABLE cho_ghi_so ENABLE ROW LEVEL SECURITY;
ALTER TABLE cho_ghi_so FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON cho_ghi_so USING (public.bizcity_tenant_visible(tenant_id)) WITH CHECK (public.bizcity_tenant_visible(tenant_id));
COMMENT ON TABLE cho_ghi_so IS 'Hàng chờ ghi sổ của máy bán: chứng từ đã lập ở cửa hàng, chưa nộp sổ, chờ chốt ngày (chế độ ghi sổ BH17 = sau khi chốt ngày).';
COMMENT ON COLUMN cho_ghi_so.tenant_id IS 'Đơn vị (RLS).';
COMMENT ON COLUMN cho_ghi_so.doc_key IS 'Mã chứng từ sổ (pos:…) — nộp lại cùng mã thì thay bằng phiên bản mới.';
COMMENT ON COLUMN cho_ghi_so.branch_code IS 'Cửa hàng của chứng từ.';
COMMENT ON COLUMN cho_ghi_so.business_date IS 'Ngày chứng từ (ngày bán) — chốt theo ngày này.';
COMMENT ON COLUMN cho_ghi_so.doc_type IS 'Loại chứng từ sổ (sale, sale_return, customer_payment, journal…).';
COMMENT ON COLUMN cho_ghi_so.doc_no IS 'Số chứng từ.';
COMMENT ON COLUMN cho_ghi_so.version IS 'Phiên bản chứng từ đang giữ.';
COMMENT ON COLUMN cho_ghi_so.doc IS 'Nội dung chứng từ nộp sổ khi chốt (đúng khuôn cửa nạp).';
COMMENT ON COLUMN cho_ghi_so.thu_tu IS 'Thứ tự lập — chốt nộp theo thứ tự này (đơn trước, trả sau).';
COMMENT ON COLUMN cho_ghi_so.trang_thai IS 'cho = chờ chốt; da-ghi = đã nộp sổ; loi = nộp lỗi (sửa rồi chốt lại); huy = huỷ trước khi ghi sổ (không phát sinh bút toán).';
COMMENT ON COLUMN cho_ghi_so.loi IS 'Câu lỗi sổ trả về lần nộp gần nhất.';
COMMENT ON COLUMN cho_ghi_so.ly_do_huy IS 'Lý do huỷ khi huỷ lúc còn chờ.';
COMMENT ON COLUMN cho_ghi_so.nguoi_lap IS 'Người lập chứng từ (actor) — người chịu trách nhiệm khi lỗi.';
COMMENT ON COLUMN cho_ghi_so.ghi_luc IS 'Lúc nộp sổ thành công.';
COMMENT ON COLUMN cho_ghi_so.created_at IS 'Lúc vào hàng chờ.';
COMMENT ON COLUMN cho_ghi_so.updated_at IS 'Lúc đổi gần nhất.';

CREATE TABLE chot_ngay (
  tenant_id      bigint      NOT NULL,
  branch_code    text        NOT NULL,
  business_date  date        NOT NULL,
  trang_thai     text        NOT NULL CHECK (trang_thai IN ('da-chot', 'chot-loi')),
  so_chung_tu    integer     NOT NULL DEFAULT 0,
  so_loi         integer     NOT NULL DEFAULT 0,
  doanh_thu      numeric(18,2) NOT NULL DEFAULT 0,
  kiem           jsonb       NOT NULL DEFAULT '[]'::jsonb,
  ghi_chu        text,
  chot_boi       text        NOT NULL,
  chot_boi_ten   text,
  chot_luc       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, branch_code, business_date)
);
ALTER TABLE chot_ngay ENABLE ROW LEVEL SECURITY;
ALTER TABLE chot_ngay FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON chot_ngay USING (public.bizcity_tenant_visible(tenant_id)) WITH CHECK (public.bizcity_tenant_visible(tenant_id));
COMMENT ON TABLE chot_ngay IS 'Biên bản chốt ngày cửa hàng: ai chốt, lúc nào, bao nhiêu chứng từ nộp sổ, còn lỗi gì.';
COMMENT ON COLUMN chot_ngay.tenant_id IS 'Đơn vị (RLS).';
COMMENT ON COLUMN chot_ngay.branch_code IS 'Cửa hàng.';
COMMENT ON COLUMN chot_ngay.business_date IS 'Ngày bán được chốt.';
COMMENT ON COLUMN chot_ngay.trang_thai IS 'da-chot = mọi chứng từ đã nộp sổ; chot-loi = còn chứng từ nộp lỗi (sửa rồi chốt lại).';
COMMENT ON COLUMN chot_ngay.so_chung_tu IS 'Số chứng từ đã nộp sổ lần chốt này.';
COMMENT ON COLUMN chot_ngay.so_loi IS 'Số chứng từ nộp lỗi.';
COMMENT ON COLUMN chot_ngay.doanh_thu IS 'Tổng tiền đơn bán của ngày (tham khảo).';
COMMENT ON COLUMN chot_ngay.kiem IS 'Kết quả kiểm lúc chốt: [{ma, muc, noiDung, so}].';
COMMENT ON COLUMN chot_ngay.ghi_chu IS 'Ghi chú người chốt.';
COMMENT ON COLUMN chot_ngay.chot_boi IS 'Người chốt (actor id).';
COMMENT ON COLUMN chot_ngay.chot_boi_ten IS 'Tên người chốt.';
COMMENT ON COLUMN chot_ngay.chot_luc IS 'Lúc chốt gần nhất.';
