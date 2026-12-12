#!/bin/sh
# [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
# Khởi động API trong container. Migration + seed do job db-migrate (dist/db/setup.js) chạy trước; API chỉ kiểm phiên bản DB.
# [2026-12-11 01:09 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-2 (B3-UAR-ENTRY §12): mặc định chạy trên Universal App Runner (dist/main-uar.js).
# [2026-12-13 01:19 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-4: đã gỡ runtime cũ. Đường lùi = cài lại bản phát hành trước.
#   KETOAN_RUNTIME còn đặt giá trị khác 'uar' (cấu hình cũ) ⇒ dừng, báo rõ, không lặng lẽ chạy khác ý người cài.
set -e
if [ "${KETOAN_RUNTIME:-uar}" != uar ]; then
  echo "KETOAN_RUNTIME='${KETOAN_RUNTIME}' không còn hỗ trợ: bỏ biến này. Cần runtime cũ thì cài lại bản phát hành trước." >&2
  exit 64
fi
echo "open-ketoan API: runtime uar (dist/main-uar.js)"
exec node dist/main-uar.js
