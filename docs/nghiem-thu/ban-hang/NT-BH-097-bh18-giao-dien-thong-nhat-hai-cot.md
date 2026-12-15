# NT-BH-097 · BH18: mọi thẻ một khung hai cột (lọc + số liệu bên trái, bảng bên phải); thẻ Kiểm soát chọn mục bằng ô xổ xuống
<!-- [2026-12-07 10:38 AM Võ Hoàng] NGHIEM-THU — NT-BH-097: tạo phiếu, Đã chốt 07/12: ghim bảng lọc bên trái riêng các thẻ BH18 (khung báo cáo chung thêm tham số, màn khác không đổi), thẻ Kiểm soát chọn mục bằng ô xổ xuống ở cột trái, thẻ Khuyến mại / Có hạn mức / Nháp lọc theo thời gian hiệu lực chạm kỳ (mặc định để trống) (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH18 Chương trình khuyến mại (module `pos`, giao diện) + khung báo cáo dùng chung (`FilterLayout` của `@bizcity/ui-kit`) |
| Bộ phận yêu cầu | Bán hàng — góp ý giao diện 07/12 |
| Ngày tạo | 07/12/2026 |
| Trạng thái | **Chờ nghiệm thu** — G1–G4 và G5 (thẻ Khuyến mại, Nháp / chờ duyệt, Báo cáo khuyến mại) code + test xong 07/12/2026 (§5); riêng lọc chi nhánh / kỳ thẻ **Có hạn mức** chờ (danh sách ở `HanMucTab.tsx`, đang thuộc NT-BH-098) |
| Liên quan | [NT-BH-084](NT-BH-084-bh18-gom-man-chinh-sach.md) (gom thẻ BH18), [NT-BH-085](NT-BH-085-bh18-the-kiem-soat.md) (thẻ Kiểm soát), [NT-BH-092](NT-BH-092-xu-ly-canh-bao-km.md) (xử lý cảnh báo), [NT-BH-096](NT-BH-096-bh18-mot-giao-dien-mo-ct-da-ngung.md) (một form) |
| Trụ cột / tiêu chí | không đổi sổ / chứng từ / API; chỉ giao diện. Khung báo cáo dùng chung thêm hai tham số tuỳ chọn, mặc định giữ nguyên (mọi màn sổ / báo cáo khác không đổi) |

## 1. Hiện trạng

- Các thẻ BH18 mỗi thẻ một kiểu:
  - **Báo cáo khuyến mại**, **Báo cáo hạn mức**: ô Từ ngày / Đến ngày tự vẽ trên đầu bảng, không theo khung báo cáo chung.
  - **Chi phí KM**, **Quyết toán quà**, **Kiểm soát**: dùng khung báo cáo chung, mặc định thu lên thanh ngang trên cùng + nút "Tất cả bộ lọc"; số tổng là hàng thẻ ngang chiếm nửa màn trước khi tới bảng.
  - **Khuyến mại**, **Có hạn mức**, **Nháp / chờ duyệt**: không có bộ lọc ngày / chi nhánh.
- Thẻ **Kiểm soát** có 18 ô thẻ số liệu (3 hàng), bảng chi tiết bị đẩy xuống dưới.

## 2. Cách làm (chốt 07/12)

| # | Việc | Chốt |
|---|---|---|
| G1 | Khung hai cột | Mọi thẻ BH18 dùng **khung báo cáo chung** (`FilterLayout`), **ghim bảng lọc bên trái** cho riêng các thẻ BH18: cột trái = ô lọc (Chi nhánh, Kỳ, ô riêng của thẻ) + nút Tìm kiếm / Xuất + **số liệu tổng xếp dọc**; cột phải = nút thao tác của thẻ + bảng chiếm phần còn lại. Kéo thanh giữa đổi bề rộng như các báo cáo khác |
| G2 | Khung dùng chung | `FilterLayoutProps` thêm hai tham số **tuỳ chọn**: `ghim` (màn này luôn ghim bảng lọc bên trái, không theo lựa chọn ghim / ngăn kéo chung của máy) và `side` (khối số liệu đặt dưới nút Tìm kiếm ở cột trái). Không truyền → như cũ: mọi màn sổ / báo cáo của các phân hệ khác **không đổi** |
| G3 | Bốn thẻ báo cáo | **Báo cáo khuyến mại**, **Báo cáo hạn mức**, **Chi phí KM**, **Quyết toán quà**: ô lọc + số tổng hiện có chuyển sang cột trái theo G1; bảng (và bảng chi tiết khi bấm dòng) bên phải. Số liệu, cột bảng, Excel không đổi |
| G4 | Thẻ Kiểm soát | Bỏ 18 ô thẻ. Cột trái: ô lọc → **4 số theo kỳ luôn hiện** (Đơn có áp, Doanh thu đơn có áp, Tiền giảm theo CT, Số quà theo CT) → ô chọn **Mục kiểm soát** liệt kê mọi mục kèm số, vd "Dòng lệch phạm vi CT (3)"; mục có cảnh báo tô đỏ / cam như ô thẻ cũ. Mặc định chọn **Cảnh báo chưa xử lý**. Cột phải: **một khối số liệu của mục đang chọn** (số, tiền / giá bán nếu mục có, sắp hết / đã hết tách riêng) + lọc trạng thái, số ngày báo sắp hết hạn, bảng chi tiết, xử lý nhiều cảnh báo — như hiện nay |
| G5 | Thẻ Khuyến mại / Có hạn mức / Nháp | Thêm bộ lọc cột trái: **Chi nhánh** (chương trình áp cho chi nhánh đã chọn hoặc áp mọi cửa hàng) và **Kỳ** — hiện chương trình có **thời gian hiệu lực chạm kỳ** (Từ ngày ≤ cuối kỳ và Đến ngày trống hoặc ≥ đầu kỳ). **Mặc định để trống** = thấy mọi chương trình như hiện nay (không giấu chương trình sắp chạy). Số tổng cột trái: Đang chạy / Sắp chạy / Đã ngừng / Hết hạn — bấm để lọc theo trạng thái. Nút Thêm / Sửa / Nhân bản / Ngừng / Thử tính giữ trên đầu bảng |
| G6 | Không đổi | Quyền xem từng thẻ, địa chỉ thẻ (`?the=`, đường cũ BH24 / BH25), form PolicyForm / form hạn mức, số liệu API, xuất Excel |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| 3.1 Mở BH18 → Chi phí KM (máy đang để chế độ ngăn kéo) | Bảng lọc ghim bên trái (Chi nhánh, Kỳ, Tìm kiếm / Xuất); số tổng xếp dọc dưới nút; bảng bên phải. Mở Sổ cái / Bảng kê bán hàng: vẫn kiểu ngăn kéo như cũ |
| 3.2 Báo cáo khuyến mại, Báo cáo hạn mức, Quyết toán quà | Cùng bố cục 3.1; đổi kỳ → bấm Tìm kiếm → số tổng và bảng đổi theo |
| 3.3 Kiểm soát, kỳ đầu tháng → hôm nay | Cột trái: 4 số theo kỳ (vd Đơn có áp 6, Doanh thu 1.034.000, Tiền giảm 100.000, Số quà 3) + ô Mục kiểm soát đang chọn "Cảnh báo chưa xử lý (3)"; bên phải khối số liệu + bảng 3 dòng |
| 3.4 Kiểm soát → chọn "Dòng chiết khấu tay" | Khối bên phải hiện số dòng + tổng tiền chiết khấu tay; bảng chiết khấu tay. Không còn 18 ô thẻ |
| 3.5 Khuyến mại, kỳ để trống | Danh sách như trước; số tổng Đang chạy / Sắp chạy / Đã ngừng / Hết hạn khớp số dòng theo trạng thái |
| 3.6 Khuyến mại, kỳ 01/12–07/12, chi nhánh CN02 | Chỉ chương trình có hiệu lực chạm 01/12–07/12 và áp CN02 hoặc mọi cửa hàng; chương trình chạy từ 10/12 không hiện; chương trình chỉ áp CN03 không hiện |
| 3.7 Bấm số "Đã ngừng" | Bảng chỉ còn chương trình đã ngừng; bấm lại → bỏ lọc |
| 3.8 Có hạn mức, Nháp / chờ duyệt | Cùng bộ lọc Chi nhánh / Kỳ như 3.6 |

## 4. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Chương trình không có Đến ngày (chạy mãi), kỳ 01/12–07/12, Từ ngày 01/11 | Hiện (hiệu lực chạm kỳ) |
| 2 | Chương trình Từ ngày 08/12, kỳ 01/12–07/12 | Không hiện |
| 3 | Chỉ chọn Đến ngày, để trống Từ ngày | Lọc một đầu: chương trình bắt đầu trước hoặc đúng Đến ngày |
| 4 | Người không có quyền xem chi phí (`pos:report`) mở Kiểm soát | Ô Mục kiểm soát không có mục Ngân sách (như ô thẻ cũ) |
| 5 | Kéo bảng lọc hẹp hẳn (thu gọn) | Thu gọn được như các báo cáo khác; mở lại còn nguyên ô đã chọn |

## 5. Kết quả chạy
<!-- [2026-12-07 11:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-097: kết quả chạy G1–G4 (đóng góp) -->

| | |
|---|---|
| Ngày chạy | 07/12/2026, thử trên máy local |
| Bản code (commit) | nhánh `feat/nt-bh-097-bh18-hai-cot` |
| Test tự động | `modules/pos/test/nt-bh-097-bh18-hai-cot.test.ts` — 10 tình huống: G4 5 (danh sách mục Kiểm soát, mục mặc định, màu cảnh báo, mục Ngân sách theo quyền, 4 số theo kỳ) + G5 5 (3.5, 3.6, 3.7, lệch chuẩn 1–3, chi nhánh) |
| Tiêu chí lên mức | không đổi mức (chỉ giao diện) |

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| Test module pos (nhánh gộp main) | đạt hết | 42 tệp, 385 / 385 đạt | 0 | |
| Test module pos (bản gộp thử với dev) | đạt hết | 42 tệp, 385 / 385 đạt | 0 | |
| Kiểm kiểu (pos, web, ui-kit) | 0 lỗi | 0 lỗi ở nhánh và ở bản gộp thử với dev | 0 | |
| Dựng web (vite build) | dựng được | dựng được | 0 | |
| selfcheck | ĐẠT | ĐẠT (nhánh và bản gộp thử với dev) | 0 | |
| 3.3 Kiểm soát: mục mặc định | "Cảnh báo chưa xử lý (3)", bảng lệch phạm vi lọc Chưa xử lý | đúng (test) | 0 | |
| Lệch chuẩn 4: không có `pos:report` | không có mục Ngân sách | đúng (test) | 0 | |
| G2: màn khác | không đổi | `ghim` / `side` không truyền → khung như cũ (chỉ thẻ BH18 truyền) | 0 | |
| G5 — lượt 2 (07/12, sau khi NT-BH-096 trả chỗ) <!-- [2026-12-07 11:22 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G5: kết quả chạy (đóng góp) --> | | | | |
| Test module pos (nhánh gộp main; dev = main lúc chạy) | đạt hết | 43 tệp, 410 / 410 đạt | 0 | |
| `npm run typecheck` | 0 lỗi | 0 lỗi | 0 | `tsc` riêng module pos web còn lỗi TS2418 cũ ở PolicyForm.tsx (có sẵn trên main) |
| selfcheck | ĐẠT | ĐẠT (71 đạt · 24 nợ cũ · 3 cảnh báo · 0 không đạt) | 0 | |
| Dựng web (vite build) | dựng được | dựng được | 0 | |
| 3.5 kỳ trống | mọi chương trình; số tổng khớp trạng thái | đúng (test) | 0 | |
| 3.6 kỳ 01/12–07/12, CN02 | chạm kỳ + áp CN02 / mọi cửa hàng; từ 10/12 và chỉ CN03 không hiện | đúng (test) | 0 | |
| 3.7 bấm Đã ngừng | chỉ chương trình đã ngừng; bấm lại bỏ lọc | đúng (test lọc); bấm lại bỏ lọc ở màn | 0 | |
| Lệch chuẩn 1–3 | không hạn hiện; bắt đầu sau kỳ không hiện; chỉ Đến ngày lọc một đầu | đúng (test) | 0 | |
| 3.8 Nháp / chờ duyệt | cùng bộ lọc chi nhánh / kỳ (hiệu lực từ ngày áp / Từ ngày trong nội dung đến Đến ngày) | có | 0 | |
| 3.8 Có hạn mức | cùng bộ lọc | **chưa** | — | danh sách ở `HanMucTab.tsx` (đang thuộc NT-BH-098) — làm khi 098 trả chỗ; thẻ giữ ô tìm + lọc trạng thái riêng |
| Báo cáo khuyến mại | hai cột, số tổng dưới nút | có (Kỳ, cửa hàng, Mã, Chi nhánh; Tìm kiếm; 4 số tổng) | 0 | |
| NT-BH-098 H6–H7 | Từ / Đến ngày `date` ("không hạn"), Sửa lúc / Lúc `datetime`, Ngày bán `date`, kỳ tiêu đề Excel dd/mm/yyyy | có | 0 | |

## 6. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 7. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 07/12/2026 | Tạo phiếu, chốt G1–G6 |
