-- [2026-12-24 02:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — cổng ghi sổ Store Day ở Accounting Kernel: ngày, lần chuyển sổ, chứng từ của lần chuyển
-- [2026-12-24 06:25 PM Johnny Chu - Chu Hoàng Anh] BL-30-SUA — đổi số 0268 → 0269 (chủ dự án chốt 24/12): trùng số với 0268_bang_loai_tru_noi_bo.sql vào main trước một phút; 0270 để lại hở 0269 nên không dùng, NT-DM-033 đổi tệp của mình sang 0270. Nội dung không đổi; chạy lại an toàn trên CSDL đã chạy bản 0268.
-- Chữ chốt: docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md (§2 trạng thái tách nhau, §4 lần chuyển).
--   store_days: một dòng mỗi bộ sổ (tenant) × chi nhánh × ngày kinh doanh. Trạng thái + rev + "cần kiểm lại"; lịch sử lần kiểm / quyết định
--     ở hai mảng jsonb theo đúng bản ghi DayRecord của mô hình BL-30 (apps/api/src/phan-he/ke-toan/dong-ngay/store-day.ts). Chỉ thêm, không ghi đè lịch sử.
--   store_day_transfers: một lần chuyển sổ cho một quyết định đóng (rev). Khoá duy nhất (ngày, rev) ⇒ hai người chuyển cùng lúc chỉ ra MỘT lần chuyển.
--   store_day_transfer_docs: chứng từ của lần chuyển với PHIÊN BẢN ĐÃ KHOÁ; phiên bản khác không được ghi qua lần chuyển này.
--   Không chạm bảng sổ (ledger_*, accounting_events). Đường lui: DROP TABLE store_day_transfer_docs, store_day_transfers, store_days.

CREATE TABLE IF NOT EXISTS store_days (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id     bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id     bigint NOT NULL REFERENCES branches(id),
  business_date date   NOT NULL,
  trang_thai    text   NOT NULL DEFAULT 'chua-dong' CHECK (trang_thai IN ('chua-dong', 'da-dong', 'da-mo-lai')),
  rev           integer NOT NULL DEFAULT 0,
  can_kiem_lai  boolean NOT NULL DEFAULT false,
  lan_kiem      jsonb  NOT NULL DEFAULT '[{"no":1,"cause":"dau"}]'::jsonb,
  quyet_dinh    jsonb  NOT NULL DEFAULT '[]'::jsonb,
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS store_days_ngay_uq ON store_days (tenant_id, branch_id, business_date);
COMMENT ON TABLE  store_days IS 'Store Day: bộ sổ × chi nhánh × ngày kinh doanh (0269, BL-30)';
COMMENT ON COLUMN store_days.id            IS 'Khoá dòng';
COMMENT ON COLUMN store_days.tenant_id     IS 'Đơn vị (bộ sổ)';
COMMENT ON COLUMN store_days.branch_id     IS 'Chi nhánh / cửa hàng';
COMMENT ON COLUMN store_days.business_date IS 'Ngày kinh doanh theo lịch và mốc cắt của cửa hàng';
COMMENT ON COLUMN store_days.trang_thai    IS 'chua-dong · da-dong · da-mo-lai';
COMMENT ON COLUMN store_days.rev           IS 'Số lần quyết định (đóng / mở lại); so khi ký để chống hai người ký cùng lúc';
COMMENT ON COLUMN store_days.can_kiem_lai  IS 'Có dữ liệu đến muộn hoặc hạn QR tới sau khi đóng: phải đánh giá lại';
COMMENT ON COLUMN store_days.lan_kiem      IS 'Các lần kiểm (giữ lần cũ): [{no, cause, at}]';
COMMENT ON COLUMN store_days.quyet_dinh    IS 'Các quyết định đóng / mở lại: [{rev, type, by, at, versions, check, reason}]';
COMMENT ON COLUMN store_days.updated_at    IS 'Lúc đổi gần nhất';

CREATE TABLE IF NOT EXISTS store_day_transfers (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id     bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  store_day_id  bigint NOT NULL REFERENCES store_days(id) ON DELETE CASCADE,
  decision_rev  integer NOT NULL,
  trang_thai    text   NOT NULL DEFAULT 'duoc-phep' CHECK (trang_thai IN ('duoc-phep', 'dang-ghi', 'da-ghi-du', 'ghi-mot-phan', 'dung')),
  tong          integer NOT NULL DEFAULT 0,
  da_ghi        integer NOT NULL DEFAULT 0,
  loi           integer NOT NULL DEFAULT 0,
  ly_do_dung    text,
  cap_boi       text   NOT NULL,
  cap_luc       timestamptz NOT NULL DEFAULT now(),
  chay_luc      timestamptz,
  doi_soat_luc  timestamptz,
  doi_soat      jsonb
);
CREATE UNIQUE INDEX IF NOT EXISTS store_day_transfers_rev_uq ON store_day_transfers (store_day_id, decision_rev);
CREATE INDEX IF NOT EXISTS store_day_transfers_tenant_idx ON store_day_transfers (tenant_id, store_day_id);
COMMENT ON TABLE  store_day_transfers IS 'Lần chuyển sổ của một quyết định đóng ngày (0269, BL-30)';
COMMENT ON COLUMN store_day_transfers.id           IS 'Mã lần chuyển';
COMMENT ON COLUMN store_day_transfers.tenant_id    IS 'Đơn vị';
COMMENT ON COLUMN store_day_transfers.store_day_id IS 'Ngày được chuyển';
COMMENT ON COLUMN store_day_transfers.decision_rev IS 'rev của quyết định đóng mà lần chuyển dựa vào';
COMMENT ON COLUMN store_day_transfers.trang_thai   IS 'duoc-phep · dang-ghi · da-ghi-du · ghi-mot-phan · dung';
COMMENT ON COLUMN store_day_transfers.tong         IS 'Số chứng từ phải ghi';
COMMENT ON COLUMN store_day_transfers.da_ghi       IS 'Số chứng từ đã ghi đúng phiên bản';
COMMENT ON COLUMN store_day_transfers.loi          IS 'Số chứng từ lỗi ở lượt chạy gần nhất';
COMMENT ON COLUMN store_day_transfers.ly_do_dung   IS 'Vì sao lần chuyển dừng (dữ liệu muộn, mở lại ngày)';
COMMENT ON COLUMN store_day_transfers.cap_boi      IS 'Người cấp lần chuyển';
COMMENT ON COLUMN store_day_transfers.cap_luc      IS 'Lúc cấp';
COMMENT ON COLUMN store_day_transfers.chay_luc     IS 'Lúc chạy gần nhất';
COMMENT ON COLUMN store_day_transfers.doi_soat_luc IS 'Lúc đối soát sau ghi khớp (số chứng từ, phiên bản, tổng tiền)';
COMMENT ON COLUMN store_day_transfers.doi_soat     IS 'Kết quả đối soát sau ghi';

CREATE TABLE IF NOT EXISTS store_day_transfer_docs (
  transfer_id   bigint NOT NULL REFERENCES store_day_transfers(id) ON DELETE CASCADE,
  tenant_id     bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  event_id      bigint NOT NULL REFERENCES accounting_events(id) ON DELETE CASCADE,
  doc_key       text   NOT NULL,
  version       integer NOT NULL,
  total         numeric(20,2),
  trang_thai    text   NOT NULL DEFAULT 'cho' CHECK (trang_thai IN ('cho', 'da-ghi', 'loi')),
  loi           text,
  ghi_luc       timestamptz,
  PRIMARY KEY (transfer_id, event_id)
);
CREATE INDEX IF NOT EXISTS store_day_transfer_docs_event_idx ON store_day_transfer_docs (tenant_id, event_id);
COMMENT ON TABLE  store_day_transfer_docs IS 'Chứng từ của lần chuyển sổ với phiên bản đã khoá (0269, BL-30)';
COMMENT ON COLUMN store_day_transfer_docs.transfer_id IS 'Lần chuyển';
COMMENT ON COLUMN store_day_transfer_docs.tenant_id   IS 'Đơn vị';
COMMENT ON COLUMN store_day_transfer_docs.event_id    IS 'Chứng từ';
COMMENT ON COLUMN store_day_transfer_docs.doc_key     IS 'Mã chứng từ ở nguồn';
COMMENT ON COLUMN store_day_transfer_docs.version     IS 'Phiên bản đã khoá lúc cấp lần chuyển';
COMMENT ON COLUMN store_day_transfer_docs.total       IS 'Tổng tiền phiên bản đã khoá (đối soát sau ghi)';
COMMENT ON COLUMN store_day_transfer_docs.trang_thai  IS 'cho · da-ghi · loi';
COMMENT ON COLUMN store_day_transfer_docs.loi         IS 'Lý do lỗi khi ghi';
COMMENT ON COLUMN store_day_transfer_docs.ghi_luc     IS 'Lúc ghi';

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['store_days', 'store_day_transfers', 'store_day_transfer_docs'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id))', t);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON %I TO ketoan_app', t);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT USAGE ON SEQUENCE store_days_id_seq, store_day_transfers_id_seq TO ketoan_app;
  END IF;
END $$;
