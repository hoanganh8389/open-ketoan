# PHASE-046 · 40 — Checklist
<!-- [2026-12-06 10:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — việc con S046-*, đợt 0…4, câu hỏi Q046-*, nhật ký -->
<!-- [2026-12-06 10:51 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — chủ dự án đồng ý đề xuất Q046-1…4; S046-1 xong (#992) -->
<!-- [2026-12-07 08:49 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — đo lại sau v0.3.0: S046-2 nhận, phạm vi đợt 0 thu hẹp; Q046-5; lộ trình tiếp -->

Ký hiệu: ☐ chưa · 🟡 đang · ✅ xong · ⛔ chờ người ngoài nhóm / phụ thuộc repo khác.

## Việc

| ID | Việc | Đợt | Ưu tiên | Code? | Trạng thái |
|---|---|---|---|---|---|
| S046-1 | W0: README, ba bảng đo (API, web, gói), kiểm tận nơi nhận định L chính | W0 | P0 | không | ✅ 2026-12-06: #992 vào `main` (dfe1cea) |
| S046-2 | Đợt 0 (đo lại 07/12): xoá mã chết web 258 dòng (`ExcelImport`, `ChonNhieuTaiKhoan`; **giữ `BlockedHint`** — thành phần chuẩn của R-BLOCK-2 / SC-UI-1, thay khi web lên gói UI lõi ở S046-9); `numbering.ts` → `defaultNumberer` của lõi. Ba mục cũ dời đợt: `PhienBanLoi` → S046-9 (3e, web chưa có `@bizcity/web-shell`); `money.check`, diag events/evidence → S046-6 (3a, `kiem-tien.mjs` chỉ nằm trong repo lõi, chưa vào gói); codemod shim `core/*` → Q046-5 | 0 | P1 | có | ✅ 2026-12-07: #1061 vào `dev` (0d64e42d) — bỏ 287 dòng, thêm 11 |
| S046-3 | Đợt 1: xoá runtime cũ cùng PHASE-045 B6 (S045-15): `main.ts`, observability, metrics.routes, module.actions, db/migrate | 1 | P0 | có | ⛔ PHASE-045 B6 |
| S046-4 | Lõi bổ sung cho đợt 2: module bắt buộc trong `MODULE_ACTIONS`, action api-keys, trường health của app, bí danh mã action | 2 | P0 | — | ⛔ open-silk lane R |
| S046-5 | Đợt 2: `access` + `auth` → action lõi; `notify`, `settings-values`, `settings-overview`; web `ThongBao`, `ConfigCenter`, `TraMa`, `NhapExcelWizard`, `KpiCards` | 2 | P1 | có | ☐ |
| S046-6 | Đợt 3a: khung selfcheck lên lõi (`packages/conformance`), app giữ check N làm plugin + `baseline.json` | 3 | P2 | có | ⛔ open-silk (Q046-3 đã chốt) |
| S046-7 | Đợt 3b: `@bizcity/cli` ở lõi; app đăng ký lệnh kế toán | 3 | P2 | có | ⛔ open-silk (Q046-2 đã chốt: đổi sang `@ketoan/*` trước đợt 3) |
| S046-8 | Đợt 3c: bộ triển khai + sao lưu chung vào `templates/` lõi; vỏ gọi ở đường cũ | 3 | P2 | có | ⛔ open-silk |
| S046-9 | Đợt 3e/f: gói UI web qua web-shell, công cụ quy trình, công cụ đo tiết kiệm (devtools và site provisioning tách sang S046-15, Q046-8) <!-- [2026-12-08 06:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — Q046-8: S046-9 bỏ phần API C (3d), chuyển sang S046-12…16 --> | 3 | P2 | có | ⛔ open-silk (Q046-1, Q046-4 đã chốt); phần đăng nhập / người dùng: bảng chuyển [CHUYEN-DANG-NHAP.md](CHUYEN-DANG-NHAP.md) <!-- [2026-12-07 11:00 PM Johnny Chu - Chu Hoàng Anh] S046-9 — chuyển đăng nhập sang lõi --> |
| S046-10 | Đợt 4: tách T; phân hệ thành ModuleDef; đảo chủ 26 bảng nền (diễn tập trên bản sao CSDL, đối soát 0 lệch) | 4 | P2 | có | ☐ |
| S046-11 | Cổng đo: script chỉ đọc đếm dòng theo nhóm N/L/C/T/G từ bảng phân loại; chạy lại sau mỗi đợt, số vào nhật ký | — | P1 | có | ✅ 2026-12-08 (#1079): `phan-loai.json` (đường dẫn → nhóm) + `scripts/do-app-mong.mjs` (chỉ đọc) + 6 test; mốc đo 67 960 / 120 443 <!-- [2026-12-08 05:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-11 xong --> |
| S046-12 | Đợt 3d lượt A ([KE-HOACH-TACH-C-API](KE-HOACH-TACH-C-API.md)): presence, lỗi trình duyệt, action sự kiện / bằng chứng / mã phát hiện, xoá bảng mô tả lõi — 551 dòng <!-- [2026-12-08 06:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-12…16 từ kế hoạch tách C phía API --> | 3 | P1 | có | ☐ bước 1–2 làm được ngay; bước 5 chờ claim open-silk |
| S046-13 | Đợt 3d lượt B: thư viện, quản lý ứng dụng, MCP — 896 dòng | 3 | P2 | có | ⛔ khối ứng dụng chờ S046-4 |
| S046-14 | Đợt 3d lượt C: hướng dẫn, mẫu in, soi lược đồ — 663 dòng; lõi nhận chủ bốn bảng `help_cards`, `help_places`, `print_profiles`, `print_template_settings` (Q046-7) | 3 | P2 | có | ⛔ claim open-silk |
| S046-15 | Đợt 3d lượt D: tạo site + lệnh `site`, DevTools + công cụ — 2 243 dòng; OpenTelemetry thành phụ thuộc tùy chọn | 3 | P2 | có | ⛔ open-silk; nên sau PHASE-045 B6 |
| S046-16 | Đợt 3d lượt E: cài đặt POS ở lại app làm connector (Q046-6) — đổi mã `core.pos-installation.*` sang tiền tố app có bí danh, `phan-loai.json` đổi nhóm C → G | 3 | P2 | có | ☐ |

## Câu hỏi cho chủ dự án

| ID | Câu hỏi | Đề xuất | Chốt |
|---|---|---|---|
| Q046-1 | Web open-ketoan đi theo `@bizcity/web-shell` (action-id, peer chỉ React, token `bz-*`) hay lõi mở thêm gói UI cho app REST + react-query + react-router? | gói UI mới ở lõi nhận peer react-query / react-router; chuyển dần bằng `provideUiKit` (64 tệp module chỉ đổi nguồn cung) | ✅ chủ dự án đồng ý đề xuất 2026-12-06 |
| Q046-2 | Tên `@bizcity/ui-kit`, `@bizcity/cli`, `@bizcity/kernel`, `@bizcity/vn-rulepacks` của app đang nằm trong scope lõi: đổi sang `@ketoan/*`? | đổi sang `@ketoan/*` trước đợt 3, cùng PR với công cụ quét của lõi | ✅ chủ dự án đồng ý đề xuất 2026-12-06 |
| Q046-3 | Selfcheck chuyển lên lõi thì CI và Docker phải `npm install` trước: chấp nhận? | chấp nhận; giữ một vỏ node trần đọc gói đã cài | ✅ chủ dự án đồng ý đề xuất 2026-12-06 |
| Q046-4 | Công cụ quy trình (CLAIMS, bảng việc, R-SIG): vào `tools/` của open-silk hay open-hub? | open-hub (công cụ của hệ sinh thái, không phải của runtime) | ✅ chủ dự án đồng ý đề xuất 2026-12-06 |
| Q046-5 | Codemod shim `core/*`, `db/*`, `config/env` (18 tệp, 4 dòng mỗi tệp) → import thẳng `@bizcity/platform`? | **không làm**; xếp lại các shim là nhóm G (keo). Giữ một chỗ để đổi đường lõi thì app chỉ sửa tệp keo, đúng NT-UAR-4; codemod chạm ~520 tệp, gồm `phan-he/` đóng băng. Chỉ xoá shim khi không còn nơi import | ☐ chờ chủ dự án |
| Q046-6 | Cài đặt POS (`connections/pos-installation.*`, 313 dòng) thuộc C (lên lõi) hay ở lại app? <!-- [2026-12-08 06:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — Q046-6…8 chủ dự án đồng ý đề xuất --> | ở lại app làm connector: bảng `pos_installations` (0180) của app, mới một app dùng. Chỉ đưa khuôn "ghép thiết bị bằng mã" lên lõi khi có app thứ hai cần | ✅ chủ dự án đồng ý đề xuất 2026-12-08 |
| Q046-7 | Bốn bảng Help và Print (0113, 0103, 0028): lõi nhận chủ ngay ở lượt C, hay dùng tạm bảng của app tới đợt 4? | nhận chủ ở lượt C bằng cơ chế "đã có" như `CORE_COVERED_BY_KETOAN`; bốn bảng chỉ trỏ `tenants`, không dính sổ | ✅ chủ dự án đồng ý đề xuất 2026-12-08 |
| Q046-8 | Tách S046-9 cho nhỏ? | phần API C thành năm việc S046-12…16 (lượt A–E), mỗi việc một claim và số đo; S046-9 giữ phần web, công cụ quy trình | ✅ chủ dự án đồng ý đề xuất 2026-12-08 |

## Nhật ký

- 2026-12-08 18:25 — <!-- [2026-12-08 06:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — kế hoạch tách C phía API --> Chủ dự án đánh giá bốn chỉ số (tỷ lệ tái dùng lõi, độ thuần nghiệp vụ, hạ tầng trùng, chi phí lõi) theo bảng "hạ tầng chung cần chuẩn hoá — 4 666 dòng", rồi yêu cầu "lập kế hoạch tách kỹ từng phần cụ thể"; đồng ý đề xuất Q046-6…8. Kế hoạch: [KE-HOACH-TACH-C-API](KE-HOACH-TACH-C-API.md), 13 khối, năm lượt A–E (S046-12…16). Kiểm lại trên `main` `3b33320c`: số dòng 13 khối cộng đúng 4 666; lõi open-silk `32305fbf` chưa có presence, help, print, route devtools; đã có engine thư viện (một action), bộ ghi lỗi trình duyệt, bảng `mcp_confirm_tokens`, `app_installations`, bộ tạo site, ảnh chụp lược đồ. Bốn bảng Help / Print chỉ trỏ `tenants`.

- 2026-12-08 17:38 — <!-- [2026-12-08 05:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-11 xong --> S046-11 xong (#1079 vào `dev`). Mốc đo đầu bằng script trên `main` (`node scripts/do-app-mong.mjs`): N 52 483 · L 2 934 · L? 3 194 · C 32 354 · T 19 927 · G 9 551 · chưa phân loại 0; **không phải nghiệp vụ 67 960 / 120 443 dòng**; 18 326 dòng phân loại "chưa chắc" (`--chi-tiet` đánh `~`). Số script lớn hơn số W0 đếm tay (116 115 dòng; ~63,2k không phải nghiệp vụ) chủ yếu vì web C 19 695 so với W0 13 540 (tệp W0 chưa liệt kê, nay có quy tắc). Từ nay so tiến độ với mốc 67 960 của script, không so với số W0. Test chưa gắn CI (`conformance.yml` ngoài phạm vi).

- 2026-12-07 23:00 — <!-- [2026-12-07 11:00 PM Johnny Chu - Chu Hoàng Anh] S046-9 — chuyển đăng nhập sang lõi --> Chủ: "lưu ý để ko bị duplicate với open-ketoan, quá trình làm nên move từ open-ketoan sang". Lõi open-silk lấy `LoginPage`, `ChangePasswordModal`, `UserMenu`, `UsersPage` làm điểm xuất phát cho màn đăng nhập / người dùng; open-ketoan xoá bản riêng sau khi lõi phát hành. Chủ chọn: đội open-ketoan làm phía open-ketoan theo [CHUYEN-DANG-NHAP.md](CHUYEN-DANG-NHAP.md). Lỗi tìm thấy: Đăng xuất chỉ xoá vé ở trình duyệt (không có route `/api/v1/auth/logout`).

- 2026-12-07 21:50 — <!-- [2026-12-07 09:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-2 xong --> S046-2 xong: #1061 vào `dev` (0d64e42d). Xoá `ExcelImport`, `ChonNhieuTaiKhoan` (258 dòng) + 2 mục nợ SC-UI-1 đã hết ở baseline; `numbering.ts` thành keo trỏ `defaultNumberer` của lõi. Kiểm: build, typecheck 0 lỗi; 10 tệp test cấp số chứng từ 73/73; selfcheck `--strict` không mục mới. **Dòng app bỏ được: 287 / ~63,2k.**

- 2026-12-07 20:49 — v0.3.0 đã phát hành (#1055) ⇒ đợt 0 hết chặn; chủ dự án: "Làm S046-2 (Đợt 0) ngay", rồi phát hành open-silk beta.11 (V4) và nâng open-ketoan beta.7 → beta.11 (S045-19). Kiểm tận nơi phạm vi đợt 0 trên `dev` `871c9978`: (1) ba tệp web chết đúng 0 nơi import (`ExcelImport` trùng chuỗi con với tên khác, không phải nơi dùng); (2) `defaultNumberer` của lõi (beta.7) **đã có** phép kiểm năm 2000–2100 — sửa nhận định ở README; (3) `kiem-tien.mjs` là công cụ trong repo open-silk, không có trong gói phát hành ⇒ `money.check` chưa thay được, dời S046-6; diag `events`/`evidence` là kiểm selfcheck ngoài tiến trình, cùng dời S046-6; (4) `PhienBanLoi` → `OpenSilkFooter` cần thêm `@bizcity/web-shell` vào web (điểm chặn 3) ⇒ dời S046-9; (5) codemod shim `core/*` chạm khoảng 520 tệp, gồm `phan-he/` đóng băng và đang có claim NT-BH, để bỏ ~64 dòng ⇒ Q046-5. `BlockedHint` 0 nơi import nhưng [RULE-BLOCKED](../../rules/RULE-BLOCKED.md) §3 và câu sửa của SC-UI-1 chỉ định nó cho 449 chỗ nợ ⇒ giữ, chuyển S046-9. `numbering.ts` giữ tệp làm keo (tên `documentNumbers.next`, đường mã trong `bo-may.json`), thân thay bằng `defaultNumberer`. Đợt 0 còn ~0,28k dòng.

- 2026-12-06 22:46 — W0: ba bảng đo; tổng 116 115 dòng quét, N 52 900 · L 3 133 · L? 2 664 · C 26 680 · T 19 214 · G 11 524. Sửa nhận định "9 bảng trùng" thành 26/26, đã có `CORE_COVERED_BY_KETOAN`.
- 2026-12-06 22:51 — Chủ dự án: "đồng ý các đề xuất" ⇒ Q046-1 gói UI mới ở lõi nhận peer react-query / react-router, chuyển dần bằng `provideUiKit`; Q046-2 đổi gói app sang `@ketoan/*` trước đợt 3, cùng PR với công cụ quét của lõi; Q046-3 selfcheck cài trước, giữ vỏ node trần; Q046-4 công cụ quy trình về open-hub. S046-1 xong (#992).
