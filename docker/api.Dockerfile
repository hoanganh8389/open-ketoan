# [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
# [2026-10-29 11:31 PM Johnny Chu - Chu Hoàng Anh] PHASE-001 — bộ kiểm chuẩn xanh, gia cố R-API-6, R-BOUND-2, R-SEC-11, R-REL-1.
# [2026-11-01 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — gói @bizcity/platform: cài, build, chép dist cùng contracts (D010-7 chặng 2)
# [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — gói @bizcity/kernel: cài, build sau platform, chép dist (D010-7 chặng 3)
# [2026-11-02 01:05 AM Johnny Chu - Chu Hoàng Anh] PHASE-011 — workspace @bizcity/module-sdk: chép package.json để npm ci khớp lockfile; image api chép registry cấu hình (ctx.settings.get)
# [2026-11-02 03:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — gói dữ liệu luật @bizcity/vn-rulepacks (JSON + engine.mjs, không build) cho Conformance Engine (ADR-0012 T7)
# [2026-11-02 08:12 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — 2.8: gói @bizcity/mua-hang-domain (modules/mua-hang/domain) tách khỏi contracts: cài, build, chép dist
# [2026-12-01 09:41 PM Johnny Chu - Chu Hoàng Anh] DOI-NGUON-0.7.7 — lõi open-silk (@bizcity/platform, @bizcity/contracts, @bizcity/module-sdk, @ketoan/contracts) cài từ tgz của Release
#   bằng npm ci (package.json trỏ URL v0.7.5) — bỏ COPY / build ba gói nền riêng; ảnh dựng cần mạng tới github.com
# API: dựng TypeScript → chạy Node. Cùng image chạy job db-migrate (node dist/db/setup.js: migration + seed) và máy chủ API.
# [2026-12-05 12:30 PM Nguyễn Văn Thủy] HD — ghim Alpine 3.22: node:22-alpine lên Alpine 3.25 (04/12/2026) bỏ gói postgresql16-client → dựng ảnh hỏng ở bước pg_dump (đóng góp)
FROM node:22-alpine3.22 AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/accounting-contracts/package.json packages/accounting-contracts/
COPY packages/ketoan-legacy/package.json packages/ketoan-legacy/
COPY packages/ledger-port/package.json packages/ledger-port/
COPY packages/kernel/package.json packages/kernel/
COPY modules/mua-hang/domain/package.json modules/mua-hang/domain/
COPY packages/vn-rulepacks packages/vn-rulepacks
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W3: module SDK (modules/<key>/, mỗi module một gói npm) và ui-kit — cả thư mục, vì danh sách module là của từng bản cài
COPY packages/ui-kit packages/ui-kit
COPY packages/cli/package.json packages/cli/
COPY modules modules
RUN npm ci --no-audit --no-fund
COPY tsconfig.base.json ./
# [2026-12-02 02:49 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — gói @ketoan/contracts (packages/accounting-contracts) nay ở repo này (đợt A bước 1): chép + dựng trước kernel
# [2026-12-02 03:20 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — gói lớp P @ketoan/legacy (khu cách ly kế toán nhận từ lõi)
COPY packages/accounting-contracts packages/accounting-contracts
COPY packages/ketoan-legacy packages/ketoan-legacy
# [2026-12-06 07:15 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — gói cổng sổ @ketoan/ledger-port (đợt B): api, kernel, module pos / phieu-ban / xuat-dieu-chinh import — chép + dựng sau contracts, trước kernel (thiếu ⇒ dựng ảnh lỗi TS2307)
COPY packages/ledger-port packages/ledger-port
COPY packages/kernel packages/kernel
COPY apps/api apps/api
# [2026-12-08 01:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-20 (B3-UAR-ENTRY §9): bộ sinh lock cần id app, migration của app và chính script
COPY bizcity.app.json ./
COPY db/migrations db/migrations
COPY scripts/uar-lock.mjs scripts/uar-lock.mjs
RUN npm run build -w @ketoan/contracts && npm run build -w @ketoan/ledger-port && npm run build -w @bizcity/mua-hang-domain && npm run build -w @ketoan/legacy && npm run build -w @bizcity/kernel && npm run build -w @ketoan/api \
 && for d in modules/*/; do if [ -f "$d/bizcity.module.json" ]; then npm run build -w "./$d" || exit 1; fi; done \
 && node scripts/uar-lock.mjs

# [2026-11-11 04:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-034 — S034-11 (D034-13): kết quả bộ kiểm của chính bản dựng — chạy lane selfcheck (tĩnh, không CSDL) trên mã của commit,
# đóng gói vào ảnh (build/scoreboard.json) cho thẻ Cổng & bộ kiểm ở HT10. Check đỏ KHÔNG chặn dựng ảnh: đây là kết quả để hiện, cổng phát hành vẫn là R-REL-4.
FROM build AS conformance
COPY . .
RUN node tests/conformance/selfcheck.mjs --lane selfcheck --json > /tmp/scoreboard.json 2>/dev/null || true; [ -s /tmp/scoreboard.json ] || echo '{}' > /tmp/scoreboard.json

FROM node:22-alpine3.22
WORKDIR /app
ENV NODE_ENV=production
# [2026-11-22 11:43 AM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B3b (R-SITE-8): pg_dump cùng bản máy chủ PostgreSQL 16 — `site migrate` sao lưu từng site trước khi nâng; thiếu thì lệnh dừng
RUN apk add --no-cache postgresql16-client
# [2026-11-21 03:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B1 (S038-11, R-LOG-8): stack trong log trỏ tệp .ts (dist có .js.map vì tsconfig sourceMap) — không thì "dòng 4812 của tệp đã dựng"
ENV NODE_OPTIONS=--enable-source-maps
# Nhật ký lỗi cố định (PHASE-038): compose gắn <thư mục cài>/logs vào đây; core/logger.ts ghi api-loi.log, db-migrate.log
ENV LOG_DIR=/app/logs
COPY package.json package-lock.json ./
COPY packages/accounting-contracts/package.json packages/accounting-contracts/
COPY packages/ketoan-legacy/package.json packages/ketoan-legacy/
COPY packages/ledger-port/package.json packages/ledger-port/
COPY packages/kernel/package.json packages/kernel/
COPY modules/mua-hang/domain/package.json modules/mua-hang/domain/
COPY packages/vn-rulepacks packages/vn-rulepacks
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# [2026-12-01 09:41 PM Johnny Chu - Chu Hoàng Anh] DOI-NGUON-0.7.7 — gói lõi là phụ thuộc (tgz Release) của api / kernel, npm ci kéo về node_modules gốc; không còn -w của ba gói nền riêng
RUN npm ci --omit=dev --no-audit --no-fund -w @ketoan/api -w @ketoan/contracts -w @ketoan/legacy -w @ketoan/ledger-port -w @bizcity/mua-hang-domain -w @bizcity/kernel -w @bizcity/vn-rulepacks && npm cache clean --force
COPY --from=build /app/modules/mua-hang/domain/dist modules/mua-hang/domain/dist
COPY --from=build /app/packages/accounting-contracts/dist packages/accounting-contracts/dist
COPY --from=build /app/packages/ketoan-legacy/dist packages/ketoan-legacy/dist
COPY --from=build /app/packages/ledger-port/dist packages/ledger-port/dist
COPY --from=build /app/packages/kernel/dist packages/kernel/dist
COPY --from=build /app/apps/api/dist apps/api/dist
# [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W3: SDK + module SDK đã dựng (manifest, dist, migrations) — API nạp modules/<key>/dist/api/index.js
COPY --from=build /app/modules modules
# [2026-12-08 01:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-20 (B3-UAR-ENTRY §9): lock + manifest app cho đường UAR (ketoanUarInputs đọc bizcity.app.json; production kiểm lock trước khi lắp server)
COPY bizcity.app.json ./
COPY --from=build /app/bizcity.lock.json ./
# Thư mục cơ sở dữ liệu (migrations, seeds) — /app/db: lõi tìm gốc app bằng appRoot() (đúng cả khi gói lõi nằm trong node_modules); đổi chỗ bằng DB_DIR.
COPY db/migrations db/migrations
# [2026-11-22 11:43 AM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B3b: migration của database điều khiển (Site Registry, SITE_MODE=multi) — thiếu từ B2a, ảnh chạy multi hỏng ở lần đọc registry đầu
COPY db/control-migrations db/control-migrations
COPY db/seeds db/seeds
# [2026-10-30 10:52 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — gói định khoản nền cài khi khởi tạo đơn vị (seed).
COPY db/packs db/packs
# Phiên bản Standard trả ở /api/v1/system/health (apps/api/src/core/version.ts, R-REL-1).
COPY docs/standard/bizcity-standard.json docs/standard/bizcity-standard.json
# [2026-11-05 08:43 AM Nguyễn Văn Thủy] PHASE-026 — bảng trụ cột cho HT10 (packages/platform/src/core/version.ts đọc lúc chạy); thiếu tệp thì màn báo NOT_FOUND (đóng góp)
COPY docs/standard/tru-cot.json docs/standard/tru-cot.json
# [2026-11-10 12:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B1: bản đồ nền móng cho thẻ Nền móng ở HT10 (version.ts đọc lúc chạy); thiếu tệp thì thẻ báo NOT_FOUND — SC-REL-3 giữ (R-REL-11)
COPY docs/standard/nen-mong.json docs/standard/nen-mong.json
# [2026-11-10 11:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B4: sổ bộ máy + bảng việc cho thẻ Bộ máy ở HT10 (engines.routes.ts đọc lúc chạy) — SC-REL-3 giữ (R-REL-11)
COPY docs/standard/bo-may.json docs/standard/bo-may.json
COPY docs/phases/bang-viec.json docs/phases/bang-viec.json
# [2026-11-11 12:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B5a: bảng công cụ nhà phát triển cho thẻ Nhà phát triển ở HT10 (dev-tools-board.routes.ts đọc lúc chạy) — SC-REL-3 giữ
COPY docs/standard/cong-cu-dev.json docs/standard/cong-cu-dev.json
# [2026-11-11 02:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B3b: sổ cổng kiểm (trụ cột theo họ mã, test, CI, trigger) cho thẻ Cổng & bộ kiểm (gates.routes.ts đọc lúc chạy) — SC-REL-3 giữ
COPY docs/standard/cong-kiem.json docs/standard/cong-kiem.json
# [2026-11-11 04:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-034 — S034-11: kết quả lane selfcheck lúc dựng ảnh (giai đoạn conformance) — gates.routes.ts đọc
COPY --from=conformance /tmp/scoreboard.json build/scoreboard.json
# Registry khoá cấu hình cho ctx.settings.get (packages/platform/src/core/settings.ts).
COPY docs/contracts/bizcity-settings.registry.json docs/contracts/bizcity-settings.registry.json
# [2026-11-07 10:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-45: thư viện dùng chung (packages/platform/src/core/libraries đọc libraries/*/library.json lúc chạy; thiếu thư mục thì API trả danh sách rỗng)
COPY libraries libraries
# [2026-11-14 05:53 PM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-4: gói mẫu theo ngành (presets/<id>/) cho máy chủ chạy (core.setup.*, PRESETS_DIR = /app/presets)
COPY presets presets
COPY docker/api-entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh
WORKDIR /app/apps/api
EXPOSE 4100
ENTRYPOINT ["/entrypoint.sh"]
