-- Danh sách nhân viên máy bán được tặng quà / giảm ngoài chương trình khuyến mại (module pos, phiếu NT-BH-087 C1–C3, chốt 04/12/2026):
-- khai ở BH18 thẻ Kiểm soát (quyền pos:manual-promo-grant), chọn từ tài khoản đã dùng máy bán. Máy bán đọc `manualPromo` ở GET /bootstrap;
-- máy chủ kiểm lại khi nhận đơn (có mạng: không trong danh sách → POS_MANUAL_DISCOUNT; mất mạng gửi bù: nhận, chờ duyệt BH13).
-- Không trần tiền (C4), không lên sổ. Chạy bằng vai trò mod_pos_owner trong schema mod_pos: không chạm bảng Core. Mọi bảng: tenant_id, RLS, COMMENT.
-- [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: bảng nhân viên máy bán được tặng quà / giảm tay (giao quyền: Võ Hoàng đóng dấu thay) (đóng góp)

CREATE TABLE manual_promo_staff (
  tenant_id        bigint      NOT NULL,
  user_id          text        NOT NULL,
  user_name        text,
  granted_by       text        NOT NULL,
  granted_by_name  text,
  granted_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id)
);
ALTER TABLE manual_promo_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE manual_promo_staff FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON manual_promo_staff USING (public.bizcity_tenant_visible(tenant_id)) WITH CHECK (public.bizcity_tenant_visible(tenant_id));
COMMENT ON TABLE manual_promo_staff IS 'Nhân viên máy bán được tặng quà / giảm ngoài chương trình khuyến mại (NT-BH-087): có tên ở đây mới được giảm tay / thêm quà tay, bắt lý do. Không lên sổ.';
COMMENT ON COLUMN manual_promo_staff.tenant_id IS 'Đơn vị (RLS).';
COMMENT ON COLUMN manual_promo_staff.user_id IS 'Người dùng máy bán (actor id, vd user:12) — định danh, không theo tên.';
COMMENT ON COLUMN manual_promo_staff.user_name IS 'Tên người dùng lúc chọn (ảnh chụp để hiển thị).';
COMMENT ON COLUMN manual_promo_staff.granted_by IS 'Người chọn (actor id, có quyền pos:manual-promo-grant).';
COMMENT ON COLUMN manual_promo_staff.granted_by_name IS 'Tên người chọn (ảnh chụp).';
COMMENT ON COLUMN manual_promo_staff.granted_at IS 'Lúc chọn vào danh sách.';
