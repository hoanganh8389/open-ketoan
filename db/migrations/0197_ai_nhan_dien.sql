-- [2026-12-02 01:00 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration nhận diện hợp đồng bằng AI (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32: NHẬN DIỆN HỢP ĐỒNG TỪ BẢN SCAN BẰNG AI — cấu hình AI theo đơn vị (nhà cung cấp đổi được,
-- khoá API mã hoá ở tenant_secrets, không ở đây) và mẫu học (lần sau gặp văn bản giống là biết). Lịch sử nhận diện ghi JSONL (luồng ai-nhan-dien), không bảng (đóng góp)

CREATE TABLE IF NOT EXISTS ai_cau_hinh (
  tenant_id bigint PRIMARY KEY REFERENCES tenants(id),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE ai_cau_hinh IS 'Cấu hình AI của đơn vị (tài liệu 32): bật / tắt, nhà cung cấp (anthropic / openai-tương-thích), mô hình, địa chỉ API, giới hạn lượt / dung lượng. KHÔNG chứa khoá API (khoá ở tenant_secrets, tên ai.api-key).';
COMMENT ON COLUMN ai_cau_hinh.tenant_id IS 'Đơn vị (một dòng mỗi đơn vị)';
COMMENT ON COLUMN ai_cau_hinh.data IS 'JSON cấu hình: { batDat, nhaCungCap, moHinh, diaChi, mucSuyNghi, gioiHanThang, gioiHanMb }';
COMMENT ON COLUMN ai_cau_hinh.updated_by IS 'Người sửa lần cuối';
COMMENT ON COLUMN ai_cau_hinh.updated_at IS 'Lúc sửa lần cuối';

CREATE TABLE IF NOT EXISTS ai_mau_hoc (
  id bigserial PRIMARY KEY,
  tenant_id bigint NOT NULL REFERENCES tenants(id),
  ten text NOT NULL DEFAULT '',
  pham_vi jsonb NOT NULL DEFAULT '{}'::jsonb,
  goi_y text NOT NULL DEFAULT '',
  sua_lai jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  so_lan_dung integer NOT NULL DEFAULT 0,
  created_by text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_mau_hoc_tenant_idx ON ai_mau_hoc (tenant_id, is_active);
COMMENT ON TABLE ai_mau_hoc IS 'Mẫu học cho AI nhận diện (tài liệu 32 §3.5): phạm vi khớp (NCC, MST, loại văn bản, từ khoá tiêu đề) → gợi ý chữ + các lần người dùng sửa lại; khi nhận diện, mẫu khớp được đưa vào câu lệnh.';
COMMENT ON COLUMN ai_mau_hoc.id IS 'Khoá';
COMMENT ON COLUMN ai_mau_hoc.tenant_id IS 'Đơn vị';
COMMENT ON COLUMN ai_mau_hoc.ten IS 'Tên mẫu (vd Thông báo trưng bày 3A)';
COMMENT ON COLUMN ai_mau_hoc.pham_vi IS 'JSON phạm vi khớp: { mst, maDoiTac, loaiVanBan, tuKhoa[] } — trống = mọi văn bản';
COMMENT ON COLUMN ai_mau_hoc.goi_y IS 'Gợi ý bằng chữ cho AI (cách đọc văn bản loại này)';
COMMENT ON COLUMN ai_mau_hoc.sua_lai IS 'JSON các lần sửa: [{ truong, aiDoc, dungLa }]';
COMMENT ON COLUMN ai_mau_hoc.is_active IS 'Đang dùng';
COMMENT ON COLUMN ai_mau_hoc.so_lan_dung IS 'Số lần mẫu được đưa vào nhận diện';
COMMENT ON COLUMN ai_mau_hoc.created_by IS 'Người tạo';
COMMENT ON COLUMN ai_mau_hoc.created_at IS 'Lúc tạo';
COMMENT ON COLUMN ai_mau_hoc.updated_by IS 'Người sửa lần cuối';
COMMENT ON COLUMN ai_mau_hoc.updated_at IS 'Lúc sửa lần cuối';

ALTER TABLE ai_cau_hinh ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_cau_hinh FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON ai_cau_hinh;
CREATE POLICY tenant_isolation ON ai_cau_hinh USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
ALTER TABLE ai_mau_hoc ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_mau_hoc FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON ai_mau_hoc;
CREATE POLICY tenant_isolation ON ai_mau_hoc USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT SELECT, INSERT, UPDATE ON ai_cau_hinh TO ketoan_app;
    GRANT SELECT, INSERT, UPDATE ON ai_mau_hoc TO ketoan_app;
    GRANT USAGE ON SEQUENCE ai_mau_hoc_id_seq TO ketoan_app;
  END IF;
END $$;
