# PHASE-045 · 40 — Checklist
<!-- [2026-12-05 07:59 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — việc con S045-*, cổng G0..G6, câu hỏi Q045-*, nhật ký -->

Ký hiệu: ☐ chưa · 🟡 đang · ✅ xong · ⛔ chờ người ngoài nhóm / phụ thuộc repo khác.

## Việc

| ID | Việc | Đợt | Ưu tiên | Code? | Trạng thái |
|---|---|---|---|---|---|
| S045-1 | W0: README, [00 Đặc tả](00-DAC-TA.md), checklist; đối chiếu `main` `ea7daad2` / `dev` `db6b5218`; giữ chỗ B0 | W0 | P0 | không | 🟡 2026-12-05 |
| S045-2 | B0: `baseline.json` gồm SHA hai nhánh, tag và checksum gói lõi, Node / npm, lockfile, quyền DB; kết quả thật `npm run build`, `typecheck`, `test` trên `dev` (`test-baseline.md`), tách lỗi cũ, lỗi môi trường, lỗi mới | B0 | P0 | không | ✅ 2026-12-05 (đo): build ✅; typecheck 1 lỗi và test 13 phép thử đỏ, cả hai CÓ SẴN trên main (Q045-7; nguyên nhân 3 ca chặn ở test-baseline.md) — [test-baseline](test-baseline.md), [baseline.json](evidence/baseline.json) |
| S045-3 | B0: `BOUNDARY-INVENTORY.md`, phân loại file:symbol của `apps/api/src/{main,app}.ts`, `core/module-lifecycle.ts`, migrate, events, auth, diagnostics thành KEEP_DOMAIN · USE_CORE · EXTRACT_GENERIC · TEMP_ADAPTER · REMOVE_AFTER_PARITY; đếm import `@bizcity/*` bằng `tools/ma-tran-app.mjs` của open-silk | B0 | P0 | không | ✅ 2026-12-05 — [BOUNDARY-INVENTORY](BOUNDARY-INVENTORY.md); số import ở [evidence/import-census-dev.json](evidence/import-census-dev.json). Công cụ `ma-tran-app.mjs` của open-silk đã gỡ phần open-ketoan (0.8.0-beta.3) nên đếm bằng script chỉ đọc một lần |
| S045-4 | B0: `api-surface.json` (route, action, MCP, quyền, sự kiện, job) và `accounting-baseline.json` (số dư theo tenant/book/tài khoản, kỳ khoá, tồn / giá vốn, outbox, digest có quy tắc chuẩn hoá) trên CSDL test {tong-hop} | B0 | P0 | không | 🟡 2026-12-05: bề mặt API ✅ ([api-surface.json](evidence/api-surface.json), 996 route, 606 action); MCP, sự kiện, job chưa chụp; số dư kế toán chờ fixture ([accounting-baseline.json](evidence/accounting-baseline.json)) |
| S045-5 | B1a: lõi 0.8.0-beta.2 + zod 4.6.7 + kysely 0.28.20 (LOI-0.8) | B1 | P0 | có | ✅ 2026-12-05: #915 vào `dev` |
| S045-6 | B1: `@ketoan/ledger-port`, đợt B bước 1 (LOI-0.8) | B1 | P0 | có | ✅ 2026-12-05: #922 vào `dev` |
| S045-7 | B1b: đợt B bước 2 (module đổi chữ sang cổng `ledger`); đổi tên gói `@bizcity/kernel`, `@bizcity/mua-hang-domain` và các gói cục bộ khác (Q045-1) | B1 | P0 | có | ☐ chờ NT-BH / MH22 nhả tệp |
| S045-8 | B1: `MIGRATION-SOURCE-MAP.md`: nguồn, checksum, `runLast` / `coveredBy`, ánh xạ `platform` → `core`, không sửa migration đã áp | B1 | P0 | không | ✅ 2026-12-06: [MIGRATION-SOURCE-MAP](MIGRATION-SOURCE-MAP.md) (bản đọc từ tệp, chưa chạy CSDL; 5 rủi ro M1…M5, 6 phép kiểm §6 còn phải chạy) <!-- [2026-12-06 01:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-8 xong bản tài liệu --> |
| S045-9 | B2: lõi đóng lỗ UAR-01b (worker), UAR-03 (L-UAR-1…5), UAR-04 (Trust / diễn tập) và phát hành R2 beta. Làm ở open-silk | B2 | P0 | — | ⛔ open-silk lane R |
| S045-10 | UAR-05A: open-cake chạy qua Runner, đạt parity | — | P0 | — | ⛔ open-cake |
| S045-11 | B3: entrypoint UAR thử song song, khối `runner` trong `bizcity.app.json`, `bizcity.lock.json` sinh ra; runtime cũ vẫn mặc định | B3 | P0 | có | 🟡 2026-12-06: B3a + B3b phần 1 ở #946; **B3b phần 2** (`main-uar.ts`, `start:uar`, test 7/7, chạy thật ready 200 + đăng nhập) ở #974 vào `dev` (`0ee06d5`) trên lõi 0.8.0-beta.7 — [B3-UAR-ENTRY §7](B3-UAR-ENTRY.md). Còn: khối `runner` / `bizcity.lock.json`; V4 CORS preflight (lõi — **đã phát hành trong open-silk 0.8.0-beta.11 ngày 07/12; open-ketoan lên ở S045-19, gỡ `it.fails` trong `uar-main.test.ts`**); trường health <!-- [2026-12-06 07:53 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B3b phần 2 --> |
| S045-12 | B3: chuyển `suaSoDuDauKyCu` lúc boot thành thao tác bảo trì có dry-run, duyệt, audit {tong-hop} | B3 | P0 | có | ✅ 2026-12-06: S045-12a/b/c — `planOpeningRepair` / `applyOpeningRepair` + lệnh bảo trì, `main.ts` không còn gọi khi start; test [so-du-dau-ky-bao-tri](../../../apps/api/test/so-du-dau-ky-bao-tri.test.ts) 5/5, hướng dẫn [NANG-CAP-SO-DU-DAU-KY](../../ops/NANG-CAP-SO-DU-DAU-KY.md); còn phép thử G3: khởi động thật qua `main-uar.ts` không ghi sổ (B3b) <!-- [2026-12-06 04:55 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-12 xong --> |
| S045-13 | B4: đối soát P01–P12 runtime cũ ↔ UAR, tiêm lỗi; AT-27 {tong-hop} — **lane R làm thay lane I** (chủ dự án 2026-12-07, Q045-13) | B4 | P0 | có | ☐ |
| S045-14 | B5: diễn tập cài mới + nâng cấp trên bản sao DB, sao lưu / khôi phục, lùi / tiến; AT-28 — **lane R làm thay lane I** (chủ dự án 2026-12-07, Q045-13) | B5 | P0 | có | ⛔ bản sao DB (Q045-4) |
| S045-15 | B6: RC, canary, chuyển mặc định, gỡ runtime cũ khi không còn caller; bàn giao Open-Setup | B6 | P0 | có | 🟡 G5 ✅ chủ dự án 2026-12-07 (Q045-13) — có điều kiện: xong S045-20 / 21 / 22, B4 (S045-13) khớp sổ; canary ở `dev` trước, `main.ts` giữ làm đường lùi một bản <!-- [2026-12-08 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — G5: chủ dự án duyệt production cho B6 có điều kiện (2026-12-07) --> |
| S045-16 | B1/B3: móc migration của open-ketoan nhận cả nhãn nguồn `platform` (đường cũ) lẫn `core` (`createServer`): `runLast` của `0012` không được trượt khi đổi nhãn (M1 ở [MIGRATION-SOURCE-MAP](MIGRATION-SOURCE-MAP.md) §4); test hợp đồng cùng kế hoạch hai nhãn <!-- [2026-12-06 02:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-16: sửa M1, M-Q1 đề xuất (móc ở open-ketoan) --> | B3 | P0 | có | ✅ 2026-12-06 mã + test thuần (8 ca, đột biến đỏ); cài mới trên CSDL rỗng đường `main-uar.ts` vẫn phải chạy ở B3b (phép kiểm 3 của MIGRATION-SOURCE-MAP §6); M2 (nạp móc trước `createServer`) còn cho B3b |
| S045-17 | NT-UAR-4: module / `packages/kernel` khai `@bizcity/*` là `peerDependencies`, chỉ gốc repo ghim bản lõi; cổng đếm tệp nghiệp vụ (`modules/`, `phan-he/`, `packages/kernel/`) trong PR nâng lõi = 0 <!-- [2026-12-06 10:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — việc mới theo cổng nghiệm thu của chủ dự án --> | B3 | P1 | có | ☐ |
| S045-18 | NT-UAR-5: gói phát hành Open-Kế Toán độc lập theo khuôn open-silk UAR-AT-33 (#426): tarball + `SHA256SUMS` + manifest + SBOM CycloneDX, ảnh Docker gắn bản; cài mới và nâng cấp từ gói, không cần clone repo <!-- [2026-12-06 10:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — việc mới theo cổng nghiệm thu của chủ dự án --> | B6 | P1 | có | ☐ |
| S045-19 | Lên lõi open-silk 0.8.0-beta.11 (V4 CORS preflight; `@bizcity/cli` lõi có trong bản): một dòng URL ở 18 `package.json` + khoá; ghi số tệp nghiệp vụ bị chạm (số đo NT-UAR-4) <!-- [2026-12-07 08:49 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-19 (chủ dự án 07/12) --> | B3 | P0 | có | 🟡 2026-12-07: beta.11 đã phát hành (open-silk #480); NT-BH-086 / NT-BH-090 nhả theo quyết định chủ dự án; nhánh `feat/doi-nguon-0-8-beta-11` |
| S045-20 | Lock ở bước build / chạy: `docker/api.Dockerfile` sinh `bizcity.lock.json` sau khi build module (`node scripts/uar-lock.mjs`), chép vào ảnh; `main-uar.ts` hồ sơ `production` đọc lock, kiểm phía app bằng `computeLock` / `verifyLock` của lõi (lõi beta.7 chỉ so module truyền vào `createServer`, open-ketoan chưa truyền) — thiếu / lệch ⇒ không khởi động; readiness có mục `lock` <!-- [2026-12-08 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — G5: chủ dự án duyệt production cho B6 có điều kiện (2026-12-07) --> | B6 | P0 | có | ☐ chờ S045-11 phần 3 vào `dev` |
| S045-21 | Health trên đường UAR trả `bookMode`, `envLabel`, `bugReportUrl`, phiên bản bản dựng như đường cũ (B3-UAR-ENTRY §6) — giao diện không mất dải nhãn môi trường / nút báo lỗi <!-- [2026-12-08 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — G5: chủ dự án duyệt production cho B6 có điều kiện (2026-12-07) --> | B6 | P0 | có | ☐ |
| S045-22 | Worker / sự kiện chạy thật trên đường UAR (`events: true`): outbox dispatcher, đồng hồ, subscriber miền; không chạy hai dispatcher cùng lúc khi đối soát <!-- [2026-12-08 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — G5: chủ dự án duyệt production cho B6 có điều kiện (2026-12-07) --> | B6 | P0 | có | ☐ |

## Cổng

| Cổng | Điều kiện (đủ chữ ở [00 §4, §11](00-DAC-TA.md)) | Trạng thái |
|---|---|---|
| G0 | đo nền lặp lại được, kiểm kê có chủ, không lỗi nghiêm trọng chưa xử lý | 🟡 đo xong; còn chặn: RLS `supplier_items` + fixture số dư (S045-4). Khoá API `documents:write` mang quyền high: chủ dự án quyết **không chặn G0, ghi nợ cho @Thuy2k** (2026-12-05) |
| G1 | LOI-0.8 xong trên runtime cũ, build / typecheck / test không lỗi mới, sổ khớp nền | 🟡 B1a xong trên `dev` |
| G2 | lõi R2 beta (open-ketoan tách trước; UAR-05A open-cake parity **không còn là điều kiện** — Q045-8) <!-- [2026-12-06 01:05 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — G2: bỏ điều kiện UAR-05A parity theo chỉ đạo chủ (open-ketoan tách trước), Q045-8 đã chốt --> | ⛔ |
| G3 | UAR start trên DB test đã migrate, đủ module / API / MCP, ca âm (lock, băm, vai DB) | ☐ |
| G4 | AT-27 + B-AT-08…16 VERIFIED, 0 lệch sổ | ☐ |
| G5 | AT-28 + B-AT-17…23, khôi phục thật | ☐ |
| G6 | duyệt, chuyển mặc định, không còn runtime trùng | ☐ |

### Cổng nghiệm thu của chủ dự án — "tách UAR thành công" (NT-UAR)
<!-- [2026-12-06 10:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — chủ dự án đặt 5 điều kiện đánh giá tách UAR thành công (2026-12-06); hiện trạng đo trên dev 210bad0 -->

Chủ dự án đặt ngày 2026-12-06. PHASE-045 chỉ được coi là **xong** khi cả năm đạt; G6 không thay được cổng này. `v0.3.0-rc.1` (đường cũ vẫn mặc định) **không** thuộc cổng này.

| Mã | Điều kiện (lời chủ dự án) | Cách đo | Hiện trạng (dev 210bad0, 2026-12-06) | Việc / cổng |
|---|---|---|---|---|
| NT-UAR-1 | 100% runtime mặc định sử dụng UAR | Mọi lối khởi động gọi `main-uar` / `createServer`: `docker/api-entrypoint.sh`, `npm start`, `npm run dev`, `scripts/kiem-nang-cap.sh`, job / vòng sự kiện / đồng hồ; `git grep` không còn `dist/main.js` / `src/main.ts` | ❌ 0 / 4 — cả bốn còn `main.ts`. Thiếu V4 (CORS preflight, sửa ở lõi), `bookMode` / `envLabel` / `bugReportUrl` ở health; chưa kiểm vòng sự kiện + đồng hồ đêm (đang chạy ở `main.ts`) trên UAR | S045-15 · G6 |
| NT-UAR-2 | Hoàn thành manifest, lockfile và loại bỏ runtime cũ | `bizcity.app.json` có khối `runner`; `bizcity.lock.json` sinh ra, khớp băm module; xoá `main.ts`, cờ `coreHealth` / `withAuth` của `assembleApp`, đường cũ trong `kiem-nang-cap.sh` | 🟡 manifest có (`bizcity.app.json`, `bizcity.module.json` từng module); `bizcity.lock.json` chưa có; runtime cũ còn | S045-11 · S045-15 |
| NT-UAR-3 | Đối soát kế toán trước và sau chuyển đổi: 0 sai lệch | Cùng bản sao ẩn danh dữ liệu thật: chạy đường cũ rồi UAR; so số dư theo tenant / sổ / tài khoản, sổ cái, kỳ khoá, tồn / giá vốn, outbox (`accounting-baseline.json`, `scripts/doi-chieu-ke-toan.sql`) ⇒ 0 dòng lệch | ❌ chưa làm — chờ bản sao (Q045-4; script ẩn danh: dòng CLAIMS AN-DANH-CSDL) | S045-13 · S045-14 · G4 · G5 |
| NT-UAR-4 | Nâng cấp OpenSilk mà không phải sửa mã nghiệp vụ | PR nâng lõi chạm 0 tệp dưới `modules/`, `apps/*/src/phan-he/`, `packages/kernel/` | 🟡 beta.2 (zod 4) chạm 180 tệp nghiệp vụ; beta.3 → beta.7 mỗi lần chạm đúng 12 `package.json` (ghim bản `@bizcity/*` của module / kernel), 0 tệp mã | S045-17 |
| NT-UAR-5 | Phát hành được artifact Open-Kế Toán độc lập | Gói cài được không cần repo (tarball + `SHA256SUMS` + manifest + SBOM; ảnh Docker gắn bản); cài mới + nâng cấp từ gói trên máy sạch | ❌ `v0.2.0` chỉ có `evidence.txt`, `SCOREBOARD.md`, `SHA256SUMS` | S045-18 |

## Câu hỏi cho chủ dự án

| ID | Câu hỏi | Đề xuất | Trả lời |
|---|---|---|---|
| Q045-1 | Tên mới cho gói `@bizcity/*` cục bộ (`kernel`, `mua-hang-domain`, …) | `@ketoan/*`, cùng họ `@ketoan/ledger-port` đã merge | ✅ chủ dự án 2026-12-05: đồng ý theo đề xuất |
| Q045-2 | Người giữ fixture và ký đối soát kế toán | @Thuy2k | ✅ chủ dự án 2026-12-05: đồng ý theo đề xuất |
| Q045-3 | Ngân sách hiệu năng (startup, p95, RSS) | không tăng quá 10% so nền B0, chốt trước khi đo | ✅ chủ dự án 2026-12-05: đồng ý theo đề xuất |
| Q045-4 | Quyền dùng bản sao DB thật cho B5 | bản sao đã che dữ liệu, máy cô lập, không đưa lên GitHub | ✅ chủ dự án 2026-12-05: đồng ý theo đề xuất |
| Q045-5 | Luồng item thứ sáu cho fixture B4 (P05) | lấy theo 6 vòng đời vàng của UIF (open-silk); không tự đặt phân loại | ✅ chủ dự án 2026-12-05: đồng ý theo đề xuất |
| Q045-6 | Cửa sổ canary / cutover, RPO / RTO | chốt khi qua G4 | ✅ chủ dự án 2026-12-05: đồng ý theo đề xuất |
| Q045-7 | 13 phép thử đỏ có sẵn trên main (3 ca bảo mật / chẩn đoán: authz-manifest, diagnostics health/ready, conformance-engine) có chặn G0 không | chặn cho tới khi người của open-ketoan đọc ra nguyên nhân; 10 ca còn lại ghi nợ, không chặn | ✅ chủ dự án 2026-12-05: đồng ý theo đề xuất |
| Q045-8 | Bỏ UAR-05A (open-cake parity) khỏi điều kiện G2 để open-ketoan chạy trên Runner trước <!-- [2026-12-06 01:05 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — Q045-8 --> | đồng ý: open-cake chạy tiếp ở repo của nó, không chặn G2; rủi ro lỗi Runner lộ ở open-ketoan trước được giảm bằng B3 song song, B4 / B5 trên bản sao DB, G4 / G5 giữ nguyên ([50-CHIA-LANE](50-CHIA-LANE.md) §1) | ✅ chủ dự án 2026-12-06: đồng ý ("mục tiêu là để open-ketoan tách trước"; "đồng ý và tiếp") |
| Q045-9 | Bản cũ (`main.ts`) còn tự sửa số dư đầu kỳ lúc start trong thời gian chuyển đổi không? | không: bỏ lời gọi khi lệnh bảo trì có; chạy lệnh một lần cho CSDL cũ ([thiết kế §6](S045-12-BAO-TRI-SO-DU-DAU-KY.md)) | ✅ chủ dự án 2026-12-06: đồng ý theo đề xuất |
| Q045-10 | Ai được phê duyệt apply sửa số dư đầu kỳ? | chủ đơn vị hoặc kế toán trưởng của chính đơn vị | ✅ chủ dự án 2026-12-06: đồng ý theo đề xuất |
| Q045-11 | Tên lệnh bảo trì | `bizcity maintenance opening-repair` | ✅ chủ dự án 2026-12-06: đồng ý theo đề xuất |
| Q045-12 | Sửa tại chỗ `phan-he/ke-toan/sua-so-du-cu.ts` (tách hai hàm) có được không, hay chuyển sang `modules/` ngay? | sửa tại chỗ (ADR-0024 §3); chuyển cả phân hệ là đợt khác | ✅ chủ dự án 2026-12-06: đồng ý theo đề xuất |
| Q045-13 | Duyệt production cho B6 (chuyển UAR làm runtime mặc định, gỡ runtime cũ)? <!-- [2026-12-08 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — G5: chủ dự án duyệt production cho B6 có điều kiện (2026-12-07) --> | ghi duyệt, làm đủ điều kiện rồi mới chuyển: S045-20 / 21 / 22; B4 đối soát sổ khớp; B4 / B5 lane R làm thay lane I; canary ở `dev` trước, `main.ts` giữ làm đường lùi một bản | ✅ chủ dự án 2026-12-07: đồng ý theo đề xuất |

## Nhật ký

- 2026-12-07 20:49: <!-- [2026-12-07 08:49 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — nhật ký 07/12 --> `v0.3.0` phát hành (đường cũ mặc định, không thuộc cổng NT-UAR). Lõi: V4 CORS preflight đã merge (open-silk #465), `@bizcity/cli` có trong 0.8.0-beta.10. Chủ dự án: phát hành beta.11 có V4 rồi nâng open-ketoan beta.7 → beta.11 ⇒ thêm S045-19. NT-UAR đo lại: -1 vẫn 0/4, -2 🟡, -3 ❌, -4 🟡 (tụt 3 bản lõi), -5 ❌. Lộ trình tiếp chung với app mỏng: [PHASE-046 §Tiến độ · lộ trình tiếp](../PHASE-046-APP-MONG/README.md#tiến-độ--lộ-trình-tiếp).

- 2026-12-06 22:38: <!-- [2026-12-06 10:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — nhật ký --> chủ dự án đặt cổng nghiệm thu NT-UAR-1…5 ("tách UAR thành công"); thêm S045-17 (nâng lõi không chạm nghiệp vụ), S045-18 (artifact độc lập).
- 2026-12-06: chủ dự án muốn open-ketoan tách trước open-cake. Sửa G2 (bỏ điều kiện UAR-05A parity), thêm Q045-8, chia lane ở [50-CHIA-LANE](50-CHIA-LANE.md); trả chỗ dòng W0 + B0 (S045-1…3 xong, S045-4 chuyển dòng riêng cho @Thuy2k).
- 2026-12-05 23:54: <!-- [2026-12-05 11:54 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B3 bắt đầu trước G0 (chỉ đạo chủ) -->chủ dự án: (1) bỏ qua việc sửa quyền khoá API `documents:write` trong UAR-05B, ghi nợ cho @Thuy2k — lưu ý dòng giữ chỗ DON-LOI-804 (lane R, `fix/don-loi-804`) đang khai sửa đúng việc này, hai bên cần thống nhất người làm; (2) code B3 trở đi ngay. Tách hai bước: **B3a** tách `buildApp` → `assembleApp` (không thêm gói), **B3b** thêm `@bizcity/server` 0.8.0-beta.3 + `main-uar.ts` sau khi dòng đợt B bước 2 trả `package-lock.json`. B3 chạy trước G0 / G1 nên chỉ là **bản thử song song**: entrypoint cũ vẫn mặc định, không RC, không production (đặc tả §4 B2 "prototype B3 sớm").
- 2026-12-05: mở phase (S045-1), #926 đã merge. Chủ giao lane R. B1a, đợt B bước 1 đã vào `dev` từ trước.
- 2026-12-05: chủ dự án giao hai lỗi chặn G0 (RLS `supplier_items`, khoá API `documents:write` mang quyền high) cho @Thuy2k; lane R không sửa (ngoài phạm vi UAR-05B). G0 chờ hai việc này + fixture số dư.
- 2026-12-05: chủ dự án đồng ý theo đề xuất cả Q045-1…7 (Q045-7: 3 ca bảo mật / chẩn đoán chặn G0 tới khi có nguyên nhân; 10 ca còn lại ghi nợ). Lưu ý: Q045-1, Q045-4, Q045-6 còn việc làm thật (đổi tên gói; bản sao DB; cửa sổ chuyển đổi) — đồng ý hướng, chưa phải đã làm.
- 2026-12-05 (B0): đo trên `dev` `db6b5218`. Build ✅. Typecheck 1 lỗi có sẵn (test NT-BH-093). Test xong: 13 phép thử đỏ ở 11 tệp / 3.445, y hệt trên main 0.7.8 (không do #915). Bề mặt: 996 route + 606 action. Phát hiện: `suaSoDuDauKyCu` ghi sổ mỗi lần khởi động (BOUNDARY-INVENTORY §4). Cổng G0 chưa đạt (còn test đầy đủ, fixture số dư).
