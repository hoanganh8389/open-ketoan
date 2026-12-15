# NT-DM-026 · Ô "Khai thuế" trên mặt hàng — mặt hàng Không khai thuế không lên hoá đơn
<!-- [2026-12-14 10:53 PM Võ Hoàng] NGHIEM-THU — tạo phiếu theo yêu cầu "Tùy chọn khai thuế trên sản phẩm" (đóng góp) -->
<!-- [2026-12-14 11:30 PM Võ Hoàng] NGHIEM-THU — chốt C1–C7 theo đề xuất (Hoàng giao 14/12); làm luồng máy bán, bỏ phần Nhập Excel đợt này (đóng góp) -->

| | |
|---|---|
| Phân hệ | Danh mục (mặt hàng) · Bán hàng (máy bán POS, hoá đơn điện tử) · Kho (tồn có / không hoá đơn) |
| Màn hình | DM10 Danh mục hàng hoá, dịch vụ (form, lưới); máy bán (tgs_pos React) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 14/12/2026 |
| Trạng thái | Chờ nghiệm thu (chốt 14/12/2026 — Hoàng giao chọn theo đề xuất) |

## 1. Yêu cầu

> **Tùy chọn khai thuế trên sản phẩm** — Bổ sung trường / checkbox tích chọn sản phẩm thuộc diện **Khai thuế** hoặc **Không khai thuế**.

Câu yêu cầu do Hoàng gửi. Bối cảnh lấy từ đặc tả `yeu-cau-cot-xuat-vat-1.3.docx` (cột "Xuất VAT" trên dòng chứng từ):

- BR-02: mặc định có tích, nghĩa là mặt hàng có hoá đơn và phải kê khai thuế GTGT.
- BR-03: bỏ tích thì không xuất hoá đơn và không đưa mặt hàng vào kê khai thuế GTGT.
- BR-04: hàng không xuất VAT vẫn ghi doanh thu, giá vốn, tồn kho như thường.

Phiếu này làm **ô trên mặt hàng** và cho ô đó có hiệu lực ở máy bán. Cột "Xuất VAT" trên từng dòng chứng từ, kế thừa từ chính sách, quyền "Bỏ tích Xuất VAT", báo cáo hàng không xuất VAT (US-HANG0-01…06) **không** thuộc phiếu này.

## 2. Chốt (14/12/2026)

| # | Câu hỏi | Chốt |
|---|---|---|
| C1 | Ô dùng vào đâu | Có hiệu lực ngay ở **đơn bán máy bán**: dòng của mặt hàng Không khai thuế không lên hoá đơn điện tử. Khi làm cột "Xuất VAT" trên dòng chứng từ thì ô này là mặc định của dòng (sau chính sách) |
| C2 | Tác động máy bán / hoá đơn / tờ khai | **Có.** Dòng vẫn thu tiền, ghi doanh thu, giá vốn; ở lại bill chính (có tiền nên không tách bill Z); cờ dòng `sendTax = false` nên website / plugin hoá đơn loại khỏi hoá đơn điện tử; tờ khai 01/GTGT lấy từ sổ hoá đơn nên tự không có dòng đó; sổ kho ghi cờ **không hoá đơn** (trừ tồn không HĐ) |
| C3 | Quan hệ với mã Z (Gửi lên thuế) và thuế suất | Mã đuôi Z luôn Không khai thuế (CSDL ép, ô khoá). Ô **độc lập** với `send_to_tax`: Không khai thuế không biến mặt hàng thành quà / bill Z 0đ, vẫn phải có giá bán, phiếu mua không coi là hàng tặng. Độc lập với thuế suất GTGT (NT-DM-021): dòng vẫn tách thuế theo thuế suất trên chứng từ bán |
| C4 | Mặc định mặt hàng mới | Khai thuế (BR-02). Không lấy theo nhóm hàng |
| C5 | Khoá khi đã có chứng từ | Không khoá. Đổi chỉ áp cho đơn bán lập sau; đơn cũ giữ cờ đã chụp trên dòng. Có nhật ký sửa mặt hàng |
| C6 | Ai được sửa | Quyền sửa mặt hàng DM10 hiện có |
| C7 | Nhập Excel mặt hàng | **Đợt sau.** Tệp nhập Excel mặt hàng phía máy chủ (`catalog-import.ts`) đang trong phạm vi giữ chỗ S047-19. Lưới DM10 có cột ẩn sẵn, tệp Xuất có cột |

Đợt sau (ngoài phiếu): phiếu bán nhập tay BH10 tự tích Z cho dòng mặt hàng Không khai thuế — module `phieu-ban` đang trong phạm vi giữ chỗ TACHZ (Thủy, cột Z trên dòng).

## 3. Thay đổi

| # | Chỗ | Trước | Sau |
|---|---|---|---|
| 1 | CSDL, migration `0246_khai_thue_mat_hang.sql` | Không có | Cột `products.declare_tax boolean NOT NULL DEFAULT true`; dữ liệu cũ = Khai thuế, trừ mã đuôi Z = Không. Trigger `products_zzz_declare_tax`: mã Z luôn `false`, đổi mã Z → mã thường thì trở lại `true`. Khung nhìn `bizcity_read.products` thêm cột `declare_tax` ở cuối (BIZCITY-DATA-v1, minor) |
| 2 | DM10 form, thẻ Thông tin (dưới Thuế suất GTGT) | Không có | Ô tích **Khai thuế**, mặc định tích; mã Z: ô khoá. Bước Xem lại có dòng Khai thuế |
| 3 | DM10 lưới | Không có | Cột **Khai thuế** (Có / Không) ẩn sẵn; tệp Xuất có cột |
| 4 | API mặt hàng | | `PUT /api/v1/catalog/products/:sku` nhận `declareTax`; chi tiết, lưới, luồng kéo danh mục trả `declareTax`; nhật ký ghi ô |
| 5 | Module `pos` (kế toán) | Dòng lên hoá đơn khi mã gửi thuế | Hàm `lenHoaDon` = gửi lên thuế **và** khai thuế. Dùng cho: cờ `sendTax` của dòng đơn, `mod_pos.order_lines.send_tax`, hoá đơn chờ BH27, kiểm tồn (dòng Không khai thuế trừ tồn tổng như dòng Z), sổ kho (`extra.zLines` → cờ không hoá đơn). Danh mục máy bán (`catalog/snapshot`, tìm, quét mã) trả `declareTax` |
| 6 | Máy bán React (tgs_pos) | | Hợp đồng `Product.declareTax` (openapi); `sendsTax()` xét thêm ô Khai thuế → cờ dòng ở màn bán và đơn dự phòng (mất mạng) khớp máy chủ. Quà / giá 0đ vẫn xét `product.sendTax` |

Không đổi: định khoản, công thức tiền / thuế của dòng, `send_to_tax`, phiếu mua, plugin hoá đơn trên website (đã đọc cờ `send_tax` chụp trên dòng).

## 4. Cách kiểm tra (máy local)

1. DM10 → mặt hàng thường đang bán, có tồn và giá → bỏ tích **Khai thuế** → Ghi.
2. Máy bán: tải lại danh mục, bán mặt hàng đó cùng một mặt hàng khai thuế, thu tiền mặt.
3. Bill in một bill chính đủ hai dòng, tổng tiền đúng; không có bill Z.
4. Màn "Khách xuất hoá đơn": dòng Không khai thuế bị khoá, không lên hoá đơn; dòng kia lên bình thường.
5. Thẻ kho POS / sổ kho: dòng xuất của mặt hàng Không khai thuế mang cờ không hoá đơn.
6. DM10 tích lại Khai thuế → đơn bán sau lên hoá đơn như cũ; đơn trước giữ nguyên.
7. Mặt hàng mã đuôi Z: ô Khai thuế khoá, bỏ tích sẵn.

## 5. Kiểm thử tự động

| Tệp | Nội dung |
|---|---|
| `apps/api/test/nt-dm-026-khai-thue-mat-hang.test.ts` | Mặc định true; tích / bỏ tích / giữ nguyên; lưới, luồng kéo mang ô; sai kiểu 400; nhật ký; mã Z luôn false, đổi mã Z ↔ thường |
| `apps/api/test/nt-dm-026-may-ban-khai-thue.test.ts` | Danh mục máy bán trả `declareTax`; đơn có dòng Không khai thuế: bill chính, `sendTax` false / true đúng dòng, không bill Z, `order_lines.send_tax`, sổ kho `khong_hoa_don` / `co_hoa_don` |
| `modules/pos/test/khai-thue.test.ts` | `lenHoaDon`; `toProducts` mang `declareTax`; dòng thu tiền không thành quà, `extra.zLines`; quà 0đ mã Z vẫn sang bill Z |
| tgs_pos `react/src/features/catalog/productUnits.test.ts` | `sendsTax` xét ô Khai thuế; đơn dự phòng giữ dòng ở bill chính, `sendTax` false |

## 6. Kết quả chạy

| Ngày | Phạm vi | Kết quả |
|---|---|---|
| 14/12/2026 | Module pos | 52/52 tệp đạt |
| 14/12/2026 | Test API NT-DM-026 + read-views | Đạt |
| 14/12/2026 | Máy bán React | 137/137 tệp, 1225 test đạt; tsc sạch; build:hybrid |

## 7. Biên bản nghiệm thu

| Người kiểm | Ngày | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |
