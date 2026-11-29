-- [2026-11-29 08:00 PM Johnny Chu - Chu Hoàng Anh] HD — duyệt migration hợp đồng xuyên suốt (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ5 tài liệu 30: ĐĂNG KÝ ÁP DỤNG HỢP ĐỒNG CỦA ĐƠN VỊ — HO khai khung hợp đồng, từng chi nhánh / shop
-- đăng ký: giá trị phân bổ, hạn mức công nợ (kỳ tuần / tháng), chính sách chọn trong khung, thời gian áp dụng; HO duyệt (đóng góp)
-- Vào sổ chứng từ: doc_type contract.application, liên kết applies → hợp đồng. Mỗi (hợp đồng, đơn vị) chỉ một đăng ký chưa huỷ.

CREATE TABLE IF NOT EXISTS contract_applications (
  id bigserial PRIMARY KEY,
  tenant_id bigint NOT NULL REFERENCES tenants(id),
  contract_code text NOT NULL,
  branch_code text NOT NULL,
  allocated_value numeric(20, 2),
  credit_limit numeric(20, 2),
  credit_period text NOT NULL DEFAULT 'none' CHECK (credit_period IN ('none', 'week', 'month')),
  payment_term_days integer,
  policy_codes jsonb NOT NULL DEFAULT '[]'::jsonb,
  valid_from date,
  valid_to date,
  note text NOT NULL DEFAULT '',
  copied_from text NOT NULL DEFAULT '',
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
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS contract_applications_one_live ON contract_applications (tenant_id, contract_code, branch_code) WHERE status <> 'cancelled';
CREATE INDEX IF NOT EXISTS contract_applications_branch_idx ON contract_applications (tenant_id, branch_code);
COMMENT ON TABLE contract_applications IS 'Đăng ký áp dụng hợp đồng của đơn vị (tài liệu 30 GĐ5): Nháp → Chờ duyệt → Đã duyệt · Đã huỷ; từ chối trả về Nháp.';
COMMENT ON COLUMN contract_applications.credit_period IS 'Kỳ hạn mức công nợ: none (theo số dư) · week · month.';
COMMENT ON COLUMN contract_applications.policy_codes IS 'Mã chính sách mua đơn vị đăng ký — phải thuộc khung hợp đồng (purchase_policies.scope.contractCode).';
COMMENT ON COLUMN contract_applications.id IS 'Khoá';
COMMENT ON COLUMN contract_applications.tenant_id IS 'Đơn vị';
COMMENT ON COLUMN contract_applications.contract_code IS 'Số hợp đồng';
COMMENT ON COLUMN contract_applications.branch_code IS 'Chi nhánh / shop đăng ký áp dụng';
COMMENT ON COLUMN contract_applications.allocated_value IS 'Giá trị hợp đồng phân bổ cho đơn vị (chưa thuế)';
COMMENT ON COLUMN contract_applications.payment_term_days IS 'Hạn thanh toán (ngày) của đơn vị';
COMMENT ON COLUMN contract_applications.valid_from IS 'Áp dụng từ ngày';
COMMENT ON COLUMN contract_applications.valid_to IS 'Áp dụng đến ngày';
COMMENT ON COLUMN contract_applications.note IS 'Ghi chú';
COMMENT ON COLUMN contract_applications.copied_from IS 'Đơn vị nguồn khi Sao chép / HO khi sinh từ khung (chỉ ghi nhận)';
COMMENT ON COLUMN contract_applications.status IS 'draft · pending · approved · cancelled';
COMMENT ON COLUMN contract_applications.created_by IS 'Mã người lập';
COMMENT ON COLUMN contract_applications.created_by_name IS 'Tên người lập';
COMMENT ON COLUMN contract_applications.submitted_by IS 'Tên người gửi duyệt';
COMMENT ON COLUMN contract_applications.submitted_by_id IS 'Mã người gửi duyệt (không tự duyệt)';
COMMENT ON COLUMN contract_applications.submitted_at IS 'Lúc gửi duyệt';
COMMENT ON COLUMN contract_applications.approved_by IS 'Tên người duyệt';
COMMENT ON COLUMN contract_applications.approved_at IS 'Lúc duyệt';
COMMENT ON COLUMN contract_applications.reject_reason IS 'Lý do từ chối gần nhất';
COMMENT ON COLUMN contract_applications.cancel_reason IS 'Lý do huỷ';
COMMENT ON COLUMN contract_applications.created_at IS 'Lúc lập';
COMMENT ON COLUMN contract_applications.updated_at IS 'Lúc sửa gần nhất';

ALTER TABLE contract_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE contract_applications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON contract_applications;
CREATE POLICY tenant_isolation ON contract_applications USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT SELECT, INSERT, UPDATE ON contract_applications TO ketoan_app;
    GRANT USAGE ON SEQUENCE contract_applications_id_seq TO ketoan_app;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION bizcity_doc_sync_contract_application() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_ref text := 'hop-dong.application:' || NEW.id;
  v_partner text;
BEGIN
  SELECT COALESCE(d.extra->>'partnerCode', '') INTO v_partner FROM public.dimensions d
   WHERE d.tenant_id = NEW.tenant_id AND d.kind = 'contract' AND d.code = NEW.contract_code;
  PERFORM bizcity_doc_put(NEW.tenant_id, v_ref, 'hop-dong', 'contract.application', NEW.contract_code || '/' || NEW.branch_code,
    COALESCE(NEW.valid_from, NEW.created_at::date), NEW.branch_code, COALESCE(v_partner, ''),
    'Đăng ký áp dụng hợp đồng ' || NEW.contract_code || ' — ' || NEW.branch_code, COALESCE(NEW.allocated_value, 0), NEW.status,
    CASE NEW.status WHEN 'draft' THEN 'draft' WHEN 'pending' THEN 'pending' WHEN 'approved' THEN 'done' ELSE 'cancelled' END,
    to_jsonb(NEW) - ARRAY['status', 'submitted_at', 'approved_at', 'created_at', 'updated_at', 'submitted_by_id'],
    jsonb_strip_nulls(jsonb_build_object('contract', NEW.contract_code, 'branch', NEW.branch_code, 'creditLimit', NEW.credit_limit,
      'creditPeriod', NEW.credit_period, 'rejectReason', NULLIF(NEW.reject_reason, ''))),
    COALESCE(NULLIF(NEW.created_by_name, ''), NEW.created_by, ''), NEW.created_at, NEW.updated_at,
    CASE WHEN NEW.status = 'approved' THEN NEW.approved_by ELSE '' END, CASE WHEN NEW.status = 'approved' THEN NEW.approved_at END);
  PERFORM bizcity_doc_link(NEW.tenant_id, v_ref, 'hop-dong.contract:' || NEW.contract_code, 'applies', NEW.created_by);
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS business_documents_sync ON contract_applications;
CREATE TRIGGER business_documents_sync AFTER INSERT OR UPDATE ON contract_applications FOR EACH ROW EXECUTE FUNCTION bizcity_doc_sync_contract_application();
