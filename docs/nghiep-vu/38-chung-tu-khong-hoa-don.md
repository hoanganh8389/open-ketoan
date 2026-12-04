# 38. Chứng từ không hoá đơn — tài liệu triển khai xuyên suốt
<!-- [2026-12-04 Nguyễn Văn Thủy] HD — chốt với kế toán 04/12/2026: phiếu lên thuế dải chính liền mạch, phiếu không lên thuế tách riêng dải riêng, bỏ mã hàng Z (đóng góp) -->

Phạm vi: bán hàng (POS `tgs_pos` + module POS ERP), trả hàng, nhập mua, chuyển kho, xuất / nhập khác, bộ sinh số, báo cáo, hoá đơn điện tử. Tài liệu rà soát: [37](37-ra-soat-tinh-gian-danh-muc.md) mục 6.

## 1. Quy tắc đã chốt

1. **Phiếu lên thuế** (hoá đơn bán, phiếu xuất kho kiêm vận chuyển nội bộ điện tử) lấy số **dải chính**. Dải chính **liền mạch, không gãy**.
2. **Phiếu không lên thuế** lấy số **dải riêng**, không chiếm số dải chính.
3. Hàng **không hoá đơn** — **quà hoặc hàng chính** (hàng mua vào không hoá đơn rồi bán, chuyển, xuất) — đi kèm một lần bán / nhập / chuyển → **tách phiếu riêng**, phần mềm tự tách ngay lúc ghi (cùng lần ghi, cùng giờ, cùng kho). Không gộp chung phiếu chính (chuyển kho xuất hoá đơn nội bộ phải né hàng không hoá đơn).
4. Quà **có** xuất hoá đơn → nằm trong phiếu chính như hàng thường.
5. **Tách phiếu, không tách mã hàng.** Không tạo mã hàng đuôi Z mới; một món một mã.
6. Phiếu riêng **đứng một mình** được phép (khách chỉ nhận quà; trả quà tích luỹ nhiều đơn — mua đủ 12 lon tặng xe): không cần phiếu gốc, **bắt buộc chương trình / lý do**.
7. Cửa hàng **không tự lập** phiếu riêng khi đi kèm phiếu chính, **không mở sửa** phiếu chính.

## 2. Hiện trạng (04/12/2026)

| Nơi | Đang làm |
|---|---|
| `tgs_pos/functions/class-tgs-pos-order-handler.php:20-60, 1005` | Tách bill Z lúc thanh toán: dòng mặt hàng **mã đuôi Z** (`TGS_Item_Variant::sends_tax = false`) + **quà 0đ sữa dưới 24 tháng** → phiếu con, `local_ledger_parent_id` → phiếu cha, không gửi thuế |
| `tgs_pos/includes/class-tgs-pos-sale-code.php` | Dải chính `{shop}AA{5 số}`, hết số sang `AB`; bill Z = **mã cha + "Z"** (không tiêu số); dạng cũ `{shop}Z{số cha}Z`; giới hạn **12 ký tự** (đẩy ngược phần mềm cũ); cắt tại "AA" / "Z" ra mã shop |
| `tgs_pos/functions/class-tgs-pos-promo-split-service.php`, `ajax-promo-split.php`, `ajax-return.php`, `exchange-return-service.php`, `includes/class-tgs-pos-order-mapper.php`, `class-tgs-pos-cron-api.php`, `class-tgs-pos-htsoft-data.php:94`, `ajax-dup-sale-guard.php`, `templates/front/pos-orders.php`, `pos-customers.php` | Đọc / hiển thị / trả hàng / đẩy phần mềm cũ theo đuôi Z và phiếu cha |
| `tgs-viettel-invoice` (flow-service, return-adjustment), `tra-cuu-hoa-don-dien-tu` (lookup-bills), `tgs-bc-tk` (report), `tgs_shop_management/tgs-barcode-helpers.php` | Bỏ bill Z khi gửi hoá đơn, tra cứu, báo cáo |
| ERP `modules/pos/api/domain/order.ts:106-534`, `codes.ts` | `splitBillZ` theo `sendTax` mặt hàng; mã = mã đơn + "Z" |
| ERP CSDL `0092 / 0093 / 0111` | trigger suy `send_to_tax` từ đuôi Z mã hàng |
| ERP mua hàng `engine.ts:880-899`, `ma-hang.ts:92,114`, `ton-max.ts:95`, `bien-the.ts:15`, `analysis.ts:110` | ràng buộc mã có / không thuế theo `send_to_tax`; bỏ qua đuôi Z |

## 3. Dạng số

| Dải | Dạng | Ví dụ | Ghi chú |
|---|---|---|---|
| Chính | `{shop}AA{5 số}` → hết số sang `AB`, `AC`… | `26001AA00020` | giữ nguyên |
| Riêng (đề xuất) | `{shop}Z{5 số}Z` | `26001Z00001Z` | 12 ký tự; giữ 2 quy ước hạ nguồn: cắt tại "Z" ra mã shop, đuôi "Z" = không lên thuế; **bộ đếm riêng** |

- Dạng cũ `{shop}Z{số cha}Z` (trước 09/10/2026) trùng khuôn → bộ đếm dải riêng **bắt đầu sau số lớn nhất đã có** của shop, kiểm trùng khi cấp.
- Hết `99999`: chờ chốt (đề xuất đổi mốc `Z` → `Y`, `{shop}Y{5 số}Z`).
- Nhận diện phiếu không lên thuế theo **thuộc tính phiếu** (trạng thái hoá đơn), đuôi Z chỉ để nhìn; không suy từ "mã con = mã cha + Z".
- Cấp số trong khoá như dải chính (`GET_LOCK`, cộng nguyên tử, ROLLBACK khi lỗi) — xem `ma-phieu-hai-che-do.md`.

## 4. Dữ liệu

| Mức | Trường | Giá trị |
|---|---|---|
| Chứng từ | Trạng thái hoá đơn | `co_hoa_don` · `chung_tu_thay_the` · `cho_hoa_don` · `khong_hoa_don` |
| Chứng từ | Loại chứng từ hoá đơn | Hoá đơn GTGT · Hoá đơn bán hàng · PXK vận chuyển nội bộ · Bảng kê 01/TNDN · Chứng từ khác |
| Chứng từ | Phiếu đi kèm | id phiếu chính (khi tách cùng lúc); trống khi đứng một mình |
| Chứng từ | Chương trình / lý do | bắt buộc khi `khong_hoa_don` đứng một mình (mục đích xuất ACC41: Xuất quà tặng khách, Quà tích điểm, Quà công ty nợ, Quà nhãn hàng…) |
| Dòng | Không xuất hoá đơn | quyết định dòng sang phiếu riêng |

**Dòng nào "không xuất hoá đơn"** (thay cờ mặt hàng Z) — áp cho cả quà và hàng chính:

| Nghiệp vụ | Quyết định bởi |
|---|---|
| Nhập mua | Người lập (kế toán): phiếu có điền thẻ Hoá đơn / chứng từ thay thế hay không. Một lần nhập lẫn hai loại → tách 2 phiếu |
| Bán POS | **Nguồn tồn** của số lượng bán (phần lấy từ nguồn không hoá đơn → phiếu riêng); quà 0đ sữa dưới 24 tháng (luật); quà chương trình khai "không xuất hoá đơn" |
| Chuyển kho, xuất khác | **Nguồn tồn**: nguồn có hoá đơn → phiếu chính (PXK nội bộ); nguồn không hoá đơn → phiếu riêng |

- Thu ngân / nhân viên cửa hàng **không tự bật / tắt** trên dòng (tránh điền lung tung).
- Trước khi có nguồn tồn (Z5): mặt hàng mã Z cũ vẫn chạy như hiện nay — **không bỏ mã Z trước Z5**.

## 5. Luồng theo nghiệp vụ

| Nghiệp vụ | Đi kèm phiếu chính | Đứng một mình |
|---|---|---|
| Bán POS | Thanh toán một lần → phiếu chính (dải chính, gửi thuế) + phiếu riêng (dải riêng) cùng lúc, tự gắn | Khách chỉ nhận quà / trả quà tích luỹ → phiếu riêng, chọn chương trình |
| Trả hàng | Trả phiếu chính → hỏi trả luôn phiếu riêng đi kèm; trả theo đúng phiếu gốc | Trả phiếu riêng đứng một mình theo chính nó |
| Nhập mua | Quà NCC giao kèm → phiếu nhập riêng cùng ngày, gắn phiếu nhập chính | Quà NCC gửi riêng → phiếu riêng, ghi chương trình / hợp đồng |
| Chuyển kho | Hàng có hoá đơn + quà → phiếu chuyển chính (PXK nội bộ điện tử, dải chính) + phiếu chuyển riêng | Chỉ chuyển quà / vật tư → phiếu riêng |
| Xuất / nhập khác | theo mục đích ACC41 | |
| Huỷ phiếu chính | hỏi xử lý phiếu riêng đi kèm, không tự huỷ | |

## 6. Hoá đơn, chứng từ thay thế đến sau

| Trạng thái | Khấu trừ GTGT | Chi phí được trừ | Dải |
|---|---|---|---|
| Có hoá đơn | Có (hoá đơn GTGT) | Có | chính |
| Chứng từ thay thế (bảng kê 01/TNDN, biên lai, vé, hợp đồng + chứng từ thanh toán) | Không | Có | chính |
| Chờ hoá đơn (mặc định nhập mua) | khi hoá đơn về | khi hoá đơn về | chính |
| Không hoá đơn | Không | Không | riêng |

- Hoá đơn / bảng kê về sau → ghép ở **MH22** (bảng kê ghép nhiều phiếu một lần). Không nhập lại, không đổi tồn, thời điểm, **số phiếu**; chỉ đổi trạng thái + nguồn tồn. Giá lệch → ghi phần chênh lệch.
- Phiếu dải riêng mà sau có hoá đơn (hiếm): giữ số, đổi trạng thái.
- Bán không hoá đơn rồi khách xin hoá đơn: lập hoá đơn gắn đúng bill; thời điểm lập hoá đơn theo NĐ 123/2020/NĐ-CP Điều 9 (sửa đổi bởi NĐ 70/2025/NĐ-CP) — kế toán chốt.
- Không hoá đơn không thay nghĩa vụ kê khai doanh thu.

## 7. Nguồn gốc tồn kho

- Dòng nhập mang trạng thái hoá đơn của phiếu nhập → nguồn của lô: `co_hoa_don` · `chung_tu_thay_the` · `cho_hoa_don` · `khong_hoa_don` · `chua_xac_dinh` (tồn hiện có).
- Mở rộng `item_lots` (khoá thêm nguồn), `inventory_lot_moves` giữ nguồn qua xuất / chuyển / trả. Giá vốn giữ bình quân tháng theo `item_id` (nguồn ≠ định giá).
- Báo cáo tồn theo `item_id` × nguồn × chi nhánh / kho / lô; xem theo ngày; tổng nguồn = tổng tồn.
- Quy tắc chọn nguồn khi xuất: **chờ kế toán**.

## 8. Chuyển đổi

- Không đổi số, không sửa phiếu cũ. Phiếu cũ `mã cha + Z` và `{shop}Z{số}Z` vẫn đọc được ở mọi chỗ.
- 5 mã hàng Z cũ giữ; ngừng tạo mới (DM10 chặn mã đuôi Z cho mặt hàng mới); P5 gộp về mã gốc bằng `merged_into_item_id`, bỏ trigger suy `send_to_tax`.
- Tồn hiện có: nguồn `chua_xac_dinh`.

## 9. Phase

| Phase | Việc | Nơi |
|---|---|---|
| Z1 | Bộ đếm dải riêng + trạng thái hoá đơn trên phiếu POS; tách theo dòng "không xuất hoá đơn" thay cờ mặt hàng; hạ nguồn (Viettel, tra cứu, báo cáo, đẩy phần mềm cũ) đọc thuộc tính phiếu | `tgs_pos` + plugin liên quan; ERP `modules/pos` |
| Z2 | Phiếu nhận quà đứng một mình (chọn chương trình); trả hàng phiếu đi kèm | `tgs_pos`, ERP POS |
| Z3 | Trạng thái hoá đơn + loại chứng từ ở chứng từ kernel; nhập mua tách phiếu quà, ghép hoá đơn / bảng kê ở MH22 | ERP kernel, mua hàng |
| Z4 | Chuyển kho: phiếu chính PXK nội bộ + phiếu riêng | ERP kho |
| Z5 | Nguồn gốc tồn (lô) + báo cáo tồn theo nguồn; POS / chuyển kho tách phiếu theo nguồn (thay mã Z cho hàng chính) | ERP kho, `tgs_pos` |
| Z6 | Ngừng mã hàng Z (chỉ sau Z5): chặn tạo mới, gộp 5 mã, bỏ trigger | ERP danh mục |

## 10. Nghiệm thu

1. Bán 2 sữa + 1 quà không hoá đơn → phiếu chính dải chính (gửi thuế chỉ sữa) + phiếu riêng dải riêng, cùng giờ, cùng kho; dải chính không nhảy số.
2. Khách chỉ nhận quà → phiếu riêng, không chiếm số dải chính, có chương trình.
3. 20 đơn liên tiếp xen kẽ có / không quà → dải chính liền mạch.
4. Một mã hàng xuất hiện ở cả phiếu chính và phiếu riêng (không cần mã Z) — cả quà lẫn hàng chính; tồn 10 có hoá đơn + 5 không hoá đơn, bán 12 → tách đúng theo quy tắc chọn nguồn.
5. Trả phiếu chính → hỏi phiếu riêng; trả đúng lô.
6. Chuyển kho có quà → PXK nội bộ không chứa quà.
7. Nhập mua chờ hoá đơn → hoá đơn về ghép MH22, tồn / số phiếu không đổi, nguồn đổi.
8. Bảng kê 01/TNDN ghép nhiều phiếu → trạng thái chứng từ thay thế.
9. Phiếu cũ (mã cha + Z, `{shop}Z{số}Z`) đọc, trả, tra cứu được như trước.
10. Không trùng số khi nhiều máy cùng cấp dải riêng.

## 11. Cần chốt

1. Dạng dải riêng `{shop}Z{5 số}Z` và cách đổi mốc khi hết số.
2. Quà chương trình nào là "không xuất hoá đơn" — khai ở đâu (chương trình khuyến mại / tích điểm), ai duyệt.
3. Quy tắc chọn nguồn tồn khi bán / xuất (mục 7): (a) ưu tiên nguồn có hoá đơn; (b) ưu tiên nguồn không hoá đơn; (c) theo lô / hạn dùng, lô thuộc nguồn nào theo nguồn đó.
4. Thời điểm được lập hoá đơn bổ sung cho bill đã bán không hoá đơn.
