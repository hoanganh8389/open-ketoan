#!/usr/bin/env bash
# [2026-12-11 04:30 PM Nguyễn Văn Thủy] VD — dọn dung lượng máy chủ: bản sao lưu cũ, nhật ký dựng lại, đệm build / ảnh Docker treo (đóng góp)
# =============================================================================
# Đĩa máy chủ đầy dần vì: mỗi lần cập nhật sao lưu CSDL + tệp (backups/), mỗi lần dựng lại để lại đệm build và ảnh Docker cũ.
#
#   ./scripts/loi/don-dung-luong.sh --xem        chỉ xem: cái gì chiếm chỗ, sẽ xoá gì (không xoá)
#   ./scripts/loi/don-dung-luong.sh              dọn: giữ 3 bản sao lưu mới nhất mỗi loại, xoá đệm build / ảnh Docker treo
#   GIU=1 ./scripts/loi/don-dung-luong.sh        chỉ giữ 1 bản mới nhất mỗi loại (GIU=0: xoá hết bản sao lưu)
#
# Không đụng: dữ liệu đang chạy (volume CSDL, container đang chạy, ảnh đang dùng), mã nguồn, .env.
# Đệm build / ảnh treo là của cả máy (mọi dự án Docker): xoá chỉ làm lần build sau chậm hơn, không mất dữ liệu.
# Sao lưu định kỳ (không gắn vào cập nhật): docs/ops/SAO-LUU-KHOI-PHUC.md — ví dụ cron 01:30 hằng đêm giữ 3 bản:
#   30 1 * * * cd /www/wwwroot/<thu-muc> && BACKUP_KEEP=3 ./scripts/sao-luu.sh >> backups/sao-luu.log 2>&1
# =============================================================================
set -uo pipefail
cd "$(dirname "$0")/../.."

XEM=0
for a in "$@"; do
  case "$a" in
    --xem) XEM=1 ;;
    *) echo "Tham số lạ: $a (dùng: ./scripts/loi/don-dung-luong.sh [--xem])" >&2; exit 2 ;;
  esac
done
GIU="${GIU:-3}"
case "$GIU" in ''|*[!0-9]*) echo "GIU phải là số (số bản giữ lại mỗi loại)" >&2; exit 2 ;; esac
DIR="${BACKUP_DIR:-./backups}"

echo "== Đĩa"
df -h / | tail -1
echo
echo "== Thư mục dự án chiếm nhiều nhất"
du -sh "$DIR" .loi logs 2>/dev/null | sort -rh
echo
echo "== Docker"
docker system df 2>/dev/null || echo "   (không đọc được docker)"
echo

# Bản sao lưu: mỗi loại (CSDL, tệp, CSDL điều khiển) giữ GIU bản mới nhất. Bản sao lưu từng site (backups/sites) KHÔNG xoá ở đây:
#   có ghi trong CSDL điều khiển (site_backups), xoá tay làm lệch sổ — chỉ báo dung lượng
xoa_cu() { # $1 = mẫu tệp (glob), giữ GIU bản mới nhất
  ls -1t $1 2>/dev/null | tail -n +"$((GIU + 1))"
}
DS="$( { xoa_cu "$DIR/ketoan-*.sql.gz"; xoa_cu "$DIR/ketoan-*.sql.gz.hong"; xoa_cu "$DIR/tep-*.tar.gz"; xoa_cu "$DIR/control-*.dump"; } | sort -u )"
# Nhật ký dựng lại theo yêu cầu (HT20): giữ 20 tệp mới nhất
NK="$(ls -1t .loi/dung-lai-*.log 2>/dev/null | tail -n +21)"

echo "== Bản sao lưu sẽ xoá (giữ $GIU bản mới nhất mỗi loại)"
if [ -n "$DS" ]; then
  printf '%s\n' "$DS" | while read -r f; do [ -n "$f" ] && echo "   $(du -h "$f" | cut -f1)  $f"; done
  echo "   Tổng: $(printf '%s\n' "$DS" | tr '\n' '\0' | xargs -0 du -ch 2>/dev/null | tail -1 | cut -f1)"
else
  echo "   (không có)"
fi
[ -d "$DIR/sites" ] && echo "== Sao lưu từng site (không xoá ở đây): $(du -sh "$DIR/sites" | cut -f1)"
echo "== Nhật ký dựng lại sẽ xoá: $(printf '%s' "$NK" | grep -c . || true) tệp"
echo

if [ "$XEM" = 1 ]; then
  echo "Chỉ xem — chưa xoá gì. Dọn thật: ./scripts/loi/don-dung-luong.sh"
  exit 0
fi

[ -n "$DS" ] && printf '%s\n' "$DS" | tr '\n' '\0' | xargs -0 rm -f
[ -n "$NK" ] && printf '%s\n' "$NK" | tr '\n' '\0' | xargs -0 rm -f
echo "== Xoá đệm build Docker"
docker builder prune -af 2>/dev/null | tail -1 || true
echo "== Xoá ảnh Docker treo (không tên, không container nào dùng)"
docker image prune -f 2>/dev/null | tail -1 || true
echo
echo "== Sau khi dọn"
df -h / | tail -1
