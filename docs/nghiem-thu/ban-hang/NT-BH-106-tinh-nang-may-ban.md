# NT-BH-106 · BH17 khối "Tính năng máy bán": sửa thông tin khách tại máy bán, xem tồn cửa hàng cùng chi nhánh / vùng, quà tay / giảm tay cho mọi nhân viên
<!-- [2026-12-08 09:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-106: tạo phiếu theo chốt 08/12 (docs123/ot-chuong/01-CHOT-08-12.md), code local chờ thử (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH17 Cài đặt bán hàng, máy bán POS (khách hàng, giỏ hàng) |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt 08/12/2026 |
| Ngày tạo | 08/12/2026 |
| Trạng thái | **Chờ chốt** — code + test xong trên máy local 08/12/2026; thêm công tắc quà tay / giảm tay 09/12/2026 (chốt 09/12 mục 8); chờ Hoàng thử |
<!-- [2026-12-09 Võ Hoàng] NGHIEM-THU — NT-BH-106: thêm công tắc thứ ba theo chốt 09/12 (docs123/ot-chuong/02-CHOT-09-12-GIAO-DIEN.md) (đóng góp) -->
| Liên quan | [NT-BH-055](NT-BH-055-pham-vi-shop-tai-khoan-pos.md) (máy bán chỉ thấy tồn shop mình), [NT-BH-056](NT-BH-056-de-nghi-dieu-chuyen.md) (đề nghị điều chuyển) |
| Trụ cột / tiêu chí | Không đổi sổ / chứng từ / luồng bán; không migration. Ba khoá cài đặt mới, **mặc định tắt** (tắt = máy bán như cũ). API: bootstrap máy bán thêm trường `features` (thêm, không đổi cũ); action đọc mới `pos.stock.others`. Nhãn công tắc chỉ ghi tính năng, không ghi tên hãng |

## 1. Hiện trạng

| # | Thiếu |
|---|---|
| a | Thu ngân không sửa được tên / địa chỉ / email / MST của khách đã có; phải nhờ kế toán sửa ở DM12 |
| b | Máy bán chỉ thấy tồn cửa hàng mình; khách hỏi hàng hết, thu ngân không biết cửa hàng gần nào còn |
| c | Không có chỗ bật / tắt riêng các tính năng máy bán theo nhu cầu từng nơi dùng |

## 2. Cách làm (đã chốt 08/12)

| # | Việc | Tệp |
|---|---|---|
| T1 | Ba khoá `bizcity.pos.feature_customer_edit`, `bizcity.pos.feature_stock_others`, `bizcity.pos.feature_manual_promo_all` (bật / tắt, mặc định tắt, BH17 ghi) | `modules/pos/settings.registry.json`, `modules/pos/bizcity.module.json`, `modules/pos/api/settings.ts` |
| T2 | BH17 thêm khối "⑦ Tính năng máy bán": ba ô chọn, chữ ghi rõ bật / tắt thì máy bán ra sao | `modules/pos/web/screens/CaiDatPage.tsx` |
| T3 | Bootstrap máy bán trả `features { customerEdit, stockOthers }` để máy bán hiện / ẩn nút | `modules/pos/api/actions/bootstrap-get.ts` |
| T4 | `GET /m/pos/stock/others?skus=&branch=`: tồn kho bán mặc định của các cửa hàng **cùng cấp cha** (chi nhánh / vùng) với cửa hàng máy bán, không gồm chính mình; chỉ số lượng, không giá vốn; tắt → 403; cửa hàng không có cấp cha → danh sách rỗng | `modules/pos/api/actions/stock-others.ts`, `modules/pos/api/index.ts` |
| T5 | Máy bán (tgs_pos, cả bản Ớt Chuông): màn Khách hàng có nút "Sửa" (tên*, email, địa chỉ, MST; **SĐT không đổi**); website kiểm lại công tắc ở kế toán trước khi ghi, ô trống giữ giá trị cũ. Giỏ hàng: bấm số "SL tồn" → hộp tồn cửa hàng cùng vùng | (đề xuất: tgs_pos `includes/class-tgs-pos-customer-gateway.php`, `react/src/features/customer/EditCustomerDialog.tsx`, `react/src/features/stock/StockOthersDialog.tsx`) |
| T6 | Test tích hợp | `apps/api/test/nt-bh-106-tinh-nang-may-ban.test.ts` |
| T7 | Công tắc "Mọi nhân viên máy bán được tặng quà / giảm ngoài CTKM": bật thì mọi người dùng máy bán có quyền quà tay / giảm tay như người trong danh sách BH18 thẻ Kiểm soát (máy chủ kiểm khi nhận đơn, bootstrap `manualPromo`); **vẫn bắt lý do**, vẫn lên báo cáo kiểm soát. Công tắc đọc ngoài giao dịch module rồi truyền vào | `modules/pos/api/manual-promo.ts`, `modules/pos/api/actions/bootstrap-get.ts`, `modules/pos/api/order-service.ts` |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| 3.1 BH17 lần đầu | Khối "⑦ Tính năng máy bán" có 3 ô, đều tắt; máy bán không có nút "Sửa" khách, ô SL tồn không bấm được |
| 3.2 BH17 bật "Sửa thông tin khách tại máy bán", lưu; máy bán tải lại | Màn Khách hàng → chọn khách → nút "Sửa"; sửa tên, lưu → báo đã sửa, DM12 thấy tên mới; SĐT chỉ hiện, không có ô sửa |
| 3.3 Tắt lại ở BH17 khi máy bán đang mở hộp sửa, bấm Lưu | Báo "Tính năng sửa thông tin khách tại máy bán đang tắt", không ghi |
| 3.4 BH17 bật "Xem tồn cửa hàng cùng chi nhánh / vùng"; máy bán thêm hàng vào giỏ, bấm số SL tồn | Hộp liệt kê các cửa hàng cùng vùng và số tồn, cửa hàng còn hàng xếp trước; không có cửa hàng mình, không có giá |
| 3.5 Cửa hàng chưa gán chi nhánh / vùng ở danh mục chi nhánh | Hộp báo chưa thuộc vùng nào / vùng không có cửa hàng khác |
| 3.6 BH17 bật "Mọi nhân viên máy bán được tặng quà / giảm ngoài CTKM"; đăng nhập máy bán bằng thu ngân không có tên trong danh sách BH18 | Gõ được CK(%) / CK(VNĐ) và nút "Thêm quà ngoài CTKM" bấm được; vẫn bắt lý do; đơn lưu được và hiện ở BH18 thẻ Kiểm soát. Tắt lại → như cũ |

## 4. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Gọi thẳng API tồn cửa hàng khác khi công tắc tắt | 403, không trả số |
| 2 | Sửa khách bằng mã không có / không phải khách đang dùng | Website báo không tìm thấy, không tạo khách mới |
| 3 | Nhập MST / email sai dạng | Báo đúng ô, không gửi |

## 5. Ghi chú

- Nút "Đề nghị chuyển kho" trong hộp tồn: **tạm bỏ** (Hoàng chốt 08/12) — đề nghị điều chuyển hiện do bên gửi lập ([NT-BH-056](NT-BH-056-de-nghi-dieu-chuyen.md)), chưa có luồng cửa hàng xin hàng; thu ngân tự liên hệ cửa hàng kia.
- Ngày sinh khách: kênh ghi khách của kế toán chưa có trường ngày sinh nên chưa sửa được ở máy bán.
