# Điểm nghẽn ERP10K và đường gỡ theo lane
<!-- [2026-12-24 05:56 PM Johnny Chu - Chu Hoàng Anh] ERP10K — tài liệu phân tích sáu điểm nghẽn và đường gỡ theo lane -->
<!-- [2026-12-26 01:50 PM Johnny Chu - Chu Hoàng Anh] GO-NGHEN-2612 — phase A gỡ nghẽn liên lane: đo lại 10 điểm nghẽn trên main 26/12; bản 24/12 giữ ở cuối làm lịch sử -->

Bản đo mới nhất ở §A (26/12). Bản 24/12 giữ nguyên ở §L để so. Cả hai là **bản đề xuất để chủ duyệt**, không đổi CLAIMS, backlog, gate hay điểm chính thức của lane nào.

## A. Đo lại ngày 26/12/2026 (phase A — chỉ đọc)

### A.1 Mốc đo

| Repo | `main` | Ghi chú |
|---|---|---|
| open-ketoan | `f3c212ae9` (dev `c87c8a74c`) | `dev` → `main`: **0 commit** chưa lên (đã gộp #2819). Điểm nghẽn "141 commit dev" của bản 24/12 **đã hết** |
| open-silk | `90410b05d` | bản phát hành mới nhất v0.9.15 (`3483497a`); open-ketoan ghim 0.9.15 (#2764) |
| bizcity-platform | `268df7e61` | công cụ vòng học `tools/silk.mjs loop` |
| open-ba | `9006cca7e` | bảng LL1–LL7 `catalog/scoreboard.json` (25/12 12:32Z) |

Bảng việc (`node scripts/bang-viec.mjs --check` ⇒ *tệp sinh khớp nguồn*): **865** việc — Xong 471 · Đang làm 37 · Bị chặn 35 · Chờ đủ tín hiệu 100 · Chưa ai nhận 217 · Hoãn 5. **Trùng mốc #2813** (chưa đổi).

### A.2 Kiểm lại từng điểm nghẽn

| ID | Điểm nghẽn (bản yêu cầu) | Thực tế 26/12 (bằng chứng) | Loại | Người gỡ |
|---|---|---|---|---|
| BLOCK-01 | SUC-06b thiếu chỗ cắm TabWorkspace / WindowDock | **Có thật nhưng chưa được định nghĩa.** Chỉ có ở open-ketoan (#2813, chỉ tài liệu). open-silk `main` không có dòng nào nhắc "SUC-06b": không đặc tả, không giữ chỗ, không PR. SUC-06a đã phát hành từ 0.9.11 (#902): `dock-kit` có `TabRemote`, `confirmFull`, `status` / `renderBlocked`, `DraftKeeper`, `useKeptDraft`; `workspace-model` có `WorkspaceSession`, `SeatHandle`, `SeatSwitcher`. App `TabWorkspace.tsx` chỉ dùng hàm thuần của lõi (`closeTabs`, `moveTab` …), `WindowDock.tsx` tự dựng dock trên `createDockStore`. Sáu tệp `apps/web/src/layout/*` hiện **không ai giữ** | Thiếu năng lực lõi + **thiếu đặc tả** | Lõi (open-silk PHASE-008) — trước hết là một bản đặc tả SUC-06b |
| BLOCK-02 | Xung đột quyền sửa tệp | 27 dòng đang làm. **8 dòng đã có PR merge từ 10–29 ngày trước mà vẫn "đang làm"**: NT-KHO-005 (#720), NT-BH-052/054 (#724), NT-MH-033 (#815), NT-MH-035 (#818), NT-MH-036 (#820), NT-MH-037 (#821), NT-MH-038 (#823), CHUNG-TU · DIEUCHINH (#1969). Dòng DIEUCHINH (hoanganh8389) còn giữ `CashVoucherForm.tsx`, `ChiTietHoaDon.tsx`, `xu-ly-hoa-don.css` — chính ba tệp S047-48 đợt 3 đang chờ. Giữ thật, còn hoạt động: `theme.css`, `apps/web/src/layout/**` (HT12-CHUAN, Thủy, 3 ngày); `co-cau-moi.css` (BL-15, Kiên, 2 ngày) | **Giữ chỗ hết hiệu lực** (8) + tranh tệp thật (2) | Người giữ trả chỗ; chủ duyệt cách máy phát hiện (A.5) |
| BLOCK-03 | S047-48 chưa hội tụ form | Đợt 3 (Modal / Field / Money → form-kit lõi, CSS lên `bz-*`) **đã làm ở nhánh máy, chưa đẩy**; chờ nhường `theme.css`, `HopDongPage.tsx`, `CashVoucherForm.tsx`, `ChiTietHoaDon.tsx`, `xu-ly-hoa-don.css`, `co-cau-moi.css` | Tranh tệp (một nửa là giữ chỗ hết hiệu lực) | Lane 2, sau khi BLOCK-02 gỡ |
| BLOCK-04 | S047-49 chưa hội tụ chứng từ | Lát 1–2 trên `main`; **lát 3 MH11 (#2815) đã có trên `main`** — ghi chú "mã chưa lên main" ở checklist đã cũ. Lát 4 chờ NT-BH-136, lát 5 chờ S047-48 | Phụ thuộc trong lane 2 | Lane 2 |
| BLOCK-05 | BL-24 chặn BL-29 | **Phần lõi đã gỡ.** `core.draft.candidates` có từ lõi 0.9.15; app dùng ở `apps/api/src/modules/system/tuy-chon-ca-nhan.ts` (#2812, lên `main` qua #2819). UAT68, UAT70, UAT71, UAT82 **đều đạt** trên SCOREBOARD. Chỉ còn trạng thái BL-24 ở lane 2 ghi 🟡 nên BL-29 vẫn hiện "bị chặn" | Thiếu cập nhật trạng thái | Lane 2 (Hoàng) đóng BL-24 nếu đủ điều kiện |
| BLOCK-06 | Store Day Posting Gate, BL-30 | Cổng ở Kernel đã trên `main` (#2658, #2706, #2721). BL-30: **3/9 ca đạt** (L1-C23, C24, C25). C18 chờ L2-H9 → **phía Kernel đạt, phía POS còn lỗ** (xem BLOCK-07, §A.10). C19–C21 chờ BL-08 / BL-18, C22 chờ BL-03, C26 chờ phía POS | Phụ thuộc liên lane | Lane 1 (C18 làm được ngay) |
| BLOCK-07 | L2-H9 mốc cắt ngày | **Mới có hàm thuần, chưa nối** <!-- [2026-12-26 04:10 PM Johnny Chu - Chu Hoàng Anh] GN-B — đính chính: day-cutoff.ts ghi "Chưa nối" (khoá chưa khai, POS chưa áp) -->: `modules/pos/api/domain/day-cutoff.ts` (`businessDateAt`, `dayCutoffMinutes`) + `modules/pos/test/l2-h9-day-cutoff.test.ts` trên `main`; chính tệp ghi "Chưa nối: khai khoá ở `modules/pos/settings.registry.json` và gọi hàm này lúc lập chứng từ". Khoá `bizcity.pos.day_cutoff` chưa đặt được qua API; POS vẫn lấy ngày theo `todayVn()`. Chưa đối chiếu các tình huống ngày nghỉ, đổi cấu hình theo thời gian, không hồi tố ngày đã đóng | Thiếu tích hợp + thiếu bằng chứng | Lane 2 (Hoàng) nối, trong tệp của dòng HT12-CHUAN + KHUNG-ERP (Thủy) — cần phối hợp CLAIMS |
| BLOCK-08 | Workspace & Business Accountability | **Chưa đo ở phase A** (chỉ ghi nhận: lõi có `WorkspaceSession` / `WorkspaceDesk` / `WorkQueue`; app dựng dải ghế riêng `DaiGhe.tsx` trên `lib/ghe`, không dùng `SeatSwitcher`) | — | Đo ở phase A2 |
| BLOCK-09 | Vòng học Failure Ledger | Máy đo (`node tools/silk.mjs loop` của bizcity-platform, ghi vào open-ba `catalog/scoreboard.json` 25/12): **LL1 11 · LL2 11 · LL3 11 · LL4 11 · LL5 0 · LL6 0 · LL7 0**. Cả 11 bài học dừng ở LL5 vì `SCOPE_NOT_REVIEWED`: chưa có dòng `silk-review:` của người rà (`docs/silk/REVIEW.md` không có trên `main` của open-silk lẫn open-ketoan). Một sổ lỗi duy nhất (`open-silk/docs/LOI-DA-GAP.md`, tới L-250) — không có sổ thứ hai. Đo tác tử tìm và dùng lại (BA-REUSE) **chưa có**. Chưa có dòng sổ lỗi cho EVENT_ENTRIES_STALE, SUC-06b, mốc cắt ngày, bàn giao phiếu dở; L-241 (ghi sổ trước khi đủ điều kiện) chưa nối `trust.*` nên ngoài vòng | Thiếu quyết định của người (M1) + chưa đo | Chủ / người rà Silk (M1); lõi + open-ba (đo BA-REUSE) |
| BLOCK-10 | Backlog bị chặn | 35 việc "bị chặn" **đều ở phase cũ (001–046)**, không việc nào thuộc BLOCK-01…08 (các điểm đó nằm ở checklist PHASE-047 và tài liệu lane, không ở cột "Bị chặn"). Phân loại ở A.3 | — | — |

### A.3 Phân loại 35 việc "bị chặn" (lý do lấy từ ô trạng thái của checklist)

| Loại | Số | Việc |
|---|---:|---|
| Chờ quyết định của chủ / kế toán trưởng / nhóm lõi | 21 | S002-1, S007-7, S008-4, S009-5, S015-3, S018-18, S018-19, S020-15, S023-5, S024-19, S029-23, S030-12, S030-13, S030-14, S030-20, S030-27, S030-28, S031-3, S031-14, S037-34, S044-2 |
| Ngoài repo (GitHub, repo khác) | 5 | S001-6 (bật Private Vulnerability Reporting), S040-20 (Actions bị khoá vì thanh toán), S045-10 (open-cake), S046-6, S046-8 (open-silk) |
| Phụ thuộc việc khác | 4 | S024-9 (sau S024-11), S029-26 (sau S029-23), S037-16 (sau PHASE-032 B6), S046-3 (sau PHASE-045 B6 — S045-15 còn 🟡) |
| Chờ nhả tệp | 1 | S029-5 (`actions.ts`, `kernel/src/index.ts`, `document.service.ts`) |
| Thiếu số đo / chạy thật | 2 | S014-5, S029-8 |
| Đã rút nhưng còn ở cột chặn | 1 | S031-27 ("rút 2026-11-08") |
| Còn lại | 1 | S029-32 (ô trạng thái không ghi lý do chặn rõ) |

Gỡ **một lần** mà giải phóng nhiều nhất là các câu hỏi chờ chủ / kế toán trưởng / nhóm lõi (21 việc), nhưng chúng **không** nằm trên đường găng ERP 10.000 cửa hàng hôm nay. Đường găng thật nằm ngoài cột "Bị chặn" (A.4).

### A.4 Bản đồ phụ thuộc và đường găng (26/12)

```text
Giữ chỗ hết hiệu lực (8 dòng) ──► nhả CashVoucherForm / ChiTietHoaDon / xu-ly-hoa-don.css
Thủy nhường theme.css + layout ─┐
Kiên nhường co-cau-moi.css ─────┼─► S047-48 đợt 3 (đã làm ở máy) ─► S047-49 lát 5 ─► BL-27 (cùng BL-19)
                                │
Đặc tả SUC-06b (open-silk) ─► lõi phát hành ─► nâng ghim ─► S047-50 đợt 2 (sáu tệp layout, không ai giữ)

Lane 2 đóng BL-24 (UAT đủ) ─► BL-29 (lane 4)

L2-H9 hàm thuần (trên main) ─► nối vào POS (khoá + lúc lập chứng từ) ─► L1-C18 đủ (phía Kernel đã đạt)
BL-08 quầy × ca / BL-18 ─► L1-C19…C21;  BL-03 ─► L1-C22;  POS ─► L1-C26   ⇒ BL-30 đủ 9/9

Người rà Silk (M1) ─► LL5 ─► intake từ bài học (LL6) ─► chạy lại sau ≥ 3 ngày (LL7, sớm nhất 27/12)
```

Đường găng ERP 10.000 cửa hàng: **BL-30 (cổng ghi sổ theo ngày cửa hàng)** và **khung chứng từ (S047-48 → S047-49 → BL-27)**. Hai chuỗi này độc lập với SUC-06b.

### A.5 Bảng chỉ số gỡ nghẽn — mốc (baseline)

| Chỉ tiêu | Mốc 26/12 | Nguồn |
|---|---:|---|
| Việc "bị chặn" (bảng việc) | 35 | `docs/phases/BANG-VIEC.md` (`bang-viec.mjs --check` khớp) |
| Điểm nghẽn liên lane của bản yêu cầu còn thật | 7 / 10 | §A.2 (BLOCK-05 đã gỡ phần chính; 04 một phần; 07 mới có hàm thuần — đính chính 26/12 chiều; 08 chưa đo) |
| Dòng giữ chỗ đang làm | 27 | `CLAIMS.md` trên `main` `f3c212ae9` |
| Dòng giữ chỗ đã có PR merge mà vẫn "đang làm" | 8 | §A.2 BLOCK-02 (`gh pr list --head <nhánh>`) |
| Tệp bị tranh giữ chặn S047-48 | 6 (3 do giữ chỗ hết hiệu lực) | §A.2 BLOCK-03 |
| Commit `dev` chưa lên `main` | 0 | `git rev-list --count --no-merges origin/main..origin/dev` |
| BL-30 ca đạt | 3 / 9 | `SCOREBOARD.md` |
| Điểm lane 1 · 2 · 3 · 4 | 88,9 · 90,7 · 80,5 · 50,3 | `SCOREBOARD.md` (#2820) |
| Sổ lỗi | 1 sổ, tới L-250 | `open-silk/docs/LOI-DA-GAP.md` |
| LL1 … LL7 | 11 · 11 · 11 · 11 · 0 · 0 · 0 | `open-ba/catalog/scoreboard.json` (25/12 12:32Z) |
| Đo tác tử dùng lại (BA-REUSE) | chưa đo | `open-ba/catalog/SCOREBOARD.md` "Chỉ số chưa đo" |

Cột "Hiện tại / Chênh" thêm ở mỗi lần đo sau, cùng lệnh.

### A.6 Việc làm được ngay, không cần ai quyết

| Việc | Lane | Ghi chú |
|---|---|---|
| L1-C18 qua API (ngày kinh doanh theo mốc cắt ngày của chi nhánh) | 1 | Phía Kernel làm được ngay; phía POS chờ L2-H9 nối (đã làm ở §A.10) |
| Ghi dòng sổ lỗi cho các tình huống chưa có (mốc cắt ngày, bàn giao phiếu dở, EVENT_ENTRIES_STALE) — chỉ khi đúng là lỗi đã gặp | 1 + lane sở hữu | Không tạo sổ thứ hai; một dòng cho một lỗi thật |
| Viết bản đặc tả SUC-06b từ ma trận khoảng trống (§A.7) vào open-silk PHASE-008 | lõi | Chỉ tài liệu; mã sau khi chủ duyệt |
| Sửa ghi chú cũ ở checklist S047-49 ("mã chưa lên main") | 2 | Tệp của lane 2 — báo Hoàng |

### A.7 Ma trận khoảng trống SUC-06b (suy từ mã — chưa có đặc tả)

| Năng lực | Lõi có | App tự làm | Chỗ cắm có thể thiếu |
|---|---|---|---|
| Kho thẻ trên máy chủ / gộp | `TabRemote`, `mergeTabs` | `TabWorkspace.tsx` (`KHOA_THE`) | Có lẽ không thiếu — app cắm `remote` được |
| Hỏi khi đủ thẻ | `confirmFull` | `hoiThe` | Có lẽ không thiếu |
| Khoá thẻ theo ghế | `status` / `metaOf` / `renderBlocked`; `SeatHandle` | `lib/ghe` `xetTheTheoGhe` | Bộ nối nhỏ `ghe` → `status` |
| Thân thẻ giữ sống (Routes) | `render(tab, active)` | `Routes` riêng | Cần kiểm (chưa đo) |
| Khoá theo người, đặt lại khi đổi người | `storeKey` | `khoaTheoNguoi`, `theoDoiChuMay` | Chưa rõ |
| Nháp qua tải lại | `DraftKeeper` (đồng bộ) | localStorage theo người | `DraftKeeper` bất đồng bộ / máy chủ |
| Đồng bộ phiếu dở + bàn giao | — | `WindowDock.tsx` + `phieu-do-may-chu.ts` | Hợp đồng bàn giao / phiếu được giao |
| Mở rộng dock | `WindowDock({store})` | dock riêng, `useDockWindow(…, giu)` | Chỗ cắm mục / thao tác của dock |
| Cửa sổ còn sau khi đóng thẻ | — | `baoDongThe` | Móc "đóng thẻ" nối dock |
| Dải ghế | `SeatSwitcher` (theo phiên) | `DaiGhe.tsx` trên `lib/ghe` | Bộ nối `ghe` → `WorkspaceSession` |

`lib/ghe.ts`, `lib/phieu-do-may-chu.ts` đang thuộc dòng KHUNG-ERP (Thủy); `BanGiaoPhieuDo.tsx` thuộc dòng BL-24 (lane 2).

### A.8 Cần chủ dự án quyết

| # | Câu hỏi | Đề xuất | Vì sao |
|---|---|---|---|
| Q-GN-1 | Trả 8 dòng giữ chỗ đã merge (A.2 BLOCK-02)? Dòng DIEUCHINH là của tài khoản hoanganh8389 | Người giữ (hoặc chủ thay người giữ đã nghỉ phiên) trả bằng một PR chỉ tài liệu | Nhả ngay ba tệp S047-48 đang chờ; không thu hồi chỗ của ai còn làm |
| Q-GN-2 | Máy có tự phát hiện "PR đã merge mà dòng vẫn đang làm" không? | Mở rộng `scripts/nhan-viec.mjs` (đã có cảnh báo quá 3 ngày, R-FLOW-6) thêm mục "PR đã merge", **chỉ cảnh báo**, không đổi luật SC-FLOW-1 | Không tạo công cụ mới; quyết thu hồi vẫn là của người |
| Q-GN-3 | Ai viết đặc tả SUC-06b, ở đâu? | Lõi (open-silk PHASE-008), lấy §A.7 làm đầu vào; Hoàng rà vì là người làm S047-50 | Không có đặc tả thì không ai làm được, cũng không đo được khi nào xong |
| Q-GN-4 | Người rà Silk (M1) cho 11 bài học đang dừng ở LL4 | Chủ chỉ định người rà; dòng `silk-review:` theo khuôn `silk-maturity.mjs` | Đây là chỗ duy nhất chặn LL5 cho cả 11 bài học |
| Q-GN-5 | BL-24 đã đủ 4 UAT: đóng để mở BL-29? | Hoàng xác nhận đủ phạm vi (đơn vị, chi nhánh, kho) rồi đóng | Không tự đổi trạng thái việc của lane khác |
| Q-GN-6 | Thứ tự phase B | (1) Q-GN-1 + L1-C18; (2) S047-48 đợt 3 lên; (3) đặc tả SUC-06b; (4) M1 cho vòng học | Đường găng trước, việc rẻ mà giải phóng nhiều trước |

### A.9 Chưa biết

- BLOCK-08 (Workspace, trách nhiệm) chưa đo.
- Phạm vi đầy đủ của test L2-H9 so với các tình huống ở bản yêu cầu chưa đối chiếu từng ca.
- App dùng được `TabWorkspace` của lõi như hiện có hay không (giữ sống thẻ, kéo thả, menu chuột phải) chưa kiểm chi tiết.
- Sổ lỗi có thể có dòng về phạm vi kho / mất trạng thái chứng từ với cách viết khác (mới tìm theo từ khoá).
- Bảng LL1–LL7 chưa chạy lại sau 25/12.

### A.10 Phase B — kết quả (chủ giao toàn bộ Q-GN cho lane 1, 26/12)
<!-- [2026-12-26 04:10 PM Johnny Chu - Chu Hoàng Anh] GN-B — kết quả phase B trong open-ketoan; phần lõi (Q-GN-3, Q-GN-4) ở open-silk -->

| Câu | Đã làm | Bằng chứng |
|---|---|---|
| Q-GN-1 | Trả 8 dòng giữ chỗ đã merge; nhả `CashVoucherForm.tsx`, `ChiTietHoaDon.tsx`, `xu-ly-hoa-don.css` cho S047-48 đợt 3 | #2825 |
| Q-GN-2 | `node scripts/nhan-viec.mjs` (list) cảnh báo ▲ dòng giữ chỗ có PR của nhánh đã merge từ ngày giữ chỗ mà nhánh không còn PR mở — chỉ cảnh báo, không đổi SC-FLOW-1; hàm thuần `giuChoDaMerge` ở `flow.lib.mjs`, ca thử ở `flow.test.mjs` (20/20). Chạy thật 26/12 chiều: **thêm 10 dòng** cần người giữ xem lại (PHASE-044 B3–B11 #2463, CN05 #1835, NT-KT-002 #2000, NT-KHO-017 #2014, NT-KHO-018 #2435, HT12-CHUAN + KHUNG-ERP #2797, STORE-DAY-RT #2740 …) — không tự trả vì có thể còn làm tiếp trên cùng nhánh | PR GN-B |
| Q-GN-3 | Đặc tả SUC-06b ở open-silk PHASE-008 `30-SUC-06B-SHELL-SEAMS.md` (từ ma trận §A.7, đối chiếu mã): app chỉ dùng hàm thuần của `dock-kit`, không dựng `TabWorkspace` của lõi; thiếu 10 chỗ cắm T1–T10 (khôi phục / điều hướng qua `resolve`, khoá theo người, đóng dấu ghế muộn, báo thẻ bị khoá, giữ nháp bất đồng bộ qua `core.draft.*` …), bốn lát 06b-1…4, câu hỏi chủ Q06b-1…3. Mã lõi chờ chủ chốt Q06b; người rà Võ Hoàng | open-silk #997 (đã merge) |
| Q-GN-4 | Bản rà M1 cho **14 Trust Silk** của 11 bài học (tệp REVIEW.md trong thư mục docs/silk của open-silk, đề xuất chờ chủ merge: phạm vi / oracle / verifier từng Silk + dòng `silk-review:` mang tên chủ). Đo trên nhánh: 14 Silk M1 `SCOPE_NOT_REVIEWED` → **PASS**. **Chỉ có hiệu lực khi chủ merge** (merge = chữ ký người rà); lane 1 không merge. Vòng học vẫn dừng ở **LL4** (`NO_RUN_RECEIPT`, đo 26/12: LL4 = 0, không phải 11 như bảng 25/12): biên nhận chạy thuộc dòng EXP-LOOP LL4 của lane T (open-silk CLAIMS, đang làm) | open-silk #998 (chờ chủ) |
| Q-GN-5 | BL-24 ✅ do Hoàng đóng ở #2824 (cùng ngày); lane 1 thêm `apps/api/test/bl-24-lich-su-ban-giao.test.ts` — mỗi bước bàn giao / nhận một bằng chứng `audit_logs` đúng người làm, kể cả lần giao sai phạm vi kho bị từ chối; chủ phiếu sau khi nhận là người nhận. BL-29 hết chờ BL-24 | PR GN-B |
| Q-GN-6 | Theo thứ tự đề xuất: Q-GN-1 → L1-C18 → S047-48 (đã nhả tệp) → SUC-06b → M1 | — |
| L1-C18 | `apps/api/test/l1-c18-ngay-kinh-doanh.test.ts`: phía Kernel **đạt** (ca 22:00 → 02:00 với mốc 04:00 tính bằng `businessDateAt` thật vào một Store Day); phía POS `it.fails` **[lỗ còn]** — khoá `bizcity.pos.day_cutoff` chưa đặt được. Ca tính **ĐỎ** tới khi L2-H9 nối | PR GN-B, SCOREBOARD |
| S047-49 | Sửa ghi chú cũ "mã chưa lên main" của lát 3 (#2815 đã lên main qua #2819) | PR GN-B |

Còn lại sau phase B: nối L2-H9 vào POS (lane 2 + dòng HT12-CHUAN); S047-48 đợt 3 lên (lane 2, tệp đã nhả trừ `theme.css`, layout, `co-cau-moi.css`); lõi làm SUC-06b sau khi chủ chốt Q06b-1…3 (open-silk #997); vòng học: lane T nạp biên nhận LL4, chủ rà và merge open-silk #998 ⇒ LL5; LL6 / LL7 sau đó. Còn 10 dòng giữ chỗ có PR đã merge (Q-GN-2) chờ người giữ xem lại.

---

## L. Bản 24/12 (lịch sử)

Đo trên `main` lúc 17:53 ngày 24/12/2026 (commit `e381f7c08`). Đây là **bản đề xuất để chủ duyệt thứ tự**, không đổi CLAIMS, backlog, gate hay điểm chính thức ([ERP10K §7](../../audits/ERP10K-MATURITY-AUDIT-2026-12-24.md): thứ tự chính thức do chủ duyệt). Điểm lane lấy nguyên từ [SCOREBOARD](SCOREBOARD.md): 95,1 / 89,3 / 82,6 / 61,9. Điểm trưởng thành ERP vẫn là 33/60 theo [kiểm toán 24/12](../../audits/ERP10K-MATURITY-AUDIT-2026-12-24.md); lượt test lại toàn bộ trên `main` chưa xong nên chưa có số mới.

## 1. Kết luận

Bảng sáu việc ưu tiên giao hôm nay đúng về người, nhưng **sai ở ba chỗ về nguyên nhân**:

1. **Hai việc "giải phóng" không còn chặn như bảng ghi.** Mục "Việc đang chặn lane khác" của SCOREBOARD sinh từ cột phụ thuộc, không đo việc có thật sự còn chặn. L1-13 ghi chặn BL-07, nhưng BL-07 đã ✅ (UAT41, UAT42 xanh). L1-13 hiện chỉ còn chặn BL-18.
2. **UAT43 và UAT49 không gỡ được bằng việc của Thủy.** Cả hai lỗ còn lại nằm ở lõi và luật định khoản, thuộc lane 1. Thủy chỉ đổi được ca sau khi lane 1 xong.
3. **BL-24 còn một phần chờ lane 1, và BL-08 mức quầy × ca không có trong bảng.** BL-08 chi tiết (lane 4) nằm trên đường găng của BL-30 và G1 nhưng không có dòng nào.

Thêm một điểm nghẽn xuyên lane không nằm trong bảng: **mã ở `dev` chưa lên `main`**. `origin/dev` có 141 commit mà `main` chưa có (`main` có 32 commit dev chưa có). Đã kiểm từng việc: BL-04 (`856ee4b7d`) và H2 (`e751e8825`) **chưa** vào `main`; S047-49 lát 1–2 và BL-24 **đã** vào `main` (ghi chú "mã chưa lên main" trong lane 2 đã cũ). Gate chỉ tính phần đã vào `main`.

## 2. Phân tích từng điểm nghẽn

| # | Việc (người) | Bảng giao ghi | Thực tế hôm nay | Điểm nghẽn thật | Gỡ bằng | Nghiệm thu |
|---|---|---|---|---|---|---|
| 1 | **BL-30** Store Day Accounting Gate (Hoàng Anh) | P0 | 🟡. Mô hình thuần, hợp đồng và cổng ghi sổ đã vào `main` (#2529, #2658). Chủ đã chốt chính sách 10 điểm và giờ chờ QR 24 giờ (24/12). L1-C18…26 chưa chạy ca API nào | Không phải thiếu sức làm. Phụ thuộc BL-18 (đỏ), BL-08 mức quầy × ca (lane 4) và hội tụ với `ghi-so.ts`. Nối thật trước G1 và G2 là trái ERP10K §3 | Viết và chạy ca API U30-01…16, L1-C18…26 trên cổng đã merge, giữ tắt nghiệp vụ. Chốt tên mã lỗi U30-06/07/11 (còn mở). Nối `modules/pos/api/ghi-so.ts` chỉ sau khi hàng 2 và hàng 6 xong | L1-C18…26 đạt, U30 trên API thật, đối soát chứng từ ↔ bút toán |
| 2 | **L1-13** (Hoàng Anh) | P0, "giải phóng lane 3" | 🟡. Hợp đồng đã vào lõi (#867) và 9 ca cửa nạp vào `main` (#2533). L1-C14 chưa chạy. BL-07 đã ✅ nên không còn bị chặn | Còn hai lỗ của BL-18: (a) bill trùng theo `reference` chưa gộp theo `collectionId`, (b) chưa có luật định khoản phí QR. Lỗ (b) chưa nằm trong hợp đồng L1-13 | Quyết định `reference` ↔ `collectionId`. Thêm luật phí QR vào gói định khoản (không viết số tài khoản trong mã, đi qua `AccountResolver`). Ca âm: khác tenant, nội dung lệch, thiếu quyền | L1-C14 đạt; lane 3 xác nhận tiêu thụ được; UAT43 hết `it.fails` |
| 3 | **S047-49** (H-Joyy) | P0, "giải phóng BL-27" | Lát 1–2 xong và **đã có trên `main`** (`KhungChungTu.tsx`, commit `c6d4bddcb`); ghi chú "chưa lên main" ở lane 2 đã cũ. Lát 3–5 còn lại, lát 5 chờ S047-48 | BL-27 phụ thuộc cả S047-49 **và BL-19**. BL-19 còn 🟡 vì UAT49 đỏ. Gỡ S047-49 một mình chưa mở được BL-27. Phần khung dùng được đã có trên `main`, nên S047-49 không còn là chỗ chặn thật | Cập nhật ghi chú lane 2 cho đúng. Lane 3 dựng BL-27 ngay trên khung chung ở `apps/web/src/components/chung-tu/`, chỉ còn phụ thuộc BL-19. Lát 3–5 và lát 5 để sau S047-48 | UAT73…76 (BL-27) chạy được trên khung chung |
| 4 | **BL-24** (H-Joyy) | P0, "giải phóng lane 4" | 🟡. UAT68, 70, 71, 82 đạt (API 7/7 và 4/4, web 10/10); mã đã có trên `main` (`04e142464`) | Phần còn lại chờ **lane 1**: YC-L1-BL24-3, `core.draft.candidates`, lõi 0.9.11 chưa có. Danh sách người nhận bàn giao chưa lọc theo quyền. BL-29 (lane 4) chỉ cần phần đã đạt của BL-24, không cần chờ phần lọc quyền | Lane 1 quyết định đưa `candidates` vào lõi hay dùng tạm ở app. Lane 4 bắt đầu BL-29 trên phần đã đạt, ghi giới hạn | UAT83 (BL-29); danh sách nhận lọc đúng quyền |
| 5 | **UAT43, UAT49 và Failure Loop** (Thủy) | P1 | UAT43 **đỏ thật** từ 17:20 (bộ sinh đã sửa: `it.fails` mang mã ca là ĐỎ), lane 3 giảm 84,7 → 82,6. UAT49 đỏ đúng: gửi trùng mã khác nội dung ở cửa nạp lõi (L-233) | Lỗ của UAT43 thuộc hàng 2; UAT49 thuộc L-233 (lane 1, đã có giữ chỗ). Thủy không tự gỡ được | Thủy: giữ hai ca ở dạng đỏ có nhãn `[lỗ còn]`, chuẩn bị sẵn bản sửa ca để đổi `it.fails` → `it` trong cùng PR sau khi lane 1 xong. Phần việc của riêng Thủy: Failure Ledger cho D10 và phí QR, nâng Silk BL-03 vào `docs/silk/index.json` | UAT43, UAT49 xanh không còn `it.fails`; FL và Silk có `linkedCases` > 0 |
| 6 | **BL-15, BL-16, kiểm soát tổ chức** (Kiên) | P1 | BL-15 🟡 đang làm (giữ chỗ 17:42). BL-16 ☐ làm được ngay. BL-04 xong, L4-C01 đạt, nhưng mã (`856ee4b7d`) mới ở `dev` | Thứ tự trong lane. Việc khoá cổng là **BL-08 mức quầy × ca × phương thức** (chặn G1 và BL-30). BL-15, BL-16 thuộc G2 và R07 | Đề xuất làm BL-08 chi tiết trước BL-16. Đưa BL-04 lên `main` để L4-C01 tính điểm. BL-29 sau BL-24 | UAT25…27, UAT28/29/31/32; cửa hàng im lặng không biến mất; 99/100 là thiếu |

## 3. Thứ tự gỡ (đường găng phụ thuộc, chưa có ước lượng effort)

```text
Chủ:      mở lại thanh toán GitHub ──► CI chạy lại cùng SHA (G0)
Lane 1:   L1-13 (reference ↔ collectionId) ─► luật phí QR ─► L-233 (cửa nạp)
Lane 3:   ──────────────► sửa UAT43, UAT49 (đổi it.fails → it) ─► BL-27
Lane 4:   BL-08 quầy × ca ───────────────────────────┐
Lane 2:   BL-24 (đã trên main) ─► BL-29                │
Lane 1:   YC-L1-BL24-3 (candidates) ─► BL-24 hoàn chỉnh │
                                                      ▼
Lane 1:   BL-30 nối thật (sau G1 + G2), hội tụ ghi-so.ts
```

Việc làm được song song ngay hôm nay, không chờ ai: ca API cho BL-30 (lane 1), BL-08 chi tiết (lane 4), đưa BL-04 và H2 từ `dev` lên `main` (lane 4 và lane 2), Failure Ledger và Silk (lane 3).

## 4. Việc theo lane

**Lane 1 · hoanganh8389**
- Quyết định `reference` ↔ `collectionId` và luật phí QR; đóng L1-C14.
- L-233 ở cửa nạp lõi (gỡ UAT49).
- Trả lời YC-L1-BL24-3 (`core.draft.candidates`).
- BL-30: ca API trên cổng đã merge; chưa nối thật.
- Khai `seat:` cho action ghi (kiểm toán ghi 0 action gắn ghế).

**Lane 2 · H-Joyy**
- Đưa H2 (`e751e8825`) lên `main`; sửa ghi chú S047-49 và BL-24 ở lane 2 (mã đã trên `main`).
- Phần Store Day realtime theo [bản đồ S0](store-day-rt-s0.md); không dựng engine thứ ba.

**Lane 3 · Thuy2k**
- Giữ UAT43 và UAT49 ở trạng thái đỏ trung thực; sửa ca ngay khi lane 1 xong.
- Failure Ledger cho D10 và phí QR; Silk BL-03.
- BL-27 trên khung chung đã có trên `main` (chờ BL-19 / UAT49).

**Lane 4 · TrongKien125**
- BL-08 mức quầy × ca × phương thức, kỳ vọng độc lập với thực nhận.
- Đưa BL-04 (`856ee4b7d`) lên `main`.
- BL-15 đang làm; BL-16 sau BL-08; BL-29 sau BL-24.

**Chủ dự án**
- Thanh toán GitHub (G0 đang BLOCKED).
- Duyệt thứ tự trên, kể cả đề xuất đặt BL-08 chi tiết trước BL-16.
- Duyệt cách đưa 141 commit `dev` lên `main` (PR #2517 hay chia nhỏ).

## 5. Chưa biết

- Phạm vi chính xác của #2658 ngoài dòng ghi ở CLAIMS: tài liệu này chưa đọc diff.
- Lượt test đầy đủ trên `main` chưa xong, nên chưa xác nhận lại UAT49 và BL-18 bằng số mới.
- Chưa có ước lượng effort từng việc; thứ tự trên là phụ thuộc, không phải lịch.
- Tình trạng PR #2517 (`dev` → `main`) chưa được kiểm lại sau kiểm toán.
