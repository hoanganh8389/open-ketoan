# NT-DM-032 · DM14 bảng giá bán: cảnh báo giá bán thấp hơn giá nhập
<!-- [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 — tạo phiếu theo chốt 23/12 mục 9 (Võ Hoàng chốt) (đóng góp) -->

| | |
|---|---|
| Phân hệ | Danh mục (bảng giá bán) |
| Màn hình | DM14 Bảng giá bán: lưới giá của một bảng giá, nhập Excel đơn giá |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 23/12/2026 |
| Trạng thái | Chờ nghiệm thu (Võ Hoàng chốt 23/12/2026) |

## 1. Yêu cầu

Sửa giá ở DM14 mà giá bán thấp hơn giá nhập thì **cảnh báo**. Chỉ cảnh báo, vẫn ghi bình thường.

## 2. Chốt (23/12/2026)

| # | Câu hỏi | Chốt |
|---|---|---|
| 9a | "Giá nhập" là giá nào | **C: hiện cả hai mốc.** (1) Giá vốn bình quân kỳ đã tính gần nhất, cùng nguồn với giá bán tự động (NT-DM-030). (2) Giá mua lần cuối. Cả hai quy về ĐVT của dòng giá |
| 9b | Cảnh báo ở đâu | **Cả ba chỗ:** ① ô giá trên lưới sửa giá, ② hộp hỏi lại trước khi Ghi giá, ③ nhập Excel đơn giá, hỏi trước khi ghi |
| 9c | Chặn hay không | **Không chặn.** "Vẫn ghi" thì ghi như thường |

## 3. Thay đổi

| # | Chỗ | Trước | Sau |
|---|---|---|---|
| 1 | API | — | `GET /api/v1/catalog/price-lists/:code/cost-refs?skus=a,b` (quyền `catalog:read`). Trả `[{ sku, unit, avgCost, avgPeriod, lastPurchase, lastPurchaseAt }]` cho từng mã × ĐVT, chưa thuế, đã nhân tỷ lệ quy đổi. Mốc chưa có thì `null`, mã không có mốc nào thì không trả. Không truyền `skus` thì lấy mọi mã có mốc. Bảng giá không có thì 404 |
| 2 | Lưới giá DM14, khi đang sửa | — | Thêm hai cột chỉ đọc **Giá vốn BQ** và **Giá mua cuối**, cạnh Đơn giá. Ô giá thấp hơn mốc nào thì viền đỏ, nền đỏ nhạt, chú thích: "Thấp hơn giá vốn BQ 120.000 (kỳ 11/2026) / giá mua lần cuối 118.000 (12/12/2026)" (chỉ ghi mốc bị thấp hơn) |
| 3 | Nút **Ghi giá** | Ghi ngay | Có ô sửa thấp hơn giá nhập thì mở hộp **"N dòng thấp hơn giá nhập"**: Mã hàng · ĐVT · Giá mới · Thấp hơn (mốc). **Vẫn ghi** thì ghi như cũ. **Xem lại** (hoặc Esc / ✕) thì quay về lưới, các ô đang sửa còn nguyên. Mốc chưa tải xong hoặc tải lỗi thì ghi như cũ |
| 4 | Nhập Excel đơn giá | Kiểm tra xong ghi ngay | Bước kiểm tra tra mốc giá nhập cho các ô sẽ đổi giá. Có ô thấp hơn thì hiện dòng nhắc "N dòng có giá thấp hơn giá nhập…". Bấm **Ghi giá từ Excel** thì mở cùng hộp hỏi lại, **Vẫn ghi** thì ghi cả tệp như cũ |
| 5 | Màn xem (chưa bấm Sửa giá), bảng giá tự động | — | Không đổi. Không đọc giá vốn khi không sửa |

Lý do chỉ hiện hai cột khi đang sửa: lưới xem giữ gọn như NT-DM-031. Giá vốn chỉ tải khi cần (một lần gọi API, giữ 1 phút), và cảnh báo chỉ có nghĩa khi đang gõ giá.

### Nguồn hai mốc

- **Giá vốn BQ:** dùng lại `vonBinhQuan()` (`apps/api/src/modules/catalog/gia-ty-le-lai.ts`), cũng là hàm giá bán tự động đang dùng. Lấy `inventory_costs` của kỳ đã tính gần nhất, kho thường (`wh_type = ''`), tính bằng `closing_value / closing_qty` (không có tồn thì lấy bình quân `unit_cost`). Số đọc ra theo ĐVT gốc.
- **Giá mua lần cuối:** dòng nhập mua mới nhất của mã trong sổ kho, lấy `inventory_movements` với `kind = 'purchase'`, không phải quà, SL > 0, giá trị > 0. Đơn giá = giá trị ÷ SL theo ĐVT nhỏ nhất, chưa thuế, sau CK. Phiếu nhập mua đã duyệt của phân hệ mua hàng cũng ghi vào bảng này.
  - Đây là cùng nguồn với nhánh "nhập từ nguồn khác" của `priceHistory()` (`phan-he/mua-hang/analysis.ts`) và giá nhập gần nhất ở `modules/sales/bieu-do/nguon-ban-hang.ts`.
  - Không gọi thẳng `priceHistory()` được, vì hai lý do: danh mục (lớp M) không được import phân hệ (lớp D) theo SC-LAYER-2, và hàm đó chạy từng mã một (mỗi mã 3 câu truy vấn). Vì vậy viết một câu `DISTINCT ON` theo lô trên cùng bảng: `giaMuaLanCuoi()` ở `apps/api/src/modules/catalog/canh-bao-gia.ts`.
- **Quy đổi ĐVT:** giá theo ĐVT gốc × `product_units.ratio` của ĐVT dòng giá (như `giaCoDinh` / lưới DM14).
- **Phạm vi:** mốc tính cho cả công ty, gồm mọi chi nhánh và mọi nhóm tính giá. Bảng giá chi nhánh cũng so với mốc này.
- **Thuế:** hai mốc đều chưa thuế, so thẳng với giá bán trên bảng giá (giá bán đã gồm thuế). Như vậy cảnh báo khi giá bán thấp hơn cả giá nhập chưa thuế, tức là chắc chắn lỗ.

## 4. Cách kiểm tra

Test tự động:
- `apps/api/test/nt-dm-032-canh-bao-gia.test.ts`:
  - T1: hai phiếu nhập mua 100.000 rồi 90.000. Giá mua lần cuối là 90.000 / Hộp, 1.080.000 / Thùng 12. Giá vốn BQ kỳ 11 là 95.000 / Hộp.
  - T2: lọc `skus`. Mã không có mốc thì bỏ, thiếu một mốc thì null.
  - T3: bảng giá không có trả 404. Ghi giá thấp hơn mốc vẫn ghi được.
- `apps/web/src/features/catalog/nt-dm-032-canh-bao-gia.test.tsx`:
  - so mốc (thấp hơn / bằng / trống);
  - chữ mốc;
  - hộp hỏi lại có Vẫn ghi / Xem lại;
  - dòng nhắc nhập Excel;
  - lưới xem không có cột giá vốn;
  - khoá chữ đủ ở cả khối Việt và khối Anh.

| # | Bước | Kết quả mong đợi |
|---|---|---|
| 1 | DM14 chọn bảng giá công ty, chưa bấm Sửa giá | Lưới như cũ, không có cột Giá vốn BQ / Giá mua cuối |
| 2 | Tìm một mã đã nhập mua và đã tính giá vốn, bấm **Sửa giá** | Có thêm hai cột Giá vốn BQ / Giá mua cuối, số theo ĐVT của dòng (Thùng = Hộp × quy đổi) |
| 3 | Gõ giá thấp hơn giá mua cuối | Ô viền đỏ. Rê chuột thấy "Thấp hơn … giá mua lần cuối … (ngày)" |
| 4 | Bấm **Ghi giá** | Hộp "1 dòng thấp hơn giá nhập": mã, ĐVT, giá mới, mốc |
| 5 | Bấm **Xem lại** | Hộp đóng, ô vẫn giữ giá đang sửa, chưa ghi |
| 6 | Bấm Ghi giá → **Vẫn ghi** | Báo đã ghi 1 ô. Lịch sử giá có dòng mới |
| 7 | Gõ giá cao hơn cả hai mốc → Ghi giá | Ghi ngay, không hỏi |
| 8 | Nhập Excel đơn giá có một dòng giá thấp hơn giá nhập → Kiểm tra dữ liệu | Có dòng nhắc "1 dòng có giá thấp hơn giá nhập…" |
| 9 | Bấm **Ghi giá từ Excel** | Hộp hỏi lại. Xem lại thì chưa ghi, Vẫn ghi thì ghi cả tệp |
| 10 | Mã chưa nhập mua, chưa tính giá vốn | Hai cột trống, không cảnh báo |

## 5. Kết quả chạy (23/12/2026, thử trên máy local)

| Phép kiểm | Kết quả |
|---|---|
| API `nt-dm-032-canh-bao-gia.test.ts` (CSDL test riêng) | 3/3 đạt. Chạy kèm `nt-dm-031-lich-su-gia.test.ts`: 3/3 đạt |
| Web `nt-dm-032-canh-bao-gia.test.tsx` | 7/7 đạt. Chạy kèm `nt-dm-031-sua-gia.test.tsx`: 4/4 đạt |
| Typecheck web | Sạch |
| Typecheck api | Không có lỗi ở tệp catalog / test NT-DM-032. Còn lỗi cũ ở `test/nhan-su-*.test.ts`, không liên quan |
| Selfcheck | Không có phát hiện mới ở các tệp sửa. Các check đỏ (SC-UI-5 ở `NhapExcelWizard.tsx`: 10 dòng nợ, đúng bằng số của bản trước khi sửa; SC-AUDIT-1, SC-DOC-4, SC-ERR-*, SC-FIND-1, SC-LIB-1) đều có từ trước |
