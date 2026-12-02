# [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
# [2026-11-01 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — chép package.json của @bizcity/platform để npm ci khớp lockfile workspace
# [2026-11-02 01:05 AM Johnny Chu - Chu Hoàng Anh] PHASE-011 — workspace @bizcity/module-sdk: chép package.json để npm ci khớp lockfile; image api chép registry cấu hình (ctx.settings.get)
# [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — thêm package.json của @bizcity/kernel
# [2026-11-02 08:12 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — 2.8: gói @bizcity/mua-hang-domain: cài, build trước web
# Giao diện: dựng bằng Vite → phục vụ bằng nginx, chuyển /api sang container api.
FROM node:22-alpine AS build
WORKDIR /app
# [2026-12-01 09:41 PM Johnny Chu - Chu Hoàng Anh] DOI-NGUON-0.7.7 — gói lõi (kể cả @bizcity/module-sdk/web, @ketoan/contracts) cài từ tgz Release bằng npm ci; bỏ COPY / build ba gói nền riêng
COPY package.json package-lock.json ./
COPY packages/accounting-contracts/package.json packages/accounting-contracts/
COPY packages/ketoan-legacy/package.json packages/ketoan-legacy/
COPY packages/kernel/package.json packages/kernel/
COPY modules/mua-hang/domain/package.json modules/mua-hang/domain/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W3: phần web của module SDK (modules/<key>/web) + @bizcity/ui-kit + @bizcity/module-sdk/web (mã nguồn, không cần dựng SDK)
COPY packages/ui-kit packages/ui-kit
COPY packages/cli/package.json packages/cli/
COPY modules modules
RUN npm ci --no-audit --no-fund
COPY tsconfig.base.json ./
COPY modules/mua-hang/domain modules/mua-hang/domain
COPY apps/web apps/web
COPY docs docs
# [2026-12-02 02:49 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — gói @ketoan/contracts (packages/accounting-contracts) nay ở repo này (đợt A bước 1): chép + dựng trước kernel
COPY packages/accounting-contracts packages/accounting-contracts
RUN npm run build -w @ketoan/contracts && npm run build -w @bizcity/mua-hang-domain && npm run build -w @ketoan/web

FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
# [2026-11-22 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B2 (S038-6): xoay logs/web-loi.log; thư mục có sẵn để nginx khởi động được cả khi chưa mount logs/
COPY --chmod=755 docker/web-xoay-log.sh /docker-entrypoint.d/40-xoay-log.sh
# B6 (D038-7): logs/web/<ngày>.log — thư mục cũng được script tạo lại khi logs/ được mount (che thư mục của ảnh)
RUN mkdir -p /var/log/ketoan/web
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
