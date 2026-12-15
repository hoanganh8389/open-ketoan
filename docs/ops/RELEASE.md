# Phát hành — từng bước
<!-- [2026-10-29 10:52 PM Johnny Chu - Chu Hoàng Anh] PHASE-001 — luật phát hành, thay đổi Kernel, bảo mật, tự chẩn đoán. -->

> **Luật:** [../rules/RULE-RELEASE.md](../rules/RULE-RELEASE.md) (R-REL) · **Đánh số:** [../standard/VERSIONING.md](../standard/VERSIONING.md) · **Kernel:** [../rules/RULE-KERNEL.md](../rules/RULE-KERNEL.md) · **Tự chẩn đoán:** [../rules/RULE-SELF-DIAGNOSTICS.md](../rules/RULE-SELF-DIAGNOSTICS.md)

## 1. Chọn số

| Trong `## [Chưa phát hành]` của CHANGELOG có | Số mới |
|---|---|
| chỉ sửa lỗi, tài liệu, K0 | patch |
| thêm tính năng, K1, K2 (thay đổi định khoản cho chứng từ mới), hợp đồng thêm tương thích | minor |
| K3 không phải "thêm chặt", hợp đồng / route / công cụ MCP bị bỏ, bước nâng cấp bắt người dùng làm tay | **major** |

## 2. Cổng phát hành (R-REL-4) — dán kết quả vào hồ sơ

```bash
# 0. Nhánh phát hành từ main
git switch -c release/vX.Y.Z

# 1. Bộ kiểm và test
node tests/conformance/selfcheck.mjs --self-test
node tests/conformance/selfcheck.mjs --strict
npm ci && npm run typecheck && npm test

# 2. Diagnostics trên BẢN SAO ẨN DANH của dữ liệu thật (không chạy trên bản thật đang dùng)
BIZCITY_PSQL="docker exec -i <db-ban-sao> psql -U <user> -d <db>" node tests/conformance/selfcheck.mjs --lane diagnostics
#    → 0 mục error

# 3. Thử nâng cấp: dựng bản stable trước (và LTS) trên bản sao → cap-nhat.sh lên bản rc → diagnostics lại → 0 error
#    Trên máy dev: scripts/kiem-nang-cap.sh vA.B.C (stable trước) — job setup thật hai phía, gồm migration module (§2b bước 3)

# 4. Lỗ hổng phụ thuộc
npm audit --omit=dev --audit-level=high

# 5. Hiệu năng (khi có bizcity bench, R-KER-9): không xấu hơn mốc > 20%

# 6. Khoá migration mới
node tests/conformance/selfcheck.mjs --update-lock
```

| # | Mục | Đạt |
|---|---|---|
| 1 | `--self-test`, `--strict`, typecheck, test PostgreSQL | ☐ |
| 1b | Bộ test đầy đủ đã chạy **xong** trên đúng commit rc (§2b bước 2): số tệp khớp, mọi tệp đỏ đã chạy riêng và phân loại | ☐ |
| 2 | Diagnostics bản sao: error = 0 (warn nào, vì sao chấp nhận) | ☐ |
| 3 | Nâng cấp từ stable trước → rc: migrate xong, khoẻ, diagnostics 0 error | ☐ |
| 3b | Nâng cấp từ LTS đang hỗ trợ (nếu có) | ☐ |
| 4 | `npm audit` không high / critical | ☐ |
| 5 | Hiệu năng ≤ mốc + 20% | ☐ |
| 6 | Migration mới đã khoá băm | ☐ |
| 7 | CHANGELOG: chuyển `[Chưa phát hành]` thành `[X.Y.Z] - YYYY-MM-DD`, đủ 6 mục; `package.json` cùng số | ☐ |
| 8 | Thay đổi định khoản (K2+) có liệt kê khác biệt tình huống mẫu | ☐ |
| 9 | Nâng cấp cần làm tay: viết từng bước, đã thử | ☐ |

## 2b. Bản rc — trước mọi bản stable

<!-- [2026-12-10 11:41 PM Johnny Chu - Chu Hoàng Anh] REL-RC — chủ dự án 2026-12-10 "làm 3 tự merge": 0.5.0 gắn thẻ khi bộ test đầy đủ còn chạy;
chạy xong mới thấy một lỗi thật (sdk-modules.contract C-4, sửa ở #1337) và bốn tệp đỏ do rò môi trường test (sửa ở #1327). Bước rc dưới đây chặn việc đó. -->

Bản stable chỉ được gắn khi một bản rc đã qua cả bốn bước. Áp cho minor, major **và** patch thường; chỉ patch bảo mật (§5) được bỏ bước 4.

1. **Gắn rc.** Trên nhánh phát hành: `package.json` (gốc, `apps/api`, `apps/web`) và `package-lock.json` mang số `X.Y.Z-rc.N`, CHANGELOG đã có mục `[X.Y.Z]`. Gắn thẻ `git tag -a vX.Y.Z-rc.N`, tạo GitHub Release dạng **Pre-release** (mẫu: `v0.3.0-rc.1`).
2. **Bộ test đầy đủ chạy XONG trên đúng commit rc** — không gắn stable khi còn đang chạy. Khoảng 3 giờ trên máy dev (504 tệp ở 0.5.0).

   ```bash
   # CSDL test MỚI (tên phải chứa "test"); không đặt DATA_DIR — vitest tự cấp thư mục nhật ký riêng cho lần chạy (#1327)
   export DATABASE_URL=postgres://<user>:<mật-khẩu>@<máy>:<cổng>/ketoan_rc_test
   (cd apps/api && npx vitest run) > rc-test.log 2>&1
   # tệp không có kết quả (worker chết — "Worker exited unexpectedly"): liệt kê rồi chạy riêng
   sed 's/\x1b\[[0-9;]*m//g' rc-test.log | grep -aoE '^ *(✓|×|❯|↓) test/[^ ]+\.test\.ts' | awk '{print $2}' | sort -u > co-ket-qua.txt
   git ls-files apps/api | grep '\.test\.ts$' | sed 's|^apps/api/||' | sort | comm -23 - co-ket-qua.txt
   ```

   Đọc kết quả: `đạt + đỏ + bỏ qua` phải bằng tổng số tệp; thiếu bao nhiêu thì đó là số tệp mất kết quả (dòng cuối lệnh trên). Mọi tệp đỏ và mọi tệp mất kết quả **chạy riêng** trên một CSDL test khác (`npx vitest run test/<tệp>`):
   - chạy riêng vẫn đỏ ⇒ **lỗi thật**: sửa, rồi lên `rc.N+1` từ bước 1;
   - chạy riêng đạt ⇒ test phụ thuộc lần chạy / tệp khác (rò môi trường, worker chết lúc máy nặng): ghi vào `evidence.txt` kèm nguyên nhân; nguyên nhân chưa rõ thì mở việc, không gọi là "chập chờn" cho qua.
3. **Thử nâng cấp từ stable trước** trên máy dev: `DB_URL_BASE=… PSQL="… -d ketoan_nang_cap" bash scripts/kiem-nang-cap.sh vA.B.C`. Script chạy job setup thật của hai phía (migration app + lõi + **module**, seed, preset chứng từ mẫu), chạy setup lần 2 phải không áp thêm gì, rồi lane diagnostics; kết thúc bằng `== Kiểm nâng cấp: ĐẠT`. Kèm thử trên bản sao ẩn danh (mục 3 ở §2).
4. **Bản cài thử ≥ 3 ngày làm việc** chạy rc (minor / major, như §3 mục 4). Lỗi gặp ở đây ⇒ sửa, `rc.N+1`.

**Gắn stable:** commit stable chỉ khác rc cuối ở số bản — `git diff vX.Y.Z-rc.N vX.Y.Z` chỉ được có `package.json` (ba tệp), `package-lock.json` và ngày trong CHANGELOG. Có thay đổi mã, migration hay gói ⇒ đó là `rc.N+1`, chạy lại bước 2–3. Ghi kết quả bước 2–3 vào `evidence.txt` của release stable.

## 3. Đóng gói và hồ sơ (R-REL-1, 8, 10)

<!-- [2026-12-08 08:44 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-18 (NT-UAR-5): §3 đóng gói bằng scripts/phat-hanh (bộ cài không mã nguồn, ảnh, manifest, SBOM, SHA256SUMS); §6 lùi bộ cài -->

1. `git tag -s vX.Y.Z -m "Bizcity Core vX.Y.Z"` rồi đẩy tag.
2. Dựng bộ phát hành từ cây sạch đúng tag (thiết kế: [B6-GOI-PHAT-HANH](../phases/PHASE-045-UAR-05B-TACH-RUNTIME/B6-GOI-PHAT-HANH.md)):

   ```bash
   node scripts/phat-hanh/dong-goi.mjs X.Y.Z --build     # dist-release/X.Y.Z/ — dựng ảnh api, web (nhãn OCI version / revision)
   node scripts/phat-hanh/kiem-goi.mjs dist-release/X.Y.Z  # phải ĐẠT
   ```

   Số bản phải trùng `package.json`. Cây bẩn thì công cụ từ chối. Dựng hai lần từ cùng commit cho ra cùng sha256 bộ cài, SBOM và manifest; ảnh Docker thì không bảo đảm trùng byte, nên được khoá bằng image ID ghi trong manifest.
3. Đính kèm vào GitHub Release mọi tệp trong `dist-release/X.Y.Z/`:
   - `open-ketoan-X.Y.Z.tar.gz`: bộ cài không mã nguồn (compose dùng ảnh gắn bản, `cai-dat.sh`, `nang-cap.sh`, `scripts/sao-luu.sh`, README);
   - `open-ketoan-{api,web}-X.Y.Z.image.tar.gz`: ảnh Docker (`docker save`);
   - `release-manifest.json`: commit, bản Core, image ID, migration, băm;
   - `sbom.cdx.json`: CycloneDX, đủ mọi gói chạy thật của `package-lock.json`;
   - `SHA256SUMS`.

   Kèm thêm `SCOREBOARD.md`, `evidence.txt` (bộ kiểm), kết quả diagnostics bản sao và nhật ký thử nâng cấp bằng `nang-cap.sh` từ bộ của bản trước.
4. rc chạy ở ít nhất một bản cài thử ≥ 3 ngày làm việc trước khi gắn stable (minor / major). Patch bảo mật được bỏ qua bước này. Đủ các bước rc: §2b.

## 4. Ghi chú phát hành (mẫu)

```markdown
## [X.Y.Z] - 2026-11-20

### Thêm
- …
### Đổi
- …
### Sửa
- …
### Thay đổi định khoản (K2+) — áp cho chứng từ ghi sau khi cập nhật; bút toán cũ không đổi
- `customer_payment` chuyển khoản: Nợ tài khoản của hình thức thanh toán thay vì `cash`. Tình huống TM-04 đổi Nợ 1111 → 11211.
### Nâng cấp cần làm
- Không có. / Chạy `…` sau khi cập nhật.
### Bảo mật
- Không có. / GHSA-xxxx: …
```

## 5. Bản vá bảo mật (R-REL-6)

```text
nhận báo cáo (SECURITY.md) → đánh giá mức (CVSS) → nhánh riêng, không PR công khai
 → vá cho stable + LTS → cổng phát hành rút gọn (1, 2, 4, 6) → phát hành cùng lúc
 → GitHub Security Advisory + mục "Bảo mật" trong CHANGELOG → báo đơn vị đang dùng
```

## 6. Quay lui một bản cài

1. Dừng `api` (giữ `db`).
2. <!-- [2026-12-13 08:34 AM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — khôi phục / lùi bằng --khoi-phuc (diễn tập lùi 0.6.0 → 0.5.0) --> Khôi phục bản sao lưu mà `cap-nhat.sh` đã tạo ngay trước cập nhật: `./scripts/sao-luu.sh --khoi-phuc backups/ketoan-<thời điểm>.sql.gz` (chạy **trước** khi đổi mã về bản cũ). Không nạp đè bằng `gunzip | psql`. Lệnh `bizcity restore` có kiểm checksum là việc của Phase 4.
3. Đặt lại image theo **digest** của bản trước, khởi động.
4. Chạy diagnostics. Ghi sự cố vào `docs/audits/`.

Bản cài từ bộ phát hành: nếu `nang-cap.sh` không lên được, nó in sẵn các lệnh lùi. Lùi gồm chép lại `docker-compose.yml.<bản cũ>` và `release-manifest.json.<bản cũ>`, khôi phục tệp sao lưu vừa tạo, rồi `docker compose up -d`. Ảnh của bản cũ vẫn còn trong Docker.

Không bao giờ sửa tay migration hay bảng `ledger_*` để "lùi" (R-REL-5, R-LEDGER-1).
