#!/usr/bin/env bash
# [2026-12-08 09:00 PM Nguyễn Văn Thủy] TS — xoá sạch dữ liệu TÀI SẢN / CCDC / chi phí trả trước của MỘT đơn vị để khai lại theo mô hình một định danh
#   seri_item_id (docs/nghiep-vu/48, chốt 08/12/2026: "xoá hết, làm lại") (đóng góp)
# =============================================================================
#   ./scripts/xoa-tai-san.sh            # đơn vị mặc định: WP_SSO_TENANT trong .env (thường là tgs)
#   ./scripts/xoa-tai-san.sh demo       # chỉ định mã đơn vị
#
# Xoá (chỉ của đơn vị đó): thẻ tài sản / CCDC / chi phí trả trước, biến động (ghi tăng, điều chuyển, kiểm kê…), bảng khấu hao / phân bổ
#      đã tính, phân bổ chi phí theo bộ phận; phiếu tài sản ở sổ chứng từ (HT18) chuyển Huỷ theo trigger.
# Giữ: bút toán khấu hao đã ghi sổ cái (xoá sổ dùng ./scripts/xoa-chung-tu.sh), nhóm tài sản (ACC37), danh mục, chứng từ mua.
# Trước khi xoá luôn sao lưu (./scripts/sao-luu.sh).
# =============================================================================
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env ] || { echo "Chưa có tệp .env" >&2; exit 1; }
envval() { grep -E "^$1=" .env | tail -1 | cut -d= -f2- | tr -d '[:space:]"' || true; }
TENANT="${1:-$(envval WP_SSO_TENANT)}"
[ -n "$TENANT" ] || { echo "Chưa biết đơn vị: truyền mã đơn vị, vd. ./scripts/xoa-tai-san.sh tgs" >&2; exit 1; }

PSQL=(docker compose exec -T db psql -U ketoan -d ketoan -v ON_ERROR_STOP=1 -v tenant="$TENANT")
FOUND="$(printf "SELECT COUNT(*) FROM tenants WHERE code = :'tenant';\n" | "${PSQL[@]}" -At)"
[ "$FOUND" = "1" ] || { echo "Không có đơn vị mã \"$TENANT\"." >&2; exit 1; }
printf "SELECT 'Đơn vị ' || :'tenant' || ' — thẻ: ' || COUNT(*) || ' · dòng khấu hao: ' || (SELECT COUNT(*) FROM asset_depreciations d WHERE d.tenant_id = t.id)
     FROM tenants t JOIN assets a ON a.tenant_id = t.id WHERE t.code = :'tenant';\n" | "${PSQL[@]}" -At
PHRASE="XOA TAI SAN $TENANT"
read -r -p "Gõ $PHRASE để xoá sạch dữ liệu tài sản trên: " OK
[ "$OK" = "$PHRASE" ] || { echo "Đã huỷ, không xoá gì."; exit 1; }

echo "== 1. Sao lưu trước khi xoá"
./scripts/sao-luu.sh

echo "== 2. Xoá dữ liệu tài sản của đơn vị $TENANT"
"${PSQL[@]}" <<'SQL'
BEGIN;
CREATE TEMP TABLE _t ON COMMIT DROP AS SELECT id FROM tenants WHERE code = :'tenant';
DELETE FROM asset_events        WHERE tenant_id IN (SELECT id FROM _t);
DELETE FROM asset_depreciations WHERE tenant_id IN (SELECT id FROM _t);
DELETE FROM asset_allocations   WHERE asset_id IN (SELECT id FROM assets WHERE tenant_id IN (SELECT id FROM _t));
DELETE FROM assets              WHERE tenant_id IN (SELECT id FROM _t);
SELECT 'Còn lại — thẻ: ' || (SELECT COUNT(*) FROM assets WHERE tenant_id IN (SELECT id FROM _t));
COMMIT;
SQL
echo "Xong."
