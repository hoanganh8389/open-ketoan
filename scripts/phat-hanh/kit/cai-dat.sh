#!/usr/bin/env bash
# [2026-12-08 08:32 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-18 (NT-UAR-5): cài mới Open-Kế Toán từ bộ phát hành, không cần mã nguồn — chỉ cần Docker.
# Dùng (trong thư mục bộ cài, đã giải nén từ open-ketoan-<bản>.tar.gz; các tệp phát hành khác nằm ở thư mục cha):
#   ./cai-dat.sh [--goi <thư mục chứa tệp phát hành>]
#   DRY_RUN=1 ./cai-dat.sh      chỉ kiểm (tệp, băm, Docker, dữ liệu sẵn có), không đổi gì
# Biến môi trường ghi vào .env khi tạo lần đầu (tuỳ chọn): COMPOSE_PROJECT_NAME (mặc định open-ketoan), WEB_PORT, WEB_BIND, DB_PORT.
# Đã có dữ liệu (volume <dự án>_pgdata) ⇒ DỪNG: dùng ./nang-cap.sh, không cài đè.
set -euo pipefail
cd "$(dirname "$0")"
BAN="$(cat VERSION)"
GOI=".."
while [ $# -gt 0 ]; do
  case "$1" in
    --goi) GOI="${2:?thiếu thư mục sau --goi}"; shift 2 ;;
    -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
    *) echo "Không hiểu tham số: $1 (xem --help)" >&2; exit 2 ;;
  esac
done

command -v docker >/dev/null || { echo "Chưa có Docker. Cài Docker Engine (Linux) hoặc Docker Desktop rồi chạy lại." >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker chưa chạy." >&2; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Thiếu docker compose (plugin v2)." >&2; exit 1; }

kiem_bam() { # kiem_bam <thư mục>: mọi dòng SHA256SUMS khớp
  ( cd "$1" && if command -v sha256sum >/dev/null; then sha256sum --quiet -c SHA256SUMS; else shasum -a 256 -q -c SHA256SUMS; fi )
}
[ -f "$GOI/SHA256SUMS" ] || { echo "Không thấy $GOI/SHA256SUMS — đặt mọi tệp phát hành cùng một thư mục (hoặc --goi <thư mục>)." >&2; exit 1; }
kiem_bam "$GOI" || { echo "LỖI: tệp phát hành không khớp SHA256SUMS — tải lại, không cài." >&2; exit 1; }
grep -q "\"version\": \"$BAN\"" "$GOI/release-manifest.json" || { echo "LỖI: release-manifest.json ở $GOI không phải bản $BAN." >&2; exit 1; }
ANH_API="$GOI/open-ketoan-api-$BAN.image.tar.gz"; ANH_WEB="$GOI/open-ketoan-web-$BAN.image.tar.gz"
[ -f "$ANH_API" ] && [ -f "$ANH_WEB" ] || { echo "LỖI: thiếu ảnh Docker ($ANH_API, $ANH_WEB)." >&2; exit 1; }
echo "✓ Bộ phát hành $BAN khớp SHA256SUMS"

doc_bien() { [ -f .env ] && grep -E "^$1=" .env | tail -1 | cut -d= -f2- || true; }
DU_AN="$(doc_bien COMPOSE_PROJECT_NAME)"; DU_AN="${DU_AN:-${COMPOSE_PROJECT_NAME:-open-ketoan}}"
if docker volume inspect "${DU_AN}_pgdata" >/dev/null 2>&1; then
  echo "DỪNG: đã có dữ liệu (volume ${DU_AN}_pgdata). Cài đè sẽ mất dữ liệu — để lên bản mới dùng ./nang-cap.sh <thư mục gói mới>." >&2
  exit 1
fi
if [ "${DRY_RUN:-0}" = 1 ]; then echo "✓ DRY_RUN: kiểm xong, chưa cài (dự án compose: $DU_AN)"; exit 0; fi

echo "→ Nạp ảnh Docker"
docker load -i "$ANH_API" >/dev/null
docker load -i "$ANH_WEB" >/dev/null

ngau_nhien() { head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | cut -c1-"$1"; }
dat_bien() { if grep -q "^$1=" .env; then sed "s|^$1=.*|$1=$2|" .env > .env.tmp && mv .env.tmp .env; else printf '%s=%s\n' "$1" "$2" >> .env; fi; }
if [ ! -f .env ]; then
  cp .env.example .env
  dat_bien COMPOSE_PROJECT_NAME "$DU_AN"
  dat_bien JWT_SECRET "$(ngau_nhien 48)"
  dat_bien DB_APP_PASSWORD "$(ngau_nhien 32)"
  dat_bien DB_PASSWORD "$(ngau_nhien 32)"
  dat_bien BIZCITY_SAMPLE thuong-mai-ban-le
  dat_bien BIZCITY_SAMPLE_ON_DEMAND 1
  for V in WEB_PORT WEB_BIND DB_PORT; do if [ -n "${!V:-}" ]; then dat_bien "$V" "${!V}"; fi; done
  P="$(doc_bien WEB_PORT)"; dat_bien CORS_ORIGINS "http://localhost:${P:-8088}"
  echo "✓ Tạo .env: mật khẩu CSDL, JWT_SECRET, DB_APP_PASSWORD ngẫu nhiên; bật Công ty Mẫu (mã đơn vị mau)"
else
  echo "• Đã có .env — giữ nguyên"
fi

echo "→ docker compose up -d"
docker compose up -d

PORT="$(doc_bien WEB_PORT)"; PORT="${PORT:-8088}"
echo "→ Chờ ứng dụng sẵn sàng (migration, trigger bảo vệ sổ, CSDL ghi được)…"
OK=0
for _ in $(seq 1 120); do
  if curl -fsS "http://localhost:$PORT/api/v1/system/health/ready" >/dev/null 2>&1; then OK=1; break; fi
  sleep 2
done
if [ "$OK" != 1 ]; then echo "! Chưa sẵn sàng sau 4 phút. Xem: docker compose logs --tail=100 db-migrate api" >&2; exit 1; fi
TEN="$(doc_bien SEED_TENANT_CODE)"; EMAIL="$(doc_bien SEED_ADMIN_EMAIL)"; MK="$(doc_bien SEED_ADMIN_PASSWORD)"
echo
echo "✓ Open-Kế Toán $BAN sẵn sàng: http://localhost:$PORT  (đơn vị ${TEN:-demo} · ${EMAIL:-admin@ketoan.local} · ${MK:-Admin@123} — đổi mật khẩu ngay)"
echo "  Sao lưu: ./scripts/sao-luu.sh · Lên bản mới: ./nang-cap.sh <thư mục gói mới>"
