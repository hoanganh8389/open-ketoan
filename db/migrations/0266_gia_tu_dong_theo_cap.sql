-- [2026-12-23 04:30 PM Johnny Chu - Chu Hoàng Anh] NT-DM-030 — duyệt migration 0266 giá bán tự động theo nhiều cấp tổ chức (giao quyền: Võ Hoàng đóng dấu thay)
-- [2026-12-23 04:30 PM Võ Hoàng] NT-DM-030 — giá bán tự động theo đơn vị nhiều cấp, lồng nhau (chốt 23/12); ghi chú bảng tự động theo công thức hiện hành (đóng góp)
-- =============================================================================
-- 0266 Giá bán tự động theo cấp tổ chức (phiếu NT-DM-030, chốt 23/12/2026).
--   0251: auto_scope = branch → mỗi đơn vị có tên cấp đúng "Chi nhánh" một bảng giá tự động (cứng một cấp).
--   Nay: người dùng tích MỘT HAY NHIỀU cấp ở DM16 (vd Miền, Tỉnh, Chi nhánh). Mỗi đơn vị ở cấp đã tích một bảng giá tự động;
--   shop lấy bảng của đơn vị GẦN NHẤT phía trên (khung nhìn branch_prices của 0251 đã chọn theo unit_path dài nhất — không đổi),
--   không có thì bảng toàn công ty.
--   1. price_lists.auto_levels (chỉ có nghĩa ở bảng tự động toàn công ty): các tên cấp đã tích. Bản cũ đang theo chi nhánh
--      → '{Chi nhánh}' (giữ nguyên hành vi).
--   2. Ghi chú bảng tự động toàn công ty: bảng tạo trước 14/12 còn câu của công thức cũ ("× (1 + thuế), làm tròn lên 1.000 đ")
--      vì ghi chú chỉ ghi lúc tạo bảng → thay bằng câu của công thức đang chạy. Chỉ thay đúng các câu phần mềm từng tự ghi;
--      ghi chú người dùng tự sửa giữ nguyên.
--   Không đổi giá, không chạm sổ. Quay lui: DROP COLUMN auto_levels (ghi chú không cần trả lại).
-- =============================================================================

ALTER TABLE price_lists ADD COLUMN IF NOT EXISTS auto_levels text[] NOT NULL DEFAULT '{}';
COMMENT ON COLUMN price_lists.auto_levels IS
  'Bảng giá tự động toàn công ty, khi auto_scope = branch: các tên cấp tổ chức (DM16) có bảng giá tự động riêng cho từng đơn vị, vd {Miền,Tỉnh}; shop dùng bảng của đơn vị gần nhất phía trên (0266).';

UPDATE price_lists SET auto_levels = '{Chi nhánh}'
 WHERE is_auto AND auto_branch_code = '' AND auto_scope = 'branch' AND auto_levels = '{}';

UPDATE price_lists
   SET note = 'Giá bán cố định — phần mềm tự ghi: giá vốn × (1 + % lãi) × (1 + thuế bán ra), làm tròn gần nhất 500 đ', updated_at = now()
 WHERE is_auto AND auto_branch_code = ''
   AND note IN ('Phần mềm tự ghi: giá vốn × (1 + % lãi) × (1 + thuế), làm tròn lên 1.000 đ',
                'Giá bán cố định — phần mềm tự ghi: giá vốn × (1 + % lãi), làm tròn gần nhất 500 đ, không nhân thuế');
