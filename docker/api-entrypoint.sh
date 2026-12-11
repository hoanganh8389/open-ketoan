#!/bin/sh
# [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
# Khởi động API trong container. Migration + seed do job db-migrate (dist/db/setup.js) chạy trước; API chỉ kiểm phiên bản DB.
# [2026-12-11 01:09 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-2 (B3-UAR-ENTRY §12): mặc định chạy trên Universal App Runner (dist/main-uar.js).
#   Đường lùi trong một bản phát hành: đặt KETOAN_RUNTIME=cu rồi khởi động lại container ⇒ chạy runtime cũ (dist/main.js), không cần dựng lại ảnh.
#   Giá trị khác 'uar' / 'cu' ⇒ dừng, báo rõ (không đoán).
set -e
case "${KETOAN_RUNTIME:-uar}" in
  uar) ENTRY=dist/main-uar.js ;;
  cu) ENTRY=dist/main.js ;;
  *)
    echo "KETOAN_RUNTIME='${KETOAN_RUNTIME}' không hợp lệ: dùng 'uar' (mặc định) hoặc 'cu' (runtime cũ, đường lùi)." >&2
    exit 64
    ;;
esac
echo "open-ketoan API: runtime ${KETOAN_RUNTIME:-uar} (${ENTRY})"
exec node "$ENTRY"
