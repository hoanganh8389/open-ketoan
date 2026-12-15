#!/usr/bin/env bash
# [2026-12-08 08:32 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-18 (NT-UAR-5): nâng một bản cài từ bộ phát hành lên bản mới — không cần mã nguồn.
# Dùng (trong thư mục đang cài):
#   ./nang-cap.sh <thư mục chứa tệp phát hành bản mới>
#   DRY_RUN=1 ./nang-cap.sh <thư mục>    chỉ kiểm và in kế hoạch (bản cũ → mới, migration mới), không đổi gì
# Thứ tự: kiểm băm gói mới → từ chối hạ bản → SAO LƯU BẮT BUỘC (hỏng thì dừng) → nạp ảnh → thay compose / script (giữ .env)
#   → docker compose up -d (job db-migrate chạy migration) → chờ sẵn sàng. Không lên ⇒ in cách lùi.
set -euo pipefail
cd "$(dirname "$0")"
GOI="${1:-}"
case "$GOI" in -h|--help|"") sed -n '2,7p' "$0"; [ -n "$GOI" ] && exit 0 || exit 2 ;; esac
[ -f .env ] || { echo "Chưa có .env — đây không phải thư mục đang cài. Cài mới dùng ./cai-dat.sh." >&2; exit 1; }
command -v docker >/dev/null && docker info >/dev/null 2>&1 || { echo "Docker chưa chạy." >&2; exit 1; }
CU="$(cat VERSION)"

kiem_bam() { ( cd "$1" && if command -v sha256sum >/dev/null; then sha256sum --quiet -c SHA256SUMS; else shasum -a 256 -q -c SHA256SUMS; fi ); }
[ -f "$GOI/SHA256SUMS" ] && [ -f "$GOI/release-manifest.json" ] || { echo "Không thấy SHA256SUMS / release-manifest.json ở $GOI." >&2; exit 1; }
kiem_bam "$GOI" || { echo "LỖI: gói mới không khớp SHA256SUMS — tải lại, không nâng cấp." >&2; exit 1; }
MOI="$(grep -m1 '"version":' "$GOI/release-manifest.json" | sed -E 's/.*"version": *"([^"]+)".*/\1/')"
[ -n "$MOI" ] || { echo "LỖI: không đọc được phiên bản trong $GOI/release-manifest.json" >&2; exit 1; }

# So phiên bản: phần số x.y.z, rồi bản có hậu tố (-rc.1) đứng trước bản không hậu tố.
so_ban() { # in -1 / 0 / 1
  local a="$1" b="$2" an bn i x y
  an="${a%%-*}"; bn="${b%%-*}"
  for i in 1 2 3; do
    x="$(echo "$an" | cut -d. -f$i)"; y="$(echo "$bn" | cut -d. -f$i)"
    if [ "$x" -lt "$y" ]; then echo -1; return; elif [ "$x" -gt "$y" ]; then echo 1; return; fi
  done
  if [ "$a" = "$b" ]; then echo 0; elif [ "$an" = "$a" ]; then echo 1; elif [ "$bn" = "$b" ]; then echo -1; elif [[ "$a" < "$b" ]]; then echo -1; else echo 1; fi
}
case "$(so_ban "$MOI" "$CU")" in
  -1) echo "DỪNG: $MOI cũ hơn bản đang chạy $CU — không hạ phiên bản (migration không lùi được). Lùi = khôi phục bản sao lưu." >&2; exit 1 ;;
  0) echo "• $MOI đã là bản đang chạy — không có gì để nâng."; exit 0 ;;
esac
ANH_API="$GOI/open-ketoan-api-$MOI.image.tar.gz"; ANH_WEB="$GOI/open-ketoan-web-$MOI.image.tar.gz"
[ -f "$ANH_API" ] && [ -f "$ANH_WEB" ] || { echo "LỖI: thiếu ảnh Docker của $MOI ở $GOI." >&2; exit 1; }

TAM="$(mktemp -d)"; trap 'rm -rf "$TAM"' EXIT
tar xzf "$GOI/open-ketoan-$MOI.tar.gz" -C "$TAM"
MOI_DIR="$TAM/open-ketoan-$MOI"
[ -f "$MOI_DIR/docker-compose.yml" ] || { echo "LỖI: bộ cài $MOI thiếu docker-compose.yml" >&2; exit 1; }
ds_mig() { grep -oE '"file": "[^"]+\.sql"' "$1" | sed -E 's/"file": "(.*)"/\1/' | sort; }
MIG_MOI="$(comm -13 <(ds_mig release-manifest.json) <(ds_mig "$MOI_DIR/release-manifest.json") || true)"
echo "Nâng cấp $CU → $MOI"
if [ -n "$MIG_MOI" ]; then echo "  Migration mới ($(echo "$MIG_MOI" | wc -l | tr -d ' ')):"; echo "$MIG_MOI" | sed 's/^/    /'; else echo "  Không có migration mới"; fi
BIEN_MOI="$(comm -13 <(grep -oE '^[A-Z_]+=' .env | sort -u) <(grep -oE '^[A-Z_]+=' "$MOI_DIR/.env.example" | sort -u) || true)"
[ -z "$BIEN_MOI" ] || { echo "  Biến mới trong .env.example (chưa có trong .env, dùng mặc định):"; echo "$BIEN_MOI" | sed 's/=$//; s/^/    /'; }
if [ "${DRY_RUN:-0}" = 1 ]; then echo "✓ DRY_RUN: kiểm xong, chưa đổi gì"; exit 0; fi

echo "→ Sao lưu trước khi nâng (bắt buộc)"
./scripts/sao-luu.sh || { echo "DỪNG: sao lưu hỏng — chưa đổi gì. Sửa lỗi sao lưu rồi chạy lại." >&2; exit 1; }
SAO_LUU="$(ls -t backups/ketoan-*.sql.gz 2>/dev/null | head -1)"
[ -n "$SAO_LUU" ] && [ -s "$SAO_LUU" ] || { echo "DỪNG: không thấy tệp sao lưu vừa tạo trong backups/ — chưa đổi gì." >&2; exit 1; }
echo "✓ Bản sao lưu: $SAO_LUU"

echo "→ Nạp ảnh $MOI"
docker load -i "$ANH_API" >/dev/null
docker load -i "$ANH_WEB" >/dev/null

echo "→ Thay compose và script (giữ .env, logs/, backups/)"
cp docker-compose.yml "docker-compose.yml.$CU"
cp release-manifest.json "release-manifest.json.$CU"
for f in docker-compose.yml .env.example cai-dat.sh nang-cap.sh scripts/sao-luu.sh README.md VERSION release-manifest.json; do cp "$MOI_DIR/$f" "$f"; done
chmod +x cai-dat.sh nang-cap.sh scripts/sao-luu.sh

echo "→ docker compose up -d (job db-migrate chạy migration của $MOI)"
docker compose up -d --remove-orphans

doc_bien() { grep -E "^$1=" .env | tail -1 | cut -d= -f2- || true; }
PORT="$(doc_bien WEB_PORT)"; PORT="${PORT:-8088}"
OK=0
for _ in $(seq 1 120); do
  if curl -fsS "http://localhost:$PORT/api/v1/system/health/ready" >/dev/null 2>&1; then OK=1; break; fi
  sleep 2
done
if [ "$OK" != 1 ]; then
  echo "! $MOI chưa sẵn sàng sau 4 phút. Xem: docker compose logs --tail=100 db-migrate api" >&2
  echo "  Lùi về $CU: cp docker-compose.yml.$CU docker-compose.yml && cp release-manifest.json.$CU release-manifest.json && echo $CU > VERSION" >&2
  # [2026-12-13 08:34 AM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — in đủ lệnh khôi phục
  echo "    rồi: docker compose stop api && ./scripts/sao-luu.sh --khoi-phuc $SAO_LUU && docker compose up -d" >&2
  exit 1
fi
echo "✓ Đã lên $MOI — http://localhost:$PORT · bản sao lưu trước khi nâng: $SAO_LUU"
