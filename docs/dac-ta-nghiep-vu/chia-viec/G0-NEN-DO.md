# G0 · Nền đo — biên nhận lane 1

<!-- [2026-12-24 10:20 AM Johnny Chu - Chu Hoàng Anh] G0 — biên nhận nền đo theo ERP10K lane 1 P0.1: CI, ghim lõi, chữ ký, diễn tập migration, nền test -->

Tài liệu ghi **bằng chứng**, không phải kế hoạch. Mỗi dòng có lệnh chạy lại được. Trạng thái dùng: `ĐẠT` · `KHÔNG ĐẠT` · `BLOCKED` · `LOCAL_ONLY` (chỉ chạy trên máy, chưa có CI) · `CHƯA CHẠY`. Không dòng nào được đổi `BLOCKED` / `CHƯA CHẠY` thành `ĐẠT`.

## Kết luận 24/12/2026

**G0 = BLOCKED** (CI không chạy được). Phần đo được trên máy đều `ĐẠT`, ghi `LOCAL_ONLY`. Không mở cổng G0 cho tới khi CI chạy xanh trên cùng SHA.

| Mục | Kết quả | Bằng chứng |
|---|---|---|
| CI / Conformance trên main | **BLOCKED** — job không khởi chạy | §1 |
| 7 gói `@bizcity/*` cùng một bản, khớp bản kê đã ký | ĐẠT · LOCAL_ONLY | §2 |
| Chữ ký bản phát hành 0.9.11 | ĐẠT (VERIFIED, hoanganh8389) · LOCAL_ONLY | §2 |
| Diễn tập migration lõi 0.9.11 trên app main | ĐẠT (273 tệp) · LOCAL_ONLY | §3 |
| Diễn tập migration lõi 0.9.12 (gói đã ký) trên app main <!-- [2026-12-24 09:10 PM Johnny Chu - Chu Hoàng Anh] G0-0912 — biên nhận cho 0.9.12 (kiểm toán ERP10K #6) --> | ĐẠT (277 tệp) · LOCAL_ONLY | §3 |
| Sao lưu / khôi phục, rollback | ĐẠT · LOCAL_ONLY (CSDL diễn tập nhỏ) <!-- [2026-12-24 02:23 PM Johnny Chu - Chu Hoàng Anh] G0 — diễn tập sao lưu, khôi phục, lùi lõi --> | §5 |
| Nền test toàn bộ trên lõi 0.9.11 | LOCAL_ONLY — có tệp đỏ sẵn | §4 |

## 1. CI

- main `99e1c49a` (24/12): run `51498523255` (ci), `51498523244` (conformance), `51498523287` (Bảng việc). main `10f73fe5`: run `51498688297`, `51498688242`, `51498688176` — cùng kết luận `failure`.
- Mọi job "failure" có **0 bước** và **không có runner**; các job sau ghi `skipped`. Chú thích GitHub của job: *"The job was not started because your account is locked due to a billing issue."*
- Kết luận: lỗi **hạ tầng / tài khoản**, không phải lỗi kiểm chuẩn, kiểu hay migration. Không suy ra mã đạt hay hỏng từ các run này.
- Lệnh đọc lại: `gh run list --commit <sha>` rồi `gh api repos/hoanganh8389/open-ketoan/actions/runs/<id>/jobs --jq '.jobs[]|.name+" "+.conclusion+" steps="+(.steps|length|tostring)'`.
- Gỡ: chủ xử lý thanh toán GitHub; sau đó chạy lại CI trên cùng SHA và ghi run_id vào đây.

## 2. Ghim lõi và chữ ký

App main `10f73fe5` ghim 7 gói `@bizcity/*` vào tài sản phát hành **v0.9.11** (tag trỏ commit `0ac30307`, #2489).

```text
node scripts/kiem-ghim-loi.mjs --ban-ke <thư mục tải bản v0.9.11>
→ ĐẠT — lõi v0.9.11, 7 gói
```

Công cụ (`scripts/kiem-ghim-loi.mjs`, thêm ở lượt này) kiểm: mọi ghim trỏ tarball phát hành và cùng một bản; `package-lock.json` cùng bản, cùng địa chỉ; gói đã cài trong `node_modules` cùng bản; `integrity` của lock = bản kê phát hành; băm lại từng tệp `.tgz` (sha256, sha512, số byte) khớp bản kê. Kiểm âm: sửa một byte của `bizcity-server-0.9.11.tgz` ⇒ `KHÔNG ĐẠT — 1 mục`, nêu đúng tệp.

Chữ ký bản kê: `node tools/kiem-ban-phat-hanh.mjs <thư mục>` (open-silk) ⇒ *manifest, SHA256SUMS, SBOM, package.json trong tgz, biên nhận migration app — ĐẠT · chữ ký VERIFIED (hoanganh8389)*.

## 3. Diễn tập migration

```text
TEST_DATABASE_URL=<Postgres test, có quyền CREATE DATABASE> \
node tools/migration-app-tren-ung-vien.mjs --app <repo open-ketoan> --ref origin/main --tgz <thư mục 8 gói 0.9.11> --work <thư mục tạm>
```

Biên nhận `opensilk_migration_app_receipt@1` (24/12 03:20 UTC): app `10f73fe54131`, `result: ĐẠT`, `applied: 273`, kèm sha256 của 8 gói: catalog `869d6b2e`, cli `f435032a`, contracts `c3c89a6b`, module-sdk `87a81213`, platform `eaa7a37a`, server `a19e2567`, testing `97de7a4c`, web-shell `da39374d` — trùng bản kê đã ký.

<!-- [2026-12-24 09:10 PM Johnny Chu - Chu Hoàng Anh] G0-0912 — biên nhận lõi 0.9.12 -->
**Lõi 0.9.12.** Cùng lệnh, `--tgz` là 8 gói của tài sản phát hành v0.9.12 (tải về, kiểm `sha256sum -c SHA256SUMS` của bản kê đã ký: 8/8 OK), công cụ đứng ở tag `v0.9.12` (`beb33911`). Biên nhận `opensilk_migration_app_receipt@1` (24/12 14:09 UTC): app main `9ea0b3b0b1af`, `result: ĐẠT`, `applied: 277`, `coreCommit: beb33911` (lần này đúng commit của gói, vì công cụ đứng ở tag), sha256 của 8 gói: catalog `3a20cb1c`, cli `bd9ba5d3`, contracts `9d583242`, module-sdk `ed72ec2b`, platform `4fd78a35`, server `e775a0b3`, testing `9498664f`, web-shell `8c63a25f`. Sao lưu / khôi phục / lùi về 0.9.11 trên nhánh 0.9.12 ở §5. Còn thiếu cho cổng G0: CI chạy xanh trên cùng SHA (§1).

Lưu ý: trường `coreCommit` của biên nhận ghi commit **nơi công cụ đang đứng** (`31f5d835`), không phải commit của gói (`0ac30307` theo bản kê). Ràng buộc thật là sha256 của gói. Lỗi nhỏ này thuộc open-silk, lane 1 sửa ở PR riêng.

## 4. Nền test toàn bộ (container, ba phần, Postgres riêng mỗi phần, `DB_SET_ROLE=ketoan_app` như CI)

| Lượt | App | Lõi | Tệp hỏng |
|---|---|---|---|
| c911 (22/12) | main `426c3e8c` | 0.9.9 | 89 |
| c911b (23/12) | main `426c3e8c` + nâng lõi | 0.9.11 | 90 (hai tệp thêm hỏng sẵn trên cả hai bản khi chạy riêng, nghi phụ thuộc ngày) |
| bl03 (23/12) | nhánh BL-03 trên main `5a171041` | 0.9.11 | 89 |
| 0914 (25/12) <!-- [2026-12-25 10:27 PM Johnny Chu - Chu Hoàng Anh] L1-10 — bizcity-test 4 worker trên máy, không phải container ba phần --> | nhánh L1-13 `9bb6bfaea` (= main + phí ngân hàng) | 0.9.14 | 28 tệp / 44 ca (run `20261225T125111203Z-ae38169fb03ebd7f`); main lõi 0.9.13 trước đó 32 tệp / 47 ca |
| 0915 (26/12) <!-- [2026-12-26 11:45 PM Johnny Chu - Chu Hoàng Anh] L1-C10 — đo cho L1-C10 (chữ mới: không đỏ thêm so với main trước khi nâng); bizcity-test 4 worker trên máy --> | main `154791b88` (#2764, commit nâng lõi; trước mọi thay đổi khác) | 0.9.15 | 25 tệp / 40 ca (run `20261226T141232213Z-5496f8dc193b002e`; báo 27 / 50, hai tệp là lỗi đo, xem dưới). Không tệp đỏ mới so với 0914; hết đỏ: `stab-inherit-si02`, `bl-30-cong-ghi-so`, `sdk-modules.contract` |

Hai tệp đỏ của lượt 0915 là lỗi đo, không phải lỗi mã <!-- [2026-12-26 11:45 PM Johnny Chu - Chu Hoàng Anh] L1-C10 -->: `sdk-modules.contract` (C-3, 9 ca) đọc `packages/accounting-contracts/dist` dựng từ main mới hơn (ROLES chỉ còn owner / staff sau HT12-CHUAN) — dựng lại tại `154791b88` thì đạt 70/70; `cong-quyen` so vết với `origin/main` hiện tại — chạy `--base` commit cha thì đạt. Đo lượt cũ trên commit cũ: dựng lại `npm run build -w @ketoan/contracts` trước khi chạy.

Ba tệp **mới đỏ trên main** giữa `426c3e8c` và `5a171041` (đo trên image của chính `5a171041`, không do BL-03):

| Tệp | Lỗi | Commit đưa vào (tác giả) |
|---|---|---|
| `apps/api/test/pos-chot-ngay.test.ts` | `permission denied for schema mod_pos` khi test đọc thẳng bảng module dưới vai `ketoan_app` | `64eb4aad4` POS ghi sổ sau chốt ngày (Nguyễn Văn Thủy) |
| `apps/api/test/sdk-modules.contract.test.ts` | `pos.chot-ngay.detail` gọi không tham số trả 400 (C-4: GET không tham số phải 200) | `64eb4aad4` (như trên) |
| `apps/api/test/kich-ban.test.ts` | đọc tệp menu của màn dev (apps/web/src/phan-he/dev/menu.ts) đã bị xoá | `e786e55cd` Phân quyền một nơi (Nguyễn Văn Thủy) |

Danh sách đầy đủ ~89 tệp đỏ sẵn là nợ có từ trước; không quy về một PR. Khi CI chạy lại được, CI là nguồn chuẩn thay bảng này.

### 4.1 Phân loại 28 tệp đỏ trên lõi 0.9.14 <!-- [2026-12-25 10:27 PM Johnny Chu - Chu Hoàng Anh] L1-10 — phân loại theo lỗi đầu tiên của từng ca, chạy lại trên main `20c9bcafd` -->

**Lane 1 sửa (L1-10-DO):** `stab-inherit-si02` (action có ghế bị cổng ghế WS-NO-SEAT chặn; `core:signed-in` không phải quyền để cấp, phía bị từ chối là khoá API; `tools/stab-inherit.mjs --fake-regression` đổi điểm vá theo câu kiểm quyền mới của lõi) · `sdk-modules.contract` C-4 (mẫu truy vấn `pos.chot-ngay.detail`) · `bl-30-cong-ghi-so` (L1-C23, #2755).

**Bàn giao HT12-CHUAN (Nguyễn Văn Thủy, đang giữ tệp):**

| Tệp test | Lỗi | Tệp cần sửa |
|---|---|---|
| `module-manifests` | `ke-toan.combined-report.prepare/submit/approve/return` đã đăng ký nhưng chưa khai trong manifest | `apps/api/src/phan-he/ke-toan/bizcity.module.json` |
| `authz-manifest` | `bizcity.authz.json` lệch sổ đăng ký (nhãn chốt ngày BH31 …) | chạy lại `UPDATE_AUTHZ=1`, commit `bizcity.authz.json` |
| `mcp-write` | `core.queue.unassigned` (quyền `users:write`) mở cho trợ lý (`mcp: true, ai: 'read'`), trái CONF-MCP-5 | `apps/api/src/modules/system/queue.routes.ts`: `mcp: false` |

**Nghiệp vụ, các lane sở hữu phân hệ xem:** giá vốn tách khỏi phiếu bán sang phiếu giá vốn (`auto-push`, `ledger-flow`, `ledger-vouchers`, `inventory`, `nt-bh-004`, `nt-bh-019`, `posting-modes`, `payment-documents`, `ledger-links`) · tiền tố số phiếu đổi BC→NTTK, BN→UNC (`closing`) · sửa / huỷ phiếu nay trả 409 (`voucher`, `signatures`, `edit-permission`, `period-locks`) · `vai-tro-don-vi-api` (5 ca: confirmPassword cho quyền rủi ro cao, F1, so song song) · `phase-031-purchase-contracts` (tham số `purchase.trade_support@1`) · `nt-bh-079`, `phong-ban-theo-shop` (thêm một dòng `null`) · `bieu-do-ban-hang` · `db-rules`, `dinh-danh-canh-cua` (bảng mới thiếu giải thích / định danh) · `kich-ban` (§4 trên).

## 5. Sao lưu, khôi phục, lùi lõi <!-- [2026-12-24 02:23 PM Johnny Chu - Chu Hoàng Anh] G0 — diễn tập 24/12 -->

Diễn tập trên máy dev, bộ `docker compose` riêng (chỉ service `db`, project `g0bk`), dùng đúng kịch bản vận hành. Mã: nhánh nâng lõi 0.9.12 (`2cffc5350`, main `497e8234f` + ghim 0.9.12). Dữ liệu: seed rồi dữ liệu do test BL-03, L1-13, BL-30 ghi qua cửa nạp — **nhỏ** (3 đơn vị, 58 bút toán, 146 dòng sổ, 10 lần thu), không phải số đo dung lượng thật.

| Bước | Lệnh | Kết quả |
|---|---|---|
| Mốc trước | đếm + md5 theo id: `ledger_entries`, `money_collections`, `schema_migrations` (280), số bảng (187) | ghi lại |
| Sao lưu | `./scripts/sao-luu.sh` | ĐẠT — 320 KB, 156 bảng, có sổ cái (tự kiểm) |
| Khôi phục thử | `./scripts/khoi-phuc-thu.sh <tệp>` | ĐẠT — sổ cân (Nợ = Có = 38.800.000), CSDL tạm đã xoá |
| Khôi phục thật | `./scripts/sao-luu.sh --khoi-phuc <tệp>` | ĐẠT — CSDL cũ giữ ở `ketoan_truoc_khoi_phuc_<giờ>`; đếm + md5 khớp mốc trước |
| Chạy lại migration | `npm run db:migrate` (lõi 0.9.12) | "đã mới nhất"; 0031/0033/0034 hoãn như thiết kế |
| Lùi lõi về 0.9.11 | `npm run db:migrate` từ image main (lõi 0.9.11) trên cùng CSDL | "đã mới nhất"; đếm + md5 khớp mốc trước |

Lùi lõi 0.9.12 → 0.9.11 không cần khôi phục: 0.9.12 không có migration lõi mới, chỉ đổi ghim. Lùi qua một bản CÓ migration mới thì phải khôi phục bản sao lưu trước khi nâng (`docs/ops/SAO-LUU-KHOI-PHUC.md` §6).

Chưa làm: tệp đính kèm (`apps/api/data` — thư mục dữ liệu lúc chạy, chưa có trong repo) không được diễn tập <!-- [2026-12-24 03:05 PM Võ Hoàng] G0 — sửa dẫn chiếu cho SC-DOC-4 (ghi rõ thư mục chạy máy, chưa có trong repo), không đổi nghĩa; Võ Hoàng cho sửa tài liệu của Johnny Chu - Chu Hoàng Anh (hoanganh8389, bc7fdbb86) (đóng góp) --> vì không chạy service `api`; đo thời gian với CSDL cỡ thật.

## 6. Chưa làm

- <!-- [2026-12-24 03:32 PM Johnny Chu - Chu Hoàng Anh] G0 --> Lõi 0.9.12 đã vào main (#2621): `kiem-ghim-loi --ban-ke <v0.9.12>` ĐẠT; bộ đầy đủ main 0.9.11 = 90 tệp đỏ, nhánh 0.9.12 = 92 (2 tệp phụ thuộc thứ tự, chạy riêng đạt trên cả hai). §2 của tài liệu này vẫn ghi số đo 0.9.11 — đo lại khi CI chạy được.
