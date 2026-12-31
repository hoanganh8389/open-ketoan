# 61. Luồng hạch toán: chọn tài khoản, cơ cấu tổ chức và bút toán nội bộ

Khảo sát ngày 19/12/2026. Nguồn: thủ tục định khoản của phần mềm cũ (bản giải mã, dữ liệu sổ thuế), bộ định khoản ERP (`packages/kernel/src/modules/posting`), CSDL ERP bản local (đơn vị `tgs`), plugin cầu nối `tgs_accounting_bridge`.

Mục đích: trả lời rõ ba câu hỏi mà nhận xét sau buổi demo nêu ra:

1. Tài khoản của một bút toán được chọn từ đâu.
2. Cây HO → Miền → Chi nhánh → Tỉnh → Shop ứng với sổ sách thế nào (MST nào, đơn vị hạch toán nào).
3. Nghiệp vụ nội bộ (chuyển kho, chuyển tiền, bán nội bộ, thu hộ) ra bút toán gì, và ERP đang thiếu chỗ nào.

---

## 1. Kết luận ngắn

| # | Kết luận | Mức độ |
|---|---|---|
| 1 | Phần mềm cũ chọn tài khoản theo chuỗi **lý do dòng → lý do chứng từ → mặt hàng → kho → ngân hàng/hình thức TT → tài khoản ngầm định**. ERP đã thay bằng 5 nguồn (quy tắc ACC41, hình thức TT, loại kho, loại thuế, mục đích) + TK chọn trên dòng phiếu mua. Kết quả bút toán tương đương cho mua, bán, kho, tiền. | Khớp |
| 2 | MST thật của TGS nằm ở **cấp tỉnh** (Nghệ An `0106933743-014`, Hà Tĩnh `0106933743-020`), nhưng **đơn vị hạch toán** ERP đang đặt ở **cấp chi nhánh** (CN Nghệ An gộp cả hai tỉnh). Hệ quả: chuyển hàng, chuyển tiền giữa Nghệ An và Hà Tĩnh (hai MST) đi qua 1579 / 11319 như trong cùng đơn vị, **không sinh 136 / 336**. | Lệch — gốc của nhận xét "không tách được phải thu / phải trả nội bộ" |
| 3 | Bán nội bộ (XCN): ERP chỉ ghi **bên bán** (Nợ 13681 / Có 51116, giá vốn 6326). Lý do bên mua (MCN, NCN) đang tắt ghi sổ → **bên mua không có nhập kho và 33681**, 136 không có cặp đối ứng. | Thiếu |
| 4 | Tiền QR / POS về tài khoản ngân hàng **công ty**: ERP chỉ ghi **phía shop** (Nợ 13681 công ty / Có 1311). **Phía công ty** (Nợ 112 công ty / Có 33681 shop) chưa tự sinh → số dư 112 công ty và 33681 không có. | Thiếu |
| 5 | Chuyển kho khác đơn vị: cả phần mềm cũ lẫn ERP dùng **13681 cho cả hai phía** (bên nhận ghi Có 13681). Đúng phải là bên nhận Có **33681**. ERP chưa có khoá "phải trả nội bộ hàng". | Lệch (kế thừa) |
| 6 | Điều chuyển CCDC / TS giữa chi nhánh (XNB1, NNB1, NNB3, XNB3) và trả hàng chi nhánh (XCN3): đang tắt ghi sổ. | Thiếu |
| 7 | Chuyển kho khác MST phải có **PXKKVCNB** và lên sổ thuế; ERP chưa sinh. | Thiếu |
| 8 | Sổ nhật ký chung / sổ cái ERP đã đủ chiều (chi nhánh, đối tượng, mặt hàng, kho, bộ phận, loại thuế, phần bút toán). Dữ liệu local hầu như **chưa có nghiệp vụ nội bộ** (2 phiếu chuyển kho giá trị 0, 0 phiếu chuyển tiền) → chưa demo được luồng nội bộ. | Cần dữ liệu |

---

## 2. Phần mềm cũ chọn tài khoản như thế nào

### 2.1. Thứ tự tra

| Bước | Nguồn | Cột | Dùng khi |
|---|---|---|---|
| 1 | **Lý do của dòng** (dòng phiếu có `LINETYPEID` = một lý do có cờ `ISLINETYPE`) | `SOTAIKHOAN` của lý do dòng | Dòng phiếu nhập mua đi thẳng vào chi phí (CP marketing 64284, đào tạo 64185, tặng thưởng 64113…). Thắng mọi nguồn khác cho TK Nợ của dòng. |
| 2 | **Lý do của chứng từ** | `SOTAIKHOAN` (TK đối ứng: 1311, 3312, 13681…), `AccDoanhThu` (thay TK doanh thu mặt hàng), `AccChiPhi` (thay TK giá vốn mặt hàng), `KHOANMUCID` (khoản mục gắn mọi dòng sổ) | Mọi chứng từ. Lý do quyết định bản chất: bán thường, bán nội bộ, xuất dùng, huỷ, mua có / không hoá đơn… |
| 3 | **Mặt hàng** | `AccKho`, `AccGiaVon`, `AccDoanhThu`, `AccChietKhau`, `AccHangBanTraLai`, `VatRa`, `VatVao` | Khi lý do không có TK riêng. 20.905 mặt hàng nhưng chỉ 38 tổ hợp. |
| 4 | **Kho** | `KHO.Account` | Kho có TK riêng và không phải 156 → thay TK kho mặt hàng (kho CCDC 153…). |
| 5 | **Ngân hàng / hình thức thanh toán** | `NGANHANG.Account`, `HINHTHUCTT` | Phía tiền của phiếu thu, chi, chuyển tiền. Không có ngân hàng → TK quỹ riêng của shop (`SHOWROOM.SrAccount`) → 1111. |
| 6 | **Tài khoản ngầm định** (`TUYCHON`) | Tiền mặt 1111, thuế ra 33311, thuế vào 1331, tiền đang chuyển 11319, phải thu nội bộ tiền / hàng 13681, phải trả nội bộ tiền / hàng 33681, hàng gửi đi bán (lưu chuyển trong chi nhánh) 1579, giá vốn nội bộ, CP hàng KM 64214 | Khi các bước trên trống, và các TK trung gian của nghiệp vụ nội bộ. |

Điều kiện "nội bộ hay không" lấy từ **đơn vị hạch toán** của cửa hàng (`SHOWROOM.SDTCID`, 51 đơn vị): hai cửa hàng cùng đơn vị → TK trung gian 1579 / 11319; khác đơn vị → 13681.

### 2.2. ERP thay thế bằng gì

| Phần mềm cũ | ERP hiện tại | Ghi chú |
|---|---|---|
| Lý do dòng (`LINETYPEID`) | Mục đích mua trên dòng (4 lựa chọn) + 3 cột TK trên lưới phiếu mua, kế toán sửa từng dòng | Tương đương, rõ hơn |
| TK trên lý do chứng từ | Lý do chỉ là nhãn + cờ (`costAtSalePrice` = bán nội bộ, `postToLedger`) | Đã bỏ TK trên lý do |
| 5 TK trên mặt hàng | Khoá quy tắc ACC41 (`revenue`, `cogs`, `inventory`, `sales_return`…) | Không còn TK theo mặt hàng |
| `KHO.Account` | Loại kho của phân kho (DM18) | |
| Ngân hàng / hình thức TT | DM05 hình thức + DM09 tài khoản ngân hàng (189 TK) | Hình thức có "đối tượng nhận hộ" (QR, POS công ty → `NC600000`) |
| Lý do xuất (huỷ, dùng, tặng) | Mục đích xuất (`stock_purposes`) + TK đối ứng chọn trên phiếu kho | |
| `TUYCHON` | `posting_defaults` (34 khoá) | Thiếu khoá phải trả nội bộ hàng |
| `SDTCID` (đơn vị hạch toán) | `branches.accounting_unit_id` → `accounting_units` | **Đặt sai cấp** — xem mục 3 |

---

## 3. Cây tổ chức thật và sổ sách

### 3.1. Hiện trạng trong CSDL (đơn vị `tgs`)

| Cấp | Số nút | MST trên nút | Gắn đơn vị hạch toán |
|---|---|---|---|
| Công ty | 2 (trùng gốc) | có | không |
| HO (`HOTGS`) | 1 — **đứng ngoài cây Công ty** | — | đơn vị riêng `HOTGS` |
| Miền | 3 (Bắc, Trung, Nam) | không | không |
| Chi nhánh | 13 | phần lớn trống | **có — 13 đơn vị hạch toán** |
| Tỉnh | 35 | trống | theo chi nhánh cha |
| Cửa hàng | ~750 | 670 có MST dạng `0106933743-0xx` (31 mã khác nhau) | theo chi nhánh |

Ví dụ CN Nghệ An:

```
Công ty / Miền Trung / NA  (Chi nhánh — đơn vị hạch toán 608)
   ├─ NAN  CN Công ty CP ĐT Thế Giới Sữa tại Nghệ An   → 48 shop, MST 0106933743-014
   └─ HTH  CN Công ty CP ĐT Thế Giới Sữa tại Hà Tĩnh   → 13 shop, MST 0106933743-020
```

MST khai trên từng shop, cấp tỉnh trống. Nghĩa là **đơn vị pháp lý (MST phụ thuộc) = tỉnh**, còn **đơn vị hạch toán = chi nhánh vùng**. Hai khái niệm này đang lệch nhau.

### 3.2. Mô hình chuẩn đề xuất

| Cấp | Vai trò sổ | Ghi chứng từ? | MST | Đơn vị hạch toán |
|---|---|---|---|---|
| Công ty (HO) | Sổ tổng hợp, hợp nhất, loại trừ 136/336 | Có (mua tập trung, ngân hàng công ty, chi phí HO) | `0106933743` | Riêng |
| Miền | Chỉ là nhóm báo cáo | Không | — | — |
| Chi nhánh vùng | Nhóm báo cáo + phạm vi tính giá vốn chung | Có (kho logistics, quỹ CN) | Theo tỉnh nơi đặt | Theo MST của nút |
| **Tỉnh (MST phụ thuộc)** | **Đơn vị hạch toán** — mọi 136/336 đặt ở ranh giới này | Có (quỹ tỉnh, NH tỉnh) | `-014`, `-020`… | **Một đơn vị / một MST** |
| Cửa hàng | Nút lá: doanh thu, kho, quỹ shop | Có | Kế thừa tỉnh | Kế thừa tỉnh |

Quy tắc chọn TK trung gian giữa hai nút (áp cho chuyển kho, chuyển tiền, thu hộ, trả hộ):

| Quan hệ hai nút | Hàng | Tiền | Đối tượng trên TK trung gian |
|---|---|---|---|
| Cùng shop, hai kho cùng loại | Không ghi | Không ghi (cùng quỹ) | — |
| Cùng shop, hai kho khác loại (156 ↔ 153) | Nợ TK kho nhận / Có TK kho xuất | — | — |
| Khác shop, **cùng MST** | 1579 hàng lưu chuyển | 11319 tiền đang chuyển | shop bên kia |
| **Khác MST** (Nghệ An ↔ Hà Tĩnh, tỉnh ↔ HO) | Bên gửi Nợ 13681 / bên nhận Có **33681** | Bên gửi Nợ 13681 / bên nhận Có **33681** | đơn vị (MST) bên kia |

Giá vốn tính chung theo chi nhánh vùng (đã có cờ `own_cost_center`) vẫn giữ được: phạm vi tính giá vốn và đơn vị hạch toán là hai thuộc tính khác nhau.

---

## 4. Bảng bút toán theo nghiệp vụ

Ký hiệu trạng thái ERP: **Khớp** — đã ghi đúng; **Lệch** — có ghi nhưng sai TK / sai phía; **Thiếu** — chưa ghi sổ.

### 4.1. Bán hàng và thu tiền

| Nghiệp vụ | Lý do cũ | Bút toán (nơi ghi) | Phần mềm cũ | ERP | Trạng thái |
|---|---|---|---|---|---|
| Bán lẻ tại shop | XBA | Shop: Nợ 1311 / Có 51111 (tiền hàng sau CK); Nợ 1311 / Có 33311; Nợ 6321 / Có 1561 | Có | Có (giá vốn ghi 0, cuối tháng ghi đè) | Khớp |
| Hàng KM, quà | XBA dòng 0đ | Shop: Nợ 64184 (CP KM) / Có 1561 | Theo GUID lý do | Theo cờ `isGift` | Khớp |
| Thu tiền mặt tại shop | TTBHK | Shop: Nợ 1111 / Có 1311 | Có | Có | Khớp |
| QR / POS về TK ngân hàng **của chi nhánh** | TTBHK | Shop: Nợ 112x CN (hoặc 11319 với POS VTB CN) / Có 1311 | Có | Có | Khớp |
| QR / POS về TK ngân hàng **của công ty** (thu hộ) | TTBHK | Shop: Nợ 13681 (đối tượng công ty) / Có 1311 · **Công ty: Nợ 112 công ty / Có 33681 (đối tượng shop / MST tỉnh)** | Phía công ty sinh qua phiếu báo có hàng loạt | Chỉ ghi phía shop | **Thiếu phía công ty** |
| Hàng bán trả lại | NTH1 | Shop: Nợ 52131 / Có 1311; Nợ 33311 / Có 1311; Nợ 1561 / Có 6321 | Có | Có | Khớp |
| Chi nhánh A thu hộ công nợ của B | TBNH | A: Nợ tiền / Có 33681 (B) · B: Nợ 13681 (A) / Có 1311 | Có | Có | Khớp |
| Bill Z | — | Chỉ sổ nội bộ, như XBA | Không sang sổ thuế | Đúng (tách dải số riêng) | Khớp |

### 4.2. Mua hàng

| Nghiệp vụ | Lý do cũ | Bút toán | Phần mềm cũ | ERP | Trạng thái |
|---|---|---|---|---|---|
| Mua có hoá đơn | NMH1 | Nơi nhập: Nợ 1561 / Có 3312; Nợ 1331 / Có 3312 | Có | Có | Khớp |
| Mua hoá đơn chưa về | NMH4 | Nợ 1561 / Có 13881 → khi có HĐ: Nợ 13881 / Có 3312 | Có | Qua trạng thái hoá đơn / mục đích | Khớp |
| Mua không hoá đơn | NMH9 | Nợ 1561 / Có 3312, không thuế vào; chỉ sổ nội bộ | Có | Có (luồng Z) | Khớp |
| Dòng mua vào chi phí | Lý do dòng (64284, 64185…) | Nợ TK chi phí của dòng / Có 3312 | Theo `LINETYPEID` | Mục đích dòng + TK chọn trên lưới | Khớp |
| Vật tư, CCDC, TS | NVT1 | Nợ 153 / 242 / 211 / Có 33111 | Có | Theo mục đích + phân hệ Tài sản | Khớp |
| Trả hàng NCC | XTR1 | Nợ 3312 / Có 1561; Nợ 3312 / Có 1331 | Có | Có | Khớp |
| Trả tiền NCC | CMH | Nợ 3312 / Có tiền | Có | Có | Khớp |
| A trả hộ NCC cho B | — | A: Nợ 13681 (B) / Có tiền · B: Nợ 3312 / Có 33681 (A) | Có | Có | Khớp |
| Mua tập trung tại HO, giao thẳng về shop | NMH1 | Phương án 1: HO Nợ 1561 (kho shop) / Có 3312 — đúng khi cùng MST. Phương án 2 (khác MST): HO nhập rồi bán / chuyển nội bộ theo 4.3 | Nhập tại kho công ty rồi chuyển | Ghi theo chi nhánh của phiếu nhập | **Cần chốt** với kế toán |

### 4.3. Hàng hoá nội bộ

| Nghiệp vụ | Lý do cũ | Bên gửi | Bên nhận | Phần mềm cũ | ERP | Trạng thái |
|---|---|---|---|---|---|---|
| Chuyển kho cùng shop, khác loại kho | XCKho / NCKho | Nợ TK kho nhận / Có TK kho xuất | — | Có | Có | Khớp |
| Chuyển kho khác shop, **cùng đơn vị hạch toán** | XCKho | Nợ 1579 (đối tượng bên nhận) / Có 1561 | Nợ 1561 / Có 1579 | Ghi khi phiếu duyệt | Bên gửi khi lập, bên nhận khi xác nhận | Khớp (ERP tách 2 bước tốt hơn) |
| Chuyển kho **khác MST** (không xuất HĐ) | XCKho | Nợ 13681 / Có 1561 | Nợ 1561 / Có **33681** | Bên nhận Có **13681** | Bên nhận Có **13681** | **Lệch** (cả hai) |
| Chuyển kho khác MST kèm **PXKKVCNB** | — | Như trên + PXKKVCNB lên sổ thuế bên gửi; bên nhận nhập theo PXKKVCNB | Có chức năng in VAT phiếu chuyển | Chưa sinh PXKKVCNB | **Thiếu** |
| **Bán nội bộ** cho chi nhánh khác MST (có HĐ) | XCN / MCN | Nợ 13681 / Có 51116; Nợ 13681 / Có 33311; Nợ 6326 / Có 1561 (giá vốn = giá bán) | Nợ 1561 / Có 33681; Nợ 1331 / Có 33681 | Hai phiếu riêng (bán + nhập) | Bên bán có; **MCN, NCN tắt ghi sổ** | **Thiếu bên mua** |
| Trả lại hàng nội bộ | XCN3 | Nợ 33681 / Có 1561… | ngược lại | Có | Tắt ghi sổ | **Thiếu** |
| Điều chuyển CCDC / TS giữa CN | XNB1 / NNB1, XNB3 / NNB3 | Nợ 13688 / Có 153, 242 | Nợ 153, 242 / Có 33688 | Có | Tắt ghi sổ | **Thiếu** |

Đây là phần nhận xét số 2, 3, 6, 7 của kế toán ("nhập kho mã chi nhánh phụ", "tự động hoá chuyển kho", "PXKKVCNB giữa hai hệ thống dữ liệu", "nghiệp vụ nội bộ").

### 4.4. Tiền nội bộ

| Nghiệp vụ | Bên chuyển | Bên nhận | Phần mềm cũ | ERP | Trạng thái |
|---|---|---|---|---|---|
| Nộp tiền quỹ shop vào NH, rút tiền (cùng shop) | Nợ 112 / Có 1111 | — | Có | Có | Khớp |
| Shop nộp tiền về chi nhánh / tỉnh **cùng MST** | Nợ 11319 (bên nhận) / Có 1111 | Nợ 1111 / 112 / Có 11319 (bên chuyển) | Bên chuyển ghi ngay, bên nhận sau xác nhận, chạy sau 20h | Bên chuyển ghi ngay, bên nhận khi `received` | Khớp |
| Tỉnh / CN nộp tiền về HO, HO cấp tiền xuống (**khác MST**) | Nợ 13681 (bên nhận) / Có tiền | Nợ tiền / Có **33681** (bên chuyển) | Bên nhận Có 13681 | Có 13681 / 33681 đúng | Khớp ERP, lệch cũ |
| Trả nợ nội bộ (thu tiền BH các CN khác) | Nợ 33681 / Có tiền | Nợ tiền / Có 13681 | Có | Có (theo TK đối ứng của lý do TBNH) | Khớp |
| Shop Nghệ An nộp tiền về TK chi nhánh đặt ở Hà Tĩnh (hai MST, cùng CN vùng) | phải là 13681 / 33681 | | Theo `SDTCID` | Ra **11319** vì cùng đơn vị hạch toán | **Lệch** — do mục 3 |

### 4.5. Kho khác và cuối kỳ

| Nghiệp vụ | Bút toán | ERP | Trạng thái |
|---|---|---|---|
| Huỷ hàng hỏng (XHH01) | Nợ 6328 / Có 1561 | Mục đích xuất | Khớp |
| Mất mát (XHH02) | Nợ 8115 / Có 1561 | Mục đích xuất | Khớp |
| Xuất dùng BP bán hàng / quản lý (XSD1/XSD2) | Nợ 64128 / 64232 / Có 1561 | Mục đích xuất | Khớp |
| Kiểm kê thừa / thiếu chưa xử lý | Nợ 1561 / Có 3381 · Nợ 1381 / Có 1561 | Có | Khớp |
| Giá vốn cuối tháng | Ghi đè số tiền dòng giá vốn đã có sẵn số 0; phạm vi tính theo chi nhánh vùng | Có | Khớp |
| Đối chiếu nội bộ cuối kỳ | Số dư 13681 (A, đối tượng B) = số dư 33681 (B, đối tượng A); hợp nhất loại trừ | Chưa có báo cáo | **Thiếu** |

---

## 5. Sổ nhật ký chung và sổ cái

| | Phần mềm cũ | ERP |
|---|---|---|
| Thân bút toán | `ACC_Ledger_<năm>` — một dòng / chứng từ | `ledger_entries` — một dòng / bút toán; một chứng từ nội bộ sinh **một bút toán cho mỗi chi nhánh** |
| Dòng | `ACC_LedgerDetail_<năm>` (99 triệu dòng năm 2026) | `ledger_lines`, mỗi cặp Nợ/Có một `pair_no` |
| Chi nhánh | `SRID` thân + `SRIDTo` dòng (chi nhánh đối ứng) | `branch_id` / `branch_uid` trên cả thân và dòng; chi nhánh đối ứng = **đối tượng** trên TK 136 / 336 / 1579 / 11319 |
| Đối tượng | `ObjectID` | `partner_id` / `partner_uid` (chi nhánh nội bộ có đối tượng riêng, ví dụ `NC600000` = công ty) |
| Phần bút toán | `RepType` 1 tiền hàng, 2 thuế, 3 giá vốn, 4 CK | `part` (goods, tax, cogs, payment…) |
| Khoản mục | `LineTypeID` = khoản mục của lý do | `dims`, `department_uid` (bộ phận) |
| Mặt hàng, kho | `ProductID`, `KHOID` | `product_sku`, `warehouse_uid` |
| Sửa chứng từ | Xoá bút toán cũ, định khoản lại mỗi đêm | Chỉ thêm: bút toán đảo + bút toán mới (`reverses_entry_id`) |
| Hai bộ sổ | Hai CSDL: nội bộ, thuế (thuế chỉ nhận chứng từ **có số hoá đơn**, số tiền theo hoá đơn) | Hai bản cài (sổ nội bộ, sổ thuế) |

Nhật ký chung = `ledger_entries` + `ledger_lines` sắp theo ngày; sổ cái một TK = lọc `ledger_lines.account_code`. Bảng cân đối phát sinh theo đơn vị = cộng dồn theo `branch_uid` trên cây; theo MST = cộng theo đơn vị hạch toán (sau khi sửa mục 3).

Số liệu sổ local hiện có (đơn vị `tgs`): 294 bút toán bán, 142 mua, 57 trả lại, 75 phiếu tiền, 22 điều chỉnh kho, 2 chuyển kho (giá trị 0), 0 chuyển tiền nội bộ. TK 136 / 336 / 11319 gần như không phát sinh → **chưa có dữ liệu luồng nội bộ để kiểm**.

---

## 6. Việc cần làm (theo thứ tự)

| # | Việc | Vì sao | Phạm vi |
|---|---|---|---|
| 1 | Đặt **đơn vị hạch toán theo MST**: mỗi nút tỉnh có MST phụ thuộc là một đơn vị; shop kế thừa; tách "phạm vi tính giá vốn" (giữ ở chi nhánh vùng) khỏi "đơn vị hạch toán" | Mọi luật nội bộ đang so `accounting_unit_id`; sửa đúng cấp là 136/336 tự ra giữa Nghệ An và Hà Tĩnh | Dữ liệu cơ cấu + `bizcity_cost_center_of` |
| 2 | Thêm khoá **phải trả nội bộ hàng** (33681); chuyển kho khác đơn vị: bên nhận Có 33681 | Hai phía đối xứng để đối chiếu, loại trừ | `scheme.ts`, `stock.rule.ts` |
| 3 | Bán nội bộ sinh **phiếu nhập bên mua** tự động (Nợ 1561, 1331 / Có 33681) từ cùng hoá đơn XCN; bật ghi sổ XCN3, XNB1/NNB1, XNB3/NNB3 | Bên mua đang trống | `sale.rule.ts` (phần tử thứ hai cho chi nhánh mua), lý do |
| 4 | QR / POS về TK công ty: sinh **bút toán phía công ty** Nợ 112 công ty / Có 33681 (đối tượng MST tỉnh) cùng lúc với phía shop | TK ngân hàng công ty và 33681 đang thiếu | `sale.rule.ts`, `cash.rule.ts` (khoản thu có đối tượng nhận hộ) |
| 5 | Chuyển kho khác MST sinh **PXKKVCNB** vào sổ hoá đơn bên gửi, bên nhận nhập theo số PXKKVCNB | Yêu cầu thuế, nhận xét số 3 | Phân hệ Kho + hoá đơn |
| 6 | Báo cáo **đối chiếu nội bộ**: ma trận đơn vị gửi × đơn vị nhận, số dư 13681 vs 33681, 1579 / 11319 đang treo theo tuổi | Kế toán cần thấy lệch trước khi khoá sổ | Báo cáo mới |
| 7 | Dọn cây: đưa HO (`HOTGS`) vào dưới Công ty, bỏ gốc "Công ty" trùng, khai MST ở nút tỉnh thay vì từng shop | Cây hiện có 2 gốc công ty, HO đứng ngoài | Dữ liệu DM16 |
| 8 | Nạp dữ liệu T9/2026 Nghệ An + Hà Tĩnh (đầu kỳ + phát sinh) và chạy lại bảng mục 4 trên dữ liệu thật | Kế toán sẽ kiểm bằng chính số của họ | Sau khi xong 1–6 |

Điểm cần kế toán xác nhận trước khi làm (đối chiếu, không phải bảng hỏi):

| Điểm | Đề xuất của nhóm |
|---|---|
| Đơn vị hạch toán = tỉnh có MST phụ thuộc | Đồng ý thì làm việc 1 |
| HO giao dịch với tỉnh dùng 13681 / 33681 (không dùng 1361 vốn kinh doanh) | Giữ như phần mềm cũ |
| Mua tập trung tại HO giao thẳng shop khác MST: HO bán nội bộ (XCN) hay chuyển kho kèm PXKKVCNB | Chuyển kho kèm PXKKVCNB theo giá vốn; XCN chỉ khi có hoá đơn bán thật |
| Bên nhận chuyển kho khác MST ghi Có 33681 (phần mềm cũ ghi 13681) | 33681 |
