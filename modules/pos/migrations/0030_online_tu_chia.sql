-- Đơn online — công tắc "Tự động chia theo bot" của người điều phối (module pos; phiếu NT-BH-148, Hoàng chốt 25/12/2026).
-- Bật: đơn bot gửi `dispatch: true` + cửa hàng hợp lệ vào thẳng cửa hàng đó, ghi người chia = người bật. Tắt (mặc định): vào hàng Chờ chia (NT-BH-147).
-- Mỗi lần bật / tắt thêm một dòng (chỉ thêm, giữ lịch sử); trạng thái hiện tại = dòng mới nhất.
-- Chạy bằng vai trò mod_pos_owner trong schema mod_pos: không chạm bảng Core. Mọi bảng: tenant_id, RLS, COMMENT.
-- [2026-12-25 01:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-148: bảng công tắc tự chia + cột đơn tự chia (giao quyền: Võ Hoàng đóng dấu thay) (đóng góp)

CREATE TABLE online_auto_assign (
  tenant_id   bigint      NOT NULL,
  change_id   bigserial   NOT NULL,
  is_on       boolean     NOT NULL,
  by_id       text        NOT NULL,
  by_name     text,
  changed_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, change_id)
);
ALTER TABLE online_auto_assign ENABLE ROW LEVEL SECURITY;
ALTER TABLE online_auto_assign FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON online_auto_assign USING (public.bizcity_tenant_visible(tenant_id)) WITH CHECK (public.bizcity_tenant_visible(tenant_id));

COMMENT ON TABLE online_auto_assign IS 'Lịch sử bật / tắt "Tự động chia theo bot" (NT-BH-148). Dòng mới nhất = trạng thái hiện tại; chưa có dòng = tắt.';
COMMENT ON COLUMN online_auto_assign.tenant_id IS 'Đơn vị (RLS).';
COMMENT ON COLUMN online_auto_assign.change_id IS 'Số thứ tự lần đổi (tăng dần).';
COMMENT ON COLUMN online_auto_assign.is_on IS 'true = bật tự chia theo cửa hàng bot gửi; false = tắt (đơn vào Chờ chia).';
COMMENT ON COLUMN online_auto_assign.by_id IS 'Người đổi (mã người dùng).';
COMMENT ON COLUMN online_auto_assign.by_name IS 'Tên người đổi — đơn tự chia ghi tên này ở ô Người chia.';
COMMENT ON COLUMN online_auto_assign.changed_at IS 'Lúc đổi.';

ALTER TABLE online_orders ADD COLUMN assigned_auto boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN online_orders.assigned_auto IS 'Đơn được tự chia theo cửa hàng bot gửi khi công tắc Tự động chia đang bật (NT-BH-148); người chia = người bật công tắc.';
