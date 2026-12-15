#!/usr/bin/env bash
# [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
# [2026-11-13 08:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-9: --kiem kiểm bản sao lưu (gunzip đọc hết, đầu pg_dump, có COPY ledger_entries, đếm bảng); sao lưu xong tự kiểm, hỏng thì đổi đuôi .hong và thoát lỗi
# [2026-12-13 08:31 AM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — --khoi-phuc: khôi phục vào CSDL trống, dừng khi lỗi, giữ CSDL cũ, trả đúng chủ sở hữu (diễn tập lùi 0.6.0 → 0.5.0: nạp đè làm nhân đôi dòng)
# =============================================================================
# Sao lưu cơ sở dữ liệu kế toán ra tệp nén.
#
#   ./scripts/sao-luu.sh              sao lưu vào ./backups (hoặc $BACKUP_DIR), rồi tự kiểm bản vừa tạo
#   BACKUP_KEEP=30 ./scripts/sao-luu.sh   giữ 30 bản gần nhất (mặc định 14)
#   ./scripts/sao-luu.sh --kiem backups/ketoan-YYYYMMDD-HHMMSS.sql.gz
#                                     chỉ kiểm một bản (không chạm CSDL): đọc hết, đầu pg_dump, có sổ cái, đếm bảng
#
# Chạy hằng đêm bằng cron (ví dụ 01:30):
#   30 1 * * * cd /www/wwwroot/tgs-ketoan && ./scripts/sao-luu.sh >> backups/sao-luu.log 2>&1
#
# Khôi phục thử (CSDL tạm, không chạm CSDL đang chạy): ./scripts/khoi-phuc-thu.sh <tệp>
# Khôi phục một bản, kể cả khi lùi phiên bản (thay toàn bộ dữ liệu — dừng api trước):
#   docker compose stop api
#   ./scripts/sao-luu.sh --khoi-phuc backups/ketoan-YYYYMMDD-HHMMSS.sql.gz
#   docker compose start api        (lùi phiên bản: đổi mã / ảnh về bản cũ rồi `docker compose up -d --build`)
# CSDL đang có được đổi tên thành ketoan_truoc_khoi_phuc_<giờ> (không xoá). ĐỪNG nạp đè bằng `gunzip | psql`: bảng
# của bản mới hơn chặn lệnh xoá, psql bỏ qua lỗi và dữ liệu bị nhân đôi.
# Sổ tay đầy đủ: docs/ops/SAO-LUU-KHOI-PHUC.md
# =============================================================================
set -euo pipefail

# Kiểm một tệp sao lưu mà không chạm CSDL. In kết luận; trả 0 = dùng được, 1 = hỏng.
kiem_tep() {
  local f="$1" size header stats tables copies ledger complete
  if [ ! -f "$f" ]; then echo "✘ KHÔNG ĐẠT: không có tệp $f" >&2; return 1; fi
  size="$(wc -c < "$f" | tr -d ' ')"
  if [ "$size" -eq 0 ]; then echo "✘ KHÔNG ĐẠT: tệp rỗng (0 byte): $f" >&2; return 1; fi
  if ! gunzip -t "$f" 2>/dev/null; then
    echo "✘ KHÔNG ĐẠT: tệp nén hỏng hoặc bị cắt cụt (gunzip -t lỗi): $f" >&2; return 1
  fi
  header="$(gunzip -c "$f" | head -c 4096 | grep -c 'PostgreSQL database dump' || true)"
  if [ "$header" -eq 0 ]; then echo "✘ KHÔNG ĐẠT: không thấy đầu tệp pg_dump (\"PostgreSQL database dump\"): $f" >&2; return 1; fi
  # Một lượt đọc: số CREATE TABLE, số đoạn COPY, có đoạn COPY public.ledger_entries, có dòng kết thúc của pg_dump.
  stats="$(gunzip -c "$f" | awk '
    /^CREATE TABLE /                 { t++ }
    /^COPY /                         { c++ }
    /^COPY public\.ledger_entries /  { l = 1 }
    /^-- PostgreSQL database dump complete/ { e = 1 }
    END { printf "%d %d %d %d", t, c, l, e }')"
  read -r tables copies ledger complete <<< "$stats"
  if [ "$ledger" -ne 1 ]; then echo "✘ KHÔNG ĐẠT: thiếu đoạn dữ liệu sổ cái (COPY public.ledger_entries): $f" >&2; return 1; fi
  if [ "$complete" -ne 1 ]; then echo "✘ KHÔNG ĐẠT: thiếu dòng kết thúc của pg_dump (bản sao lưu dừng giữa chừng): $f" >&2; return 1; fi
  echo "✔ ĐẠT: $f ($(du -h "$f" | cut -f1)) — $tables bảng, $copies đoạn dữ liệu, có sổ cái"
}

if [ "${1:-}" = "--kiem" ]; then
  [ -n "${2:-}" ] || { echo "Dùng: ./scripts/sao-luu.sh --kiem <tệp .sql.gz>" >&2; exit 2; }
  kiem_tep "$2"
  exit $?
fi

# Đoạn đứng đầu mọi bản sao lưu. Chỉ bật ON_ERROR_STOP trong nhánh từ chối, không đổi cách người gọi chạy psql.
chan_nap_de() {
  cat <<'SQL'
-- PostgreSQL database dump (Bizcity Core) — chặn nạp đè: CSDL đích phải trống
SELECT to_regclass('public.ledger_entries') IS NOT NULL AS ketoan_co_du_lieu \gset
\if :ketoan_co_du_lieu
  \set ON_ERROR_STOP on
  DO $chan$ BEGIN RAISE EXCEPTION 'TU CHOI: CSDL dang co du lieu, nap de se nhan doi so sach. Chua doi gi. Dung: ./scripts/sao-luu.sh --khoi-phuc <tep>'; END $chan$;
\endif
SQL
}

# Khôi phục thật: nạp vào CSDL TRỐNG cùng tên, một giao dịch, lỗi nào cũng dừng và trả lại nguyên trạng.
khoi_phuc() {
  local f="$1" db="${LIVE_DB:-ketoan}" user="${DB_USER:-ketoan}" giu chu
  giu="${db}_truoc_khoi_phuc_$(date +%Y%m%d_%H%M%S)"
  [[ "$db" =~ ^[a-z_][a-z0-9_]*$ ]] || { echo "TỪ CHỐI: tên CSDL không hợp lệ: $db" >&2; return 2; }
  kiem_tep "$f" || return 1
  cd "$(dirname "$0")/.."
  if [ -n "$(docker compose ps -q --status running api 2>/dev/null)" ]; then
    echo "TỪ CHỐI: api đang chạy. Dừng trước: docker compose stop api" >&2; return 2
  fi
  local psql=(docker compose exec -T db psql -U "$user" -v ON_ERROR_STOP=1 -q)
  # Bản sao lưu không giữ chủ sở hữu (--no-owner). Lấy chủ đúng (bảng module, hàm đặc quyền) từ CSDL đang có trước khi đổi tên.
  chu="$(mktemp)"
  "${psql[@]}" -d "$db" -At > "$chu" <<'SQL'
-- Đích của mỗi đối tượng: schema mod_<key> thuộc mod_<key>_owner và ba hàm đặc quyền (migration 0091, 0180) theo quy ước,
-- để cứu được cả CSDL đã bị nạp đè (chủ sở hữu đang sai); còn lại giữ chủ hiện có.
WITH quy_uoc(nsp, chu) AS (
  SELECT n.nspname, r.rolname FROM pg_namespace n JOIN pg_roles r ON r.rolname = n.nspname || '_owner' WHERE n.nspname LIKE 'mod\_%'
), ham(ten, chu) AS (
  SELECT v.ten, v.chu FROM (VALUES ('ledger_fill_cost_lines', 'ketoan_ledger_cost'), ('ledger_fill_entry_totals', 'ketoan_ledger_cost'), ('pos_installation_link', 'ketoan_pos_link')) v(ten, chu)
   WHERE EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname = v.chu)
), lenh(cau) AS (
  SELECT format('ALTER SCHEMA %I OWNER TO %I', n.nspname, coalesce(q.chu, pg_get_userbyid(n.nspowner))) FROM pg_namespace n LEFT JOIN quy_uoc q ON q.nsp = n.nspname
   WHERE n.nspname !~ '^pg_' AND n.nspname <> 'information_schema' AND coalesce(q.chu, pg_get_userbyid(n.nspowner)) NOT IN (current_user, 'pg_database_owner')
  UNION ALL
  SELECT format('ALTER TABLE %I.%I OWNER TO %I', n.nspname, c.relname, coalesce(q.chu, pg_get_userbyid(c.relowner))) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace LEFT JOIN quy_uoc q ON q.nsp = n.nspname
   WHERE n.nspname !~ '^pg_' AND n.nspname <> 'information_schema' AND c.relkind IN ('r','p','v','m','f','S') AND coalesce(q.chu, pg_get_userbyid(c.relowner)) <> current_user
     AND NOT (c.relkind = 'S' AND EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.classid = 'pg_class'::regclass AND d.deptype IN ('a','i')))
  UNION ALL
  SELECT format('ALTER ROUTINE %s OWNER TO %I', p.oid::regprocedure, coalesce(q.chu, h.chu, pg_get_userbyid(p.proowner))) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace LEFT JOIN quy_uoc q ON q.nsp = n.nspname LEFT JOIN ham h ON h.ten = p.proname AND n.nspname = 'public'
   WHERE n.nspname !~ '^pg_' AND n.nspname <> 'information_schema' AND coalesce(q.chu, h.chu, pg_get_userbyid(p.proowner)) <> current_user
  UNION ALL
  SELECT format('ALTER TYPE %I.%I OWNER TO %I', n.nspname, t.typname, coalesce(q.chu, pg_get_userbyid(t.typowner))) FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace LEFT JOIN quy_uoc q ON q.nsp = n.nspname
   WHERE n.nspname !~ '^pg_' AND n.nspname <> 'information_schema' AND t.typtype IN ('e','d','r') AND coalesce(q.chu, pg_get_userbyid(t.typowner)) <> current_user
)
-- đối tượng chỉ có ở bản mới thì bản sao lưu cũ không dựng lại: bỏ qua đúng loại lỗi "không tồn tại"
SELECT format('DO $d$ BEGIN EXECUTE %L; EXCEPTION WHEN undefined_table OR undefined_function OR undefined_object OR invalid_schema_name THEN NULL; END $d$;', cau) FROM lenh;
SQL
  "${psql[@]}" -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$db' AND pid <> pg_backend_pid()" > /dev/null
  "${psql[@]}" -d postgres -c "ALTER DATABASE $db RENAME TO $giu"
  if ! "${psql[@]}" -d postgres -c "CREATE DATABASE $db OWNER $user" \
     || ! gunzip -c "$f" | "${psql[@]}" -d "$db" --single-transaction > /dev/null \
     || ! "${psql[@]}" -d "$db" --single-transaction < "$chu" > /dev/null; then
    "${psql[@]}" -d postgres -c "DROP DATABASE IF EXISTS $db WITH (FORCE)" -c "ALTER DATABASE $giu RENAME TO $db"
    rm -f "$chu"
    echo "✘ KHÔI PHỤC LỖI: CSDL $db đã trả về như trước khi chạy lệnh. Xem lỗi ở trên." >&2; return 1
  fi
  rm -f "$chu"
  echo "✔ Đã khôi phục $f vào CSDL $db. Dữ liệu trước khi khôi phục còn ở CSDL $giu."
  echo "  Kiểm xong, muốn lấy lại đĩa: docker compose exec -T db psql -U $user -d postgres -c 'DROP DATABASE $giu'"
}

if [ "${1:-}" = "--khoi-phuc" ]; then
  [ -n "${2:-}" ] || { echo "Dùng: ./scripts/sao-luu.sh --khoi-phuc <tệp .sql.gz>" >&2; exit 2; }
  F="$2"; [ "${F#/}" != "$F" ] || F="$PWD/$F"
  khoi_phuc "$F"
  exit $?
fi

cd "$(dirname "$0")/.."

DIR="${BACKUP_DIR:-./backups}"
KEEP="${BACKUP_KEEP:-14}"
mkdir -p "$DIR"
FILE="$DIR/ketoan-$(date +%Y%m%d-%H%M%S).sql.gz"

# --clean --if-exists: tệp sao lưu tự xoá bảng cũ trước khi tạo lại, nên khôi phục được lên cơ sở dữ liệu đang có.
# [2026-12-13 10:40 AM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — đầu tệp có đoạn chặn: nạp đè lên CSDL đang có sổ cái (kể cả bằng lệnh cũ gunzip | psql) thì dừng ngay, chưa đổi gì
{ chan_nap_de; docker compose exec -T db pg_dump -U ketoan -d ketoan --clean --if-exists --no-owner; } | gzip > "$FILE.tmp"

# Tệp quá nhỏ nghĩa là pg_dump lỗi: không giữ, không xoá các bản cũ.
if [ "$(wc -c < "$FILE.tmp" | tr -d ' ')" -lt 2000 ]; then
  rm -f "$FILE.tmp"
  echo "$(date '+%F %T') LỖI: bản sao lưu rỗng, kiểm tra container db" >&2
  exit 1
fi
# Kiểm bản vừa tạo trước khi nhận nó là bản mới nhất. Hỏng: đổi đuôi .hong (không bị chọn làm bản khôi phục), không xoá bản cũ.
if ! kiem_tep "$FILE.tmp"; then
  mv "$FILE.tmp" "$FILE.hong"
  echo "$(date '+%F %T') LỖI: bản sao lưu vừa tạo KHÔNG dùng được, để lại ở $FILE.hong để điều tra; các bản cũ giữ nguyên" >&2
  exit 1
fi
mv "$FILE.tmp" "$FILE"
echo "$(date '+%F %T') Đã sao lưu: $FILE ($(du -h "$FILE" | cut -f1))"

# Chỉ giữ KEEP bản gần nhất.
ls -1t "$DIR"/ketoan-*.sql.gz 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm -f

# Tệp dữ liệu của API (dữ liệu huấn luyện trợ lý + ảnh) — nén riêng, giữ cùng số bản.
# Khôi phục: docker compose exec -T api sh -c 'tar xzf - -C /app/apps/api/data' < backups/tep-YYYYMMDD-HHMMSS.tar.gz
DFILE="$DIR/tep-$(date +%Y%m%d-%H%M%S).tar.gz"
if docker compose exec -T api sh -c 'cd /app/apps/api/data 2>/dev/null && tar czf - .' > "$DFILE.tmp" 2>/dev/null; then
  mv "$DFILE.tmp" "$DFILE"
  echo "$(date '+%F %T') Đã sao lưu tệp dữ liệu: $DFILE ($(du -h "$DFILE" | cut -f1))"
else
  rm -f "$DFILE.tmp"
  echo "$(date '+%F %T') Bỏ qua tệp dữ liệu (container api chưa chạy hoặc chưa có thư mục data)" >&2
fi
ls -1t "$DIR"/tep-*.tar.gz 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm -f
