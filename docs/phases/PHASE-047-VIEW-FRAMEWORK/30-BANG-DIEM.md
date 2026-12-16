# PHASE-047 · 30 — Bảng điểm View Framework
<!-- [2026-12-14 11:21 AM Johnny Chu - Chu Hoàng Anh] PHASE-047 — chỉ đạo: mở phase View Framework, P0 kiểm toán + bảng điểm + VFER; Võ Hoàng soạn (R-SIG-7) -->
<!-- [2026-12-14 11:15 AM Võ Hoàng] PHASE-047 — P0: bảng điểm gốc 27/100 có bằng chứng; chỉ số dùng chung đo bằng scripts/view-framework/do-view-framework.mjs (đóng góp) -->

**Luật chấm:** điểm chỉ cho khi có bằng chứng kiểm lại được (tệp, lệnh, số đo). Thành phần chỉ tính "xong" khi có API công khai đã kiểm, hành vi có tài liệu, đủ trạng thái, test, ví dụ và tiêu chí nghiệm thu. Điểm cao **không** vượt được cổng bắt buộc: Bán hàng không được gọi là tuân thủ khi còn `DataGrid` / `Modal` bản riêng, dù tổng điểm bao nhiêu. Không đo được thì ghi UNKNOWN và cách đo.

**Đo lại:** `node scripts/view-framework/do-view-framework.mjs` (bảng khu), `--json` (ghi nhật ký), `--chi-tiet table|modal|hex|style|noibo` (danh sách tệp). Công cụ chỉ báo, không chặn, không nối selfcheck.

## 1. Điểm tổng — gốc P0 (2026-12-14, `origin/main` `9b20a897`)

| Mục | Trọng số | Gốc | Bằng chứng / vì sao chưa cao hơn |
|---|---:|---:|---|
| Kiến trúc, toàn vẹn dùng lại | 20 | 7 | + đích đã chốt (web-shell, Q-UI-1…5), module chỉ qua `@ketoan/ui-kit` (0 import nội bộ). − bản trùng chưa gỡ: `DataGrid`, `Modal`/`Field`/`NumInput`, bộ lọc, bộ chọn, khung menu / thẻ, `KpiCards` (app vẫn chạy bản riêng); ≥ 4 bộ chọn chi nhánh / kho; ba bản ngăn trượt |
| Độ phủ thành phần chung | 15 | 5 | lõi có 21 / 61 mục v0.9, một phần 14 ([20 §1](20-DOI-CHIEU-v0.9.md)); chưa kiểm từng mục có đủ test + ví dụ + tiêu chí ⇒ chỉ tính E, nhân hệ số thận trọng |
| Hợp đồng, API công khai | 15 | 4 | có `Column`, `CoreFilter`, `SavedView`, `defineScreen`; thiếu phạm vi dòng tổng, phạm vi tổ chức, vòng đời hộp thoại, sửa nhanh, thao tác giao diện ([20 §2](20-DOI-CHIEU-v0.9.md)) |
| Module tuân thủ, mức dùng | 15 | 2 | 9 tệp import web-shell; màn không bản trùng (proxy) 49,9 %; Bán hàng tuân thủ đã kiểm 0; Mua hàng chưa thành mẫu |
| Test, độ tin cậy, chống hồi quy | 15 | 3 | lõi 54 tệp test; app 6 tệp, không có script chạy test web, 0 test `packages/ui-kit`, 0 ảnh / E2E |
| Tài liệu, trải nghiệm dev | 10 | 4 | có v0.9, kế hoạch lõi, DOT-3E, `cap-nhat-ux/16`, `17`, REUSE-MAP; chưa có danh mục component một chỗ, ví dụ dùng |
| A11y, hiệu năng | 5 | 1 | lõi có kiểm aria (32 tệp), `DataGrid` vẽ ảo khi nhiều dòng; app 0 kiểm a11y |
| Quản trị, phiên bản, quan sát | 5 | 1 | có giữ chỗ R-FLOW, Core Admission, Q-UI; chưa có VFER, sổ component, cổng CI về giao diện |
| **Tổng** | **100** | **27** | **Critical (0–49)** |

PR P0 này thêm VFER, sổ component và công cụ đo — điểm "Quản trị" chỉ được nâng ở lần đo sau khi PR đã vào `main` và có VFER đầu tiên được lõi nhận / từ chối.

## 2. Chỉ số dùng chung (proxy, công cụ đo)

| Chỉ số | Gốc 14/12 | Hiện tại | Đích | Trạng thái |
|---|---:|---:|---:|---|
| Màn (mẫu số) | 401 | 401 | — | đo |
| Màn không bản trùng (proxy) | 200 (49,9 %) | 205 / 402 (51,0 %) — 14/12 sau #1697, #1710 | Bán hàng 100 % | 🔴 |
| Tệp `<table>` thô / thẻ | 215 / 427 | 215 / 427 | giảm theo màn (bảng in / mẫu nhà nước là ngoại lệ có ghi) | 🔴 |
| Tệp tự dựng hộp thoại | 11 | 11 | 0 chưa duyệt | 🔴 |
| Nợ SC-UI-4 (tệp × loại, chặn màn mới từ #1695) | 206 | 77 — 14/12 sau S047-16 (hết phạm vi 58 tệp) <!-- [2026-12-14 10:10 PM Võ Hoàng] PHASE-047 — đo lại (đóng góp) --> | chỉ giảm | 🟡 |
| Tệp import web-shell | 9 | 9 | tăng theo lượt 9b…9g | 🟡 |
| Bản trùng app ↔ lõi (thành phần) | 9 nhóm ([10 §3](10-KIEM-TOAN-NGUON.md)) | 9 | 0 chưa giải quyết | 🔴 |
| Bản trùng trong app (cùng việc, nhiều bản) | 5 nhóm (chọn chi nhánh / kho, ngăn trượt, `NutMenu`, `FormGrid`/`Field`, thanh công cụ) | 5 | 0 | 🔴 |
| Khung chung chưa có nơi dùng | 3 tệp (`khung/BangNho`, `BangO`, `TheDem` — kiennt, 08/12) | 3 | có nơi dùng hoặc gộp vào lõi | 🟡 hỏi người viết |
<!-- [2026-12-14 11:50 AM Võ Hoàng] PHASE-047 — sửa nhận định: khung/BangNho, BangO, TheDem không phải mã chết mà là khung chung mới của kiennt (NT-KHO-009, 2026-12-08) chưa có màn dùng; không xoá, hỏi người viết (đóng góp) -->
| `style={{…}}` / màu hex cứng | 4 798 / 567 | — | chỉ giảm | 🔴 |
| Ngoại lệ đã duyệt | 0 | 7 (lưới nhập dòng chờ VFER-005: `OrderEditor`, `PolicyForm` ×2; bảng giải thích phép tính `DatHangPage`; trình xem JSON đệ quy `ChiTietNhanDien`; bản đồ nhiệt `pos/TongQuanPage`; khối nhãn · giá trị `ChiTietCtkm`) <!-- [2026-12-14 06:05 PM Võ Hoàng] PHASE-047 — đo lại (đóng góp) --> | có hạn, có chủ | — |
| Lỗi a11y nghiêm trọng | UNKNOWN | bộ khung chung: 3 lỗi tìm ra, 3 đã sửa (S047-14 — `TheDem` thiếu `aria-selected`, `OTimNho` ô tìm không tên, `ChipTrangThai` mục chọn chỉ báo bằng màu); toàn app vẫn UNKNOWN | 0 | cần bộ đo toàn app (S047-6) |
| Test bộ khung chung (`components/khung`) | 0 | 19 ca (một cửa, BangNho, BangO, TheDem, ChipTrangThai, OTimNho / NutBieuTuong, DauPhieu) + 3 ca cầu nối token | mỗi khung ≥ 1 ca a11y | 🟡 <!-- [2026-12-14 05:45 PM Võ Hoàng] PHASE-047 — S047-14 đo lại (đóng góp) --> |
| Lỗi build / typecheck do phase này | 0 | 0 | 0 | ✅ (phase chưa sửa màn) |
| i18n: lời gọi `t()` toàn app <!-- [2026-12-14 08:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-17: chỉ số i18n, đo bằng i18n-check --> | 0 | 0 | tăng theo S047-20, 21 | 🔴 |
| i18n: chữ JSX viết thẳng — toàn app / Mua hàng / Bán hàng | 21 949 / 6 584 / 501 | như gốc | chỉ giảm; Bán hàng 0 (trừ ngoại lệ) | 🔴 |
| i18n: so sánh bằng chữ hiển thị — toàn app / Mua hàng / Bán hàng | 52 / 27 / 1 | như gốc | 0 | 🔴 |
| i18n: định dạng số / ngày riêng — toàn app / Mua hàng / Bán hàng | 654 / 297 / 14 | như gốc | chỉ giảm | 🔴 |
| i18n: mức tuân thủ (0–4) | 0 | 0 | Bán hàng 3, rồi 4 khi có người soát | 🔴 |

## 2b. Đo lại 15/12 (W0, `origin/main` `1ba1dab22`) <!-- [2026-12-15 01:25 AM Võ Hoàng] PHASE-047 — W0: đo lại trên origin/main 1ba1dab22 (đóng góp) -->

Cột 14/12 giữ nguyên ở §2. Lệnh: `node scripts/view-framework/do-view-framework.mjs`, `node tests/conformance/selfcheck.mjs --only SC-UI-4`, `node ../bizcity-platform/tools/i18n-check.mjs measure --repo .`.

| Chỉ số | Gốc 14/12 | 15/12 | Ghi chú |
|---|---:|---:|---|
| Màn không bản trùng (proxy) | 200 / 401 (49,9 %) | 328 / 402 (81,6 %) | proxy: không hộp thoại tự dựng, không `<table>` thô, không import nội bộ; **không** phải tỷ lệ tuân thủ |
| Tệp `<table>` thô / thẻ | 215 / 427 | 87 / 180 | S047-15, 16, 29, 30 |
| Tệp tự dựng hộp thoại / thẻ | 11 | 10 / 13 | |
| Nợ SC-UI-4 (tệp) | 206 | 76 | chỉ giảm |
| Tệp import web-shell (apps/web, trừ test) | 9 | 12 | + i18n, dialog-host, line-grid, scope-selector |
| i18n: `t()` / JSX thẳng — toàn app | 0 / 21 949 | 0 / 21 930 | |
| i18n: so bằng chữ — toàn app / Mua hàng / Bán hàng | 52 / 27 / 1 | 17 / 12 / 0 | S047-19 lát 1; 7 trong 17 là chỗ miễn có lý do |
| i18n: định dạng riêng — toàn app / Mua hàng / Bán hàng | 654 / 297 / 14 | 654 / 297 / 14 | |
| i18n: danh mục chữ `ketoan` | 0 | 309 khoá | |
| Điểm tổng View | 27 / 100 | **chưa chấm lại** | chỉ chấm khi đủ bằng chứng từng mục §1; số proxy tăng không tự cộng điểm |

## 3. Bảng theo phase — 7 phase của v0.9 §16
<!-- [2026-12-14 05:43 PM Võ Hoàng] PHASE-047 — thống nhất 7 phase theo v0.9 §16 (người dùng chốt 14/12) (đóng góp) -->

Từ 14/12 PHASE-047 dùng đúng 7 phase P0–P6 của bản chuẩn ([00 §16](00-CHUAN-VIEW-FRAMEWORK-v0.9.md)). Bảng 10 phase cũ (P0–P9) bỏ; ánh xạ ở cuối mục. Việc quản trị (VFER, phép kiểm SC-UI-4 / SC-MOD-1, công cụ đo) không thuộc riêng phase nào — ghi "chung".

| Phase (v0.9) | Đầu việc | Cổng ra (deliverable / gate) | Việc | Trạng thái |
|---|---|---|---|---|
| P0 Source audit | đọc nguồn mua hàng, web-shell, hợp đồng; danh mục thành phần, phụ thuộc | danh mục thành phần, bản đồ nguồn, báo cáo trùng lặp, mốc test | S047-1 | ✅ #1685 |
| P1 Design system | token, chữ, khoảng cách, control, trạng thái, responsive | đặc tả token; mốc so ảnh (visual regression) | S046-9a, S047-14 (token), S047-6 | 🟡 token xong (47 / 47 biến lõi có ở app, giữ bằng test); mốc so ảnh chưa có — cần bộ chạy trình duyệt (UNKNOWN, S047-6) |
| P2 Core components | Action, Data, Filter, Form, Dialog / Sheet, phản hồi | danh mục thành phần + ví dụ + test đơn vị / trợ năng | S047-3, S047-7, S047-14; lõi: VFER-001…008, lượt 9b…9g | 🟡 danh mục [80](80-BO-KHUNG-CHUNG.md) + một cửa `@/components/khung` + 19 ca test khung; thành phần lõi đối chiếu DoD ở [130](130-DOI-CHIEU-LOI-DOD.md) (chưa thành phần nào đủ chín tiêu chí) <!-- [2026-12-14 10:40 PM Võ Hoàng] PHASE-047 — S047-3 (đóng góp) -->; còn: thành phần lõi (9c–9g, chờ open-silk) |
| P3 View containers | List, Grid, Kanban, Dashboard, Tracking; xem / sửa nhanh | hợp đồng view + màn mẫu + test tương tác | — | ☐ Kanban / Tracking DEFER (Q047-3); `ListScreen` / `KpiStrip` chờ lõi |
| P4 Mua hàng baseline | Mua hàng sang bộ chung, không đổi nghiệp vụ | bảng đối chiếu, bộ hồi quy, duyệt | S047-4, S047-15 | 🟡 MH01 xong; phiếu mua 22 → 19; bảng chỉ đọc còn lại của Mua hàng ở S047-15 |
| P5 Sales conformance | Bán hàng bằng bộ chung; lệch qua VFER / ngoại lệ | báo cáo tuân thủ 100 %, UAT, không UI trùng | S047-5, S047-15 | 🟡 `phieu-ban` hết bảng thô (1 ngoại lệ chờ VFER-005); máy bán `modules/pos` đo riêng (Q047-4) |
| P6 Rollout | Kho, Tài sản, Thu chi, module khác | báo cáo dùng lại theo module | S047-9, S047-15 | 🟡 S047-9 ✅ ma trận bốn phân hệ [140](140-TUAN-THU-KHO-TS-QUY-BC.md): 44 màn, tuân thủ đã kiểm 0 % (Replace 7 · Extend 33 · Configure 4) <!-- [2026-12-14 11:10 PM Võ Hoàng] PHASE-047 (đóng góp) -->; S047-15: lượt 1 xong — 23 bảng ở `features/` (hệ thống, danh mục, chứng từ, sổ, chính sách), 1 ngoại lệ (ConfigCenterPage, chọn dòng bằng bàn phím); lượt 2 xong — 10 tệp nhà phát triển / kế toán / kho, 2 ngoại lệ (báo cáo KQKD theo mẫu, mẫu in kiểm soát); lượt 3 xong — module phân quyền, thư viện (11 bảng, 3 ngoại lệ lưới sửa quyền chờ VFER-005); S047-15 hết phạm vi. Còn 135 nợ ngoài phạm vi (bảng nhập, bảng gộp ô, hộp thoại) — cần giữ chỗ mới <!-- [2026-12-14 07:35 PM Võ Hoàng] PHASE-047 (đóng góp) --> |

Ánh xạ bảng cũ → v0.9: P0 → P0 · P2 Nền / token → P1 · P1 Dọn gộp, P3 Action / Data / Filter, P4 Form / Hộp thoại → P2 · P5 View → P3 · P6 Mua hàng → P4 · P7 Bán hàng → P5 · P8–P9 → P6.

<!-- [2026-12-14 02:19 PM Võ Hoàng] PHASE-047 — đo lại sau đợt 2 + 3 (đóng góp) -->
**Đo lại 14/12 (sau #1695…#1710):** chưa chấm lại điểm tổng (cần đối chiếu đủ tiêu chí §1). Thay đổi có bằng chứng: có cổng chặn SC-UI-4 + ca tự kiểm (mục Quản trị / Test), 8 VFER đã gửi (Quản trị), danh mục chọn thành phần [80](80-BO-KHUNG-CHUNG.md) (Tài liệu), BH20 + MH01 dùng bảng chung (Tuân thủ). Chấm lại ở lần nhìn lại kế tiếp.

<!-- [2026-12-14 08:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-17: cách tính điểm i18n -->
**i18n và điểm tổng:** năm chỉ số trên đứng riêng, **chưa** cộng vào 27 / 100 để không đổi gốc so sánh. Bằng chứng nằm ở sổ `ledger/i18n` của bizcity-platform. Đưa vào thang điểm hay không: Q047-10.

## 4. Kiểm toán theo phụ lục 15/12 — đường gốc, CI, sắp xếp <!-- [2026-12-15 03:06 PM Võ Hoàng] PHASE-047 — phụ lục kiểm toán View Framework 15/12: bước 1–3 có bằng chứng (đóng góp) -->

Phụ lục đưa điểm tham chiếu **58 / 100** (sẵn sàng) và **64 / 90** (18 tiêu chí Mua hàng), đo trên `33cc248a8`. Hai số này **chưa được tái lập**; bảng gốc của phase (§1, thang khác) là 27 / 100. Mục này chỉ ghi những gì đã kiểm lại có bằng chứng; phần chưa kiểm ghi UNKNOWN, không tính đạt.

### 4.1 Đường gốc

| | SHA | Ghi chú |
|---|---|---|
| Phụ lục | `33cc248a8` | trước #1846…#1852 |
| `main` lúc chạy lại CI ở máy | `e950e3cb6` | sau #1850 (S047-25) |
| `dev` sau S047-6, S047-43 | `f60f24a0` → #1852 | `test:web`, sắp xếp DataGrid chưa lên `main` (dev → main do người gộp) |

### 4.2 CI — phân loại nguyên nhân

**Hạ tầng (chặn tất cả):** mọi job của `ci`, `conformance`, `Bảng việc (GitHub Pages)` trên `main` dừng sau ~2 giây, không bước nào chạy. Annotation của job: *"The job was not started because your account is locked due to a billing issue."* Không có lượt xanh nào trong 200 lượt gần nhất. Mã không sửa được — chủ tài khoản `hoanganh8389` xử lý thanh toán. Các run phụ lục nêu (`49482347418`, `49482347479`, `49482347415`) cùng nguyên nhân.

**Chạy lại đúng các bước của workflow ở máy** (`e950e3cb6`, Node 22, PostgreSQL 16 `ketoan-db-1`, CSDL test riêng `ketoan_test_ci_e950`):

| Bước (workflow / job) | Kết quả | Nguyên nhân | Loại | Người sửa |
|---|---|---|---|---|
| ci / Kiểm chuẩn `kiem-chuan.sh` | ĐẠT | — | — | — |
| ci / Kiểm kiểu: build `@ketoan/contracts`, `@bizcity/mua-hang-domain` | ĐẠT | — | — | — |
| ci / Kiểm kiểu: `npm run typecheck` | **ĐỎ** | `packages/kernel/src/modules/documents/document.service.ts:98` so `doc.docType === 'payroll'`, nhưng `DocType` lấy từ lõi `@bizcity/contracts` 0.8.2 không có `payroll` (PHASE-044 B3, commit `1738b6e3e`) ⇒ ~20 lỗi TS kéo theo, build Kernel đỏ | mã | dòng PHASE-044 (đề xuất `payroll` vào lõi, hoặc khai kiểu cục bộ có phiên bản) |
| ci / Kiểm kiểu: test CLI trên bản dựng thật | **ĐỎ** | (1) workflow còn gọi `npm run build -w @bizcity/platform` — gói đã rời repo từ `c34fdcbd9` (1/12, sang tgz lõi) ⇒ `No workspaces found`; (2) build Kernel đỏ do dòng trên ⇒ 2 ca "bản dựng thật" đỏ | cấu hình CI + mã | người giữ `ci.yml` (Nhóm Lõi) |
| conformance / `--self-test` | ĐẠT | — | — | — |
| conformance / `--lane selfcheck --strict` | **ĐỎ** (3) | SC-UI-5 41 chỗ chữ mới ở 6 tệp sau sổ nợ (NhapExcelWizard, ChanChungTu, VoucherModal — S047-25; ChiTietChungTu, analysis.ts — qua `dev`; AccountsPage); SC-SIG-1 `db/migrations/0248_hang_shop.sql` thiếu dấu; SC-DOC-4 `docs/nghiep-vu/57-…` trỏ thư mục không có | mã / tài liệu | tác giả từng tệp |
| conformance / `node --test` CLI + flow + cham-pr | **ĐỎ** (3 / 106) | `saving-model.test.mjs`: README viết lại 14/12 (`abf21d677`, `1f8b5e902`) mất các dòng số đo mà test kiểm | tài liệu | chủ README |
| Pages / `bang-viec.mjs --check` | ĐẠT | — | — | — |
| ci / test API trên PostgreSQL | **14 / 565 tệp đỏ, 66 / 4 144 test** (548 tệp đạt, 3 bỏ qua) | 5 tệp do lõi thiếu `payroll` (hết từ 0.9.0); 9 tệp còn đỏ (§4.7) | — | CSDL riêng `ketoan_test_ci_e950`, commit `e950e3cb` |
| (thêm) `test:web` — chưa có trong CI | 121 / 123 trên nhánh S047-43 | `HangShopPage.tsx` `nutRieng=` (NT-DM-023, vào `main` qua #1841); rào ô ngày `nhan-su` đã miễn ở #1848 (`dev`) | mã | kiennt |

Ghi chú môi trường máy: CSDL `ketoan_test` dùng chung đã áp `0228_chuyen_kho_tra_nhan_thieu.sql` lúc 15:27 ngày 10/12, trước khi tệp được ký lúc 16:21 ⇒ `MIGRATION_CHECKSUM_MISMATCH`. Bản phát hành v0.5.0, v0.6.1 đều chứa bản đã ký; CI dựng CSDL mới nên không gặp. Không xoá CSDL dùng chung — chạy lại trên CSDL test riêng.

**Kết luận cổng CI:** đỏ có giải thích — một nguyên nhân hạ tầng (khoá tài khoản) và năm nguyên nhân mã / cấu hình đã chỉ đúng tệp và người. Không bỏ qua kiểm nào. Chưa sửa mã của người khác (R-REV-5); cổng cứng "không có CI đỏ chưa giải thích" đạt về giải thích, **chưa đạt về xanh**.

### 4.3 P0 sắp xếp DataGrid — S047-43

- Xác nhận phát hiện: `setSort` chỉ gọi với `null` từ 12/11 (gỡ có chủ ý vì "gây nhảy bảng"); logic sắp còn nhưng không bật được.
- Sửa (#1852, vào `dev`): nút ↕ riêng ở tiêu đề (tăng → giảm → bỏ), `noSort` không có nút, `aria-sort`, `defaultSort`; lọc + sắp tách thành `locSapXep`, `buocSapXep`.
- Test `DataGrid.test.tsx` 7 / 7: tăng / giảm / bỏ, `noSort`, sắp cùng lọc, giữ dòng chọn, tổng không đổi, `aria-sort`. **Chưa có ca bấm trong DOM** (chưa có jsdom / trình duyệt test) ⇒ MH-08 chấm **4 / 5**, không 5.
- Không tính: DataGrid **không phân trang** (vẽ ảo ≠ phân trang); sắp / phân trang / cộng tổng phía máy chủ chưa có ở DataGrid của app (lõi web-shell 0.8.2 có `server.onSort` — ứng viên dùng lại).

### 4.4 Cổng cứng (phụ lục §9)

| Cổng | Trạng thái |
|---|---|
| Sắp xếp không được FAIL | ĐẠT trên `dev` (#1852); `main` chưa có |
| Không UI trùng chưa duyệt | UNKNOWN — rào hiện chỉ quét thanh nút; quét rộng (Button, Modal, Sheet, Form, bộ lọc…) là việc sau |
| Không test quan trọng đỏ | KHÔNG ĐẠT — typecheck Kernel, README, HangShopPage |
| Không CI đỏ chưa giải thích | giải thích đủ (§4.2); chưa xanh |
| Mua hàng 18 / 18 | **KHÔNG ĐẠT** — 0 / 18 đạt PASS, 47 / 90 (§4.8) |

### 4.5 Nhìn lại

- Lõi đã có: `ScopeSelector` (0.8.2), `data-grid` của web-shell có sắp phía máy chủ; app chưa dùng phần sắp này. Đã dùng lại: không thêm thư viện, sắp nằm trong DataGrid đang có. Không tạo thành phần mới.
- Chưa làm (thứ tự phụ lục): đưa `test:web` vào CI (cần chữ chốt RULE-QUALITY-GATE + CI hết khoá), gom bộ chọn chi nhánh / kho (`BranchSelect` 33 tệp, `CayDonVi` 8, `OChiNhanh` 3, `ScopeSelector` 1), hộp thoại / sheet, chấm 18 tiêu chí Mua hàng.

### 4.6 Quyết định 15/12 (Q008-5, sắp xếp S047-43)
<!-- [2026-12-15 03:35 PM Võ Hoàng] PHASE-047 — Q008-5: SC-UI-5 sửa dần, không ghi lại sổ nợ; S047-43 giữ ở dev tới S047-45 (đóng góp) -->

| Mục | Hiện trạng trên `main` (388f05b33) | Quyết định |
|---|---|---|
| Q008-5 · SC-UI-5 (`i18n-check`) | KHÔNG ĐẠT: **mới 1 447** so sổ nợ 22 575 (822 ở `modules/nhan-su`), trả 622 | **Sửa dần**, không ghi lại sổ nợ. PR chạm tệp nào sửa chữ của tệp đó; nợ `modules/nhan-su` về PHASE-044. Sau mỗi đợt trả chạy `debt --shrink` để thu sổ. |
| Sắp xếp S047-43 (DataGrid của app) | đã ở `dev` (#1852), chưa lên `main` | **Giữ** tới S047-45: khi DataGrid vẽ bằng lưới lõi, xoá `buocSapXep` / `locSapXep` và nút `dgrid-sort`, dùng sắp của lõi; không mở rộng thêm sắp phía app. |
| Hai lỗi do #1853 gây ra (mã luật chưa khai, bảng việc) | đã hết: `bang-viec --check` khớp nguồn, SC-CON-5 = 100 | — |

### 4.7 Test API trên `main` (e950e3cb)
<!-- [2026-12-15 04:17 PM Võ Hoàng] PHASE-047 — kết quả test API trên CSDL test riêng; phân nhóm theo lỗi đầu tiên mỗi tệp, chưa sửa (đóng góp) -->

Chạy `npm test` trên CSDL mới `ketoan_test_ci_e950`: CSDL `ketoan_test` dùng chung đã chạy `0228` trước khi tệp này được ký, nên lệch checksum (§4.2). Kết quả: 14 tệp đỏ / 548 đạt / 3 bỏ qua; 66 test đỏ / 4 049 đạt. Không tệp đỏ nào thuộc phạm vi PHASE-047.

| Nhóm | Tệp (số test đỏ) | Lỗi đầu tiên | Nguyên nhân |
|---|---|---|---|
| Lõi thiếu `payroll` | `payroll-kernel` (11), `nhan-su-b4-b5` (7), `nhan-su-b9` (7), `nhan-su-b8` (3), `nhan-su-b10` (1) | `VALIDATION_ERROR` "Chứng từ không đúng khuôn", chi tiết ở `docType` | Cùng gốc với typecheck đỏ (§4.2): `@bizcity/contracts` 0.8.2 chưa có `payroll`; lõi đã nhận ở open-silk #722, có trong bản 0.9.0. Hết khi ghim 0.9.0 (PHASE-044). |
| Chưa rõ | `nt-bh-124-xuat-vat-ban` (14) | cờ `D124` ra `true`, test chờ `false` | UNKNOWN — người giữ NT-BH-124 xem |
| | `tach-z-ban` (8) | giá trị `undefined`, test chờ `false` | UNKNOWN — người giữ TACHZ xem |
| | `debt-items` (5) | trả 201, test chờ 400 | UNKNOWN |
| | `authz-manifest` (2) | `bizcity.authz.json` lệch mã (chạy lại với `UPDATE_AUTHZ=1` nếu đổi có chủ đích) | UNKNOWN |
| | `closing` (2) | số chứng từ `NTTK26-…`, test chờ `BC26-…` | UNKNOWN |
| | `db-rules` (2) | lệnh ghi lẽ ra bị chặn lại chạy được | UNKNOWN — chạm luật CSDL, cần Nhóm Lõi xem |
| | `nt-dm-026-may-ban-khai-thue` (2) | thiếu `sendTax` / `declareTax` trong kết quả | UNKNOWN |
| | `module-manifests` (1) | `mua-hang.policy.lifecycle` chưa khai trong manifest | UNKNOWN |
| | `sdk-modules.contract` (1) | mảng chờ rỗng mà có 4 phần tử | UNKNOWN |

Nhóm "chưa rõ" mới chỉ đọc lỗi đầu tiên, chưa tìm nguyên nhân; không tự sửa việc của người khác (R-REV-5). Mã đã đổi sau `e950e3cb`, nên cần chạy lại trên `main` mới trước khi giao việc.

### 4.8 Đo lại trên `main` 5e95e71ef (16/12) và chấm 18 tiêu chí Mua hàng
<!-- [2026-12-16 12:21 AM Võ Hoàng] PHASE-047 — đo lại sau khi ghim lõi 0.9.0 (#1861); sửa số nhóm payroll ở §4.7 (5 tệp, không phải 6); chấm MH-01…18 theo thang 0–5 của phụ lục (đóng góp) -->

**Đo lại sau khi `main` ghim open-silk 0.9.0** (#1861, khanhtd). Chạy tại máy (LOCAL_ONLY), CI của tài khoản vẫn khoá.

| Bước | e950e3cb (15/12) | 5e95e71ef (16/12) |
|---|---|---|
| `npm run typecheck` | ĐỎ — `payroll` không có trong `DocType` 0.8.2 | **ĐẠT** |
| `kiem-chuan` | ĐẠT | ĐẠT |
| `selfcheck --strict` | 3 đỏ | 3 đỏ, như cũ: SC-DOC-4 (`nghiep-vu/57`), SC-SIG-1 (`0248_hang_shop.sql`), SC-UI-5 (41 mới) |
| test web (vitest) | 2 đỏ | 2 đỏ / 116 test, như cũ: `o-ngay-goc` (miễn nhân sự ở #1848, đang trên `dev`), `khung.test` (`nutRieng` ở HangShopPage) |
| 14 tệp test API đỏ hôm trước (CSDL riêng `ketoan_test_ci_5e95`) | 14 tệp / 66 test | **9 tệp / 36 test**: 5 tệp payroll / nhân sự hết đỏ; `db-rules` còn 1 (trước 2); 8 tệp kia như cũ |

Sửa §4.7: nhóm "lõi thiếu `payroll`" là **5 tệp** (`payroll-kernel`, `nhan-su-b4-b5`, `b8`, `b9`, `b10`), không phải 6 như dòng bảng ghi trước; 5 + 9 = 14.

**Chấm 18 tiêu chí Mua hàng (MH11 — `phan-he/mua-hang/chung-tu/ChungTuPage.tsx`)** theo thang của phụ lục:

- **5:** có mã và test tự động đã chạy, phủ đúng hành vi.
- **4:** có mã, test phủ một phần.
- **3:** chạy được theo mã, chưa có test.
- **2:** làm một phần.
- **1:** mới là chỗ giữ.
- **0:** thiếu.

Chưa có test web nào vẽ `ChungTuPage`; trên `main` cũng chưa có test `DataGrid`.

| Mã | Tiêu chí | Chỗ làm (main) | Test | Điểm | Còn thiếu |
|---|---|---|---|---:|---|
| MH-01 | Mở danh sách trong Web Shell | `mua-hang/menu.ts:19` (MH11), `routes.tsx:81` trong `VungChuan` | `khung.test.tsx:197` (route dưới VungChuan) | 4 | chưa test mở thẻ / menu |
| MH-02 | Chọn nhiều chi nhánh trong cây | `OChiNhanh` → `CayDonVi checkable` (`ThanhLocChuan.tsx:93`) | `khung.test.tsx:142, 154` (hàm phạm vi) | 3 | lọc chi nhánh chỉ ở máy khách; API `GET /purchase/documents` không lọc chi nhánh |
| MH-03 | Chọn / bỏ chọn kho | `WarehouseCheckList` (`ThanhLocChuan.tsx:85`), `matchKho` | — | 3 | không test |
| MH-04 | Tìm chi nhánh theo mã và tên | `ThanhLocChuan.tsx:77, 97`; `CayDonVi.tsx:190` | — | 3 | không test |
| MH-05 | Lọc khoảng thời gian | `OKyGon` (`LocGon.tsx:84`), `ChungTuPage.tsx:300` | — | 3 | lọc ở máy khách (tải hết chứng từ) |
| MH-06 | Lọc số tiền > / < | `DataGrid.tsx:158` `matcher` | — | 3 | không test trên `main` |
| MH-07 | Kết hợp nhiều lọc cột | `DataGrid.tsx:308` (`every`) | `uiKitHost.test.tsx:44` (chỉ số đếm) | 3 | chưa test kết hợp |
| MH-08 | Sắp tăng / giảm theo cột | trên `main` **không có** nút sắp (`setSort` chỉ gọi với `null`) | — | 0 | có ở `dev` (#1852, 7 test); lên lõi ở S047-45 (open-silk #728) |
| MH-09 | Làm mới không mất phạm vi | `refresh` = `invalidateQueries`; phạm vi ở `useState` | — | 3 | không test; tải lại trang mất hết lọc |
| MH-10 | Ẩn / hiện **và đổi thứ tự** cột | ẩn / hiện: hộp cột (`DataGrid.tsx:490`) | — | 2 | **không có đổi thứ tự cột** (kéo rộng không phải đổi thứ tự) |
| MH-11 | Thao tác dòng theo trạng thái | cột "Chức năng" (`ChungTuPage.tsx:513`) | API `bo-ghi-so-mua-hang.test.ts` | 3 | không test giao diện |
| MH-12 | Quyền tạo, sửa, xem, trả tiền | máy chủ: `requirePermission(quyenThaoTac('mua-hang.chung-tu', …))` ở mọi lệnh ghi (`routes.ts:76…880`) | API `phan-quyen-mua-hang.test.ts:66, 78, 93, 104` | 3 | màn chỉ dùng `tt.them`; Sửa / Ghi sổ / Bỏ ghi / Xoá / Trả tiền không ẩn theo quyền; trả tiền đi quyền Quỹ, không quyền Mua; chưa test 403 khi thiếu quyền xem |
| MH-13 | Chọn dòng mở xem nhanh | `XemNhanhPhieu` (`ChungTuPage.tsx:695`) | `khung.test.tsx:29, 35` (`BangNho`) | 3 | chưa test xem nhanh |
| MH-14 | Nhấp đúp mở chi tiết | `onRowDoubleClick` (`ChungTuPage.tsx:690`) | — | 3 | không test |
| MH-15 | Tổng sau lọc và **phân trang** | tổng `sum` trên dòng sau lọc, nhãn "(đang lọc)" | — | 2 | **không phân trang** (máy chủ trả hết; cuộn ảo không phải phân trang); lọc kỳ / chi nhánh không bật nhãn "(đang lọc)" |
| MH-16 | Đang tải, trống, lỗi | `Loading`, `ErrorBox`, `emptyText` | — | 2 | lỗi: `data` rỗng nên vòng tải quay mãi dưới `ErrorBox` (`ChungTuPage.tsx:683, 689`). **Đã sửa ở `dev`** (#1880, hàm `trangThaiVung` + 5 test); điểm trên `main` giữ 2 tới khi `dev` lên `main` <!-- [2026-12-16 12:39 AM Võ Hoàng] PHASE-047 — MH-16: ghi bản sửa ở dev (đóng góp) --> |
| MH-17 | Lưu và khôi phục cấu hình | rộng / ẩn cột ở `localStorage` `ketoan.grid.*` | — | 2 | lọc, kỳ, chi nhánh không lưu, URL không ghi lại; không có view đã lưu |
| MH-18 | Màn hình nhỏ | thanh nút xuống dòng, ngăn lọc `@media 900px` | — | 2 | không có bố cục danh sách cho màn nhỏ |
| | **Tổng** | | | **47 / 90 (52 %)** | **0 / 18 đạt mức 5 (PASS)** |

Điểm tham chiếu của phụ lục là 64 / 90, đo trên `33cc248a8`. Lần này thấp hơn vì chỉ chấm 5 khi có test đã chạy; mã có mà chưa test thì tối đa 3–4.

Việc để lên PASS, theo thứ tự:

1. Test giao diện vẽ `ChungTuPage` (MH-01…09, 11, 13, 14, 16), sau khi `test:web` vào CI.
2. Nhận sắp và chỗ cắm khi trống từ lõi (S047-45).
3. ~~Sửa trạng thái lỗi (MH-16).~~ Đã vào `dev` (#1880); còn test vẽ màn khi lỗi tải (bước 1).
4. Ẩn thao tác dòng theo `useThaoTac`, và test 403 khi thiếu quyền xem (MH-12).
5. Đổi thứ tự cột (MH-10) và phân trang phía máy chủ (MH-15): cần năng lực lõi (VFER), chưa tự làm.

Các lỗi ở mã của người khác ghi để giao việc, chưa sửa (R-REV-5).
