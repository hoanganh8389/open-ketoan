# PHASE-045 · B4 — đối soát runtime cũ ↔ UAR (S045-13)
<!-- [2026-12-08 06:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4: chia bước nhỏ; B4a giữ chỗ + thiết kế (R-FLOW-2). Lane R làm thay lane I (Q045-13) -->

Đặc tả gốc: [00-DAC-TA §B4](00-DAC-TA.md) (P01–P12, cổng G4). Tài liệu này chia B4 thành các bước, mỗi bước một PR dùng được, không nới tiêu chí G4.

## 0. Chia bước

| Bước | Nội dung | Phủ nhóm | Phụ thuộc |
|---|---|---|---|
| **B4a** | Chạy **toàn bộ bộ test API hiện có** trên đường UAR (`createKetoanServer`) và trên đường cũ (`buildApp`), cùng mã, mỗi đường một CSDL test sạch; so **từng ca** (đạt / hỏng / bỏ qua). Cùng bất biến sổ `assertLedgerInvariant` (setup.ts) chạy sau mỗi tệp ở cả hai đường | P01–P11 ở mức các test đang có | không (fixture S045-4 không cần cho bước này) |
| B4b | Đối soát tác động CSDL: cùng kịch bản trên hai CSDL, so digest đã chuẩn hoá (sổ cái, sổ phụ, chứng từ, tồn / giá vốn, outbox, audit) — allowlist trường kỹ thuật | P01–P06, P10–P11 | fixture S045-4 (`accounting-baseline.json`) |
| B4c | Tiêm lỗi P12 trên đường UAR: CSDL timeout, kill giữa / sau commit trước publish, worker khởi động lại, migration hỏng, module thiếu, lock hỏng (đã có ở S045-20), readiness hỏng | P07, P10, P12 | B4a |
| B4d | Tổng hợp AT-27, bảng P01–P12 có bằng chứng, G4 | tất cả | B4a–c |

## 1. B4a — bộ test API trên hai đường (thiết kế)

**Sự thật đo được (dev 910d7268):** 480 tệp `apps/api/test/*.test.ts`; 427 tệp dựng app qua `setupTenant()` → `buildApp()` trong `helpers.ts`; 88 tệp có gọi `buildApp` (một phần trong số đó gọi trực tiếp). Sau mỗi tệp, `setup.ts` kiểm bất biến sổ (`assertLedgerInvariant`).

**Làm gì:**

| # | Việc | Tệp |
|---|---|---|
| 1 | `helpers.ts`: một hàm dựng app `appForTest()` — mặc định `buildApp()` như hiện tại; khi cấu hình vitest cấp `inject('ketoanRuntime') === 'uar'` thì `(await createKetoanServer({ logger: false, profile: 'dev', events: false })).app`. `setupTenant()` dùng hàm này. Không thêm biến môi trường (SC-CON-7) | `apps/api/test/helpers.ts` |
| 2 | `vitest.uar.config.ts`: kế thừa `vitest.config.ts`, thêm `test.provide: { ketoanRuntime: 'uar' }` | `apps/api/vitest.uar.config.ts` (mới) |
| 3 | `scripts/b4-parity.mjs`: chạy hai lượt (mỗi lượt một CSDL `…_test_b4_cu` / `…_test_b4_uar` tạo mới), đọc báo cáo JSON của vitest, so từng ca theo `tệp › tên`: **hồi quy** = đạt ở đường cũ mà hỏng ở UAR; liệt kê tệp chưa đi qua UAR (gọi `buildApp` trực tiếp). Ghi `evidence/b4a-parity.json` (commit, thời điểm, số ca mỗi bên, danh sách hồi quy, danh sách chưa phủ). Thoát 1 khi có hồi quy | `scripts/b4-parity.mjs` (mới), `docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/evidence/b4a-parity.json` |
| 4 | Mỗi hồi quy: sửa ở open-ketoan nếu do app (giữ chỗ riêng nếu ngoài phạm vi), hoặc ghi khoảng trống lõi cho lane R open-silk; không tự đánh dấu đạt | tài liệu này §2 |

**Nghiệm thu B4a:** `node scripts/b4-parity.mjs` chạy hết hai lượt; `evidence/b4a-parity.json` có 0 hồi quy, hoặc mọi hồi quy được liệt kê với nguyên nhân và hướng xử lý (khi đó B4a chưa ĐẠT, chỉ có kết quả đo). Đột biến: cho `appForTest()` luôn trả `buildApp()` ⇒ bộ so báo lượt UAR không đi qua UAR. Canh bằng `apps/api/test/b4-duong-chay.test.ts` <!-- [2026-12-08 06:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B4a: thêm test canh vào phạm vi -->: app của `setupTenant()` trả thân health có `state` (của lõi) khi và chỉ khi lượt chạy là UAR; bộ so đòi ca này đạt ở cả hai lượt.

**Ngoài phạm vi B4a:** fixture số dư (S045-4); digest CSDL (B4b); tiêm lỗi (B4c); sửa nghiệp vụ.

## 2. Kết quả
<!-- [2026-12-09 05:52 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4a: kết quả đo hai lần chạy toàn bộ, nguyên nhân từng hồi quy -->

**Kết luận B4a: CHƯA ĐẠT — có kết quả đo.** Bộ so chạy được trên toàn bộ bộ test; còn 3 nhóm hồi quy thật (bảng dưới), không nhóm nào là sai số sổ sách. Không tự đánh dấu đạt.

Mã (#1136, dev `c23db61e`): `apps/api/test/helpers.ts` (`appForTest()`, `testRuntime()`), `apps/api/vitest.uar.config.ts`, `apps/api/test/b4-duong-chay.test.ts`, `scripts/b4-parity.mjs`; bằng chứng `evidence/b4a-parity.json` (lần chạy 2).

| Lần | Gốc | Cũ đạt / tổng | UAR đạt / tổng | Hồi quy | Canh đường chạy |
|---|---|---|---|---|---|
| 1 | dev `910d7268` | 3505 / 3590 | 3529 / 3590 | 21 | đạt |
| 2 (`DATA_DIR` riêng mỗi lượt) | dev `910d7268` | 3500 / 3590 | 3540 / 3590 | 14 | đạt |

Mỗi lượt một CSDL tạo mới (`ketoan_test_b4_cu`, `ketoan_test_b4_uar`); 86 tệp gọi `buildApp` trực tiếp chưa đi qua UAR (liệt kê trong bằng chứng). Sau khi gộp `dev` mới (beta.12 + lượt B PHASE-046): chạy thử canh + 3 tệp, 26 / 26 cả hai đường.

**Hồi quy và nguyên nhân (lần 2):**

| # | Ca | Nguyên nhân | Loại | Hướng xử lý |
|---|---|---|---|---|
| H1 | `diagnostics` › health/ready (L1) | Trên UAR lõi giữ `/system/health/ready` (B3b phần 1, `coreHealth`): trả `{ ok, state, checks }`, không bọc `data`, không mã `NOT_READY`; trước `handle.start()` trạng thái `CREATED` ⇒ 503 | khác hợp đồng | Chủ dự án chọn: lõi trả khuôn `BIZCITY-API-v1` (lane R open-silk), hoặc sửa hợp đồng + test theo khuôn lõi. Bộ so không gọi `start()` (không mở cổng) — có thể thêm khi chọn hướng |
| H2 | `self-service` › phiên bản ở `/system/health` | Cùng gốc H1: health của lõi `{ ok, state, core }`, không `data.version / kernel / standard`. Phiên bản đã có ở `GET /system/info` (S045-21) trên cả hai đường | khác hợp đồng | Test đọc `/system/info`, hoặc theo quyết định ở H1 |
| H3 | `nt-bh-094` (3 ca, bỏ qua vì `beforeAll` hỏng) | Tệp gọi `vi.resetModules()` trước `setupTenant()`; đường UAR nạp động đồ thị app ⇒ app đăng ký lại vào sổ của lõi (sổ của tiến trình): `okti_`, rồi subscriber `catalog.notify-sales` | chỉ trong test | Nhóm bán hàng: dựng app trước `vi.resetModules()` hoặc tách các ca nạp lại module ra tệp riêng. Thử cờ cài đặt theo tiến trình ở `@ketoan/legacy`: lỗi chỉ dời sang subscriber ⇒ không sửa ở app |

**Không phải hồi quy (đã kiểm lại từng tệp, cả hai đường đạt khi chạy riêng):**
- Lần 1 `thu-vien-su-dung`: nhật ký chạy của lõi (số đếm thư viện) ghi tệp theo mã đơn vị dưới `DATA_DIR`; CSDL mới cấp lại cùng mã đơn vị ⇒ lượt UAR đọc cả dòng của lượt cũ. Sửa ở bộ so: mỗi lượt một `DATA_DIR` mới. Không phải lộ dữ liệu giữa đơn vị.
- Lần 1 `doi-tuong-cha-con`, `form-mua-gon`, `integrity-checks`, `nt-bh-003`; lần 2 `nt-bh-050`, `so-hop-dong-dau-cach`, `uar-readiness`: hết giờ `beforeAll` / tiến trình test thoát giữa chừng khi máy quá tải.

**Đỏ ở cả hai đường (có sẵn trên dev, không thuộc B4):** `nt-bh-100-qua-vuot` (6 ca: route `/m/pos/promo/gift-check`, `/m/pos/reports/promo-changes` không có), `phan-he` (quyền `kho:dieu-chinh-*` chưa đăng ký khi chỉ bật Mua hàng), `sdk-modules.contract` (pos: 83 / 85 action), `uar-events` (hết giờ khi chạy cả bộ; chạy riêng đạt).

**Ghi nhận cho lane R open-silk:** trên UAR có một lệnh `UPDATE` chạy nền sau khi đóng CSDL (`driver has already been destroyed`, không làm hỏng ca nào).

**H1 / H2 đã xử lý (S045-13 H)** <!-- [2026-12-09 09:24 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 H xong: H1/H2 đã xử lý (open-silk beta.13 #541, open-ketoan #1159) -->

- Chủ dự án chọn 09/12: lõi trả khuôn `BIZCITY-API-v1`. open-silk #538 (trong 0.8.0-beta.13, #541): `/system/health` trả `{ ok, data: { status, state, kernel, … } }`, `/system/health/ready` khi chưa sẵn sàng trả 503 `error.code = NOT_READY`; app thêm trường riêng bằng `createServer({ healthInfo })`.
- open-ketoan #1159 (dev `cf817ee5`): ghim lõi beta.13; `createKetoanServer` truyền `healthInfo` (`bookMode`, `envLabel`, `bugReportUrl`, `BUILD_VERSION`); `appForTest()` gọi `handle.start()` cổng ngẫu nhiên như chạy thật; test `diagnostics`, `uar-info`, `b4-duong-chay` đọc thân mới.
- Đo lại (`b4-parity --files` 7 tệp: diagnostics, self-service, uar-info, b4-duong-chay, uar-main, uar-readiness, observability): cũ 25 / 25, UAR 25 / 25, hồi quy 0.
- Lệnh `UPDATE` chạy nền ghi nhận ở trên: nguồn là lõi `core/auth` ghi `last_used_at` của khoá API bằng `void db.updateTable(…).execute()` không `.catch`; test đóng CSDL ngay sau yêu cầu dùng khoá cuối ⇒ unhandled rejection, làm canh `self-service` đỏ khi chạy riêng. Có sẵn cả trên ghim beta.12, không do S045-13 H. Sửa ở lane R open-silk (thêm `.catch`), vào bản lõi sau.

**Tiếp theo:** ~~H1 / H2 chờ quyết định khuôn health~~ (đã xử lý, trên); H3 báo nhóm bán hàng. B4b (digest CSDL) cần fixture S045-4.

## 3. B4c — tiêm lỗi P12 trên đường UAR (thiết kế)
<!-- [2026-12-10 12:38 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4c: đối chiếu phủ P12 hiện có, chia ba bước -->

**Phủ hiện có (đã đọc thân từng test).** Phần lớn lỗi P12 đã có test ở lõi (open-silk: `at25-outbox`, `at19-migrate`, `at07-boot`, `server-production`, `module-lifecycle-uar`, `server.test` readiness) nhưng chạy trên app mẫu, không phải open-ketoan. Phía open-ketoan:

| # | Lỗi | Đã có | Thiếu trên UAR với app open-ketoan |
|---|---|---|---|
| 1 | CSDL timeout | không test nào (chỉ `SET LOCAL statement_timeout` ở ghi thử kernel) | cả |
| 2 | Crash giữa giao dịch | `events.test` (rollback ⇒ 0 outbox, không qua app) | ngắt kết nối giữa lúc ghi sổ |
| 3 | Crash sau commit trước publish | `fl-retry-sau-commit-mat-ack` (chỉ đường cũ, `buildApp`) | qua `appForTest()` + `events:true` |
| 4 | Worker khởi động lại | `uar-events` (dừng êm, UAR) | dừng đột ngột |
| 5 | Migration / hook hỏng | chỉ lõi | readiness `UAR_SCHEMA_PENDING` ⇒ 503 với app |
| 6 | Thiếu module | lõi; app chỉ hàm `decideLoad` | `createKetoanServer` chưa truyền `modules` cho lõi ⇒ mã `UAR_MODULE_*` chưa thể bắn |
| 7 | Lock hỏng | `uar-lock-check`: hỏng / lệch ở mức hàm; chỉ "thiếu" qua `createKetoanServer` | hỏng, lệch qua `createKetoanServer` |
| 8 | Readiness hỏng | `uar-main` chỉ đường vui | `ketoan.l1` hỏng ⇒ 503 `NOT_READY` |

**Chia bước (mỗi bước một PR dùng được, không nới G4):**
- **B4c-1 — khởi động và sẵn sàng** (mục 7, 8): tệp mới `apps/api/test/b4c-khoi-dong.test.ts`. (a) `createKetoanServer({ profile: production })` với lock hỏng ⇒ ném `UAR_LOCK_UNREADABLE`, lock lệch ⇒ `UAR_LOCK_DRIFT` nêu đúng mục, cả hai trước khi lắp server. (b) Readiness: tiêm một phép kiểm L1 mức `error` (`registerDiagnostics`, chỉ trong tiến trình test) ⇒ `/api/v1/system/health/ready` 503 `error.code = NOT_READY`, `checks[app:ketoan.l1]` hỏng; thay bằng bản đạt ⇒ 200 `ready`. Không đổi mã app.
- **B4c-2 — lỗi trong giao dịch ghi sổ** (mục 1, 2): `statement_timeout` / `lock_timeout` và `pg_terminate_backend` giữa lúc ghi chứng từ ⇒ 0 dòng sổ, 0 outbox, chứng từ không `posted`; gửi lại cùng khoá ⇒ ghi đúng một lần.
- **B4c-3 — outbox và worker** (mục 3, 4): ghi với `events:false`, dừng đột ngột, dựng lại `events:true` ⇒ `bizcity.ledger.entry.posted` giao đúng một lần, không ghi sổ lần hai; chuyển `fl-retry-sau-commit-mat-ack` sang `appForTest()`.
- Mục 5, 6 ghi vào B4d: cần `createKetoanServer` chạy migration / truyền `modules` cho lõi (việc của B6), không tiêm lỗi được khi đường đó chưa có.

**B4c-1 xong** <!-- [2026-12-10 12:52 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4c-1 vào dev -->: #1218 (dev `9877367c`), tệp `apps/api/test/b4c-khoi-dong.test.ts`. Lock hỏng ⇒ `UAR_LOCK_UNREADABLE`, lock lệch ⇒ `UAR_LOCK_DRIFT` qua `createKetoanServer` production, dừng trước khi lắp server. Kiểm L1 mức error ⇒ 503 `NOT_READY` (route công khai chỉ trả `fail`, `handle.readiness()` nêu mã); đạt lại ⇒ 200. Hai đường 17 / 17 (cùng b4-duong-chay, uar-lock-check, diagnostics, uar-main); đột biến bỏ tiêm ⇒ đỏ. P12 mục 7, 8 có bằng chứng trên UAR với app.

**B4c-2 xong** <!-- [2026-12-10 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4c-2: lỗi CSDL giữa giao dịch ghi sổ, ghim lõi beta.16 -->: #1232, tệp `apps/api/test/b4c-giao-dich.test.ts`. Một kết nối riêng khoá `ledger_entries` (SHARE) ⇒ POST /api/v1/documents đứng giữa giao dịch (đã có `backend_xid`, đã ghi dở); rồi `pg_cancel_backend` (57014, cùng mã `statement_timeout`) hoặc `pg_terminate_backend`. Cả hai đường, cả hai cách: trả 5xx, 0 chứng từ / 0 bút toán / 0 outbox, ready 200; gửi lại cùng khoá ⇒ ghi đúng một lần, bút toán bằng đối chứng; lần ba sổ không đổi — 3 / 3 mỗi đường. Tìm ra **L-202** ở lõi: kết nối rơi phát `error` không ai nghe ⇒ uncaughtException, máy chủ thật thoát tiến trình (pg-pool gỡ trình nghe khi cho mượn). Sửa ở open-silk #587, phát hành 0.8.0-beta.16; PR này ghim beta.16 (mượn ba tệp ghim của S046-17). P12 mục 1, 2 có bằng chứng trên UAR với app.

**B4c-3 xong** <!-- [2026-12-10 06:13 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4c-3: outbox và bộ giao sự kiện khi tiến trình chết -->: tệp `apps/api/test/b4c-outbox.test.ts`. Một subscriber dò ghi dấu vết bằng chính giao dịch giao (phát `test.b4c3.seen`, không dedupe ⇒ xử lý hai lần để lại hai dòng). (a) Subscriber đứng ở `pg_sleep` giữa giao dịch giao, đã ghi dấu vết; `pg_cancel_backend` hoặc `pg_terminate_backend` ⇒ lượt giao báo một lần thử hỏng, dấu vết bị huỷ, việc giao còn `pending` (1 lần thử, chưa `consumed_at`, có `last_error`), sổ không đổi, ready 200; lượt sau ⇒ xử lý đúng một lần; lượt nữa ⇒ không gì. (b) Ghi chứng từ khi không có bộ giao nền (như tiến trình chết sau commit, trước khi giao), rồi dựng `startEventRuntime` của lõi ⇒ việc tồn giao đúng một lần, không ghi sổ lần hai. 3 / 3 mỗi đường. `fl-retry-sau-commit-mat-ack` dựng app qua `appForTest()`: 5 / 5 mỗi đường. **Khác thiết kế:** (b) dựng thẳng `startEventRuntime` — chính hàm `main.ts` (đường cũ) và `createServer({ events: true }).start()` (UAR) gọi — thay vì dựng server UAR thứ hai, vì `handle.close()` của lõi đóng pool CSDL dùng chung của tiến trình test. Ca ngắt kết nối cần L-202 (beta.16). P12 mục 3, 4 có bằng chứng trên UAR với app.

## 4. B4b — đối soát tác động CSDL trên fixture S045-4
<!-- [2026-12-10 06:13 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4b: kết quả trên fixture S045-4 lát 1 -->

**Kết quả: đạt trên phạm vi fixture lát 1.** Tệp `apps/api/test/s045-4-fixture.test.ts` (#1295, #1300 vào `dev`), fixture `evidence/fixtures/s045-4-thang-10.json`.

- **Oracle kế toán (S045-4):** một chi nhánh, tháng 10/2026 — mua chịu hai lần, bán thu tiền mặt, bán ghi nợ, thu nợ, trả NCC, khách trả lại, tính giá vốn bình quân tháng. Số mong đợi tính tay (mục `derivation`): số dư 9 tài khoản, công nợ theo đối tượng, tồn và giá trị tồn, thuế, giá vốn, số chứng từ, số sự kiện. Đạt trên cả hai đường; đột biến một số ⇒ đỏ.
- **So hai đường (B4b):** chụp 10 bảng của đơn vị (`accounting_events`, `ledger_entries`, `ledger_lines`, `ledger_balances_daily`, `inventory_movements`, `inventory_costs`, `debt_items`, `tax_invoices`, `event_outbox`, `posting_log`), bỏ cột kỹ thuật (id, `*_id`, `*_at`, uid, trace, payload, data, seq, dedupe, actor), ngày cắt về `YYYY-MM-DD`, sắp dòng. Digest ghi từ đường cũ `5cbdd6d2…e9b7`; đường cũ chạy hai lần và UAR cho cùng digest, từng bảng cùng số dòng.
- **Chưa phủ (lát sau, cần người ký Q045-2 chọn thứ tự — checklist "Cần hỏi Thủy"):** kỳ khoá / kết chuyển 911 (P02), nhiều chi nhánh + chuyển kho giữa nhóm giá, lô / serial (P04), huỷ / bỏ ghi chứng từ để đo audit (P03, P11), sáu luồng item (P05). Người ký đối soát chưa xác nhận số mong đợi.

## 5. B4d — tổng hợp P01–P12, AT-27, nhận định G4
<!-- [2026-12-10 10:17 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4d: bảng bằng chứng P01–P12 trên đường UAR với app, nhận định G4 -->

Mức: **VERIFIED** = có test chạy trên cả hai đường (cũ / UAR) với app open-ketoan, đạt, có đột biến hoặc đối chứng chứng minh test bắt được lỗi; **PARTIAL** = có bằng chứng nhưng chưa phủ đủ phạm vi của nhóm; **BLOCKED** = chưa đo được vì thiếu điều kiện (ghi rõ). Bằng chứng chung cho mọi nhóm: B4a — cả bộ test API trên hai đường, so từng ca (lần 3, dev `2c61477e`, lõi 0.8.0-beta.16: cũ 3 649 / 3 702, UAR 3 645 / 3 702 — bảng dưới).

| Nhóm | Nội dung (00-DAC-TA §P) | Bằng chứng | Mức | Còn thiếu |
|---|---|---|---|---|
| P01 Posting | Nợ = Có, một người ghi, chỉ thêm, đảo đúng, không ghi đôi | `assertLedgerInvariants` (setup.ts) sau MỌI tệp ở cả hai đường (LEDGER_BALANCED, BALANCES_DAILY, REVERSED_ONCE, ORPHAN, EVENT_POSTED_VERSION); fixture S045-4 số dư tính tay (§4); B4c-2 gửi lại ghi đúng một lần | VERIFIED | — |
| P02 Period | kỳ mở / khoá, ghi lùi ngày, kết chuyển, 911 | `closing`, `closing-controls`, `closing-dims` (B4a cả hai đường); fixture S045-4 lát 2 (#1334): kết chuyển 52131 → 51111, 511 / 632 → 911, 911 → 4212 (lãi 108.000) và khoá kỳ ⇒ phiếu sau khoá bị `PERIOD_LOCKED`, số tính tay, đạt hai đường, đột biến ⇒ đỏ | PARTIAL | ghi lùi ngày có quyền, mở khoá có lý do, kết chuyển nhiều tháng / nhiều chi nhánh trong fixture; người ký Q045-2 |
| P03 Documents | nháp → duyệt → ghi → huỷ / đảo; phiên bản, liên kết, audit, truy ngược | test chứng từ / phiên bản trong B4a; fixture: `accounting_events`, `posting_log` cùng digest hai đường (§4); S045-4 lát 3 (#1336): huỷ phiếu chi ⇒ một bút toán đảo trỏ về gốc, phần ròng 0, `posting_log` cancel, sự kiện `bizcity.ledger.entry.reversed`, huỷ lần nữa không đổi — số tính tay, hai đường, đột biến ⇒ đỏ | PARTIAL | luồng nháp → duyệt và bỏ ghi (unpost) trong fixture; người ký Q045-2 |
| P04 Mua / bán / kho | nhập, bán, trả, chuyển; tồn, lô / serial, giá vốn, đối soát kho – sổ | fixture S045-4: tồn 16 × 73.000 = số dư 1561, giá vốn tháng, trả lại theo giá tháng bán; `inventory_movements` + `inventory_costs` cùng digest; golden trả hàng / chuyển kho trong B4a; S045-4 lát 4 (#1340): hai chi nhánh, hai nhóm tính giá, chuyển kho định giá theo nhóm gửi, giá vốn từng nhóm, 1579 / 13681 về 0 — số tính tay, hai đường, đột biến ⇒ đỏ | PARTIAL | lô / serial, FIFO / FEFO, nhận lệch / một phần trong fixture; người ký Q045-2 |
| P05 6 luồng item | fixture theo loại nghiệp vụ hiện có | UIF-U4 (#1297, phiên khác): đường vàng 8 loại `ketoan.*` | PARTIAL | sáu luồng trên fixture kế toán có số mong đợi; người ký Q045-2 |
| P06 AR / AP / Cash / Tax | công nợ, thanh toán, đối trừ, thuế, làm tròn | fixture S045-4: công nợ theo đối tượng (1311 / 3312), thuế đầu ra / đầu vào; `debt_items`, `tax_invoices` cùng digest; S045-4 lát 5 (#1341): đối trừ tự động từng đối tượng, phần còn lại = số dư công nợ theo đối tượng; lát 6 (#1345): một hoá đơn bốn thuế suất (8 / 10 / 5 % / không chịu thuế), thuế 33311 / 1331 theo mã, tổng hoá đơn — số tính tay, hai đường, đột biến ⇒ đỏ | PARTIAL | làm tròn khi app tự tính thuế, hoá đơn điện tử sandbox |
| P07 Idempotency | gửi lại cùng khoá / khác nội dung, đồng thời, giao trùng, chạy tiếp sau sập | `fl-retry-sau-commit-mat-ack` (hai đường, #1311): 5 lượt đồng thời, mất ACK, khoá mới cùng đơn, khác nội dung ⇒ 409; B4c-2 gửi lại sau lỗi giữa giao dịch; B4c-3 giao lại sau sập ⇒ một lần | VERIFIED | — |
| P08 Isolation | đơn vị / site / sổ / chi nhánh, RLS, truy cập chéo | `tenant-isolation` và các ca "đơn vị khác không thấy" trong B4a cả hai đường | PARTIAL | ca âm cấp site (nhiều site) trên UAR |
| P09 Interfaces | REST, MCP, action, lỗi, quyền, tắt module, bề mặt hợp đồng | `api-surface` lõi (AT-10) + bản chụp bề mặt app (evidence/api-surface.json); test action / MCP trong B4a | PARTIAL | C-4 `sdk-modules.contract` đã sửa sau lần chạy này (#1337); L-205: lượt bị từ chối ở bước kiểm dữ liệu không soi được trên UAR; MCP / sự kiện / job chưa chụp (S045-4 B1) |
| P10 Events | outbox sau commit, rollback không phát, thứ tự, thử lại, dedupe, worker drain, phục hồi tồn | B4c-3 (#1311): huỷ / ngắt giữa giao dịch giao ⇒ còn chờ, lượt sau đúng một lần; dựng lại bộ giao ⇒ tồn giao một lần; `events`, `uar-events` trong B4a | VERIFIED | — |
| P11 Audit / Security | actor, correlation, bằng chứng, nhật ký, che, HMAC, từ chối không tác dụng phụ | `audit-in-action`, `evidence`, `evidence-seal`, `e2-*-audit` trong B4a; fixture lát 2: đúng một nhật ký `closing.run`; lát 3: một `document.cancel` có lý do | PARTIAL | nhật ký khoá / mở kỳ, bỏ ghi; HMAC / webhook trên UAR |
| P12 Faults | 1 timeout CSDL, 2 sập giữa giao dịch, 3 sập sau commit trước phát, 4 worker khởi động lại, 5 migration / hook hỏng, 6 thiếu module, 7 lock hỏng, 8 readiness hỏng | B4c-1 (7, 8), B4c-2 (1, 2), B4c-3 (3, 4) — hai đường; tìm ra và sửa ở lõi L-202 (beta.16), L-204 (beta.18) | PARTIAL | 5, 6: `createKetoanServer` chưa chạy migration / chưa truyền `modules` cho lõi (B6) |

**AT-27 (cổng hồi quy open-ketoan): CHƯA VERIFIED — còn 3 nhóm lệch giữa hai đường (bảng "B4a lần 3" dưới), trong đó một lỗi thật của lõi (L-205).**

**Nhận định G4: CHƯA ĐẠT.** Điều kiện G4 (00-DAC-TA §G4): 0 sai lệch bất biến, 0 hồi quy mới, 0 ghi đôi, 0 rò chéo đơn vị, 0 mất dữ liệu, AT-27 VERIFIED, mọi phép kiểm kế toán bắt buộc đạt. Đã có: bất biến sổ đạt sau mọi tệp ở cả hai đường, không ghi đôi (P01, P07), không mất dữ liệu khi lỗi giữa chừng (P12 1–4). Chưa có: 0 hồi quy mới (còn L-205 và hai chỗ chỉ thuộc test), fixture bốn lát (kết chuyển + khoá kỳ, huỷ, hai chi nhánh có), đối trừ công nợ có; còn thiếu lô / serial, sáu luồng item, người ký Q045-2 chưa xác nhận số mong đợi, P12 mục 5–6 chờ B6. Không dùng tỉ lệ % ca đạt để bù các mục trên.

**B4a lần 3 — cùng bản lõi với bảng trên** <!-- [2026-12-11 12:43 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4d: B4a chạy lại cả bộ trên lõi beta.16 -->

Gốc: `dev` `2c61477e`, lõi 0.8.0-beta.16, mỗi đường một CSDL tạo mới, máy đang chạy song song hai bộ test của phiên khác. Bằng chứng `evidence/b4a-parity.json`.

| | Tệp đạt / tổng | Ca đạt / tổng | Ca hỏng |
|---|---|---|---|
| Đường cũ | 493 / 504 | 3 649 / 3 702 | 7 |
| UAR | 492 / 504 | 3 645 / 3 702 | 6 |

Bộ so báo 36 ca "đạt ở cũ, không đạt ở UAR". Phân loại sau khi chạy lại riêng 8 tệp (cũ 44 / 44, UAR 38 / 44):

| Nhóm | Số ca | Nguyên nhân | Loại | Xử lý |
|---|---|---|---|---|
| `b4c-giao-dich`, `b4c-outbox`, `s045-4-fixture` | 7 | tên ca chứa "(đường cu)" / "(đường uar)" ⇒ bộ so không ghép được khoá; cả hai đường đều đạt | lỗi bộ so | bỏ hậu tố đường khỏi khoá so trong `scripts/b4-parity.mjs` |
| `nguoi-tao-su-viec`, `nt-bh-035`, `nt-bh-088`, `nt-mh-055`, `reference-documents` | 23 | `beforeAll` hết giờ khi máy quá tải; chạy riêng đạt cả hai đường | máy thử | không |
| `nt-bh-094` | 3 | H3 (§2): `vi.resetModules()` trước `setupTenant()` | chỉ trong test | nhóm bán hàng |
| `preset` | 2 | test tự gọi `app.listen()`; `appForTest()` trên UAR đã mở cổng ⇒ "Fastify is already listening" | chỉ trong test | test dùng cổng đang mở nếu có |
| `ban-soi-loi` | 1 | **L-205 (lõi):** `@bizcity/server` gắn mã đơn vị vào span ở `preHandler`; lượt bị từ chối ở bước kiểm dữ liệu (400) dừng trước đó ⇒ Bàn soi không thấy. Đường cũ đã sửa ngày 09/12 (`preValidation`, #BAN-SOI-OKT) ở bản chép của app | lỗi thật, không phải số sổ | sửa ở open-silk, vào bản lõi kế tiếp |

Đỏ ở cả hai đường (có sẵn trên dev, không thuộc B4): xem `evidence/b4a-parity.json`. Không có ca nào lệch về số sổ; bất biến sổ (`assertLedgerInvariants`) đạt sau mọi tệp đã chạy ở cả hai đường.

**Việc còn lại để G4 đạt:** (1) L-205 vào bản lõi và open-ketoan ghim bản đó, rồi chạy lại B4a trên **cùng** bản lõi ấy; (2) sửa `preset`, bộ so; (3) người ký Q045-2 xác nhận bảy lát fixture (`evidence/fixtures/KY-DOI-SOAT.md`); (4) P12 mục 5–6 theo B6; (5) 92 tệp gọi `buildApp()` trực tiếp chưa chạy trên UAR — vào B6-3 (B3-UAR-ENTRY §12).

**B4a lần 4 — lõi 0.8.0-beta.19** <!-- [2026-12-11 10:59 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4d: B4a cả bộ trên lõi beta.19 (mang L-205) + chạy lại 3 tệp chưa xong -->

Gốc: commit `4efe895e` (dev `dda40f13` + ghim beta.19), cây sạch, mỗi đường một CSDL tạo mới, máy có phiên khác chạy song song. Bằng chứng: cả bộ `evidence/b4a-parity.json`; chạy lại `evidence/b4a-parity-beta19-ba-tep.json`.

| | Ca đạt / tổng | Ca hỏng | Bỏ qua |
|---|---|---|---|
| Đường cũ | 3 726 / 3 760 | 4 | 30 |
| UAR | 3 708 / 3 760 | 4 | 48 |

Bộ so: **FAIL — 21 "hồi quy"**, canh đạt. Cả 21 thuộc ba tệp **không chạy xong** ở lượt UAR, không có ca nào chạy xong mà ra số khác:

| Tệp | Số ca | Ở lượt UAR cả bộ | Chạy lại riêng (cả hai đường) |
|---|---|---|---|
| `preset` | 2 | cả tệp hỏng: `[vitest-worker]: Timeout calling "resolveId"` `@bizcity/module-sdk` sau 525 s ⇒ 2 ca "skipped" | đạt cả hai đường |
| `hang-viec` | 15 | "pending" (không có kết quả) | 14 / 15 đạt cả hai đường; T030-QUEUE-7 (3 000 phiếu, ngân sách 60 s) hết giờ **ở cả hai đường** khi máy bận — đạt ở lượt cũ cả bộ |
| `uar-events` | 4 | "pending" | đạt cả hai đường |

Chạy lại ba tệp: cũ 20 / 21, UAR 20 / 21, **hồi quy 0** (bộ so vẫn ghi FAIL vì tệp canh không nằm trong `--files` — đúng thiết kế).

So với lần 3 (beta.16): `ban-soi-loi` đạt cả hai đường ⇒ **L-205 đã sửa ở lõi, xác nhận trên app**; nhóm khoá so có hậu tố đường không còn lệch (bộ so đã sửa); `preset` "already listening" không còn (chạy riêng đạt trên UAR). Bốn ca hỏng ở cả hai đường là đỏ có sẵn trên dev (gồm B6-1 bản cũ, đã sửa ở #1429), không thuộc B4.

**Nhận định G4 trên beta.19: CHƯA ĐẠT.** Lượt cả bộ là FAIL và được giữ nguyên là FAIL (không đổi thành PASS vì lượt chạy lại đạt). Lượt chạy lại chỉ cho biết nguyên nhân là máy thử, không thay được lượt cả bộ. dev đã ghim **beta.20** (#1431) ⇒ lượt cả bộ kế tiếp chạy trên beta.20, máy không có bộ test song song; G4 chỉ nhận định trên lượt đó.

**Việc còn lại để G4 đạt (cập nhật):** (1) ~~L-205~~ xong ở beta.19; chạy lại B4a cả bộ trên beta.20, máy rảnh; (2) ~~`preset`, bộ so~~ xong; (3) ký Q045-2: chủ dự án 11/12 cho bỏ qua (G5, B5-DIEN-TAP §6) — G4 ghi theo cùng quyết định; (4) P12 mục 5–6 theo B6; (5) tệp gọi `buildApp()` trực tiếp (97 ở lượt này) — B6-3.

<!-- b4a-lan6:start -->
## 6. B4a lần 6 — chạy theo mẻ trên `dev` 6174fca1 (2026-12-12)
<!-- [2026-12-13 12:02 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13: B4a chạy theo mẻ, chạy tiếp được; mục này sinh từ tệp kết quả, cập nhật sau mỗi mẻ -->

Đường cũ: một lượt cả bộ (533 tệp) cộng mẻ chạy lại cho tệp mất vì tiến trình test chết. UAR: 55 tệp đạt đủ trong lượt cả bộ bị dừng (bằng chứng: dòng log từng tệp, số ca đạt khớp đường cũ), phần còn lại chạy theo mẻ 40 tệp trên CSDL mới.

| Mẻ UAR | Tệp | Ca đạt | Ca đỏ | Đạt ở đường cũ mà không đạt ở UAR |
|---|---|---|---|---|
| uar-001 | 40 | 266 | 1 | 0 |
| uar-002 | 40 | 246 | 0 | 0 |
| uar-003 | 40 | 217 | 0 | 0 |
| uar-004 | 40 | 242 | 1 | 1 |
| uar-005 | 40 | 314 | 0 | 0 |
| uar-006 | 40 | 214 | 0 | 0 |
| uar-007 | 40 | 209 | 1 | 0 |
| uar-008 | 40 | 216 | 0 | 0 |
| uar-009 | 40 | 237 | 1 | 0 |
| uar-010 | 40 | 315 | 0 | 0 |
| uar-011 | 40 | 227 | 1 | 1 |
| uar-012 | 38 | 232 | 0 | 0 |
| uar-013 | 3 | 0 | 0 | 0 |

**Tới giờ:** UAR đã có kết quả 530 / 533 tệp · hồi quy đang mở 2 · đỏ cả hai đường 3. Chưa kết luận G4 cho tới khi đủ tệp.

Hồi quy đang mở (chờ chạy lại riêng tệp):
- test/evidence-seal.test.ts › T030-SEAL — bản niêm phong của bằng chứng T030-SEAL-1 băm TypeScript hashVersion 1 trùng hash đã lưu (đơn vị test + tới 5 đơn vị khác)
- test/so-chung-tu.test.ts › Ghi sổ chứng từ từ vai trò module (0167) mod_pos_rw ghi chứng từ của đơn vị khác phiên → lỗi 42501 (hàm và liên kết)
<!-- b4a-lan6:end -->

## 7. Kết luận B4a lần 6 (2026-12-13)
<!-- [2026-12-13 12:34 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13: kết luận B4a lần 6, việc còn lại của G4 -->

**B4a: ĐẠT, hồi quy 0.** Gốc: `dev` `6174fca1`, lõi 0.8.0-beta.21. Đủ 533 tệp (3 tệp là bộ `skipIf`, không có ca ở cả hai đường). Đây là kết quả **ghép mẻ** (chủ dự án 12/12: chia nhỏ, giữ kết quả đã đạt), không phải một lượt cả bộ liền mạch.

Hai ca còn nghi hồi quy (`evidence-seal` T030-SEAL-1, `so-chung-tu` ghi chứng từ của đơn vị khác phiên) phụ thuộc dữ liệu do tệp khác tạo: chạy riêng thì đỏ ở **cả hai** đường; chạy kèm 14 tệp lớn nhất thì 17/17 tệp, 355/356 ca đạt ở cả hai đường (1 `todo`).

| Đỏ ở cả hai đường | Nguyên nhân | Xử lý |
|---|---|---|
| `db-rules` — bản cất phiên bản cũ chỉ thêm | test lấy một sự việc bất kỳ, có lúc trúng sự việc đã có bản cất; trigger chặn là đúng | đã sửa trên `dev` (#1513) |
| `phan-he-ranh-gioi` | commit đo nằm giữa lúc dời màn BH29 và lúc sửa đường import | đã sửa trên `dev` (`19da92f9`) |
| `nt-bh-005` — app `tgs-wp` | NT-BH-110 thêm sự kiện `pos.einvoice.requested`, test còn danh sách cũ | TEST-TGS-WP-EINVOICE |
| `authz-manifest` | `bizcity.authz.json` lệch sổ quyền đang chạy | đã sinh lại (TEST-TGS-WP-EINVOICE): thêm 3 quyền `nhan-su:bang-luong-*` của PHASE-044 B2 cho kế toán (lập, xem) và kế toán trưởng; phạm vi khoá API không đổi |

**G4: chưa ghi đạt trọn.** B4a chỉ là một phần (§5). Chủ dự án 2026-12-13 tách phạm vi: chỉ làm phần thuộc runtime để UAR chạy trọn, gỡ runtime cũ rồi phát hành stable; phần nghiệp vụ giao contributor khác.

| Phần | Việc | Ai |
|---|---|---|
| Runtime, làm trước khi gỡ đường cũ | P08 ca âm nhiều site; P09 bề mặt MCP / sự kiện / job; P11 HMAC / webhook; P12 ca 5–6 (migration / hook hỏng, thiếu module) | lane R |
| Nghiệp vụ, **nợ, không chặn phát hành** | P02 ghi lùi ngày, mở khoá kỳ, kết chuyển nhiều tháng / chi nhánh; P03 duyệt, bỏ ghi; P04 FIFO, nhận lệch / một phần; P05 sáu luồng item; P06 làm tròn thuế, hoá đơn điện tử sandbox; P11 nhật ký khoá / mở kỳ, bỏ ghi | contributor |

Đường lùi của bản stable sau khi gỡ runtime cũ: cài lại v0.5.0.

## 8. G4 phần runtime (2026-12-13)
<!-- [2026-12-13 01:15 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13: bằng chứng phần runtime của G4 -->

| Nhóm | Bằng chứng trên UAR | Mức |
|---|---|---|
| P08 nhiều site | `uar-g4-site.test.ts`: hai site thật; mật khẩu và phiên của site này không qua được ở site kia; tên miền lạ ⇒ 404 `SITE_NOT_FOUND` trước xác thực | đạt |
| P09 MCP / sự kiện / job | ca `mcp-*` chạy cả hai đường trong B4a; `uar-events` (subscriber trùng đường cũ); `uar-g4-webhook.test.ts` (vòng gửi ra ngoài chạy trong tiến trình UAR) | đạt; chưa có bản chụp bề mặt riêng |
| P11 HMAC / webhook | `uar-g4-webhook.test.ts`: tiến trình UAR tự giao, chữ ký HMAC và `Idempotency-Key` đúng; đối chứng `events: false` ⇒ đỏ | đạt |
| P12 ca 5–6 | `uar-g4-khoi-dong.test.ts`: migration chưa áp ⇒ từ chối khởi động; lock có module không còn ⇒ `UAR_LOCK_DRIFT` | đạt phần chặn khởi động; chưa tiêm được tệp migration / hook hỏng giữa chừng ở mức app |

Sáu ca đạt trên CSDL test riêng, `dev` sau #1549. Phần nghiệp vụ (§7) không đổi.

## 9. Nợ nghiệp vụ của G4 — CHƯA VERIFIED
<!-- [2026-12-13 01:42 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13: sổ nợ nghiệp vụ tách khỏi đường găng runtime (chủ dự án 13/12) -->

Không chặn bản stable. **Không mục nào dưới đây được tính là đạt**: G4 giữ 🟡 cho tới khi từng dòng có test trên số mong đợi. Người chịu trách nhiệm theo dõi: chủ dự án (Johnny Chu). Người làm là đề xuất, chờ người đó nhận.

| Mã | Việc còn thiếu | Người làm (đề xuất) | Trạng thái |
|---|---|---|---|
| G4-NV-P02 | ghi lùi ngày có quyền; mở khoá kỳ có lý do; kết chuyển nhiều tháng / nhiều chi nhánh | Nguyễn Văn Thủy | NỢ |
| G4-NV-P03 | nháp → duyệt; bỏ ghi sổ trong fixture | Nguyễn Văn Thủy | NỢ |
| G4-NV-P04 | FIFO; nhận lệch / nhận một phần | Nguyễn Văn Thủy | NỢ (lô / hạn dùng đã có ở lát 7) |
| G4-NV-P05 | sáu luồng item có số mong đợi (dịch vụ, NVL, serial: app chưa có bảng ⇒ BLOCKED) | Nguyễn Văn Thủy | NỢ |
| G4-NV-P06 | làm tròn khi app tự tính thuế; hoá đơn điện tử sandbox | Nguyễn Văn Thủy | NỢ (sandbox cần tài khoản nhà cung cấp) |
| G4-NV-P11 | nhật ký khoá / mở kỳ, bỏ ghi | Nguyễn Văn Thủy | NỢ |
| G4-RT-P12 | tiêm tệp migration / hook hỏng giữa chừng ở mức app (chặn khởi động đã đạt) | lane R | NỢ |
