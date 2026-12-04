# 37. Rà soát và tinh giản hệ thống danh mục ERP
<!-- [2026-12-04 Nguyễn Văn Thủy] HD — rà soát DM10, DM20, DM16, DM18, DM05, ACC1, ACC37, ACC41; chứng từ Z; nguồn gốc tồn kho. Chưa đổi logic / dữ liệu (đóng góp) -->

Số liệu lấy từ CSDL local (đơn vị chính tenant 1, có ghi chú khi khác). Chưa migration, chưa đổi chính sách ghi sổ.

Ký hiệu: **GIỮ** · **CHỈNH** (đổi logic / tổ chức) · **GỘP HT** (gộp hiển thị) · **NGỪNG** (cần kế hoạch chuyển đổi) · **BỔ SUNG** (chưa có cấu trúc tương đương).

## 1. Sơ đồ lớp danh mục

```
                   ACC1 Hệ thống tài khoản
                            ▲ (mọi nơi chỉ tham chiếu mã TK)
   ┌───────────────┬────────┴────────┬──────────────────┬──────────────┐
 ACC41 TK ngầm định  DM18 Loại kho     DM05 HT thanh toán  ACC37 Loại tài sản  Loại thuế
 (khoá TK, mục đích, (TK kho theo loại) (TK tiền / công nợ) (TK TSCĐ, CCDC, 242)
  lý do)                 ▲                                       ▲
        ▲                │ type_code                             │ category_id
        │ mục đích      DM16 Cơ cấu tổ chức ── phân kho ──► chứng từ (branch_uid, warehouse_uid)
        │ (dòng CT)      (đơn vị, phòng ban)                     │
 DM10 Mặt hàng (item_id) ── type_code ──► DM20 Loại hàng          assets (thẻ) — CHƯA nối item_id
```

Nguồn xác định tài khoản khi ghi sổ (không đổi): tài khoản chỉ định (ACC41) · hình thức thanh toán · loại kho · loại thuế · mục đích · lý do. CCDC / TSCĐ / chi phí chờ phân bổ theo ACC37. Không có tài khoản trên mặt hàng (đã bỏ nhóm hạch toán 04/12).

## 2. Hậu tố Z — hiện trạng

**Quy tắc gốc duy nhất: đuôi Z của mã hàng**, nằm trong CSDL; mã ứng dụng đọc cột suy ra, không đọc ký tự.

| Nơi | Việc làm với Z | Ảnh hưởng |
|---|---|---|
| `db/migrations/0092`, `0094` — `bizcity_variant_from_sku` | SKU `~ 'Z$'` → `variant_code = 'internal'` (`tax_flow = never`) | mọi nơi đọc `variant_code` |
| `0111` trigger `products_variant_fill` | `send_to_tax := sku !~ 'Z$'`, bỏ qua giá trị người dùng gửi | nguồn duy nhất của `send_to_tax` |
| `0093` trigger `products_zz_send_to_tax` | biến thể internal → `send_to_tax = false` | như trên |
| `0102` view `bizcity_read.products` | lộ `variant_code`, `send_to_tax` | POS, phân hệ đọc |
| `catalog.service.ts:309`, `catalog.routes.ts:74`, `product.routes.ts:151` | trả `sendToTax`, bỏ qua giá trị gửi lên | DM10, `/catalog/feed` |
| `catalog/san-pham-con.ts:46` | chặn gộp mã Z với mã có thuế | gộp mã |
| `mua-hang/domain/engine.ts:880-899` (`taxPathChecks`) | CT quà không hoá đơn chỉ nhận mã không thuế; CT có hoá đơn chỉ nhận mã có thuế | phiếu mua / đơn đặt |
| `mua-hang/domain/ma-hang.ts:92,114` | `sendToTax = false` → dòng `gift_consumer` | phân loại dòng mua |
| `mua-hang/domain/ton-max.ts:95`, `bien-the.ts:15`, `analysis.ts:110` | bỏ qua / gộp đuôi Z khi tính tồn max, phân tích đặt hàng | MH26, MH02 |
| `modules/pos/api/domain/order.ts:106,215,281-286,482-534` | dòng `!sendTax` → **bill Z** (mã = mã đơn + "Z", không chiếm số); hoá đơn điện tử bỏ các dòng này | POS bán, trả, báo cáo, voucher, loyalty |
| `pos/migrations/0002_order_lines.sql` | lưu `send_tax` theo dòng đơn POS | lịch sử bán |
| HTTT `VIETQR-MBB-CT-Z` | không có mã nào đọc | — |

- Số liệu: 110 mặt hàng, **5 mã đuôi Z** = 5 mã `send_to_tax = false` (khớp 100%). Không kho, chi nhánh, tài khoản ngân hàng nào có mã đuôi Z.
- **Chứng từ đuôi Z đã có ở POS** (bill Z) nhưng sinh từ cờ của **mặt hàng**, không phải thuộc tính của chứng từ.
- **Không có** cột phân loại hoá đơn trên chứng từ (`has_invoice`, `invoice_status`…). Gần nhất: `gift.hasVat` (phiếu quà mua hàng, jsonb), cột `invoice_no` / `invoice_date` (có số = có hoá đơn), bảng `tax_invoices` (báo cáo "nội bộ" = chứng từ không có dòng ở bảng này).
- Bộ sinh số chứng từ kế toán (0158 / 0164 / 0166) không có hậu tố Z.

## 3. Nguồn gốc tồn kho — hiện trạng

| Bảng | Theo dõi | Thiếu cho nguồn hoá đơn |
|---|---|---|
| `inventory_movements` (577) | sổ kho theo dòng chứng từ: `event_id`+`line_no`, `item_id`, kho, `qty`, `amount`, `tax_id` | không có cờ dòng nhập có hoá đơn |
| `item_lots` (80) | khoá (mặt hàng, số lô, HSD); `first_doc_no`, `partner_id` | không có thuộc tính nguồn; mọi dòng không số lô dồn vào **một lô trống** |
| `inventory_lot_moves` (527) | số lượng theo lô; `how` = line / nolot / fifo / shortage / return / transfer | chỉ số lượng; **387 / 389 dòng bán là `shortage`** (lô trống) → truy vết lô hiện chưa tin cậy |
| `inventory_costs` (135) | giá vốn **bình quân tháng** theo đơn vị hạch toán (tách nhóm theo loại kho), theo `item_id` | không có chiều hoá đơn (đúng: truy vết nguồn ≠ định giá) |
| `stock_transfer_docs` (6) | dòng mang `lotNo`/`expDate`; phiếu nhận lấy lô của phiếu xuất | lô trống không mang nguồn |

- Cấp phát lô khi xuất (`lot.service.ts`): chỉ định lô → dùng lô đó; không thì HSD sớm nhất, rồi ngày nhập sớm nhất (dòng 65, 136); thiếu → lô trống (`shortage`, dòng 141). Khách trả về đúng lô của phiếu bán gốc (dòng 110). Chuyển kho giữ lô (dòng 104, 143; `phieu-chuyen-kho.ts:277-292`).
- **Hôm nay tách nguồn bằng mã hàng Z riêng** → tồn, giá vốn, lô riêng. Trong một mã hàng **không** biết số lượng nào có hoá đơn.

## 4. Danh mục — hiện trạng

### DM18 Loại kho (12 loại)

| Loại | TK | Số kho | Ghi chú |
|---|---|---|---|
| KHH Hàng kinh doanh | 156 (tổng hợp) | 483 | |
| KKM Khuyến mại | 156 (tổng hợp) | 381 | giá vốn **tách nhóm riêng** (`costing.service.ts:98-114`) |
| KHG Gửi bán | 157 (tổng hợp) | 0 | thực tế ghi 1561, không ghi 157 |
| KTL, KCL, KLO, KHHAN, KHHSD, KDC, KCB, KCC | 156 | **0** | có trong quy tắc nghiệp vụ (nhập mua nhận KCL, KCC) |
| KNB Nhận giữ hộ | — | 0 | không thuộc sở hữu, không ghi sổ |

- **Cảnh báo đỏ 156 / 157**: migration gieo (0128, 0178) đặt TK tổng hợp; màn chỉ kiểm khi đổi TK nên giá trị cũ còn. Bộ định khoản bỏ qua TK tổng hợp → mọi loại đang ghi **1561** (khoá `inventory`).
- Mã loại viết cứng: KHH / KKM ở `warehouse.routes.ts:117-148`, `warehouse-types.ts:192`, form kho web.

### DM16 Cơ cấu tổ chức

806 đơn vị (732 cửa hàng), 878 phòng ban (`dimensions`), 864 phân kho, 1.624 dòng phiên bản cơ cấu. Bất thường:
- **13 "Kho CCDC" (`nn-CC`) mang loại KHH** (được bán, TK hàng hoá).
- Kho cửa hàng: 344 KHH, **368 KKM** (323 là kho mặc định, `is_promo`).
- Kho "-KM Khuyến mại" mang KHH (12 kho); kho "-HH Kho hàng" mang KKM (3 kho); kho "-NH Nhập hộ" mang KHH (13 kho, đúng ra KNB).

### DM05 Hình thức thanh toán (17)

- Đang trộn **phương thức** với **kênh**: QR, QR-TCB-CT, QR-VTB-CT, QR-AGRI-CT, QR-MBB-CT, VIETQR-MBB-CT-Z, POS, POS-VTB-CT, POS-AGR-CT, POS-VTB-CN…
- Ghi sổ chỉ dùng `account_code`, `is_receivable`, `partner_code`; **`bank_account_code` không dùng khi ghi sổ**. 8 HTTT có TK khác TK ngân hàng gắn kèm (13681 nhận hộ qua đối tác NC600000) — chủ ý, không ràng buộc.
- "PMH5K" (64184) và "CPVC VTPOS" (13881) khai ở **tài khoản ngân hàng** — sai chỗ.

### ACC37 Nhóm, loại tài sản

- 9 loại (TSCĐ 6, CCDC 2, chi phí trả trước 1); `parent_code` không dùng.
- `assets` **không có** `item_id`, chứng từ nguồn; `asset_events.doc_no` là chữ tự do. 778 thẻ (tenant 21, toàn TSCĐ), 0 sự kiện.

### DM10 / DM20

- Loại hàng dùng `item_classes` kind = type (7 loại) + `products.type_code`; bảng `item_classification` **trống, không ai đọc**.
- Mục đích mua chọn theo dòng chứng từ (bước B); loại hàng chỉ gợi ý.

## 5. Ma trận xử lý

| # | Nội dung | Xử lý | Bảng / file | Ghi chú |
|---|---|---|---|---|
| 1 | Item Master `items` / `item_id`, đổi mã, gộp mã | GIỮ | `items`, `item_codes` | |
| 2 | Loại hàng `item_classes` (type) | GIỮ | DM20 | đã có tính chất, mục đích gợi ý |
| 3 | `item_classification` | NGỪNG | bảng trống | không dùng làm hệ phân loại thứ ba |
| 4 | Nhóm hạch toán mặt hàng | NGỪNG | `product_posting_groups`, `posting_group_code` | đã bỏ khỏi giao diện / API; gỡ bảng bằng migration riêng |
| 5 | Z mã hàng quyết định hoá đơn | NGỪNG (theo phase) | 0092 / 0093 / 0111, POS, mua hàng | thay bằng phân loại hoá đơn của **chứng từ** (mục 6) |
| 6 | Phân loại hoá đơn suy từ thẻ Hoá đơn + dải số Z riêng ở bộ sinh số tập trung | BỔ SUNG | chứng từ kernel, POS, mua hàng, kho | đã chốt 04/12 (mục 6) |
| 7 | Nguồn gốc tồn có / không hoá đơn | BỔ SUNG (mở rộng lô) | `item_lots`, `inventory_lot_moves` | mục 7 |
| 8 | Loại kho KHH, KKM, KHG, KNB | GIỮ + CHỈNH TK | DM18 | 156 → 1561, 157 → 1579 (dữ liệu) |
| 9 | 8 loại kho không có kho nào dùng | NGỪNG (ẩn) | DM18, `warehouse_type_ops` | tình trạng hàng chuyển sang trạng thái / khu vực sau; không xoá |
| 10 | Kho CCDC | BỔ SUNG 1 loại kho **CCDC (1531, không bán)** hoặc dùng mục đích — chờ kế toán | DM18, DM16 | 13 kho đang KHH |
| 11 | Loại kho của phân kho sai (KM ↔ HH, nhập hộ, cửa hàng KKM) | CHỈNH dữ liệu sau xác nhận | `warehouses.type_code` | không sửa hàng loạt tự động |
| 12 | DM05: phương thức / kênh | GỘP HT | màn HTTT | nhóm Tiền mặt · Chuyển khoản · QR · Thẻ POS · Voucher · Công nợ; giữ mã cũ |
| 13 | PMH5K, CPVC VTPOS ở tài khoản ngân hàng | CHỈNH | `bank_accounts`, `payment_methods` | chờ kế toán |
| 14 | ACC37 hiển thị 3 nhóm, bỏ bắt buộc nhiều cấp | GỘP HT | màn ACC37 | dữ liệu giữ |
| 15 | Thẻ tài sản nối mặt hàng + chứng từ nguồn | BỔ SUNG | `assets.item_id`, nguồn | cột tuỳ chọn |
| 16 | ACC41 nhóm nghiệp vụ / bảng Nợ Có | GIỮ (đã làm local) | ACC41 | |
| 17 | Bản chụp chính sách thiếu mục đích, loại kho | CHỈNH | `policy.ts`, `posting_policy_versions` | đổi chính sách → chờ duyệt |
| 18 | Quy tắc riêng cho có / không hoá đơn | không làm | | chỉ khi chính sách khác thực sự |
| 19 | DM16 cây tổ chức, phòng ban | GIỮ | | không tạo cây thứ hai cho phân bổ chi phí |

## 6. Phương án chứng từ Z

**Đã chốt (04/12/2026):** xuất, bán, chuyển kho — **không điền thẻ Hoá đơn thì là chứng từ không hoá đơn** (bill Z). Phiếu Z có **dải số riêng**, không phụ thuộc số phiếu chính.

Lý do (trường hợp thực tế 26/09/2026): khách chỉ đến nhận quà, không mua. Nếu bill Z = số phiếu thuế kế tiếp + Z (26001AA00020Z) thì số 26001AA00020 lại thuộc khách mua sau → bill thường và bill Z lệch đối tượng. Dải số riêng cho phiếu Z giữ dải số phiếu thuế liên tục.

1. **Không thêm ô chọn "có / không hoá đơn".** Phân loại suy từ dữ liệu: chứng từ có thông tin hoá đơn (thẻ Hoá đơn: ký hiệu, số, ngày; hoặc dòng ở `tax_invoices` / `supplier_invoices`) = có hoá đơn; không có = không hoá đơn (Z). Hoá đơn về sau gắn vào chứng từ → đổi phân loại, giữ nguyên lịch sử và số chứng từ.
2. **Dải số Z riêng** ở bộ sinh số tập trung: bộ đếm riêng cho phiếu Z theo đơn vị / loại phiếu; số kết thúc bằng **Z**. Đề xuất dạng `{mã shop}AB{5 số}Z` (cùng kiểu dải 26001AA…, chữ B là dải Z, đuôi Z để nhận diện); không chiếm số của dải phiếu thuế. POS hiện đặt bill Z = mã cha + "Z" (`modules/pos/api/domain/codes.ts`, `tgs_pos`) → đổi sang dải riêng.
3. Phiếu Z không bắt buộc có phiếu thuế cha (khách chỉ nhận quà). Có phiếu cha thì lưu **liên kết chứng từ nguồn**, không suy từ số.
4. POS: dòng vào bill Z theo **chứng từ** (không lập hoá đơn cho phần đó), không theo cờ mặt hàng. Quà nhận không mua: phân loại nguồn quà (quà công ty nợ khách, quà nhãn hàng, quà tích điểm) theo chương trình / tích điểm — cần bộ phận kinh doanh, công nghệ chốt từng trường hợp.
5. Mua hàng: `gift.hasVat`, `taxPathChecks` đọc thông tin hoá đơn của chứng từ, bỏ ràng buộc mã có thuế / không thuế.
6. Mã hàng Z cũ (5 mã): giữ; ngừng tạo mã Z mới; gộp về mã gốc ở P5.
7. Z không thay nghĩa vụ hoá đơn, kê khai: bán hàng vẫn phải lập hoá đơn theo NĐ 123/2020/NĐ-CP (sửa đổi bởi NĐ 70/2025/NĐ-CP); doanh thu không hoá đơn vẫn ghi nhận, kê khai.

## 7. Phương án nguồn gốc tồn

- Nguồn là **chiều truy vết số lượng**, tách khỏi định giá (giá vốn vẫn bình quân tháng theo `item_id`).
- Mở rộng lô: `item_lots` thêm `invoice_origin` (`co_hoa_don` · `khong_hoa_don` · `chua_xac_dinh`) vào khoá; phiếu nhập gán theo phân loại chứng từ nhập; tồn hiện có = `chua_xac_dinh` (không tự phân loại).
- Xuất / chuyển / trả: phân bổ theo lô như hiện nay, kèm nguồn; quy tắc chọn nguồn **chờ kế toán** (không mặc định FIFO). Chuyển kho giữ nguồn (đã giữ lô); phiếu Z không đổi nguồn.
- Điều kiện trước: giảm lô trống / `shortage` (hiện 387 / 389 dòng bán) — nhập đầu kỳ theo nguồn, chặn xuất vượt tồn theo nguồn.
- Báo cáo: tồn theo `item_id` × nguồn × chi nhánh / phân kho / lô, xem chi tiết đến chứng từ; tổng các nguồn = tổng tồn.

## 8. UX đề xuất

| Màn | Đề xuất |
|---|---|
| ACC41 | đã làm: trái nhóm nghiệp vụ, phải Loại · TK Nợ · TK Có, hộp nhỏ |
| DM18 | bảng Mã · Tên · TK kho · Số kho; ẩn loại không dùng (lọc "Hiện loại ngừng dùng"); TK tổng hợp báo đỏ kèm nút chọn TK chi tiết |
| DM05 | trái nhóm phương thức, phải kênh: Mã · Tên · TK · Ngân hàng · Đối tượng nhận hộ |
| ACC37 | ba thẻ TSCĐ · CCDC · Chi phí chờ phân bổ; bảng Mã · Tên · TK · Số tháng |
| DM10 | đã có: ô Loại hàng, bước chọn loại khi thêm; bỏ hẳn chữ "Gửi thuế / Biến thể" khi P5 xong |
| Chứng từ | thẻ **Hoá đơn** (ký hiệu, số, ngày); để trống = phiếu Z, số theo dải Z |

Mọi hộp thoại khai báo dùng cỡ nhỏ (`Modal small`), cao theo nội dung.

## 9. Kế hoạch theo phase

| Phase | Nội dung | Đổi logic / dữ liệu | Duyệt |
|---|---|---|---|
| P0 | A1–A5, ACC41 (đã làm local) | migration 0201 | đã giao quyền |
| P1 | Danh mục an toàn: DM18 TK chi tiết + ẩn loại không dùng; DM05, ACC37 gộp hiển thị; bản chụp chính sách đủ nguồn | dữ liệu DM18, logic chính sách | kế toán + chủ dự án |
| P2 | Phân loại hoá đơn chứng từ + bộ sinh số Z tập trung; POS, mua hàng đọc phân loại chứng từ | logic + migration expand | chủ dự án |
| P3 | Nguồn gốc tồn trên lô, nhập đầu kỳ theo nguồn, báo cáo tồn theo nguồn | logic kho + migration expand | kế toán |
| P4 | Thẻ tài sản nối `item_id` + chứng từ nguồn; MH22 mục đích → bản nháp ghi tăng | migration expand | kế toán |
| P5 | Ngừng Z mã hàng: bỏ trigger suy `send_to_tax`, gộp 5 mã Z | migration + đối soát trước / sau | chủ dự án |
| P6 | Phân bổ chi phí (mua hàng, 242, chi phí chung), báo cáo lãi lỗ | mới | kế toán |

Kiểm thử mục 13 của yêu cầu: (1)(2)(7) ở P2; (3)(4)(5)(9)(10) ở P3; (6) ở P4; (8) ở P1 (bản chụp chính sách).

## 10. Cần kế toán xác nhận

1. ~~Phân loại chứng từ~~ — đã chốt (mục 6). Còn lại: khi xuất, chứng từ **có hoá đơn** có bắt buộc lấy từ tồn nguồn có hoá đơn không? Phiếu Z lấy nguồn nào trước?
2. Tồn hiện có: để `chưa xác định` rồi phân loại dần, hay kiểm kê phân loại một lần?
3. Kho khuyến mại (KKM) đang **tách giá vốn riêng** khỏi kho hàng (KHH) — có đúng chủ ý?
4. TK loại kho: 156 → 1561, KHG 157 → 1579?
5. Kho CCDC: thêm loại kho CCDC (TK 1531, không bán) hay giữ KHH và hạch toán theo mục đích?
6. 368 kho cửa hàng loại KKM, 12 kho "-KM" loại KHH, 3 kho "-HH" loại KKM, 13 kho "nhập hộ" loại KHH — sửa theo tên kho?
7. PMH5K, CPVC VTPOS đang ở tài khoản ngân hàng — chuyển sang HTTT / danh mục nào?
8. Hàng mua không hoá đơn: chứng từ thay thế (bảng kê mua hàng) dùng mẫu nào để chi phí được trừ?
