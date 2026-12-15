# NT-DM-025 · Giá bán cố định theo giá vốn và tỷ lệ lãi + khai giá một đầu mối ở DM14
<!-- [2026-12-14 07:10 PM Johnny Chu - Chu Hoàng Anh] MAT-12 — tạo phiếu Nháp từ đặc tả "Tự động tính giá bán cố định" bản 14/12/2026; chưa bộ phận nào chốt -->
<!-- [2026-12-14 10:44 PM Võ Hoàng] NGHIEM-THU — chốt Q1–Q8 (14/12), thêm đặc tả luồng khai giá DM14, ghi kết quả chạy; giữ một bảng tự động TU-DONG thay vì thêm CO-DINH (đóng góp) -->

| | |
|---|---|
| Phân hệ | Danh mục (mặt hàng, bảng giá bán) · Kho (giá vốn) · Máy bán (đọc giá) |
| Màn hình | DM10 thẻ Giá bán; DM14 Bảng giá bán (lưới giá, Nhập Excel đơn giá); ACC49 Tính giá vốn |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 14/12/2026 |
| Trạng thái | Chờ nghiệm thu (chốt 14/12/2026) |
| Thay một phần | [NT-DM-024](NT-DM-024-gia-tu-dong-ty-le-lai.md): chốt #4 (giá mua NCC) bỏ, chốt #6 (làm tròn lên 1.000 đ) đổi |

Nguồn: hai đặc tả PDF bản 14/12/2026: "Tự động tính giá bán cố định" (6 trang) và "Flow và mockup khai báo giá bán tại DM14". Tệp gốc và ảnh màn hình không đưa vào repo vì có tên đơn vị và cửa hàng thật. Số liệu dưới đây là số minh hoạ của đặc tả.

## 1. Mục đích quản trị

- Biết ngay giá bán đạt tỷ lệ lãi yêu cầu cho từng đơn vị tính, không tính tay. Khai tỷ lệ lãi ở DM10, giá tự hiện ở bảng giá tự động của DM14. Bảng giá công ty và chứng từ đã lập không đổi.
- Giá bán chỉ khai ở **một nơi** là DM14: sửa từng ô, hoặc nhập Excel đơn giá. DM10 chỉ xem.

## 2. Công thức

**Giá bán cố định = làm tròn (giá vốn bình quân × hệ số quy đổi × (1 + tỷ lệ lãi / 100) × (1 + thuế bán ra / 100)) đến 500 đ gần nhất; đúng điểm giữa thì làm tròn lên.** Mỗi ĐVT tính và làm tròn riêng.

Thừa số thuế là chốt Q1 (mục 4). Mặt hàng không chịu thuế (thuế 0) cho đúng số của đặc tả.

| Vốn / Lon | Lãi | Thuế | Lon | Thùng × 6 |
|---|---|---|---|---|
| 450.000 | 10% | 0 | 495.000 | 2.970.000 |
| 450.000 | 20% | 0 | 540.000 | 3.240.000 |
| 450.000 | 0% | 0 | 450.000 | 2.700.000 |
| 450.000 | 10% | 10% | 544.500 | 3.267.000 |
| 450.000 | 10% | 8% | 534.500 (534.600) | — |

Hệ quả:

- Làm tròn gần nhất có thể làm lãi thực thấp hơn tỷ lệ yêu cầu một chút (450.100 lãi 10% ra 495.000).
- Giá Thùng có thể khác số Lon × giá Lon vài trăm đồng.

## 3. Yêu cầu và cách làm

| Mã | Yêu cầu | Làm |
|---|---|---|
| FR01 | Một logic tính ở máy chủ | `giaCoDinh` / `tron500` trong `apps/api/src/modules/catalog/gia-ty-le-lai.ts`. Form DM10 dùng cùng công thức (`GiaTheoTyLeLai.tsx`) |
| FR02 | Lấy giá vốn, tỷ lệ lãi, hệ số | Giá vốn bình quân kỳ đã tính gần nhất (Q2). Tỷ lệ của mặt hàng, trống thì nhóm → nhãn → ngành (Q5) |
| FR03 | Làm tròn theo từng ĐVT | Gần nhất 500 đ, điểm giữa lên, tính trên số đã làm tròn đến xu để tránh sai số số thực |
| FR04 | Tự đồng bộ | Giữ các điểm kích hoạt của NT-DM-024: lưu mặt hàng (đổi %, ĐVT, hệ số), đổi % nhóm hàng, tính giá vốn xong. Nút **Cập nhật giá tự động** ghi lại toàn bộ |
| FR05 | Theo bảng giá, mã, ĐVT, phạm vi | Một bảng chung (Q4) |
| FR06 | Không tạo trùng | Ràng buộc duy nhất `product_prices`; giá không đổi thì không ghi |
| FR07 | Nhãn "Giá bán cố định" | Cột giá của bảng tự động ở DM14, dòng trong thẻ Giá bán DM10 |
| FR08 | Chỉ đọc | Ghi tay vào bảng tự động bị chặn (409) như cũ |
| FR09 | Lịch sử giá cũ, giá mới, thời điểm, trạng thái | Nhật ký `catalog.price_list.auto` mỗi lần ghi: giá cũ, giá mới, giá vốn, %, thuế, nguồn giá vốn, trạng thái `thanh-cong` / `ghi-mot-phan`, danh sách cảnh báo |
| FR10 | Không ghi đè bảng khác, chứng từ cũ | Chỉ ghi bảng tự động. Chứng từ giữ giá của nó |
| FR11 | Lỗi đồng bộ | Mã lỗi dữ liệu → cảnh báo, giữ giá cũ, các mã khác vẫn ghi. Lỗi sau tính giá vốn chỉ huỷ phần bảng giá (NT-DM-024) |
| FR12 | Chạy lại an toàn | Chạy lại ra cùng kết quả, 0 dòng ghi |
| FR13 | Dữ liệu cũ không ghi đè giá mới | Mỗi lượt tính từ giá vốn kỳ mới nhất tại lúc chạy, trong một giao dịch |

### Ngoại lệ

| Trường hợp | Phần mềm |
|---|---|
| Thiếu giá vốn, giá vốn bằng 0, thiếu tỷ lệ lãi, hệ số không hợp lệ | Cảnh báo, **giữ giá cũ** (trước đây xoá dòng) |
| Tỷ lệ 0% | Cho phép |
| Tỷ lệ âm | Chặn |
| Hàng ngừng theo dõi / không bán, ĐVT đã gỡ | Bỏ dòng giá tự động |

### Luồng khai giá DM14 (đặc tả thứ hai)

| # | Yêu cầu | Làm |
|---|---|---|
| L1 | DM14 là nơi duy nhất khai giá | Lưu mặt hàng kèm giá → máy chủ chặn (400, "Giá bán khai ở DM14…"). Form DM10 không gửi giá |
| L2 | DM10 chỉ xem, có lối sang DM14 | Thẻ Giá bán: giá công ty, giá các chi nhánh có giá, giá bán cố định kèm phép tính (giá vốn, kỳ, %, thuế). Nút **Mở Bảng giá bán** mở DM14 lọc sẵn mã |
| L3 | Khai trực tiếp | Lưới liệt kê mọi mã × ĐVT có trong DM10; không gõ được mã mới |
| L4 | Nhập Excel đơn giá | Nút đổi tên **Nhập Excel đơn giá**; trình nhập ghi **Bảng đích** |
| L5 | Một dòng lỗi thì không ghi cả tệp | Nút ghi bị khoá, báo "Không thể nhập tệp. Có N dòng lỗi. Đã ghi 0/M dòng". Máy chủ cũng ghi trong một giao dịch: một dòng sai → 0 dòng |
| L6 | Báo rõ mã chưa khai | Từng dòng: "Chưa có mã hàng … trong DM10" / "ĐVT … chưa khai cho mã …". Dòng tổng hợp các mã chưa có trong DM10 và mã thiếu ĐVT, nút **Chép danh sách** |
| L7 | Gửi lặp không ghi hai lần | Khoá chống gửi lặp (`idempotency-key`) mỗi lần kiểm tra / mỗi lần mở lưới sửa |
| L8 | Giá bị sửa sau lúc kiểm tra | Gửi kèm giá lúc kiểm tra; lệch → 409 "Giá đã bị sửa sau lúc kiểm tra…", 0 dòng ghi |
| L9 | Rời bảng đang sửa dở | Hỏi xác nhận |

## 4. Chốt (14/12/2026)

Q1–Q4 do đặc tả tự nêu, Q5–Q8 phát hiện khi đối chiếu phần mềm.

| # | Câu hỏi | Chốt |
|---|---|---|
| Q1 | Giá cố định chưa thuế, khi bán cộng thuế thế nào | **Nhân (1 + thuế bán ra) ngay trong giá.** Bảng giá bán là giá đã gồm thuế (máy bán, `product_prices`); không nhân thì lãi thực mất phần thuế (lãi 10%, thuế 10% → lãi thực 0%) |
| Q2 | Giá vốn chính thức | Giá vốn bình quân kỳ đã tính gần nhất (ACC49). **Không lấy giá mua NCC thay**; mặt hàng mới chưa tính giá vốn kỳ nào thì chưa có giá cố định |
| Q3 | Vị trí trong thứ tự lấy giá | **Một bảng tự động duy nhất** (giữ mã `TU-DONG`, không thêm CO-DINH), dùng thứ tự của NT-DM-024: hàng thường chi nhánh → cố định → công ty; hàng chính công ty → cố định |
| Q4 | Một giá toàn công ty hay theo chi nhánh | Một bảng chung |
| Q5 | Kế thừa tỷ lệ nhóm, nhãn, ngành | Có |
| Q6 | Hai bảng tự động dùng chung tỷ lệ | Không có hai bảng (theo Q3): bảng TU-DONG đổi sang công thức này |
| Q7 | Quyền | Giữ quyền DM10, DM14 đang có |
| Q8 | Giữ lịch sử, xuất Excel | Giữ toàn bộ trong nhật ký thao tác; xuất Excel để đợt sau |

> **Q2 đã thay bởi [NT-DM-027](NT-DM-027-gia-ban-theo-gia-mua-ncc.md) (kế toán, chốt 15/12/2026):** giá làm gốc = **giá mua NCC cao nhất** (mọi NCC, mọi chi nhánh, quy chưa thuế, ĐVT gốc); chưa khai giá mua thì giá vốn bình quân như trên. Màn ghi rõ nguồn giá và mở MH38 / ACC49. <!-- [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027 (đóng góp) -->

## 5. Tình huống nghiệm thu

Test tự động: `apps/api/test/nt-dm-025-gia-ban-co-dinh.test.ts` (7 tình huống). Kèm: `gia-ty-le-lai.test.ts` (làm tròn, có thuế), `gia-ban-tu-dong.test.ts`, `nt-dm-024-gia-tu-dong-ty-le-lai.test.ts` (sửa theo Q1, Q2), `apps/web/src/lib/nhapGiaBan.test.ts` (dòng tổng hợp).

| Mã | Tình huống | Mong đợi | Test |
|---|---|---|---|
| UAT01 | Vốn 450.000/Lon, lãi 10%, không thuế | 495.000 | nt-dm-025 TN1 |
| UAT02 | Cùng mã, Thùng × 6 | 2.970.000 | TN1 |
| UAT03 | Đổi lãi thành 20% | 540.000/Lon | TN1 |
| UAT04 | Vốn 500.000, lãi 10% | 550.000 | gia-ty-le-lai TH2 |
| UAT05 | Lãi 0% | 450.000 | TN2 |
| UAT06 | Thiếu giá vốn | Cảnh báo, giữ giá cũ | TN3 |
| UAT07 | Lưu lại cùng dữ liệu | Không trùng, 0 dòng ghi | TN3 |
| UAT08 | Đối chiếu DM10 và DM14 | Giá bằng nhau (cùng công thức) | gia-ty-le-lai TH1–TH3 |
| UAT09 | Bảng giá công ty | Không đổi | TN2 |
| UAT10 | Lịch sử | Có giá cũ / mới | TN2 |
| UAT11 | Thoát không lưu | Không cập nhật | Hỏi xác nhận rời bảng; thử tay |
| UAT12 | Lỗi đồng bộ | Chạy lại được | nt-dm-024 TN6 |
| UAT13 | Chứng từ cũ | Không hồi tố | Chứng từ lưu giá riêng |
| UAT14 | Sửa trái quyền / gõ tay bảng tự động | Chặn | gia-ban-tu-dong TN5 |
| UAT15–17 | 495.110 / 495.330 / 506.250 | 495.000 / 495.500 / 506.500 | gia-ty-le-lai TH1 |
| Thuế | Vốn 450.000, lãi 10%, thuế 10% | 544.500; Thùng 3.267.000 | TN7, TH3 |
| DM14-1 | Excel có dòng sai ĐVT / trùng / giá lệch | 0 dòng ghi | TN4 |
| DM14-2 | Gửi lặp cùng khoá | Ghi một lần | TN5 |
| DM14-3 | Lưu mặt hàng kèm giá | Chặn | TN6 |

### Thử tay trên màn

| # | Bước | Mong đợi |
|---|---|---|
| 1 | DM14 bảng Tự động → **Cập nhật giá tự động** | Giá tính lại theo công thức mới; số cảnh báo hiện trên nút |
| 2 | DM10 mở mã có giá vốn, thuế 10%, khai lãi 20% → Lưu → thẻ Giá bán | Dòng "Lon: … = giá vốn … (giá vốn bình quân kỳ MM/YYYY) × (1 + 20%) × (1 + thuế 10%) = … → làm tròn gần nhất 500 đ" |
| 3 | DM10 → **Mở Bảng giá bán** | DM14 lọc sẵn mã; **Bỏ lọc** hiện hết |
| 4 | DM14 bảng công ty → Nhập Excel đơn giá có 2 mã chưa có trong DM10 | Khoá nút ghi, dòng tổng hợp "Mã chưa có trong DM10 (2)…", 0 dòng ghi |
| 5 | Khai 2 mã đó ở DM10 → tải lại cùng tệp | Ghi được |
| 6 | Hai tab cùng sửa một ô | Tab ghi sau báo giá đã bị sửa, không ghi |

## 6. Ảnh hưởng cần biết

- Giá TU-DONG đang có tính theo công thức cũ (làm tròn lên 1.000 đ). Sau khi lên bản này bấm **Cập nhật giá tự động** một lần, hoặc chờ lượt tính giá vốn kế tiếp.
- Mã đang có giá tự động nhờ giá mua NCC (chưa tính giá vốn kỳ nào) sẽ **giữ giá cũ kèm cảnh báo**, không cập nhật tiếp cho tới khi có giá vốn.
- Người đang sửa giá trong form DM10 phải sang DM14.

Không đổi: sổ cái, định khoản, công thức giá vốn, bảng giá công ty / chi nhánh, thứ tự lấy giá ở máy bán, migration.

## 7. Tệp

`apps/api/src/modules/catalog/gia-ty-le-lai.ts`; `apps/api/src/modules/catalog/catalog.service.ts`; `apps/api/src/modules/catalog/catalog.routes.ts`; `apps/web/src/features/catalog/DvtGiaBan.tsx`; `apps/web/src/features/catalog/ProductFullForm.tsx`; `apps/web/src/features/catalog/GiaTheoTyLeLai.tsx`; `apps/web/src/features/catalog/PriceListsPage.tsx`; `apps/web/src/features/catalog/PriceRowsPanel.tsx`; `apps/web/src/components/NhapExcelWizard.tsx`; `apps/web/src/lib/nhapExcelChan.ts`; `apps/web/src/lib/nhapExcelDanhMuc.ts`; `docs/huong-dan/bang-gia.md`; test ở mục 5. Tính năng gốc của Thủy (0242) — báo Thủy khi vào dev.

## 8. Kết quả chạy

| Ngày | Phạm vi | Kết quả |
|---|---|---|
| 14/12/2026 | 4 bộ test giá (API) | 31/31 đạt |
| 14/12/2026 | Test web | 61/62; `o-ngay-goc` lỗi sẵn trên dev, không liên quan |
| 14/12/2026 | Thử tay trên máy local (mục 5) | Đạt |

## 9. Biên bản nghiệm thu

| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 10. Lịch sử thay đổi

| Ngày | Thay đổi |
|---|---|
| 14/12/2026 | Tạo phiếu Nháp từ đặc tả (Johnny) |
| 14/12/2026 | Chốt Q1–Q8, thêm luồng khai giá DM14, code và kết quả chạy (Võ Hoàng) |
