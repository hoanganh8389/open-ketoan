-- [2026-11-29 08:00 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration hợp đồng xuyên suốt (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ4 tài liệu 30: PHỤ LỤC HỢP ĐỒNG — chứng từ con của hợp đồng, có duyệt; duyệt xong áp thay đổi vào hợp đồng
-- từ ngày hiệu lực (chứng từ trước ngày đó giữ nguyên). Vào sổ chứng từ: doc_type contract.appendix, liên kết adjusts → hợp đồng (đóng góp)
-- Lịch sử / tệp / liên kết dùng 4 bảng Document Kernel (không thêm bảng); bảng này chỉ giữ nội dung phụ lục.

CREATE TABLE IF NOT EXISTS contract_appendices (
  id bigserial PRIMARY KEY,
  tenant_id bigint NOT NULL REFERENCES tenants(id),
  contract_code text NOT NULL,
  appendix_no text NOT NULL,
  kind text NOT NULL DEFAULT 'dieu-khoan',
  effective_date date NOT NULL,
  changes jsonb NOT NULL DEFAULT '[]'::jsonb,
  reason text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'approved', 'cancelled')),
  created_by text NOT NULL DEFAULT '',
  created_by_name text NOT NULL DEFAULT '',
  submitted_by text NOT NULL DEFAULT '',
  submitted_by_id text NOT NULL DEFAULT '',
  submitted_at timestamptz,
  approved_by text NOT NULL DEFAULT '',
  approved_at timestamptz,
  reject_reason text NOT NULL DEFAULT '',
  cancel_reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, contract_code, appendix_no)
);
CREATE INDEX IF NOT EXISTS contract_appendices_contract_idx ON contract_appendices (tenant_id, contract_code);
COMMENT ON TABLE contract_appendices IS 'Phụ lục / điều chỉnh hợp đồng (tài liệu 30 GĐ4): Nháp → Chờ duyệt → Đã duyệt (áp vào hợp đồng) · Đã huỷ; từ chối trả về Nháp.';
COMMENT ON COLUMN contract_appendices.changes IS 'Các thay đổi: [{field, label, old, new}] — field là trường của hợp đồng (endDate, value, paymentTermDays…).';
COMMENT ON COLUMN contract_appendices.kind IS 'Loại điều chỉnh: thoi-han · gia-tri · thanh-toan · dieu-khoan · khac.';
COMMENT ON COLUMN contract_appendices.id IS 'Khoá';
COMMENT ON COLUMN contract_appendices.tenant_id IS 'Đơn vị';
COMMENT ON COLUMN contract_appendices.contract_code IS 'Số hợp đồng (dimensions kind contract)';
COMMENT ON COLUMN contract_appendices.appendix_no IS 'Số phụ lục trong hợp đồng: PL-01, PL-02…';
COMMENT ON COLUMN contract_appendices.effective_date IS 'Ngày phụ lục bắt đầu hiệu lực — điều khoản của chứng từ đọc theo ngày chứng từ';
COMMENT ON COLUMN contract_appendices.reason IS 'Lý do điều chỉnh';
COMMENT ON COLUMN contract_appendices.status IS 'draft · pending · approved · cancelled';
COMMENT ON COLUMN contract_appendices.created_by IS 'Mã người lập';
COMMENT ON COLUMN contract_appendices.created_by_name IS 'Tên người lập';
COMMENT ON COLUMN contract_appendices.submitted_by IS 'Tên người gửi duyệt';
COMMENT ON COLUMN contract_appendices.submitted_by_id IS 'Mã người gửi duyệt (không tự duyệt)';
COMMENT ON COLUMN contract_appendices.submitted_at IS 'Lúc gửi duyệt';
COMMENT ON COLUMN contract_appendices.approved_by IS 'Tên người duyệt';
COMMENT ON COLUMN contract_appendices.approved_at IS 'Lúc duyệt (áp vào hợp đồng)';
COMMENT ON COLUMN contract_appendices.reject_reason IS 'Lý do từ chối gần nhất';
COMMENT ON COLUMN contract_appendices.cancel_reason IS 'Lý do huỷ';
COMMENT ON COLUMN contract_appendices.created_at IS 'Lúc lập';
COMMENT ON COLUMN contract_appendices.updated_at IS 'Lúc sửa gần nhất';

ALTER TABLE contract_appendices ENABLE ROW LEVEL SECURITY;
ALTER TABLE contract_appendices FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON contract_appendices;
CREATE POLICY tenant_isolation ON contract_appendices USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT SELECT, INSERT, UPDATE ON contract_appendices TO ketoan_app;
    GRANT USAGE ON SEQUENCE contract_appendices_id_seq TO ketoan_app;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION bizcity_doc_sync_contract_appendix() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_ref text := 'hop-dong.appendix:' || NEW.id;
  v_partner text;
BEGIN
  SELECT COALESCE(d.extra->>'partnerCode', '') INTO v_partner FROM public.dimensions d
   WHERE d.tenant_id = NEW.tenant_id AND d.kind = 'contract' AND d.code = NEW.contract_code;
  PERFORM bizcity_doc_put(NEW.tenant_id, v_ref, 'hop-dong', 'contract.appendix', NEW.appendix_no, NEW.effective_date, '', COALESCE(v_partner, ''),
    'Phụ lục hợp đồng ' || NEW.contract_code, 0, NEW.status,
    CASE NEW.status WHEN 'draft' THEN 'draft' WHEN 'pending' THEN 'pending' WHEN 'approved' THEN 'done' ELSE 'cancelled' END,
    to_jsonb(NEW) - ARRAY['status', 'submitted_at', 'approved_at', 'created_at', 'updated_at', 'submitted_by_id'],
    jsonb_strip_nulls(jsonb_build_object('contract', NEW.contract_code, 'kind', NEW.kind, 'effectiveDate', NEW.effective_date,
      'changes', jsonb_array_length(NEW.changes), 'rejectReason', NULLIF(NEW.reject_reason, ''))),
    COALESCE(NULLIF(NEW.created_by_name, ''), NEW.created_by, ''), NEW.created_at, NEW.updated_at,
    CASE WHEN NEW.status = 'approved' THEN NEW.approved_by ELSE '' END, CASE WHEN NEW.status = 'approved' THEN NEW.approved_at END);
  PERFORM bizcity_doc_link(NEW.tenant_id, v_ref, 'hop-dong.contract:' || NEW.contract_code, 'adjusts', NEW.created_by);
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS business_documents_sync ON contract_appendices;
CREATE TRIGGER business_documents_sync AFTER INSERT OR UPDATE ON contract_appendices FOR EACH ROW EXECUTE FUNCTION bizcity_doc_sync_contract_appendix();
