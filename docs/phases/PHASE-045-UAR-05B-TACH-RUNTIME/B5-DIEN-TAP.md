# B5 — diễn tập nâng cấp trên bản sao ĐÃ ẨN DANH (S045-14)
<!-- [2026-12-11 07:02 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-14 B5: lượt diễn tập đầu trên dữ liệu nhập tay, theo 00-DAC-TA §B5 mục 1–7 -->

> **Chủ dự án 2026-12-11:** "tự lấy bản csdl nào đó dump". Q045-4: bản sao đã che dữ liệu, máy cô lập, không đưa lên GitHub.
> **Kết luận:** nâng cấp từ bản lịch sử (migration app 0180) lên bản ứng viên (dev + lõi 0.8.0-beta.19) **giữ nguyên mọi số nghiệp vụ**. G5 đạt (mục 6). Diễn tập tìm ra **ba lỗi**: một lỗi bảo mật đã sửa (#1396); một lỗi khôi phục và một rủi ro cấu hình — cả hai đã sửa theo lựa chọn của chủ dự án (mục 4).
> **G5 đạt** <!-- [2026-12-11 08:13 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-14 G5 -->: chủ dự án 2026-12-11 bỏ yêu cầu bản sao CSDL khách ("bỏ qua … bản sao CSDL khách nhé, bypass"); diễn tập trên bản cài thử nhập tay đủ ba phần còn lại — ngắt giữa lúc nâng cấp, chạy lại bản cũ sau khi lùi, sao lưu / khôi phục (mục 6). RPO / RTO đo trên cỡ dữ liệu này (bản sao lưu 2 MB: sao lưu < 2 giây, khôi phục ≈ 10 giây).

## 1. Nguồn và bản sao

| Mục | Giá trị |
|---|---|
| Nguồn | bản cài thử trên máy cục bộ (container `okt-thu-db-1`, CSDL `ketoan`): 3 đơn vị (`shopa`, `shopb`, `shopc`), 111 bút toán, dữ liệu nhập tay tới 22/11/2026, migration app tới `0180` (198 dòng `schema_migrations`) |
| Dump | `pg_dump -Fc`, 2 042 323 byte, 1,9 giây, sha256 `dca0edbc…0874187d`; chỉ để ở thư mục tạm của máy, **không** đưa lên GitHub |
| Máy chủ bản sao | container khác (`ok-dt-pg`, PostgreSQL 16), CSDL `ketoan_ban_sao_b5*` |
| Ẩn danh | `scripts/an-danh-csdl.mjs`: 234 cột theo quy tắc, 841 cột text thay token, 2 915 dòng ở 137 bảng, 1 098 dòng chuỗi băm nối lại, **sót 0**, 6 giây; CSDL ghi chú "Bản sao ĐÃ ẨN DANH" |
| Nạp phần sau (trigger, RLS, khoá ngoại) | không lỗi; 200 trigger; khoá ngoại kiểm lại trên dữ liệu đã đổi đều khớp |

## 2. Các bước và kết quả

| # | Bước (00-DAC-TA §B5) | Kết quả |
|---|---|---|
| 1 | Sao lưu có checksum, khôi phục thử ở môi trường cô lập | Sao lưu bản sao trước nâng cấp: 1,7 giây, sha256 `e2cf3bd8…`. Khôi phục sang CSDL mới: checksum khớp, **9,6 giây**, đo lại **bằng bản trước từng số**, 0 bảng đổi số dòng |
| 3 | Đo trước nâng cấp | `scripts/do-so-lieu-b5.mjs do`: số dư sổ theo đơn vị × chi nhánh × tài khoản, bút toán / dòng sổ, tồn kho số lượng + giá trị theo đơn vị × mặt hàng, công nợ (phát sinh, đã trừ), hoá đơn thuế, chứng từ theo loại, outbox theo loại + `seq`, id lớn nhất của sổ; số dòng mọi bảng, vân lược đồ |
| 4 | Migration bằng job thật, chạy lại | Job `db-migrate` (`apps/api/src/db/setup.ts`) của bản ứng viên: lần 1 **áp 57 migration** app + lõi và migration module mới (14 giây); lần 2 **áp 0** (12 giây). 15 migration lõi "hoãn" là theo thiết kế (R-FLOW), không phải lỗi. Cài mới trên CSDL trống cùng máy chủ: đạt (22 giây) |
| 5 | Khởi động UAR bằng vai không DDL / BYPASSRLS / CREATEROLE | `docker/api-entrypoint.sh` mặc định (B6-2) ⇒ `dist/main-uar.js`, vai `b5_app` (thành viên `ketoan_app`, không superuser), không tự migrate: readiness **READY**, mọi kiểm `pass` (gồm `role`, `schema`, `ketoan.lock`, `ketoan.l1`); đăng nhập; bảng cân đối đơn vị `shopa` cân (cấp 1: dư Nợ 1 045 000 = dư Có 1 045 000; sổ Nợ = Có 1 628 000) |
| 6 | Đối soát trước / sau; dừng đột ngột rồi khởi động lại | `do-so-lieu-b5.mjs so`: **9 / 9 nhóm số nghiệp vụ bằng nhau**. Dừng tiến trình API đột ngột rồi khởi động lại: READY sau 57 giây (máy đang chạy B4a song song), số liệu không đổi |
| 7 | Lùi trước khi có ghi mới | Khôi phục bản sao lưu trước nâng cấp (bước 1) ⇒ CSDL về đúng bản trước, đo bằng bản trước từng số. Chưa chạy lại artifact bản cũ trên CSDL đó |

**Bảng đổi số dòng sau nâng cấp (giải trình, không phải số nghiệp vụ):**
- 12 bảng mới, đều rỗng: `item_serials`, `item_serial_lines`, `user_sessions`, `user_tokens`, `auth_throttle`, `tenant_secrets`, `tenant_secret_keys`, `supplier_items`, `contract_appendices`, `contract_applications`, `ai_cau_hinh`, `ai_mau_hoc`.
- 2 bảng bị bỏ theo migration `0212` / `0213` (chuyển vào sổ chứng từ chung), lúc bỏ đều rỗng: `cash_transfer_confirmations`, `asset_depreciation_overrides`.
- Sổ chứng từ chung được điền từ chứng từ có sẵn: `business_documents` 0 → 125, `document_versions` 11 → 192, `document_links` 0 → 178, `document_sequences` 1 → 3.
- Danh mục bổ sung theo bản mới: `dimensions`, `item_classes`, `posting_reasons`, `warehouse_types`; `module_registry` thêm 4 module đi kèm.
- `users` 3 → 4: lỗi B5-2 bên dưới, đã sửa.

## 3. Lỗi tìm được

| Mã | Lỗi | Hệ quả | Trạng thái |
|---|---|---|---|
| **B5-1** | Nạp bản sao lưu bằng `pg_restore --no-owner` làm schema `mod_<key>` và bảng của module SDK đổi chủ sang người nạp. Migration module tiếp theo chạy bằng `mod_<key>_owner` thì dừng: `Migration module loyalty/0004_khai_chinh_sach.sql lỗi: permission denied for schema public` | Bản cài khôi phục từ bản sao lưu loại đó **không nâng cấp được** lần kế tiếp có migration module mới. Cùng dạng: `scripts/sao-luu.sh` (dump `--no-owner`), `scripts/kiem-khoi-phuc.sh`, `scripts/dien-tap-pitr.sh`; lõi `bizcity instance restore` (UAR-06a, `--no-owner --no-acl`). Khôi phục site của lõi (`db/site-backup`) giữ chủ sở hữu ⇒ không bị | **Đã sửa theo (b)** <!-- [2026-12-11 07:22 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-14: chủ dự án 11/12 chọn B5-1 (b), B5-3 không tự tạo đơn vị; đã sửa -->: job db-migrate tự trả schema / bảng / sequence / hàm / kiểu của mỗi module về `mod_<key>_owner` trước khi migrate (`apps/api/src/cli/nang-cap-an-toan.ts`), đúng với mọi cách khôi phục; in một dòng "đã tự sửa … không cần làm gì thêm". Runbook bản sao vẫn nạp giữ chủ sở hữu. Còn ở lõi: `bizcity migrate apply` / `instance restore` cho app khác dùng CLI lõi — đưa vào open-silk (LOI-DA-GAP) |
| **B5-2** | Job `db-migrate` (`seed()`) **tạo lại** tài khoản vai owner `SEED_ADMIN_EMAIL` trên đơn vị đã có người dùng, khi email quản trị ban đầu đã đổi hoặc đã xoá. Bản cài nhanh dùng mật khẩu `Admin@123` trong `.env` | Mỗi lần nâng cấp mở một tài khoản owner với mật khẩu công khai (lỗi bảo mật) | **Đã sửa** #1396 (`eea9f5d0`): chỉ tạo quản trị khi đơn vị mới hoặc chưa có người dùng; test 3 ca, đột biến đỏ |
| **B5-3** | `.env` thiếu `SEED_TENANT_CODE` (mặc định `demo`) mà bản cài dùng mã khác ⇒ lần nâng cấp tạo thêm đơn vị "Công ty Demo" trống cùng quản trị theo `.env` | Thêm một đơn vị lạ; có tài khoản đăng nhập bằng mật khẩu trong `.env` | **Đã sửa theo chủ dự án**: CSDL đã có đơn vị mà chưa có mã đó ⇒ job không tạo đơn vị, in một dòng nói rõ không cần làm gì, cách thêm đơn vị; cài mới (CSDL trống) giữ như cũ |

## 4. Chủ dự án đã quyết (2026-12-11) <!-- [2026-12-11 07:22 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-14: chủ dự án 11/12 chọn B5-1 (b), B5-3 không tự tạo đơn vị; đã sửa -->

- B5-1: cách (b) — job tự sửa quyền sở hữu, người vận hành không phải nhớ cờ khi sao lưu / khôi phục.
- B5-3: CSDL đã có đơn vị thì job nâng cấp không tự tạo đơn vị mới.
- "Dễ dùng, quickwin cho cả người low tech": hai dòng báo tiếng Việt, đều kết thúc bằng việc cần làm (thường là không). Sổ tay [SAO-LUU-KHOI-PHUC](../../ops/SAO-LUU-KHOI-PHUC.md) § "Lần cập nhật đầu tiên sau khi khôi phục" giải thích từng dòng.

**Kiểm lại trên chính kịch bản đã lỗi:** nạp bản cài thử bằng `--no-owner` (schema module thuộc `ketoan`), ẩn danh, chạy job của bản sửa, KHÔNG đặt `SEED_TENANT_CODE`.
- Lần 1: áp 57 migration; 8 module "đã tự sửa quyền sở hữu" (1–20 mục mỗi module); "bỏ qua bước tạo đơn vị demo"; vẫn 3 đơn vị, 3 người dùng.
- Lần 2: áp 0, không phải sửa gì thêm.
- Đối soát: 9 / 9 nhóm số nghiệp vụ bằng bản trước. Bảng đổi số dòng còn 24: `users` không còn tăng.
- Test: `apps/api/test/b5-nang-cap-an-toan.test.ts` 4 / 4 trên cả hai đường. Bỏ dòng trả chủ schema thì test đỏ.

## 6. Hoàn tất G5 (2026-12-11) <!-- [2026-12-11 08:13 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-14 G5 -->

Chủ dự án bỏ yêu cầu bản sao CSDL khách. Ba phép còn lại chạy trên bản sao ẩn danh mới (`ketoan_ban_sao_g5`, cùng nguồn), bằng job của `dev` mới nhất (đã có #1409):

| Phép | Cách làm | Kết quả |
|---|---|---|
| Ngắt giữa lúc nâng cấp (1) | Dừng đột ngột tiến trình job khi đã qua phần migration app, đang ở migration module | Chạy lại: áp 0 migration, hoàn tất; lần nữa áp 0; 9 / 9 nhóm số bằng bản trước |
| Ngắt giữa lúc nâng cấp (2) | Khôi phục bản sao lưu vào CSDL mới; dừng đột ngột khi `schema_migrations` mới 239 / 281 (giữa chuỗi migration app) | Chạy lại: áp nốt 22, hoàn tất; lần nữa áp 0; 9 / 9 nhóm số bằng bản trước; **vân lược đồ và số dòng mọi bảng giống hệt** lượt không ngắt |
| Lùi trước khi có ghi mới, chạy lại bản cũ | Khôi phục bản sao lưu trước nâng cấp (sha256 kiểm, 10,8 giây) vào CSDL mới; chạy container **mới** từ ảnh bản cũ đang dùng (`okt-thu-api`, v0.1.0, runtime cũ) trỏ vào đó, vai không superuser | Readiness 200 sau 6 giây (`MIGRATIONS_PENDING` 0, `LEDGER_TRIGGERS` pass, `TENANT_ISOLATION` pass); số liệu bằng bản trước từng số, 0 bảng đổi số dòng |

Bản cài thử gốc (`okt-thu-*`) không bị đụng; container diễn tập và bản dump trong container đã xoá.

## 5. Chạy lại

```bash
# 1. dump nguồn (chủ dự án / người được giao), nạp bản sao GIỮ chủ sở hữu, ẩn danh: docs/ops/BAN-SAO-AN-DANH.md
# 2. đo trước, sao lưu
node scripts/do-so-lieu-b5.mjs do postgres://<người nạp>@<máy bản sao>/ketoan_ban_sao truoc.json
# 3. nâng cấp bằng job thật của bản ứng viên, chạy hai lần (lần 2 phải "áp 0 migration"); SEED_TENANT_CODE = mã đơn vị của bản cài
SEED_TENANT_CODE=<mã> DATABASE_URL=… npx tsx --conditions=development apps/api/src/db/setup.ts
# 4. đo sau, so
node scripts/do-so-lieu-b5.mjs do … sau.json && node scripts/do-so-lieu-b5.mjs so truoc.json sau.json
# 5. khởi động UAR bằng vai chạy (không superuser): sh docker/api-entrypoint.sh — readiness phải READY
```

Bằng chứng: [evidence/b5-dien-tap.json](evidence/b5-dien-tap.json). Chỉ ghi số đếm, thời gian, checksum và kết quả đạt / không đạt; không ghi số tiền hay dữ liệu của bản sao.
