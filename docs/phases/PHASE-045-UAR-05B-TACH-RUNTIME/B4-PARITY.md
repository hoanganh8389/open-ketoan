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

(chưa chạy)
