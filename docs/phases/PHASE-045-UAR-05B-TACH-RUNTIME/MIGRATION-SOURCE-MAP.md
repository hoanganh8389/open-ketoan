# PHASE-045 · MIGRATION-SOURCE-MAP — nguồn migration, hook cũ, ánh xạ `platform` → `core` (S045-8)
<!-- [2026-12-06 01:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-8: bản đồ nguồn migration cho B1 / B3 / B5; chỉ tài liệu, không đổi mã, không đổi migration đã áp -->
<!-- [2026-12-06 06:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-8: ghi kết quả chạy §6 trên CSDL rỗng (§6.1); phép 3 / 5 còn chờ B3b -->

> **Phạm vi:** đối chiếu cách open-ketoan đang chạy migration (lõi 0.7.8 trên `main`) với cách `@bizcity/server` 0.8.0-beta.3 chạy (UAR), để B3b và B5 không chạy lại, không bỏ sót, không đảo thứ tự migration nào. **Tài liệu thuần, không sửa migration đã áp** (R-DB, B1 của [00-DAC-TA](00-DAC-TA.md) §B1).
> **Nguồn đọc:** `db/migrations/` và `modules/*/migrations/` của open-ketoan `origin/main` `85fa4b3a`; open-silk tag `v0.8.0-beta.3` — `packages/platform/src/db/{migrate,migrate-ketoan-legacy,paths}.ts`, `packages/platform/db/migrations/`, `packages/server/src/index.ts`; `packages/ketoan-legacy/src/index.ts`.
> **Chưa chạy gì lên CSDL.** Mọi con số dưới đây đếm từ tệp; các mục "Cần kiểm" ở §6 phải chạy trên CSDL test trước khi tin.

## 1. Bốn nhóm nguồn

| Nguồn (nhãn `source`) | Thư mục | Số tệp | Dải số | Ghi vào `schema_migrations` bởi |
|---|---|---:|---|---|
| `app` | `db/migrations/` | 205 | `0001`…`0208`, thiếu `0015`, `0171`, `0172` | trình chạy lõi, một tệp một giao dịch |
| `platform` (0.7.8) / `core` (0.8 `createServer`) | gói lõi `packages/platform/db/migrations/` (beta.3) | 22 | `0001`…`0022` | trình chạy lõi, trừ các tệp `coveredBy` / hoãn (xem §3) |
| module `mod_<key>` | `modules/<key>/migrations/` | 33 ở 7 module (pos 18, loyalty 4, phieu-ban 4, voucher 3, hoa-don-dien-tu 2, de-nghi-dieu-chuyen 1, xuat-dieu-chinh 1); `phan-quyen`, `thiet-lap`, `thu-vien`, `tra-cuu` có thư mục rỗng | `0001`… theo module | `npm run module -w @ketoan/api -- migrate <key>`, vai DB `mod_<key>_owner` — **không** nằm trong dãy `app` / `core` |
| (không có) | `db/seeds/`, `db/packs/` | — | — | không phải migration |

Trùng tên giữa các nguồn bị trình chạy chặn (D-PLAT-5). Hai dải `app` và lõi khác tiền tố nên không trùng (`0001_goc_nen_tang.sql` ≠ `0001_platform_nen_tang.sql`).

## 2. Trình chạy xác định "đã áp" thế nào

Từ `packages/platform/src/db/migrate.ts` (beta.3):

- Bảng `schema_migrations(name PK, applied_at, source, module, checksum)`. **Khoá là `name`.** Tập "đã áp" chỉ đọc cột `name`; cột `source` chỉ để ghi và để móc (hook) đọc. Bản cài cũ: dòng cũ nhận `source = 'app'` mặc định.
- Khoá `pg_advisory_lock(727001)` tuần tự hoá hai tiến trình migrate.
- Dấu vân (`checksum`) đối chiếu trước khi áp bất cứ tệp nào: tệp đã áp bị sửa → dừng `MIGRATION_CHECKSUM_MISMATCH`; dòng cũ chưa có dấu vân được ghi lần đầu (`unrecorded`). Ngoại lệ chỉ qua móc `acceptChecksumChange`.
- Thứ tự: theo tên tệp trong từng nguồn, rồi tệp `runLast` áp sau dãy chính.

**Hệ quả cho ánh xạ `platform` → `core`:** đổi nhãn nguồn **không** làm chạy lại tệp nào (khoá theo `name`). Dòng đã ghi `source = 'platform'` vẫn đứng nguyên. Rủi ro nằm ở **móc đọc nhãn** (§4), không ở sổ.

## 3. Móc cũ của open-ketoan (`ketoanLegacyHooks`)

Gắn bằng `registerMigrationDefaults({ sources: [platform, app], hooks: ketoanLegacyHooks })` trong `packages/ketoan-legacy/src/index.ts` dòng 79 (đường cũ). Năm việc:

| Móc | Việc | Tệp liên quan |
|---|---|---|
| `beforeApply` (gộp gốc) | CSDL đã tới `0067_danh_muc_hang_chuan.sql` thì **ghi nhận không chạy** chín tệp gốc `0001_goc_*`…`0009_goc_*` (cấu trúc 23/10/2026 gộp từ 67 migration). Có migration cũ nhưng chưa tới `0067` → **dừng** (cập nhật bằng bản trước 23/10 rồi mới lên). | `BASELINE` (9), `LAST_OLD` |
| `beforeApply` (đổi tên) | 18 tệp đã đổi tên sửa trùng số (R-DB-3): tên cũ đã áp thì ghi nhận tên mới, không chạy lại. Chỉ thêm, không xoá. | `0031_thue_kkkn`, `0081…0082`, `0151…0165` (xem `RENAMED`) |
| `afterApply` | Xuất bảng tạm `_run_log_export` (do `0161`) ra JSONL `DATA_DIR/nhat-ky` rồi `DROP TABLE`. | `appendRunLog` |
| `coveredBy` | Tệp lõi mà dãy `app` đã có nội dung → ghi nhận, không chạy. | 5 tệp lõi |
| `deferred` | Tệp lõi "chờ open-ketoan lên lõi" → **hoãn**: không chạy, **không ghi sổ** (để sau này bỏ mục thì tệp vẫn chạy được, G-1 / S004-W1-8). | 16 tệp lõi |
| `runLast` | Tệp lõi `0012` áp **sau cùng** vì sửa `event_deliveries` do tệp `app` tạo; điều kiện `source === 'platform'`. | 1 tệp lõi |
| `isApplied` | Tệp gốc / đổi tên coi như đã áp khi tệp thay thế có trong sổ. | — |

### 3.1 Phân loại 22 tệp lõi (`CORE_COVERED_BY_KETOAN`)

| Xử lý | Tệp lõi | Số | Lý do (rút gọn từ mã) |
|---|---|---:|---|
| Ghi nhận, không chạy (`coveredBy`) | `0001_platform_nen_tang` (≙ `0001_goc_*`…`0067`) · `0002_platform_vai_theo_app` · `0003_platform_external_sub` (≙ `0183_nguoi_dung_external_sub`) · `0004_platform_secrets` (≙ `0184_tenant_secrets`) · `0006_platform_bac_cai_dat_mo` ("không chạy — ràng buộc cũ vẫn hợp lệ", PHASE-004 Q-P4-4) | 5 | dãy `app` có bản tương đương |
| **Chạy, áp sau cùng** (`runLast`) | `0012_platform_giao_ban_cai_khac` | 1 | mã giao của lõi (`peer-delivery`) đọc `locked_until` / `lease_token` của `event_deliveries` cho mọi kênh, kể cả webhook module `tgs-wp`; chỉ thêm cột (`IF NOT EXISTS`); phải sau tệp `app` tạo bảng (K-12 / K-12b) |
| Hoãn, không ghi sổ (`deferred`) | `0005_platform_truc_chung_tu` (chờ `0187_truc_chung_tu`, PHASE-004 S004-W1-4) · `0007`, `0008`, `0009`, `0010`, `0011`, `0013`, `0014`, `0015`, `0016`, `0017`, `0018`, `0019`, `0020`, `0021`, `0022` | 16 | open-ketoan chưa dùng năng lực tương ứng; nhận khi lên lõi qua R-FLOW |
| **Tổng** | | **22** | 5 + 1 + 16 |

Nghĩa: trên CSDL open-ketoan, lõi **chỉ thật sự chạy một tệp** (`0012`); hiện tại không có bảng lõi nào khác được tạo bởi dãy lõi.

## 4. Ánh xạ `platform` → `core`: chỗ vỡ có thể

`createServer` và `migrate()` của `@bizcity/server` beta.3 dựng danh sách nguồn là `[{ name: 'core', dir: PLATFORM_MIGRATIONS_DIR }, ...opts.migrations]` (`packages/server/src/index.ts` dòng 136, 208). Nhãn lõi là **`core`**, trong khi móc của open-ketoan viết theo **`platform`**.

| # | Điểm | Hệ quả nếu không xử lý | Mức |
|---|---|---|---|
| M1 | `runLast: (file, source) => source === 'platform' && isRun(file)` | Với nhãn `core` móc trả `false` → `0012` áp **theo thứ tự tên**, tức trước các tệp `app` tạo `event_deliveries` → **cài mới trên CSDL rỗng lỗi** (bảng chưa có). Nâng cấp từ CSDL đã áp `0012` thì không ảnh hưởng (đã ở sổ). | **cao**, chỉ lộ ở cài mới (B5, AT-17). **Đã sửa ở S045-16** (2026-12-06): `packages/ketoan-legacy/src/index.ts (cuối tệp)`, test `apps/api/test/migration-hooks-nhan-nguon.test.ts` |
| M2 | `server.migrate()` không nhận `hooks` | Móc chỉ vào qua `registerMigrationDefaults` (lõi dùng `defaults.hooks` khi lời gọi không truyền `hooks`). Nếu `main-uar.ts` không gọi `registerMigrationDefaults` / nạp `ketoan-legacy-nap` **trước** `createServer`, các móc gộp gốc, đổi tên, `coveredBy`, hoãn đều không chạy → ở CSDL mới: chạy nhầm tệp lõi "chờ"; ở CSDL cũ: dừng vì chưa ghi nhận tệp gốc hoặc tên mới. | **cao** |
| M3 | `registerMigrationDefaults` còn đăng ký `sources` `[platform, app]` | Lời gọi có `sources` tường minh (như của server) thì **bỏ** `defaults.sources`; chỉ `hooks` được lấy từ mặc định. Không lỗi, nhưng dễ hiểu nhầm là nhãn `platform` còn dùng. | thấp |
| M4 | Cột `schema_migrations.source` của dòng đã có | Giữ `platform`; dòng mới của lõi ghi `core`. Không ảnh hưởng chạy (khoá `name`), nhưng báo cáo nào lọc theo `source` (chẩn đoán, `schema-catalog`) sẽ thấy hai nhãn. | thấp |
| M5 | Dấu vân dòng lõi | `0001`–`0004`, `0006` (coveredBy) và `0012` đã có dấu vân; tệp lõi sửa nội dung ở bản lõi mới → `MIGRATION_CHECKSUM_MISMATCH`. | trung bình, kiểm theo từng bản lõi |

**Hướng xử lý (M1 đã làm ở S045-16; M2 còn cho B3b):** móc đổi thành `['platform','core'].includes(source)` (hoặc nhận cả hai nhãn) **trước** khi `main-uar.ts` dùng nhãn `core`; test hợp đồng: cùng một CSDL đi `main.ts` (nhãn `platform`) rồi `main-uar.ts` (nhãn `core`) → kế hoạch migration rỗng, 0 tệp chạy lại; cài mới trên CSDL rỗng ở cả hai đường → cùng danh sách `schema_migrations(name)`. Không đổi tên tệp, không sửa dòng `source` cũ.

## 5. Module `mod_<key>`: ngoài dãy chính

- 33 tệp ở 7 module chạy bằng lệnh riêng, vai DB riêng; `server.migrate()` không chạy chúng. B3 phải giữ đường chạy này (hoặc khai chúng như nguồn `mod_<key>` trong `migrations` của `createServer`) — **chưa quyết**, ghi ở §7.
- `0001_mod_<key>.sql` theo từng module; số thứ tự đếm riêng từng module, không đụng dải `app`.
- 4 thư mục rỗng (`phan-quyen`, `thiet-lap`, `thu-vien`, `tra-cuu`) không phải lỗi; module không có bảng riêng.

## 6. Cần kiểm trên CSDL test trước khi tin (đã chạy một phần 2026-12-06 — xem §6.1)

1. Đếm `schema_migrations` theo `source` trên CSDL đã nâng cấp đủ: kỳ vọng `app` = số tệp đã áp, `platform` = 6 (`0001`–`0004`, `0006`, `0012`), không dòng `core`.
2. Cài mới trên CSDL rỗng đường `main.ts`: `0012` áp sau cùng; không có bảng từ 16 tệp hoãn.
3. Cùng thử ở đường `main-uar.ts` (khi có): M1 / M2 có tái hiện không; nếu có, ghi mã lỗi.
4. Kế hoạch lần hai trên mỗi đường rỗng (idempotency, B5 bước 4).
5. `server.pendingMigrations()` so với `pendingMigrations()` cũ trên cùng CSDL: hai danh sách giống nhau (readiness `UAR_SCHEMA_PENDING` không báo sai).
6. Số tệp: kiểm lại 205 / 22 / 33 khi `main` đổi (migration mới đi số kế tiếp qua `node scripts/so-tiep-theo.mjs migration`).

### 6.1 Kết quả chạy 2026-12-06 (CSDL rỗng `ketoan_test_mig*`, lõi `@bizcity/platform` 0.7.8 đang cài; đã xoá sau khi chạy)

| # | Kết quả | Ghi chú |
|---|---|---|
| 1 | ✅ ĐẠT | `schema_migrations`: `app` = 205, `platform` = 6 (`0001`–`0004`, `0006`, `0012`), không dòng `core`. Tổng 211 tên. |
| 2 | ✅ ĐẠT | cài mới đường `db:migrate` (nhãn `platform`): "Đã áp 206"; `0012` áp **sau cùng**; 16 tệp hoãn in "không chạy, không ghi nhận". |
| 3 | ⚠ MÔ PHỎNG | chưa có `main-uar.ts` / `@bizcity/server` beta.3 trong kho. Mô phỏng bằng `runMigrations` với nguồn `core` + `ketoanMigrationHooks` (S045-16): "Đã áp 206", `0012` sau cùng, `schema_migrations` `app` 205 + `core` 6. Không tái hiện M1 sau S045-16. **M2 chưa kiểm được** (cần `createServer` thật). |
| 4 | ✅ ĐẠT | chạy lần hai: đường `platform` "đã mới nhất"; đường `core` 0 tệp áp, `pendingMigrations` = 0. |
| 5 | ⏳ CHƯA | cần `server.pendingMigrations()` của beta.3 (B3b). Đã kiểm `pendingMigrations` cũ = 0 ở cả hai nhãn. |
| 6 | ✅ ĐẠT | 205 / 22 / 33 khớp với `origin/main` `08e359df`. **Lưu ý:** thư mục lõi đang cài (0.7.8) có **15** tệp, không phải 22 (22 là của beta.3); móc `CORE_COVERED_BY_KETOAN` liệt kê 22 → khi nâng lõi lên beta.3, chạy lại phép 2 và 3. |

Hai CSDL cài mới (nhãn `platform` và nhãn `core`) có **cùng danh sách tên** `schema_migrations` (211 dòng, `diff` rỗng) và cùng 148 bảng `public`.

## 7. Câu hỏi mở (cho chủ dự án / lane R)

| ID | Câu hỏi | Đề xuất |
|---|---|---|
| M-Q1 | Sửa móc nhận cả `platform` lẫn `core` ở đâu: `packages/ketoan-legacy` (open-ketoan) hay hook trong lõi 0.8? | ✅ open-ketoan (làm ở S045-16, bọc `ketoanLegacyHooks`, không đụng lõi); chủ dự án chưa xác nhận bằng chữ |
| M-Q2 | Module `mod_<key>` có đi vào `createServer({ migrations })` ở B3b không? | không ở B3b; giữ lệnh `module migrate` riêng, quyết khi B5 |
| M-Q3 | Nhãn lõi thống nhất `core` kể từ khi nào, có cần cập nhật dòng `source` cũ? | không cập nhật (không cần, khoá theo `name`); chỉ ghi nhận hai nhãn |
