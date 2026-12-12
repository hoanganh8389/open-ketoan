-- [2026-12-12 09:40 AM Johnny Chu - Chu Hoàng Anh] TACHZ — duyệt migration đọc tồn không hoá đơn theo chi nhánh (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
-- [2026-12-12 09:40 AM Nguyễn Văn Thủy] TACHZ — TỒN THEO LOẠI HOÁ ĐƠN CHO MODULE: phiếu bán BH10 có cột Z (dòng không xuất hoá đơn, tách bill số + "Z").
--   Dòng Z kiểm tồn không hoá đơn (cho_hoa_don + khong_hoa_don, như KHO11), dòng thường kiểm tồn có hoá đơn (phần còn lại).
--   Thêm một view chỉ đọc cạnh stock_on_hand (0109), cùng khoá gom; không đổi dữ liệu.

CREATE OR REPLACE VIEW bizcity_read.stock_on_hand_z WITH (security_invoker = true) AS
SELECT m.tenant_id, b.code AS branch_code, m.warehouse_code, m.item_id,
       COALESCE(max(p.sku), max(m.sku)) AS sku, sum(m.qty) AS qty,
       COALESCE(sum(m.qty) FILTER (WHERE m.hoa_don IN ('cho_hoa_don', 'khong_hoa_don')), 0) AS qty_z
  FROM public.inventory_movements m
  JOIN public.branches b ON b.id = m.branch_id
  LEFT JOIN public.products p ON p.tenant_id = m.tenant_id AND p.item_id = m.item_id
 GROUP BY m.tenant_id, b.code, m.warehouse_code, m.item_id, CASE WHEN m.item_id IS NULL THEN m.sku END;

COMMENT ON VIEW bizcity_read.stock_on_hand_z IS 'Tồn theo chi nhánh × kho × mặt hàng tách phần không hoá đơn (0235): qty = tổng, qty_z = cho_hoa_don + khong_hoa_don. Tồn có hoá đơn = qty − qty_z.';
COMMENT ON COLUMN bizcity_read.stock_on_hand_z.qty IS 'Tồn tổng (ĐVT nhỏ nhất), như stock_on_hand.';
COMMENT ON COLUMN bizcity_read.stock_on_hand_z.qty_z IS 'Tồn không hoá đơn (Z): dòng sổ kho cờ cho_hoa_don / khong_hoa_don.';

CREATE TRIGGER bizcity_read_only INSTEAD OF INSERT OR UPDATE OR DELETE ON bizcity_read.stock_on_hand_z
  FOR EACH ROW EXECUTE FUNCTION bizcity_read.reject_write();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT SELECT ON ALL TABLES IN SCHEMA bizcity_read TO ketoan_app;
  END IF;
END $$;
