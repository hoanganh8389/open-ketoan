# WS-HK · Bộ ca nghiệm thu phần lane 2 (Workspace Core First) — đề xuất
<!-- [2026-12-23 10:57 AM Võ Hoàng] WS-HK — bộ ca nghiệm thu lane 2: WS-HK-07, 08, 10 (phía hiển thị), WS-HK-14 (quay về đường cũ), ánh xạ WS-HK-01/02/03, phần bàn giao WS-HK-12 (đóng góp) -->

**Ngày:** 23/12/2026 · **Người làm:** Võ Hoàng (H-Joyy), lane 2 · **Loại:** tài liệu ca + một tệp test.
**Đo trên:** `dev` commit `67c9d7ac0` (có mã H2-1 + H2-2, #2520) và `main` commit `f9ca16834`; lõi open-silk ghim **0.9.11**.

> **Trạng thái: Đề xuất.** Mã WS-HK-xx lấy từ tài liệu bàn giao "Workspace Core First — Zero Core Duplication" (22/12/2026, cho Hoàng và Kiên), mục 8. Tài liệu đó **chưa có trên `main`**, nên theo R-FLOW-7 nó chỉ là bản làm việc: chỗ nào khác `main` thì `main` thắng. WS-HK là mã theo dõi, **không** vào scoreboard chính thức, **không** thay UAT, **không** đổi trạng thái việc nào. Trang kiểm kê H1: [h1-kiem-ke-workspace.md](h1-kiem-ke-workspace.md).

## 0. Cách đọc trạng thái

| Trạng thái | Nghĩa ở trang này |
|---|---|
| PASS | Ca chạy trên thành phần thật của app (không chỉ mock), kết quả đúng mọi dòng "kết quả bắt buộc" của phần lane 2 |
| FAIL | Đã chạy, sai |
| SKIP | Có test nhưng không chạy được ở môi trường này (ghi lý do) |
| BLOCKED | Thành phần cần để thử chưa có, nằm ở tệp người khác giữ, hoặc nguồn số liệu chưa nối. Ghi người chặn. **Không viết test giả cho ca BLOCKED** |

Ca chỉ chạy với máy chủ giả hoặc thành phần chưa có **không** tính PASS. Phần lane 2 PASS không có nghĩa ca WS-HK cả chương trình PASS: phần lane 4, lane 1, lane 3 nghiệm thu riêng.

Ranh giới của lane 2 trong các ca dưới đây (theo tài liệu đề xuất mục 5, mục 7): **phía hiển thị** — hiện trạng thái nguồn thiếu, lý do chặn, việc theo ghế; không báo xanh vì 99 quầy khớp; trạng thái đọc từ máy chủ; "chưa đủ nguồn", "unknown", "forbidden", "scope empty" là bốn trạng thái khác nhau, không suy từ màu. Lane 2 **không** tự tính số liệu, không viết engine kiểm, không quyết điều kiện đóng. Nguồn số là lane 4 (Kiên, K2 / K4) và lõi (`core.workspace.day`, Duty); luật đóng ngày là lane 1 (BL-30, BA-G3-1).

## 1. Tóm tắt

| Ca | Lane 2 làm gì | Loại kiểm | Trạng thái phần lane 2 | Ai chặn / chờ |
|---|---|---|---|---|
| WS-HK-01 | Xem mục 2 (ánh xạ) | — | theo UAT66, UAT67, UAT69 + H2 | — |
| WS-HK-02 | Xem mục 2 (ánh xạ) | — | theo UAT63 | lane 1 YC-L1-L201-1 |
| WS-HK-03 | Xem mục 2 (ánh xạ) | — | theo UAT68, UAT70, UAT71, UAT82 | lane 1 YC-L1-BL24-3 |
| WS-HK-07 | Hiện "thiếu Q07 · chưa đủ nguồn", lý do chặn, không ký / chuyển | trình duyệt + API thật | **BLOCKED** | lane 1 (BA-G3-1 chưa có nghĩa vụ `pos.close-day`), lane 4 (K2/K4 nguồn quầy × ca), Thủy (màn hiển thị ở tệp đang giữ) |
| WS-HK-08 | Hiện hai phát hiện riêng, khoản QR đang chờ có hạn | trình duyệt + API thật | **BLOCKED** | như WS-HK-07, thêm lane 3 BL-18 (đối soát QR) |
| WS-HK-10 | Hiện "cần kiểm lại", lịch sử, việc tồn có người nhận / hạn; khoá đóng tay khi kiểm còn lỗi | trình duyệt + API thật | **BLOCKED** | lane 1 (G3-2: chuyển tiếp, kiểm lại theo phiên bản), lane 4 (K4) |
| WS-HK-12 | Bàn giao phiên + `SeatSwitcher` cho Thủy | — | chỉ bàn giao (mục 4) | H2-3, H2-5 chưa làm |
| WS-HK-14 | Quay về đường cũ lát H2-1 + H2-2 | unit (mã thật của app, máy chủ giả) | **PASS phần lát H2-1 + H2-2** (unit); trình duyệt: chưa chạy lại | các lát H2-3…H2-6 chưa có ⇒ chưa thử |

## 2. Ánh xạ WS-HK-01, 02, 03 sang UAT đang có

Đã có ở [h1-kiem-ke-workspace.md](h1-kiem-ke-workspace.md) mục 3.3; nhắc lại để bộ ca đủ một chỗ. Không thêm ca mới cho ba mã này.

| Ca | UAT / test đang có | Phần còn thiếu |
|---|---|---|
| WS-HK-01 | UAT66, UAT67 (BL-23: `apps/web/src/lib/bl-23-ghe.test.ts`, `apps/api/test/bl-23-ghe-cua-toi.test.ts`); UAT69 (BL-26: `apps/web/src/lib/bl-26-xet-quyen-the.test.ts`); H2-2 trên `dev`: `apps/web/src/lib/h2-phien-lam-viec.test.ts` (chưa có trên main, mã ở `dev`) | Ghi mang một ghế: chờ lane 1 YC-L1-BL23-1 + H2-6. Phần hàng việc: lane 4 |
| WS-HK-02 | UAT63 / EX10 (L2-01: `apps/web/src/lib/l2-01-ghe-het-gio.test.ts`, `apps/api/test/l2-01-ghe-het-gio.test.ts`) | EX10 giờ phút phía quyền: lane 1 YC-L1-L201-1; hết hạn qua hẹn giờ của phiên lõi: H2-4 |
| WS-HK-03 | UAT68, UAT70, UAT71, UAT82 (BL-24: `apps/api/test/bl-24-phieu-do-may-chu.test.ts`, `apps/api/test/ck-2dau-duyet-nhan-phieu-bu.test.ts`, `apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts`) | Danh sách người nhận lọc theo quyền: lane 1 YC-L1-BL24-3 (`core.draft.candidates`). "Đổi ghế không mất nháp" phía phiên: WS-HK-14 ca 14.4, 14.5 dưới đây |

## 3. Ca chi tiết

Dữ liệu trong mọi ca là dữ liệu giả: cửa hàng CH-A, quầy Q01…Q100, ngày kinh doanh D, người dùng "Cửa hàng trưởng A" (vai mẫu `store-lead` gán tại CH-A), "Kế toán B". Không tên thật, không số liệu thật.

### WS-HK-07 · Thiếu Q07, 99/100 quầy, không xác định được số dự kiến

**Mục tiêu (phần lane 2):** người ngồi ghế cửa hàng trưởng CH-A thấy ngay ngày D **chưa đủ nguồn**, thiếu quầy nào, ai xử lý, vì sao chưa đóng được. Không có dấu xanh chung cho cả ngày. Không có nút nào cho ký hoặc chuyển.

**Tiền điều kiện + bộ dữ liệu:**
- F07-a: CH-A, ngày D, tập dự kiến 100 quầy; máy chủ đã nhận 99, thiếu Q07 ca tối; tổng tiền 99 quầy khớp.
- F07-b: như F07-a nhưng nguồn không xác định được tập dự kiến (lịch điểm bán lỗi hoặc tắt): `expected` không biết.
- F07-c: người xem chỉ có quyền xem, không có `pos:close-day`.
- F07-d: ghế của chi nhánh khác (CH-B) — phạm vi không chứa CH-A.

**Các bước:**
1. Đăng nhập "Cửa hàng trưởng A", ngồi ghế `store-lead@CH-A`, mở bàn làm việc ngày D (F07-a).
2. Xem khối đóng ngày: nguồn, kết quả kiểm, đóng ngày, chuyển sổ, việc tiếp theo.
3. Đổi bộ dữ liệu sang F07-b, tải lại.
4. Đăng nhập người ở F07-c; rồi ngồi ghế CH-B (F07-d).
5. Gọi thẳng lệnh ký đóng ngày D (không qua màn).

**Kết quả bắt buộc:**
- (F07-a) Hiện "Chưa đủ nguồn · 99/100 · thiếu Q07, ca tối", lý do chặn đóng, người / ghế chịu trách nhiệm, hạn xử lý — đều đọc từ máy chủ. Có "Xem nguồn thiếu". Nút Đóng ngày và Chuyển sổ khoá kèm lý do. Không màu xanh cho ngày D.
- (F07-b) Hiện "Chưa đo / không xác định" (unknown), **không** hiện "0", không hiện "đủ", không hiện như F07-a.
- (F07-c) Hiện trạng thái như F07-a nhưng thao tác ký không có, lý do "không đủ quyền" (forbidden) khác với "chưa đủ nguồn".
- (F07-d) Hiện "ngoài phạm vi ghế" (scope empty), không lộ số của CH-A.
- (Bước 5) Máy chủ từ chối, không phát sinh ghi. Web hiện lý do và bước tiếp theo.
- Bốn trạng thái (chưa đủ nguồn / unknown / forbidden / scope empty) phân biệt bằng chữ và mã trạng thái máy chủ trả, không chỉ bằng màu.

**Phần của lane 2:** chỗ hiển thị trạng thái nguồn, lý do chặn, việc theo ghế; nhãn bốn trạng thái; khoá nút theo quyết định máy chủ. **Phần chờ lane khác:** tập dự kiến, số nhận, quầy thiếu, người chịu trách nhiệm (lane 4, K2 / K4, nối `core.workspace.day` khi lõi có); nghĩa vụ `pos.close-day`, quyền ký, tắt mặc định trả "chưa đo" (lane 1, BA-G3-1 — dòng CLAIMS đang làm, tệp `modules/pos/api/dong-ngay.ts` đề xuất, chưa có); khối `closing` trên bàn cửa hàng trưởng và màn bàn làm việc (Thủy, BL-25).

**Loại kiểm:** API thật trên CSDL test (lane 1 / lane 4 cung cấp nghĩa vụ + nguồn) + trình duyệt cho phần hiển thị. Unit chỉ dùng làm bước đệm, không tính PASS.

**Trạng thái: BLOCKED.** Lý do, đo trên `dev` `67c9d7ac0`:
1. Chưa có nghĩa vụ `pos.close-day`: `git grep "pos.close-day" -- modules/pos/api` chỉ thấy quyền `pos:close-day` ở `modules/pos/api/actions/chot-ngay.ts` (màn chốt ngày BH31 của KHUNG-ERP, đếm chứng từ chờ ghi, không đếm quầy). BA-G3-1 đang làm (hoanganh8389).
2. Chưa có nguồn quầy × ca có tập dự kiến: BL-08 (lane 4) đo độ đủ theo cửa hàng; mức quầy × ca là điều kiện bật của BL-30-UAT §1.
3. Thành phần hiển thị duy nhất đang đọc trạng thái bàn từ máy chủ là `apps/web/src/features/ban-lam-viec/BanLamViecPage.tsx` + `useBanLamViec.ts` (BL-25, lane 3, Thủy giữ ở dòng HT12-CHUAN + KHUNG-ERP). Lane 2 không sửa.
4. Màn BH31 `modules/pos/web/screens/ChotNgayPage.tsx` cũng nằm trong dòng KHUNG-ERP (Thủy).

**Phát hiện gửi Thủy (gợi ý, không phải luật):** `useBanLamViec.ts` dòng 34 chỉ giữ khối `alerts` có `state === 'ok'`; khối có trạng thái khác bị bỏ, không hiện lý do. Khi khối `closing` / nguồn thiếu về bàn, khối "chưa đủ nguồn / unknown / forbidden" sẽ biến mất thay vì hiện lý do — trái kết quả bắt buộc của ca này.

### WS-HK-08 · Hai ca lệch +200.000 và −200.000 đồng, QR đang chờ

**Mục tiêu (phần lane 2):** hiện hai phát hiện riêng, không một dòng "lệch 0"; khoản QR đang chờ hiện hạn chờ, quá hạn hiện thành phát hiện; trạng thái chờ / hạn đúng quyết định máy chủ.

**Tiền điều kiện + bộ dữ liệu:**
- F08-a: CH-A ngày D, ca 1 chênh két +200.000, ca 2 chênh −200.000 (tổng hai ca bằng 0).
- F08-b: một khoản QR 350.000 trạng thái chờ báo có, hạn T+1.
- F08-c: như F08-b, đồng hồ máy chủ qua hạn T+1 mà chưa có báo có.

**Các bước:** mở bàn ngày D ở ghế `store-lead@CH-A` với F08-a; rồi F08-b; rồi F08-c. Thử bấm Đóng ngày ở mỗi bước. Lọc danh sách theo "có lỗi chặn" và "chờ báo có".

**Kết quả bắt buộc:**
- (F08-a) Hai dòng phát hiện, mỗi dòng có ca, số tiền có dấu, mức chặn, mã (vd `POS-CASH-DIFF` theo BA-G3-1 §2). Không có dòng gộp, không hiện "khớp". Đóng ngày khoá kèm lý do.
- (F08-b) Khoản QR hiện "Chờ báo có · hạn <ngày T+1>", không tự thành lỗi; đóng được hay không theo quyết định máy chủ, web không tự quyết.
- (F08-c) Khoản QR hiện "Quá hạn" và một phát hiện mới; mức chặn theo máy chủ.
- Hạn hiển thị lấy từ máy chủ, không tính bằng đồng hồ trình duyệt.

**Phần của lane 2:** danh sách phát hiện từng dòng, nhãn chờ / quá hạn, khoá nút theo máy chủ, bộ lọc theo vai (BL-28) chọn được "có lỗi chặn", "chờ báo có". **Phần chờ lane khác:** phát hiện chênh két từng ca (lane 1 BA-G3-1, BL-30 AC01; lane 4 K2); khoản QR chờ và hạn (lane 3 BL-18, lane 1 BL-30 L1-C20); không đếm trùng khoản thu (lane 1 BL-03).

**Loại kiểm:** API thật trên CSDL test + trình duyệt.

**Trạng thái: BLOCKED** — như WS-HK-07 mục 1, 3, 4; thêm BL-18 chưa có test (BA-G3-1 §1, đo 22/12) và BL-03 còn ca `it.fails`. Mô hình phát hiện thuần của BL-30 (`apps/api/src/phan-he/ke-toan/dong-ngay/store-day.ts`) là của lane 1, không phải thành phần hiển thị.

### WS-HK-10 · Dữ liệu đến muộn sau ký, có việc chuyển tiếp

**Mục tiêu (phần lane 2):** sau khi ngày D đã ký, một bill đến muộn ⇒ web hiện "Cần kiểm lại", giữ lịch sử lần kiểm và lần ký trước; việc chuyển tiếp hiện người nhận và hạn; không có đường đóng tay khi kiểm còn lỗi.

**Tiền điều kiện + bộ dữ liệu:**
- F10-a: ngày D đã ký ở lần kiểm v1, có một việc chuyển tiếp "Q07 gửi bù" giao Kế toán B, hạn D+2.
- F10-b: bill của Q07 ngày D về lúc D+1 (ngày bán gốc là D).
- F10-c: lần kiểm v2 sau bill muộn còn một lỗi chặn.
- F10-d: thẻ thứ hai đang mở bản v1 của ngày D.

**Các bước:** mở bàn ngày D (F10-a); nạp F10-b; xem lại; ở thẻ F10-d bấm Chuyển sổ; với F10-c thử Đóng lại / Đóng tay; gọi thẳng lệnh đóng.

**Kết quả bắt buộc:**
- Hiện "Cần kiểm lại" ngay sau khi máy chủ nhận bill muộn; lịch sử v1 (ai ký, lúc nào) vẫn xem được.
- Việc chuyển tiếp hiện người nhận và hạn; việc không có người nhận / hạn hiện là lỗi, không ẩn.
- Thẻ F10-d không chuyển được bản v1: máy chủ từ chối theo phiên bản, web tải lại và nêu lý do (cùng nguyên tắc UAT71 của BL-24).
- F10-c: không có nút / đường đóng tay; gọi thẳng bị từ chối, không phát sinh ghi.
- "Đã đóng · Chưa chuyển", "Đã chuyển · Chờ ghi sổ", "Chưa xác định kết quả · Tải lại" là các trạng thái riêng (store-day-lane-2.md mục 1).

**Phần của lane 2:** nhãn "Cần kiểm lại", lịch sử, việc tồn có người nhận / hạn trên bàn theo ghế, thẻ giữ bản cũ thì tải lại; phiếu dở không giữ quyền duyệt (BL-24). **Phần chờ lane khác:** kiểm lại theo phiên bản, chuyển tiếp có người nhận / hạn (lõi BA-C6 / C7, lane 1 G3-2); dữ liệu bill muộn và tổng hợp chuyển tiếp (lane 4 K4); quyền chuyển và ghi (lane 1).

**Loại kiểm:** API thật trên CSDL test + trình duyệt.

**Trạng thái: BLOCKED.** Chuyển tiếp có người nhận, kiểm lại theo phiên bản, mã xác nhận là G3-2 (BA-G3-1 §4: "sau khi ghim lõi mới"); nghĩa vụ G3-1 còn chưa có (WS-HK-07 mục 1). Phần gần nhất đã có ở lane 2: "gốc đổi thì kiểm lại" của phiếu dở (UAT71, BL-24) — không thay ca này.

### WS-HK-14 · Quay về đường cũ từng lát, đọc lại cùng bộ dữ liệu

**Mục tiêu:** mỗi lát H2 có cờ tắt; tắt cờ thì đường cũ chạy, không mất phiếu dở, thẻ, bằng chứng, quyền hay dữ liệu nguồn.

**Phạm vi đo:** lát đã có mã là H2-1 + H2-2 (`apps/web/src/lib/phien-lam-viec.ts` trên `dev`, chưa có trên main). H2-3…H2-6 chưa làm nên chưa có gì để quay về.

**Cờ tắt:** `VITE_TAT_PHIEN_LAM_VIEC=1` lúc dựng hoặc `localStorage['ketoan.tat-phien-lam-viec']='1'` rồi tải lại trang.

**Bộ dữ liệu:** tồn giả theo chi nhánh (CN01, CN02); người An thuộc đơn vị t-1; một thẻ `/kho/chuyen-kho` và một phiếu chuyển kho dở ghi chú "chuyển 5 thùng".

| Ca con | Bước | Kết quả bắt buộc | Test |
|---|---|---|---|
| 14.1 | Đọc cờ ở hai nơi | Mặc định bật; khoá máy `'1'` hoặc biến dựng `'1'` thì tắt; giá trị khác không tắt | `WS-HK-14 cờ đọc đúng hai nơi…` |
| 14.2 | Đặt khoá máy rồi tạo phiên (như tải lại trang) | Không tạo phiên, không gọi lõi, yêu cầu giữ đúng tín hiệu của người gọi (như trước H2) | `WS-HK-14 đặt khoá máy rồi tạo phiên…` |
| 14.3 | Cùng bộ dữ liệu, đọc CN01 rồi đổi sang CN02, chạy hai lần: cờ bật, cờ tắt | Hai lần cho cùng kết quả theo bộ dữ liệu (CN01 → `ton-CN01-v1`, CN02 → `ton-CN02-v1`) | `WS-HK-14 đọc lại cùng bộ dữ liệu…` |
| 14.4 | Cờ bật: có thẻ + phiếu dở; đổi chi nhánh, đổi ghế; gỡ phiên rồi tạo lại với cờ tắt | Thẻ và phiếu dở trên máy còn nguyên từng byte; phiên chỉ gọi `core.workspace.open`, không gọi `core.draft.*`, không có lệnh xoá nào tới máy chủ | `WS-HK-14 cờ bật, đổi chi nhánh, đổi ghế, rồi tắt cờ…` |
| 14.5 | Cờ bật: đang đẩy phiếu dở lên máy chủ thì đổi chi nhánh | Lần đẩy bị cắt (đúng luật H2-2: yêu cầu của ngữ cảnh cũ bị huỷ) nhưng phiếu vẫn trên máy, chưa đánh dấu đã lên; lần đẩy sau (đăng xuất chạy `dayHetPhieuDo` trước khi dọn máy) lên đủ nội dung | `WS-HK-14 cờ bật: đổi chi nhánh lúc đang đẩy phiếu dở…` |
| 14.6 | Trình duyệt thật, máy chủ thật: tắt cờ, đăng nhập, mở màn có dữ liệu, đổi chi nhánh; bật lại | Đường cũ hiện như trước H2 (kể cả lỗ hổng P1 / P2 cũ); bật lại thì vá | chưa chạy lại cho WS-HK (H2-2 đã thử Chrome thật với API giả lập, xem h1 mục 3.4) |
| 14.7 | Quyền và dữ liệu nguồn khi quay về | Phiên không ghi gì lên máy chủ (14.4), nên tắt cờ không đổi quyền hay dữ liệu nguồn. Kiểm trên CSDL test: chưa chạy | — |

**Tệp test:** `apps/web/src/lib/ws-hk-14-quay-ve-duong-cu.test.ts` (vào `dev` ở #2543, chưa có trên main). Dùng mã thật của app: `auth.tsx` (chủ máy), `workBranch.ts`, `layout/WindowDock.tsx` (`datGiu`, `layGiu`, `dayHetPhieuDo`), `layout/TabWorkspace.tsx` (`luuThe`, `loadTabs`), `phieu-do-may-chu.ts` → `api.ts`. Chỉ giả bộ nhớ trình duyệt, `fetch` và đường gửi của phiên lõi. Không sửa tệp nào ngoài tệp test.
<!-- [2026-12-23 03:41 PM Võ Hoàng] WS-HK — test WS-HK-14 vào dev ở #2543 (đóng góp) -->

**Kết quả chạy** (23/12/2026, `dev` `67c9d7ac0` + tệp test, lõi 0.9.11, Node, vitest 2.1.5): `ws-hk-14-quay-ve-duong-cu.test.ts` 5/5 đạt; chạy kèm `h2-phien-lam-viec.test.ts` và `layout/bl-20-tach-phieu-do.test.ts`: 18/18 đạt, 0 bỏ qua. `tsc --noEmit` của `apps/web`: đạt.

**Trạng thái:** 14.1–14.5 **PASS** (unit, mã thật của app, máy chủ giả — chỉ chứng minh lát H2-1 + H2-2 quay về được ở phía web). 14.6 **chưa chạy** (trình duyệt + máy chủ thật). 14.7 **chưa chạy** (CSDL test). WS-HK-14 cả chương trình: **chưa đạt** — mỗi lát H2-3…H2-6 phải thêm ca cờ bật / cờ tắt khi làm; phía lane 4 (hàng việc) chưa có lát.

**Ghi nhận từ ca 14.5:** với cờ bật, mọi yêu cầu của `lib/api.ts` (kể cả lệnh ghi và lần đẩy phiếu dở) bị cắt khi đổi người / chi nhánh / ghế. Phiếu dở không mất vì bản trên máy còn và đăng xuất đẩy lại. Lệnh ghi nghiệp vụ bị cắt phía trình duyệt có thể đã tới máy chủ; gửi lại an toàn nhờ khoá chống gửi lặp (`idempotency-key`) — chưa có ca kiểm riêng cho lệnh ghi bị cắt giữa chừng, đưa vào H2-6 (ghi mang một ghế).

## 4. WS-HK-12 · Phần lane 2 bàn giao (ca của lane 3)

WS-HK-12 (thử hai vai qua `WorkspaceDesk`) là ca của lane 3 (Thủy, BL-25) phối hợp lane 4. Lane 2 không tự đánh đạt. Lane 2 bàn giao:

| Bàn giao | Trạng thái | Ghi chú |
|---|---|---|
| Phiên làm việc dùng `createWorkspaceSession` (H2-1), đổi ngữ cảnh xoá bộ nhớ đệm và huỷ yêu cầu cũ (H2-2) | Có trên `dev` (#2520), chưa có trên main | Bàn làm việc đọc qua `api.get` thường vẫn được bảo vệ một phần nhờ tín hiệu huỷ của app; đọc qua `session.read` cần H2-3 |
| Một nguồn ghế từ phiên (H2-3) cho `useBanLamViec.ts` đọc thay vì tự chọn ghế (D1 trong h1) | Chưa làm | Nhờ Thủy đổi `useBanLamViec.ts` sau H2-3; lane 2 không sửa tệp đó |
| Hộp "Đổi nơi làm việc" bằng `SeatSwitcher` (H2-5) | Chưa làm | Cần lối mở từ `ChiNhanhLamViec.tsx` (Thủy) |
| Nhãn bốn trạng thái nguồn (chưa đủ nguồn / unknown / forbidden / scope empty) | Chưa làm | Đi cùng WS-HK-07 khi khối `closing` có dữ liệu |

## 5. Việc cần người khác

| Người | Việc | Để mở ca |
|---|---|---|
| lane 1 (hoanganh8389) | BA-G3-1: nghĩa vụ `pos.close-day`, tắt ⇒ "chưa đo"; G3-2: chuyển tiếp có người nhận / hạn, kiểm lại theo phiên bản | WS-HK-07, 08, 10 |
| lane 1 | YC-L1-BL23-1 (ghi mang một ghế), YC-L1-L201-1, YC-L1-BL24-3 | WS-HK-01, 02, 03 phần còn thiếu |
| lane 4 (TrongKien125) | K2 / K4: nguồn quầy × ca có tập dự kiến, unknown khi không xác định, người chịu trách nhiệm, hạn | WS-HK-07, 08, 10 |
| lane 3 (Thủy) | BL-18 đối soát QR; khối `closing` trên bàn cửa hàng trưởng; `useBanLamViec.ts` không bỏ khối có trạng thái khác `ok` | WS-HK-07, 08, 12 |
| lane 2 (Hoàng) | H2-3…H2-6, mỗi lát thêm ca WS-HK-14 cờ bật / cờ tắt; ca 14.6 trên trình duyệt | WS-HK-14 |

## 6. Chạy lại

```bash
cd apps/web && npx vitest run src/lib/ws-hk-14-quay-ve-duong-cu.test.ts src/lib/h2-phien-lam-viec.test.ts --root .   # trên dev (chưa có trên main)
git grep -n "pos.close-day" -- modules/pos/api        # chỉ quyền ở chot-ngay.ts = nghĩa vụ BA-G3-1 chưa có
git grep -n "state === 'ok'" -- apps/web/src/features/ban-lam-viec   # khối khác ok bị bỏ
```
