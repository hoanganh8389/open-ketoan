-- [2026-12-03 08:55 AM Johnny Chu - Chu Hoàng Anh] NGHIEM-THU — duyệt migration 0199 khung nhìn bizcity_read.branches thêm unit_parent_code, chỉ thêm cột (NT-BH-080) (giao quyền: Võ Hoàng đóng dấu thay)
-- [2026-12-02 05:18 PM Võ Hoàng] NGHIEM-THU — NT-BH-080: bizcity_read.branches thêm cột cuối unit_parent_code (cấp trên theo cơ cấu tổ chức DM16), không đổi parent_code (đóng góp)
-- =============================================================================
-- 0199 Chi nhánh: mã đơn vị cấp trên theo cơ cấu tổ chức cho module (phiếu NT-BH-080, chữ chốt BIZCITY-DATA §8 bổ sung 2026-12-02).
--   bizcity_read.branches.parent_code (0044) lấy theo branches.parent_id — phân cấp kho tổng mua hàng (MH17, tự tính).
--   Cơ cấu tổ chức (0173 / 0174, màn DM16) dùng branches.unit_parent_id. Module cần "cấp trên" theo cơ cấu (KHO04 Đề nghị
--   điều chuyển: chuyển về cấp trên hoặc đơn vị cùng cấp trên) nên thêm cột unit_parent_code.
--   Chỉ THÊM cột ở CUỐI (khuôn 0044: security_invoker, giữ nguyên thứ tự và nghĩa cột cũ; parent_code vẫn theo parent_id).
--   Trigger chặn ghi bizcity_read_only của 0044 vẫn gắn với khung nhìn (CREATE OR REPLACE VIEW không bỏ trigger).
--   Chỉ đọc bảng gốc, không lồng khung nhìn — ensureModuleDb cấp SELECT đúng các cột khung nhìn dùng trên bảng gốc.
--   Không đổi bảng, không chạm sổ, không đổi định khoản.
-- =============================================================================

CREATE OR REPLACE VIEW bizcity_read.branches WITH (security_invoker = true) AS
SELECT b.tenant_id, b.code, b.name, b.level, p.code AS parent_code, b.department_code, b.address, b.company_name,
       b.tax_code, b.phone, b.is_active, b.note, b.created_at,
       u.code AS unit_parent_code
  FROM public.branches b
  LEFT JOIN public.branches p ON p.id = b.parent_id
  LEFT JOIN public.branches u ON u.id = b.unit_parent_id;

COMMENT ON COLUMN bizcity_read.branches.parent_code IS 'Mã chi nhánh cha của cửa hàng theo phân cấp kho tổng mua hàng (branches.parent_id).';
COMMENT ON COLUMN bizcity_read.branches.unit_parent_code IS 'Mã đơn vị cấp trên theo cơ cấu tổ chức DM16 (branches.unit_parent_id); gốc của cây = NULL (0199).';
