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
