#!/usr/bin/env bash
# [2026-10-30 01:11 PM Johnny Chu - Chu Hoàng Anh] CONG-BO — tuyên bố tối thượng, 7 nguyên tắc AP, ba lớp kiểm soát, ma trận tuân thủ, kiểm nâng cấp migration.
# [2026-11-01 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — runner migration nay ở packages/platform/src/db/migrate.ts (npm run db:migrate qua tệp chuyển tiếp)
# =============================================================================
# KIỂM NÂNG CẤP (R-DB-15, docs/rules/RULE-DATABASE.md): migration của bản mới phải chạy được trên CSDL ĐÃ CÓ DỮ LIỆU
# của bản trước, và sổ sau nâng cấp vẫn đúng. Bổ sung cho job CI "test" (migration trên CSDL sạch).
#
#   1. Lấy mã nguồn bản trước bằng git worktree (mặc định: tag v* mới nhất; chưa có tag thì origin/main, rồi main).
#   2. CSDL tạm ketoan_nang_cap: chạy job setup CỦA BẢN TRƯỚC (migration app + lõi + module, dữ liệu khởi tạo), nạp preset chứng từ mẫu.
#   3. Chạy job setup CỦA BẢN NÀY lên trên (apps/api/src/db/setup.ts = job db-migrate của máy khách: app + lõi + module), rồi chạy lần 2 phải không áp thêm gì.
#   4. Lane diagnostics của bộ kiểm chuẩn trên CSDL đã nâng cấp (migration đủ, trigger bảo vệ, Nợ = Có, chuỗi bằng chứng…).
#   5. Xoá worktree và CSDL tạm.
#
#   ./scripts/kiem-nang-cap.sh [git-ref]
#   Biến: DB_URL_BASE (mặc định postgres://ketoan:ketoan@localhost:5434 — cổng của docker compose máy dev; CI: localhost:5432)
#         PSQL (lệnh psql cho lane diagnostics; mặc định qua container db của docker compose)
# =============================================================================
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"

REF="${1:-}"
if [ -z "$REF" ]; then
  REF="$(git describe --tags --abbrev=0 --match 'v*' 2>/dev/null || true)"
  [ -n "$REF" ] || { git rev-parse -q --verify origin/main >/dev/null && REF=origin/main || REF=main; }
fi
BASE="${DB_URL_BASE:-postgres://ketoan:ketoan@localhost:5434}"
DB=ketoan_nang_cap
URL="$BASE/$DB"
PSQL="${PSQL:-docker compose exec -T db psql -U ketoan -d $DB}"
WT="$(mktemp -d)"

# Tạo / xoá CSDL tạm bằng gói pg của apps/api (không cần psql trên máy chạy).
admin() { (cd "$ROOT/apps/api" && node -e "
  const pg = require('pg'); const c = new pg.Client({ connectionString: process.argv[1] + '/postgres' });
  c.connect().then(() => c.query(process.argv[2])).then(() => c.end(), (e) => { console.error(e.message); process.exit(1); });" "$BASE" "$1"); }
cleanup() {
  git worktree remove --force "$WT" >/dev/null 2>&1 || rm -rf "$WT"
  admin "DROP DATABASE IF EXISTS $DB" >/dev/null 2>&1 || true
}
trap cleanup EXIT

# [2026-12-10 08:20 PM Johnny Chu - Chu Hoàng Anh] UPG-MODULE — job db-migrate thật (apps/api/src/db/setup.ts): migration app + lõi,
# seed, migration từng module SDK. Không truyền DB_APP_PASSWORD (bước đó đổi mật khẩu vai trò ketoan_app của cả máy chủ PostgreSQL).
run_setup() { (cd "$1" && env -u DB_APP_PASSWORD -u PG_EXPORTER_PASSWORD -u BIZCITY_SAMPLE DATABASE_URL="$URL" \
  SEED_TENANT_CODE=nangcap SEED_ADMIN_PASSWORD='NangCap@123' npx tsx --conditions=development src/db/setup.ts > "$2" 2>&1); }

echo "== Kiểm nâng cấp: $(git rev-parse --short "$REF") ($REF) → $(git rev-parse --short HEAD) (đang làm)"
admin "DROP DATABASE IF EXISTS $DB"
admin "CREATE DATABASE $DB"

echo "-- 1. Bản trước: cài thư viện, job setup (migration app + lõi + module, dữ liệu khởi tạo)"
git worktree add --detach "$WT" "$REF" >/dev/null
(
  cd "$WT"
  npm ci --no-audit --no-fund --loglevel=error >/dev/null
  # [2026-12-07 06:31 PM Johnny Chu - Chu Hoàng Anh] CAT-RC1 — B-14: build cả repo của bản trước (v0.2.0 cần @ketoan/legacy/dist,
  # chỉ build contracts + mua-hang-domain thì API cũ không khởi động, cổng báo nhầm "không nạp được dữ liệu mẫu")
  npm run build >/dev/null
  # [2026-12-10 08:20 PM Johnny Chu - Chu Hoàng Anh] UPG-MODULE — bản trước cũng chạy job setup thật (app + lõi + module + seed) như máy
  # khách đang chạy; bản cũ chưa có setup.ts thì lùi về db:seed
  if [ -f apps/api/src/db/setup.ts ]; then
    run_setup "$WT/apps/api" "$WT/setup-cu.log" || { echo "✘ Job setup của bản trước ($REF) lỗi:" >&2; tail -20 "$WT/setup-cu.log" >&2; exit 1; }
  else
    DATABASE_URL="$URL" SEED_TENANT_CODE=nangcap SEED_ADMIN_PASSWORD='NangCap@123' npm run db:seed >/dev/null
  fi
)
OLD="$(cd "$WT" && git ls-files db/migrations | grep -c '\.sql$' || true)"
echo "   bản trước có $OLD tệp migration"

# Dữ liệu sổ thật của bản trước (R-DIAG-7: đạt rỗng không phải đạt): bật API bản trước, nạp preset chứng từ mẫu qua chính API đó
# (đi một cửa POST /documents của bản trước) → có bút toán, sổ phụ, nhật ký để kiểm sau nâng cấp.
PORT_OLD="${PORT_OLD:-4197}"
# [2026-12-13 10:03 PM Johnny Chu - Chu Hoàng Anh] REL-0.6.1 — từ 0.6.0 (bỏ runtime cũ) điểm vào API là src/main-uar.ts
CUA=src/main.ts; [ -f "$WT/apps/api/$CUA" ] || CUA=src/main-uar.ts
(cd "$WT/apps/api" && exec env DATABASE_URL="$URL" PORT="$PORT_OLD" HOST=127.0.0.1 NODE_ENV=development node --conditions=development --import tsx "$CUA" > "$WT/api-cu.log" 2>&1) &
API_PID=$!
for _ in $(seq 1 60); do curl -sf "http://127.0.0.1:$PORT_OLD/api/v1/system/health" >/dev/null 2>&1 && break; sleep 1; done
LOADED=0
BIZCITY_PASSWORD='NangCap@123' node scripts/cai-preset.mjs thuong-mai-ban-le --api "http://127.0.0.1:$PORT_OLD" \
  --tenant nangcap --email admin@ketoan.local --skip-capabilities > "$WT/preset.log" 2>&1 || LOADED=$?
grep -E "✔ chứng từ|✘|Xong" "$WT/preset.log" || true
kill "$API_PID" >/dev/null 2>&1 || true
wait "$API_PID" 2>/dev/null || true
if [ "$LOADED" != 0 ]; then
  echo "✘ Không nạp được dữ liệu mẫu vào bản trước ($REF): bản đó không chạy được trên CSDL sạch, hoặc API cũ khác khuôn. Nhật ký API:" >&2
  grep -o '"msg":"[^"]*"' "$WT/api-cu.log" | sort | uniq -c | tail -5 >&2
  exit 1
fi

echo "-- 2. Bản này: job setup (migration app + lõi + module) lên trên dữ liệu cũ"
# [2026-12-10 08:20 PM Johnny Chu - Chu Hoàng Anh] UPG-MODULE — trước đây chỉ db:migrate (app + lõi): migration module (vd. pos 0020–0022
# ở 0.5.0) chưa từng được kiểm khi nâng cấp, và "| grep … || true" nuốt mã lỗi. Nay chạy đúng job db-migrate của máy khách
# (src/db/setup.ts), lỗi thì dừng; chạy lần 2 phải không áp thêm gì.
if ! run_setup "$ROOT/apps/api" "$WT/setup-moi.log"; then
  echo "✘ Job setup của bản này lỗi trên dữ liệu $REF:" >&2
  tail -20 "$WT/setup-moi.log" >&2
  exit 1
fi
grep -E "Áp migration|Module .*: áp|Đã áp" "$WT/setup-moi.log" || echo "   (không có migration mới)"
run_setup "$ROOT/apps/api" "$WT/setup-lan-2.log" || { echo "✘ Job setup chạy lần 2 lỗi:" >&2; tail -20 "$WT/setup-lan-2.log" >&2; exit 1; }
if grep -qE "Áp migration|Module .*: áp " "$WT/setup-lan-2.log"; then
  echo "✘ Job setup chạy lần 2 vẫn áp migration (không idempotent):" >&2
  grep -E "Áp migration|Module .*: áp " "$WT/setup-lan-2.log" >&2
  exit 1
fi
echo "   chạy lần 2: không áp thêm gì"

echo "-- 3. Toàn vẹn sau nâng cấp (lane diagnostics)"
node tests/conformance/selfcheck.mjs --lane diagnostics --psql "$PSQL" --out "$WT/.kiem-nang-cap-output"
echo "== Kiểm nâng cấp: ĐẠT"
