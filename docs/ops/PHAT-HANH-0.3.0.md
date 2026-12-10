# Phát hành 0.3.0 — hồ sơ cổng cho `v0.3.0-rc.1`
<!-- [2026-12-06 08:39 PM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.3.0 — rà cổng phát hành (RELEASE.md §2, R-REL-4) trên dev 0ee06d5; điểm chặn + người giữ; chủ dự án đặt mục tiêu 2026-12-06 "phát hành UAR trên main" -->
<!-- [2026-12-06 10:11 PM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.3.0 — đo lại sau khi dev gộp main (210bad0): B-1, B-2, B-3 đã gỡ; thêm B-10 (tên migration VD lệch main / dev) -->

> **Mục tiêu (chủ dự án, 2026-12-06):** phát hành open-ketoan từ `main` chạy qua Universal App Runner (`createServer` của `@bizcity/server`).
> Hai mốc:
>
> 1. **`v0.3.0-rc.1`** — bản thử trên `main`: lõi open-silk 0.8.0-beta.7 (tách lõi đợt A / B / C xong, nợ ranh giới 0), có `npm run start:uar`; **đường cũ (`npm start`, `main.ts`) vẫn mặc định**.
> 2. **UAR làm mặc định** — PHASE-045 B6 (S045-15), sau các việc ở §5.
>
> **Số:** minor — từ `v0.2.0` có thêm tính năng (đường UAR, cổng sổ `LEDGER`, lõi 0.8). Bản thử đặt tên `v0.3.0-rc.N` (RELEASE.md §1).
> Hồ sơ này **chỉ đo và ghi**: không sửa mã, không gắn tag. Tag / gộp `dev` → `main` chỉ khi cổng đạt và chủ dự án duyệt.

## 00. `v0.3.0` đã phát hành (2026-12-07)
<!-- [2026-12-07 08:19 PM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.3.0 — v0.3.0 chính thức; thử tải về, build, chạy; B-15; sửa hồ sơ: dòng §2 bị chèn lên đầu tệp (8f62cd94) về đúng chỗ; trả chỗ -->

**Bản phát hành:** [Release `v0.3.0`](https://github.com/hoanganh8389/open-ketoan/releases/tag/v0.3.0), bản chính thức (latest).
- Thẻ trên 986643b (nhánh `release/v0.3.0`, nâng `v0.3.0-rc.1`, không đổi mã); #1055 gộp vào `main` (e0d40f7). Thẻ chưa ký, như `v0.2.0`.
- Chủ dự án chọn 2026-12-07 **bỏ qua** cổng 2 (B-6, bản sao ẩn danh dữ liệu thật) và #1028 — ghi ở mục Lỗi đã biết của CHANGELOG `[0.3.0]`.

**Thử tải về và chạy** (máy cục bộ, KHÔNG phải CI; CSDL test mới):
- Tải `open-ketoan-0.3.0.tar.gz` từ Release, `sha256sum -c SHA256SUMS` khớp; `npm ci`, `npm run build` ra 0.
- `db:migrate` + `db:seed` trên CSDL sạch: 503 tài khoản, gói định khoản TT99.
- API: `/system/health` 200 (`version 0.3.0`, kernel `0.8.0-beta.7`), đăng nhập 200; `accounts`, `partners`, `products`, `reports/trial-balance` 200.
- Web: `vite preview` bản build, trang và gói JS 200, proxy `/api` tới API đạt.
- Dùng thử trên web: màn Phiếu bán hàng, Xuất điều chỉnh báo **500 "Lỗi kỹ thuật"** (`relation "mod_phieu_ban.docs" does not exist`, tương tự `mod_xuat_dieu_chinh.phieu`, `mod_loyalty.entries`) — lỗi cách chạy của người thử, xem B-16. Chạy `node dist/db/setup.js` (job `db-migrate` của compose) rồi bật lại API: hai màn trả 200, nhật ký API không còn lỗi. <!-- [2026-12-07 08:22 PM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.3.0 — B-16: db:migrate không áp migration module -->

| Mã | Lỗi | Người giữ | Cách gỡ |
|---|---|---|---|
| <a id="b-15"></a>B-15 (không chặn bản Docker) | Chạy từ mã nguồn: `npm run build` ở gốc **không build** các module `modules/*/` ⇒ `npm start` (`node dist/main.js`) dừng với `Cannot find module …/modules/de-nghi-dieu-chuyen/api/actions/danh-muc-get.js`. Ảnh Docker không bị: `docker/api.Dockerfile` có vòng build từng module | chưa có | cho `npm run build` gốc build cả `modules/*` có `bizcity.module.json`, hoặc ghi bước này vào hướng dẫn cài; dòng CLAIMS mới |
| <a id="b-16"></a>B-16 (không chặn bản Docker) | Chạy từ mã nguồn: `npm run db:migrate` + `db:seed` chỉ áp migration **lõi**; 11 module (`mod_pos`, `mod_phieu_ban`, `mod_loyalty`…) không có bảng ⇒ API vẫn lên, nhưng màn module trả 500 và việc nền `loyalty.expire-daily` chết sau 8 lượt. API chỉ ghi "registry module trống — nạp như cũ" (mức thông tin), không chặn. Docker không bị: compose chạy `node dist/db/setup.js` trước API | chưa có | hướng dẫn cài từ mã nguồn dùng `node dist/db/setup.js`; hoặc `db:migrate` áp luôn migration module; API khởi động thấy module chưa cài bảng thì báo lỗi rõ thay vì 500 lúc dùng; dòng CLAIMS mới |

## 0. `v0.3.0-rc.1` đã cắt (2026-12-07)
<!-- [2026-12-07 07:05 PM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.3.0 — rc.1 đã cắt từ dev 0114072: kết quả cổng, B-14, việc còn lại trước 0.3.0 -->

**Bản phát hành:** [Release `v0.3.0-rc.1`](https://github.com/hoanganh8389/open-ketoan/releases/tag/v0.3.0-rc.1), bản thử.
- Thẻ trên 7d3a22e (nhánh `release/v0.3.0-rc.1`), chưa ký, như `v0.2.0`.
- Đã gộp vào `main` qua #1047.
- Tài sản đi kèm: `evidence.txt`, `SCOREBOARD.md`, `SHA256SUMS`.

**Mốc cắt:**
- Chủ dự án chọn cắt từ `dev` **0114072**, là mốc đã đo đủ cổng.
- 0114072 đã là tổ tiên của `main`, vì #1043 gộp `dev` vào `main` sau mốc này. Nên nhánh rc không tách từ đỉnh `main` như RELEASE.md bước 0.
- Không thuộc rc.1: migration kho 0214 trở đi, NT-BH-099, react-router 7 (#1042), script ẩn danh (#1037).

Kết quả đo, máy cục bộ, KHÔNG phải CI:

| Cổng | Kết quả |
|---|---|
| `npm ci`, build, typecheck | ✅ trên nhánh rc |
| selfcheck `--strict`, `--self-test` | ✅ ĐẠT. `--strict` đạt sau khi bỏ 1 nợ SC-UI-1 đã hết, như #1024 |
| Test PostgreSQL đầy đủ (0114072) | ✅ 3456 ca đạt, 1 ca đỏ |
| ↳ ca đỏ | NT-BH-062 ghi cứng số bản manifest `tgs-wp`, trong khi #999 đã nâng lên 0.2.1. Đã sửa ở nhánh rc |
| ↳ 3 tệp quá giờ lúc máy nặng | `ctkm-giai-doan`, `doi-tuong-cha-con`, `intake-trial`: chạy riêng đạt 25/25 |
| Nâng cấp `v0.2.0` → 0114072 | ✅ chạy tay theo đúng các bước của script: 13 migration app không lỗi; diagnostics 50 đạt / 9 cảnh báo / 0 lỗi; `health` 200, đăng nhập 200 |
| selfcheck đầy đủ tại 7d3a22e | ✅ ĐẠT: 121 đạt, 24 nợ cũ, 12 cảnh báo, 0 không đạt. Diagnostics chạy trên CSDL vừa nâng cấp |
| `npm audit --omit=dev --audit-level=high` | ❌ 1 lỗ hổng: `react-router`. Đã vá trên `dev` (#1042); ghi vào Lỗi đã biết |
| Diagnostics trên bản sao ẩn danh dữ liệu thật | ⛔ chưa làm (B-6). Ghi vào Lỗi đã biết |
| Khoá migration | ✅ 0201–0213 |

**Còn trước `0.3.0` ổn định:**
- B-6: chủ dự án `pg_dump`, rồi chạy theo [BAN-SAO-AN-DANH.md](BAN-SAO-AN-DANH.md).
- #1028: tách quyền duyệt phiếu ghép mã (Nguyễn Văn Thủy).
- Bản rc sau mang react-router 7 và đợt kho 0214 trở đi. Đợt kho cần dòng K2.

## 1. Kết quả rà cổng (dev 0ee06d5, 2026-12-06)

Máy cục bộ, KHÔNG phải CI (GitHub Actions đang khoá). Cây mã 0ee06d5 trùng df6de23 (#974).

| # | Cổng ([RELEASE.md §2](RELEASE.md)) | Kết quả | Điểm chặn |
|---|---|---|---|
| 0 | Gộp thử `dev` → `main` (`git merge-tree`) | ✅ dev 210bad0: không xung đột (0ee06d5: 1 xung đột — B-1, đã gỡ). ⚠️ tên tệp migration VD khác nhau giữa hai nhánh | [B-10](#b-10) |
| 1 | `selfcheck --self-test` | ✅ đạt | |
| 1 | `selfcheck --strict` | dev 210bad0: **0 kiểm không đạt** · 71 đạt · 24 nợ cũ (baseline) · 3 cảnh báo; tổng vẫn "KHÔNG ĐẠT" vì `--strict` đòi baseline sạch: **167 mục nợ đã hết vẫn nằm trong `baseline.json`** (SC-SIG-1 86, SC-SIG-2 72, SC-LOG-2 4, SC-DATA-3 2, SC-DATA-5 1, SC-STD-5 1, SC-UI-1 1). (0ee06d5: SC-FLOW-1, SC-LOG-2 đỏ — B-2, B-3, đã gỡ) | [B-11](#b-11) |
| 1 | `npm run typecheck` | ❌ 1 lỗi: `apps/api/test/nt-bh-093-ton-kho-chua-phan-kho.test.ts(106,24)` TS2345 — `'PUT'` không thuộc `'GET' \| 'POST'` | [B-4](#b-4) |
| 1 | `npm test` (PostgreSQL) | ❌ 1 lỗi thật (`db-rules` › `supplier_items`, #924); 4 tệp hỏng khác do máy quá tải — chạy riêng đều đạt — §1.1 | [B-5](#b-5) |
| 2 | Diagnostics trên bản sao ẩn danh dữ liệu thật | ⛔ chưa có bản sao (Q045-4) | [B-6](#b-6) |
| 3 | Nâng cấp `v0.2.0` → dev trên Docker | ✅ migrate 11 tệp app + 3 tệp module pos, không lỗi; khoẻ; đăng nhập 200. Diagnostics sau nâng cấp: 56 đạt, 1 lỗi DG-CONF-1 (lỗi của bộ kiểm, có từ trước) — §1.2. ⚠️ thẻ `v0.2.0` không dựng lại được ảnh | [B-8](#b-8) |
| 4 | `npm audit --omit=dev --audit-level=high` | ❌ 15 lỗ hổng, **3 mức cao**: `@fastify/static` ≤ 10.1.1 (qua `@fastify/swagger-ui`), `react-router` 6.0.0 – 7.18.2, `xlsx` (không có bản vá) | [B-7](#b-7) |
| 5 | Hiệu năng | — chưa có bench | |
| 6 | Khoá migration | ✅ SC-DATA-2 đạt; khoá migration mới lúc phát hành (`--update-lock`) | |
| 7 | CHANGELOG + số | ☐ `[Chưa phát hành]` có 13 mục `###`; `package.json` còn `0.2.0` — chuyển lúc cắt rc | |
| 8 | Thay đổi định khoản (K2+) | ☐ 12 / 13 mục ghi "—" (đổi lõi / hạ tầng, không đổi bút toán); mục "Lõi open-silk 0.8.0-beta.2 + zod 4" thiếu dòng này — bổ sung lúc cắt rc | |
| 9 | Nâng cấp cần làm tay | ☐ `npm ci`; dựng lại ảnh (`docker compose build`); migration lõi 0016 – 0020 (chỉ thêm). Kiểm ở §1.2 | |

### 1.1 Test PostgreSQL

Toàn bộ `apps/api` trên lõi beta.7 (df6de23): `Test Files 5 failed | 444 passed | 1 skipped (454)` · `Tests 3 failed | 3382 passed | 33 skipped | 1 todo` · ~3 giờ 10 phút (máy đồng thời dựng Docker + đo Trust; 4 × "Worker exited unexpectedly"). Tệp hỏng / bỏ qua chạy lại riêng trên CSDL test mới:

| Tệp | Lần chạy đầy đủ | Chạy riêng | Phân loại |
|---|---|---|---|
| `db-rules.test.ts` | 1 hỏng / 19 — `supplier_items` thiếu ở danh mục bảng (`schema-catalog.ts`) | vẫn hỏng | **lỗi thật** — #924, dòng MH22 ([B-5](#b-5)) |
| `site-provisioning-lifecycle.test.ts` | 2 hỏng / 6 (quá 60 s; `SITE_BUSY`) | 6 / 6 đạt | máy quá tải |
| `entity-codes.test.ts` | lỗi nạp `Trùng mã action` | 9 / 9 đạt | worker dùng lại sau khi tiến trình test chết |
| `nt-bh-093-ton-kho-chua-phan-kho.test.ts` | lỗi nạp `Trùng mã action` | 8 / 8 đạt | như trên (tệp vẫn có lỗi typecheck B-4) |
| `tra-chinh-sach.test.ts` | hook quá 60 s | 10 / 10 đạt | máy quá tải |

`db-rules` chạy riêng còn hỏng thêm ca `allow_ledger_purge` — cả trên `dev`: bảng sổ trống nên trigger theo dòng không kích; trong bộ đầy đủ ca này đạt. Nên cho test tự chèn một dòng trước khi thử xoá (chưa có người giữ).

### 1.2 Thử nâng cấp v0.2.0 → dev

Stack Docker riêng `ok-nang` (cổng 8102), CSDL trống + dữ liệu mẫu đơn vị `demo`. Dựng v0.2.0 → kiểm → dựng dev 0ee06d5 trên **cùng ổ `pgdata`** → kiểm lại.

| Bước | Readiness | `version` | Đăng nhập | `schema_migrations` |
|---|---|---|---|---|
| B1 — v0.2.0 (lõi 0.7.7) | ready; 4 / 4 pass | 0.2.0 | 200 | 233 |
| B2 — dev (lõi 0.8.0-beta.7) | ready; thêm `MIGRATION_CHECKSUM` pass | 0.2.0 (chưa đổi số) | 200 | 247 |

- Job `db-migrate` của B2: áp 11 migration app (… 0206 – 0211, gồm `0211_supplier_items_rls.sql`), 3 migration module `pos` (0016 – 0018) bằng vai `mod_pos_owner`, rehash registry module; **0 dòng lỗi**.
- Diagnostics sau nâng cấp (`selfcheck --lane diagnostics` trỏ CSDL `ok-nang`): 56 đạt · 2 cảnh báo · **1 lỗi**: DG-CONF-1 truy bảng `conformance_runs` đã bị `0163_bo_bang_van_hanh.sql` bỏ (trước v0.2.0) ⇒ lỗi của **bộ kiểm**, không phải của bản nâng cấp (cùng loại #805). Cần sửa để cổng 2 / 3 ra 0 lỗi — [B-9](#b-9).
- Đây là CSDL mẫu, **không thay** cổng 2 (diagnostics trên bản sao dữ liệu thật, B-6).

**Phát hiện khi dựng (B-8):** thẻ `v0.2.0` **không dựng lại được ảnh API** từ mã nguồn: `node:22-alpine` lên Alpine 3.25 (04/12/2026) bỏ gói `postgresql16-client` ⇒ `apk add` hỏng. `dev` đã ghim `node:22-alpine3.22` (đóng góp HD, 05/12). Để thử nâng cấp, bản v0.2.0 dựng với đúng một dòng `FROM` đã ghim (bản nháp, không commit); mã app giữ nguyên.
⇒ CHANGELOG `[0.3.0-rc.1]` › Nâng cấp cần làm phải ghi: ai tự dựng ảnh từ thẻ `v0.2.0` cần ghim Alpine 3.22, hoặc nâng thẳng lên 0.3.0.

## 2. Điểm chặn và người giữ

| Mã | Điểm chặn | Người giữ | Cách gỡ |
|---|---|---|---|
| <a id="b-1"></a>B-1 | ~~`main` có PR chưa về `dev` (#942, #945, #953, #961, #977); gộp xung đột ở `packages/ketoan-legacy/src/index.ts`; bản sao móc trên `dev` chưa nhận nhãn `core` (S045-16)~~ | **đã gỡ** — Nguyễn Văn Thủy gộp `main` vào `dev` (ed3f2dd): `ketoanMigrationHooks` bọc bản sao `./migrate-hooks.js`. PR song song #985 (lane R) đóng không merge | — |
| <a id="b-2"></a>B-2 | ~~SC-FLOW-1: NT-DM-021 ~ NT-MH-033 cùng giữ `DienMatHang.tsx`~~ | **đã gỡ** trên dev 210bad0 | — |
| <a id="b-3"></a>B-3 | ~~SC-LOG-2: 3 chỗ nuốt lỗi ở `PhieuMuaForm.tsx`~~ | **đã gỡ** — 55fcca3 (Nguyễn Văn Thủy) | — |
| <a id="b-4"></a>B-4 | ~~Typecheck + 8 ca bỏ qua ở `nt-bh-093-ton-kho-chua-phan-kho.test.ts`~~ | **đã gỡ** — CONG-RC1 #1002 (eb93476): kiểu `method` của `req` thêm `PUT`; typecheck exit 0 <!-- [2026-12-07 09:10 AM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.3.0 — B-4, B-11 gỡ; thêm B-12, B-13; bài học §7 --> | — |
| <a id="b-5"></a>B-5 | ~~`db-rules`: `supplier_items` thiếu ở danh mục bảng~~ | **đã gỡ** — #1019 (0114072): khai bảng trong `schema-catalog.ts`; `db-rules` 19/19 trên CSDL đủ dữ liệu (lane R nhận thay MH22, chủ dự án 07/12) <!-- [2026-12-07 10:33 AM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.3.0 — B-5, B-9, B-10, B-12, B-13 gỡ; nợ test N-1, N-2 --> | — |
| <a id="b-6"></a>B-6 | Chưa có bản sao ẩn danh dữ liệu thật (Q045-4) — chặn cổng 2 của rc và diễn tập B5 | **chủ dự án** | chọn nguồn bản sao + người ẩn danh |
| <a id="b-7"></a>B-7 | 3 lỗ hổng mức cao | **chủ dự án** (quyết) → lane R (làm) | xem §3 |
| <a id="b-8"></a>B-8 | Thẻ `v0.2.0` không dựng lại được ảnh API (Alpine 3.25 bỏ `postgresql16-client`) | lane R (lúc cắt rc) | CHANGELOG `[0.3.0-rc.1]` › Nâng cấp cần làm: ghim `node:22-alpine3.22` nếu tự dựng v0.2.0, hoặc nâng thẳng lên 0.3.0 |
| <a id="b-10"></a>B-10 | ~~Tên tệp migration VD khác nhau giữa `main` (0211/0212) và `dev` (0212/0213)~~ | **đã gỡ, không cần sửa mã** — #1015 (85d93d2): test trên CSDL thật chứng minh CSDL đã áp tên cũ không chạy lại hai tệp (`RENAMED`), `0211_supplier_items_rls` vẫn áp; hai tệp chạy lại cũng vô hại; đột biến ⇒ đỏ (lane R nhận thay dòng VD, chủ dự án 07/12) | — |
| <a id="b-11"></a>B-11 | ~~`baseline.json` còn mục nợ đã hết ⇒ `--strict` KHÔNG ĐẠT~~ | **đã gỡ** — CONG-RC1 #1002: bỏ đúng 168 dấu vân tay `fixed` (SC-SIG-1 86, SC-SIG-2 72 — migration đã phát hành được R-SIG-6 miễn dấu; SC-LOG-2 4, SC-DATA-3 2, SC-UI-1 2, SC-DATA-5 1, SC-STD-5 1); `--strict` ĐẠT | — |
| <a id="b-9"></a>B-9 | ~~DG-CONF-1 truy bảng đã bỏ `conformance_runs`~~ | **đã gỡ** — #1016 (76c48d1): đọc nhật ký JSONL `kiem-chuan` như bản app; thiếu `DATA_DIR` thì ghi chú | — |
| <a id="b-12"></a>B-12 | ~~Bộ test trượt 0h–7h khi PostgreSQL chạy UTC~~ (không phải lỗi sản phẩm: compose / CI chạy `Asia/Ho_Chi_Minh`) | **đã gỡ** — #1010 (070fc6a): global-setup đặt múi giờ CSDL test | — |
| <a id="b-14"></a>B-14 | ~~`scripts/kiem-nang-cap.sh` bước 1 chỉ build `@ketoan/contracts` + `mua-hang-domain`: API `v0.2.0` thiếu `@ketoan/legacy/dist` nên không khởi động, cổng báo nhầm "không nạp được dữ liệu mẫu"~~ | **đã gỡ** ở nhánh rc (#1047): build cả repo bản trước | — |
| <a id="b-13"></a>B-13 | ~~`cong-ty-mau` "hai lệnh cùng lúc chỉ tạo một"~~ — **lỗi thật**: gói Công ty Mẫu nạp dưới phiên đơn vị người bấm (việc nền `setImmediate` thừa hưởng ngữ cảnh yêu cầu) ⇒ sổ chứng từ chung (0167) chặn 8 bản ghi, lượt nạp vẫn báo "xong" | **đã gỡ** — #1014 (7a19775): `executeRun` chạy trong ngữ cảnh đơn vị được nạp | — |
| <a id="n-1"></a>N-1 (nợ test, không chặn) | `db-rules` S004-12 `allow_ledger_purge`: chạy riêng trên CSDL có `accounting_event_versions` rỗng thì `DELETE` không kích hoạt trigger theo dòng ⇒ đỏ; chạy cả bộ thì đạt | chưa có | test tự chèn một dòng trước khi thử; dòng CLAIMS mới |
| <a id="n-2"></a>N-2 (nợ test, không chặn) | `nt-bh-094-sua-loi-kiem-thu-pos` 3/4 đỏ khi chạy cả bộ (dữ liệu khuyến mại cùng ngày của tệp khác), chạy riêng 4/4 | vùng POS (Võ Hoàng) | cô lập dữ liệu theo đơn vị / mã riêng của tệp |

## 3. Quyết định của chủ dự án

<!-- [2026-12-06 10:15 PM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.3.0 — chủ dự án chốt B-6, B-7 -->
**Đã chốt 2026-12-06:**

1. **B-7 (`npm audit`):** vá ngay `@fastify/swagger-ui` 6.1.5 (kéo `@fastify/static` đã vá) và `xlsx` 0.20.3 từ cdn.sheetjs.com — dòng CLAIMS VA-PHU-THUOC-0.3. `react-router-dom` 7.18.7 (major, 140 tệp) làm dòng riêng; chưa xong thì rc.1 ghi vào CHANGELOG › Lỗi đã biết.
2. **B-6 (bản sao dữ liệu thật):** cắt rc.1 trước, cổng 2 ghi "chưa làm" trong CHANGELOG › Lỗi đã biết; song song lane R viết script ẩn danh (dòng CLAIMS AN-DANH-CSDL), chủ dự án tự `pg_dump` một CSDL thật. **Bắt buộc** qua cổng 2 trên bản sao trước `0.3.0` ổn định và trước B6 (diễn tập B5 dùng cùng bản sao).

## 4. Thứ tự đề xuất

1. Hồ sơ này vào `main`.
2. Mọi chặn có mã đã gỡ (B-4, B-5, B-9 … B-13); B-6, B-7 theo quyết định §3; B-8 lúc cắt rc.
3. Đo lại toàn bộ §1 trên `dev`; gộp `dev` → `main`; nhánh `release/v0.3.0-rc.1`; CHANGELOG `[0.3.0-rc.1]`; khoá migration; tag; tài sản như 0.2.0 (evidence.txt, SCOREBOARD.md, SHA256SUMS).

## 5. Sau rc — UAR làm mặc định (PHASE-045 B6)

Không thuộc rc.1; ghi để theo dõi (chi tiết: `docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/B3-UAR-ENTRY.md` §6 – §7):

- **V4** — CORS preflight trên đường UAR trả 401, đường cũ trả 204. Phải sửa ở **lõi**: open-silk, bản beta kế tiếp.
- Thân `/api/v1/system/health` của lõi thiếu `bookMode`, `envLabel`, `bugReportUrl`.
- Khối runner + `bizcity.lock.json`.
- B4 — so khớp hai đường; B5 — diễn tập trên bản sao (B-6).
- rc chạy ≥ 3 ngày làm việc; chủ dự án duyệt bản chạy thật.

## 6. Theo dõi

| Việc | Trạng thái |
|---|---|
| Hồ sơ cổng | PR vào `main` |
| B-1, B-2, B-3 | ✅ đã gỡ trên `dev` (ed3f2dd, 55fcca3) |
| B-4, B-11 | ✅ đã gỡ trên `dev` (#1002, eb93476) |
| B-7 | 🟡 2 / 3 lỗ hổng cao đã vá (#989); `react-router` dòng riêng |
| B-5, B-9, B-10, B-12, B-13 | ✅ đã gỡ trên `dev` (#1019, #1016, #1015, #1010, #1014) |
| Đo lại toàn bộ §1 trên `dev` 0114072 | ✅ xong (07/12), xem §0 |
| `v0.3.0-rc.1` | ✅ đã cắt (#1047, thẻ trên 7d3a22e) |
| B-7 `react-router` | ✅ vá trên `dev` (#1042), vào bản rc sau |
| B-6 | ⛔ chờ chủ dự án `pg_dump`; script đã có (#1037) |
| B-8, B-14 | ✅ CHANGELOG `[0.3.0-rc.1]`; B-14 sửa ở nhánh rc |
| N-1, N-2 | nợ test, không chặn |

## 7. Bài học khi đo cổng
<!-- [2026-12-07 09:10 AM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.3.0 — bài học đợt đo rc.1 (06–07/12) -->

1. **Test luôn đặt `DATABASE_URL` riêng.** Bỏ trống thì vitest dùng `localhost:5434/ketoan_test`: CSDL dev cục bộ, có thể đang được phiên khác dùng để chạy test. Hai lần chạy giẫm nhau sinh hàng loạt lỗi quá giờ 120 s ở `beforeAll`. Đặt tên CSDL riêng cho mỗi lượt, có chữ `test`.
2. **Kéo `dev` xong thì `npm run build` ở gốc** trước typecheck / test (không dùng `--workspaces`: sai thứ tự). `dist` cũ của gói domain sinh lỗi TS giả.
3. **Không dùng `selfcheck --update-baseline` để dọn nợ đã hết.** Lệnh này dựng lại cả tệp: có thể mất nợ của check bị bỏ qua (thiếu CSDL) hoặc nhận cảnh báo mới. Chỉ bỏ dấu vân tay `fixed` trong `tests/conformance/output/latest/selfcheck.json`, kiểm bằng `git diff --diff-algorithm=patience` (chỉ có xoá).
4. **Lỗi theo giờ chạy:** trước khi kết luận một test trượt là lỗi, ghi giờ chạy. Muốn chứng minh sửa lỗi ngày giữa ban ngày thì đặt CSDL test múi `Etc/GMT+12`.

