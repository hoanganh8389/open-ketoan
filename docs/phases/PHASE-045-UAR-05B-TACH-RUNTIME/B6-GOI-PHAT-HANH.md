# PHASE-045 · S045-18 — Gói phát hành Open-Kế Toán độc lập (NT-UAR-5)
<!-- [2026-12-08 08:32 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-18: thiết kế gói phát hành độc lập theo khuôn open-silk UAR-AT-33; chủ dự án giao 2026-12-08 ("ok làm S045-18") -->

**Cổng nghiệm thu NT-UAR-5:** cài được mà không cần repo. Gói gồm tarball, `SHA256SUMS`, manifest, SBOM và ảnh Docker gắn bản. Phải cài mới và nâng cấp được từ gói trên máy sạch.

**Hiện trạng:** bản cài nào cũng clone repo rồi chạy `docker compose up -d --build` (`scripts/cai-nhanh.sh`). Nâng cấp bằng `git pull` rồi build lại (`scripts/cap-nhat.sh`). Release `v0.3.0` chỉ đính kèm `evidence.txt`, `SCOREBOARD.md`, `SHA256SUMS`.

## 1. Bộ phát hành (tệp đính kèm GitHub Release)

| Tệp | Nội dung |
|---|---|
| `open-ketoan-<bản>.tar.gz` | **Bộ cài**, không có mã nguồn. Gồm: `docker-compose.yml` (sinh từ compose của repo: `build:` thay bằng `image: open-ketoan-api:<bản>` / `open-ketoan-web:<bản>`), `.env.example`, `cai-dat.sh`, `nang-cap.sh`, `sao-luu.sh`, `README.md`, `release-manifest.json`, thư mục rỗng `db/seeds/` (chỗ gắn của job `db-migrate`). Đóng tar có thứ tự cố định, giờ cố định, gzip không ghi tên / giờ ⇒ cùng nguồn thì cùng sha256 |
| `open-ketoan-api-<bản>.image.tar.gz`, `open-ketoan-web-<bản>.image.tar.gz` | `docker save` hai ảnh, có nhãn OCI `version` / `revision` |
| `release-manifest.json` | `ketoan_release_manifest@1`: phiên bản, commit nguồn, bản lõi đang ghim (URL `@bizcity/platform` của `package.json` gốc), từng tệp (sha256, cỡ), từng ảnh (tên, nhãn, image ID), sổ migration (`db/migrations/*.sql`: tên + sha256), danh sách tệp trong bộ cài |
| `sbom.cdx.json` | CycloneDX 1.5: mọi gói chạy thật (không gói dev), đọc từ `package-lock.json` (tên, phiên bản, purl, giấy phép, `integrity`), và đồ thị phụ thuộc. Không cần `node_modules` |
| `SHA256SUMS` | `<sha256> *<tệp>` cho mọi tệp trên, kể cả manifest và SBOM |

Không ghi giờ vào manifest hay SBOM, để dựng lại được. Ảnh Docker thì nhận diện bằng image ID trong manifest; còn tệp `docker save` không bảo đảm cùng byte giữa hai lần build.

## 2. Cài và nâng cấp từ gói (máy sạch, chỉ cần Docker)

- **`cai-dat.sh`** làm lần lượt:
  1. Kiểm `SHA256SUMS`.
  2. `docker load` hai ảnh.
  3. Sinh `.env` có mật khẩu ngẫu nhiên, như `cai-nhanh.sh`.
  4. `docker compose up -d`.
  5. Chờ `/health`.

  CSDL đã có dữ liệu thì dừng, bảo dùng `nang-cap.sh`.
- **`nang-cap.sh <thư mục gói mới>`** làm lần lượt:
  1. Kiểm gói mới.
  2. In bản cũ → bản mới và migration mới (so sổ migration của hai manifest).
  3. **Sao lưu bắt buộc trước khi đổi gì** (`sao-luu.sh`). Sao lưu hỏng thì dừng.
  4. `docker load`.
  5. Thay `docker-compose.yml` và các script; `.env` giữ nguyên.
  6. `docker compose up -d`: job `db-migrate` chạy migration, rồi API lên.
  7. Chờ `/health`. Không lên thì in cách lùi: ảnh cũ vẫn còn, compose cũ giữ ở `docker-compose.yml.<bản cũ>`, bản sao lưu vừa tạo.
- `DRY_RUN=1` cho cả hai script: chỉ kiểm, không đổi gì.
- Hạ phiên bản (bản mới < bản đang chạy) bị từ chối.

## 3. Công cụ trong repo

| Tệp | Việc |
|---|---|
| `scripts/phat-hanh/dong-goi.mjs <bản> [thư mục ra]` | Đọc ảnh đã build (`docker compose build` trước), dựng bộ cài, `docker save`, sinh manifest, SBOM, `SHA256SUMS`. Phiên bản phải khớp `package.json` gốc. `--khong-anh` bỏ bước ảnh (cho test) |
| `scripts/phat-hanh/kiem-goi.mjs <thư mục> [--json]` | Thoát 0 khi đạt. Kiểm: tệp đủ và khớp `SHA256SUMS`; manifest khớp tệp; bộ cài đủ tệp; ảnh trong tệp `docker save` khớp image ID của manifest; SBOM có mọi gói chạy thật của `package-lock.json` |
| `scripts/phat-hanh/lib.mjs` | Đọc / ghi tar + gzip tối thiểu, băm, SBOM, manifest. Chỉ dùng thư viện có sẵn của Node, không thêm phụ thuộc |
| `scripts/phat-hanh/kit/*` | Bản gốc của `cai-dat.sh`, `nang-cap.sh`, `README.md` trong bộ cài |
| `scripts/phat-hanh/phat-hanh.test.mjs` | Test (`node --test`): dựng hai lần ra cùng sha256; sửa / thiếu / thêm tệp, manifest sai, SBOM thiếu gói ⇒ KHÔNG ĐẠT, nêu đúng chỗ; compose sinh ra không còn `build:` |

`docs/ops/RELEASE.md` §3 sẽ trỏ sang các bước này.

## 4. Bằng chứng trước khi đánh dấu xong

1. Bộ test ở §3 đạt.
2. **Diễn tập trên máy này với ảnh thật**, mỗi phép đều có lệnh và kết quả ghi lại:
   - Dựng gói A.
   - Cài vào một thư mục trống, khác repo, với tên dự án compose và cổng riêng: `/health` 200, đăng nhập được.
   - Tạo dữ liệu.
   - Dựng gói B (bản kế tiếp).
   - `nang-cap.sh`: có bản sao lưu, migration chạy, dữ liệu còn, `/health` 200.
   - Sửa một byte trong gói ⇒ `kiem-goi` và `cai-dat.sh` đều từ chối.
3. Không đụng CSDL của bản cài thật (`ketoan`). Diễn tập dùng project compose riêng, xong thì gỡ cả volume.

## 5. Không làm ở đây

- Đẩy ảnh lên registry (ghcr): cần quyết riêng về nơi lưu và quyền.
- Ký số (cosign / GPG).
- Gói cho chế độ nhiều site (`SITE_MODE=multi`): bộ cài chỉ dành cho bản cài một công ty, như `cai-nhanh.sh`.
