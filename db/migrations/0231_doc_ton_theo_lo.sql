-- [2026-12-11 11:41 AM Johnny Chu - Chu Hoàng Anh] NT-BH-115 — duyệt migration 0231 khung nhìn đọc tồn theo lô cho bot bán online (giao quyền: Võ Hoàng đóng dấu thay)
-- [2026-12-11 11:41 AM Võ Hoàng] NT-BH-115 — khung nhìn đọc tồn hiện có theo chi nhánh × kho × lô (số lô + hạn dùng) để module pos báo hạn dùng cho bot (đóng góp)
-- =============================================================================
-- 0231 Tồn theo lô (docs/nghiem-thu/ban-hang/NT-BH-115-han-dung-cho-bot.md, chốt 11/12 câu C4).
--   Module chỉ đọc được bizcity_read.* (data.read-views). Bot bán online cần biết hàng ở shop còn hạn bao lâu (hoa quả tính ngày, bánh kẹo
--   tính tháng) — phân lô của Kernel (0098 inventory_lot_moves × item_lots) đang chỉ có ở bảng lõi; 0186 document_lots chỉ gom theo chứng từ.
--   Cùng khuôn 0044 / 0109 / 0186: security_invoker (RLS đơn vị của bảng gốc vẫn áp), trigger chặn ghi, COMMENT từng cột. Chỉ đọc bảng gốc,
--   không lồng khung nhìn khác — ensureModuleDb cấp SELECT đúng các cột khung nhìn dùng trên bảng gốc.
--   Không đổi bảng, không chạm sổ, không đổi định khoản.
-- =============================================================================

-- Tồn của lô = tổng số lượng có dấu của các phân lô (nhập dương, xuất âm) theo chi nhánh × kho × lô; lô đã hết (tổng 0) không hiện.
-- sku = mã hiện tại của mặt hàng (products theo item_id); lô chưa gắn item_id thì mã lúc tạo lô.
CREATE OR REPLACE VIEW bizcity_read.lot_on_hand WITH (security_invoker = true) AS
SELECT lm.tenant_id, b.code AS branch_code, lm.warehouse_code, l.item_id,
       COALESCE(max(p.sku), l.sku) AS sku, l.lot_no, l.exp_date, sum(lm.qty) AS qty
  FROM public.inventory_lot_moves lm
  JOIN public.item_lots l ON l.id = lm.lot_id
  JOIN public.branches b ON b.id = lm.branch_id
  LEFT JOIN public.products p ON p.tenant_id = l.tenant_id AND p.item_id = l.item_id
 GROUP BY lm.tenant_id, b.code, lm.warehouse_code, l.id, l.item_id, l.sku, l.lot_no, l.exp_date
HAVING sum(lm.qty) <> 0;

COMMENT ON VIEW bizcity_read.lot_on_hand IS 'Tồn hiện có theo chi nhánh × kho × lô (số lô + hạn dùng), ĐVT nhỏ nhất (chỉ đọc, 0231). Đọc luôn lọc theo chi nhánh và mã.';
COMMENT ON COLUMN bizcity_read.lot_on_hand.tenant_id IS 'Đơn vị (RLS của bảng gốc).';
COMMENT ON COLUMN bizcity_read.lot_on_hand.branch_code IS 'Chi nhánh của dòng phân lô.';
COMMENT ON COLUMN bizcity_read.lot_on_hand.warehouse_code IS 'Kho ('''' = kho mặc định / chưa ghi kho).';
COMMENT ON COLUMN bizcity_read.lot_on_hand.item_id IS 'Định danh bất biến của mặt hàng; NULL với lô cũ chưa gắn item_id.';
COMMENT ON COLUMN bizcity_read.lot_on_hand.sku IS 'Mã hiện tại của mặt hàng (products); lô chưa có item_id thì mã lúc tạo lô.';
COMMENT ON COLUMN bizcity_read.lot_on_hand.lot_no IS 'Số lô của nhà cung cấp; trống = lô không số.';
COMMENT ON COLUMN bizcity_read.lot_on_hand.exp_date IS 'Hạn dùng của lô; NULL = không có hạn dùng.';
COMMENT ON COLUMN bizcity_read.lot_on_hand.qty IS 'Tồn của lô = tổng nhập − tổng xuất (ĐVT nhỏ nhất); âm khi xuất vượt lô.';

CREATE TRIGGER bizcity_read_only INSTEAD OF INSERT OR UPDATE OR DELETE ON bizcity_read.lot_on_hand
  FOR EACH ROW EXECUTE FUNCTION bizcity_read.reject_write();

-- ── Quyền: vai trò API chỉ SELECT (module nhận quyền qua data.reads → ensureModuleDb) ────────────────────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') THEN
    GRANT SELECT ON bizcity_read.lot_on_hand TO ketoan_app;
  END IF;
END $$;
