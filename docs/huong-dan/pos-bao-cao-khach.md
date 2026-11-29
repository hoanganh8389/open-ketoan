# Báo cáo khách hàng
<!-- [2026-11-19 Võ Hoàng] NGHIEM-THU — NT-BH-034: hướng dẫn màn Báo cáo khách hàng (đóng góp) -->

Mỗi **khách × kỳ × cửa hàng**: số đơn, tiền hàng, giảm giá, thực trả, trả hàng, voucher đã dùng, điểm tích / đổi, quà đã nhận (số lượng, giá trị theo giá bán), cửa hàng đã mua. Bấm một khách để xem **từng lần mua**. Gồm **đơn máy bán** và **phiếu bán BH10** đã duyệt. Báo cáo nội bộ, không lên sổ. Phiếu NT-BH-034 §2 B (ERP Report e, Report g).

## Mở màn
Menu **Bán lẻ máy POS** → **Báo cáo khách hàng** (`/app/pos/bao-cao-khach`, mã BH23). Quyền xem `pos:report` (mặc định: chủ đơn vị, kế toán trưởng, kế toán, người xem). Không có quyền → máy chủ trả 403.

Người được gán vai trò theo **chi nhánh** chỉ thấy số của chi nhánh trong phạm vi của mình (chọn chi nhánh ngoài phạm vi thì bỏ qua).

## Bảng tham số
| Ô | Ý nghĩa |
|---|---|
| Kỳ | Từ ngày – đến ngày (ngày bán của đơn, ngày phiếu BH10; trả hàng theo ngày trả) |
| Chi nhánh | Chọn nhiều cửa hàng; trống = mọi cửa hàng (trong phạm vi) |
| Kênh | Mã kênh bán, cách nhau dấu phẩy (vd `ZALO,GAN_SHOP`); trống = mọi kênh. Trả hàng theo kênh của đơn gốc |
| Kỳ (gộp) | **Cả khoảng ngày** (một dòng mỗi khách × cửa hàng) hoặc **Theo tháng** |

## Cột
| Cột | Cách tính |
|---|---|
| Số đơn | Đơn máy bán hoàn tất + phiếu bán BH10 đã duyệt |
| Tiền hàng | Đơn giá × số lượng của dòng hàng, gồm thuế (không gồm quà) |
| Giảm giá | Tiền hàng − thành tiền dòng hàng: khuyến mại, voucher TGS, giảm khác |
| Thực trả | Tiền khách phải trả (gồm thuế). Voucher hãng là hình thức thanh toán — không giảm thực trả |
| Trả hàng | Tiền trả lại khách (phiếu trả máy bán, phiếu trả BH11 đã duyệt) theo ngày trả |
| Thực thu | Thực trả − Trả hàng |
| Voucher (mã), Tiền voucher | Mã voucher đã dùng và tiền thực trừ — theo module **Voucher** |
| Điểm tích, Điểm đổi | Theo sổ điểm module **Điểm thành viên** (đơn máy bán) |
| Quà (SL), Giá trị quà | Dòng quà / dòng 0đ; giá trị = giá bán hiện hành của cửa hàng × số lượng (Report g). Giá vốn quà xem ở báo cáo kho |
| Cửa hàng đã mua | Mọi cửa hàng khách đã mua trong kỳ |

Khách không chọn (khách lẻ) gộp một dòng **Khách lẻ** mỗi cửa hàng.

## Từng lần mua
Bấm một dòng: bảng dưới liệt kê từng đơn / phiếu của khách trong kỳ — ngày, số đơn, nguồn (Máy bán / Phiếu BH10), mặt hàng, ĐVT, số lượng, đơn giá, giảm, thành tiền, khuyến mại, quà, voucher, điểm. Lần trả hàng hiện một dòng âm kèm số đơn gốc.

## Xuất Excel
Nút xuất trên mỗi bảng (bảng khách và bảng từng lần mua).

## Khi thiếu số
- Module **Phiếu bán nhập tay** chưa bật hoặc người xem thiếu quyền `phieu-ban:read` → chỉ có đơn máy bán; màn ghi rõ dưới bảng.
- Module **Voucher** / **Điểm thành viên** chưa đọc được → voucher, điểm lấy theo bản chụp đơn lúc bán; màn ghi rõ.

## API
- `GET /api/v1/m/pos/reports/customers?from&to&branchCodes&channels&groupBy` (`pos.report.customers`)
- `GET /api/v1/m/pos/reports/customer-detail?customer&from&to&branchCodes&channels` (`pos.report.customer-detail`; `customer` trống = khách lẻ)
- Số liệu module khác qua action đọc: `phieu-ban.customer.docs`, `voucher.usage.list`, `loyalty.order.points`.

<!-- [2026-11-30 12:12 AM Võ Hoàng] NGHIEM-THU — NT-BH-071: hướng dẫn phần báo cáo khách tổng hợp, thẻ Khách × mặt hàng, lọc nhóm / loại khách (đóng góp) -->
## Bổ sung NT-BH-071 — báo cáo khách tổng hợp

### Thẻ "Theo khách" — cột mới
| Cột | Cách tính |
|---|---|
| Thành viên / Vãng lai | Thành viên = đơn có chọn khách; Vãng lai = không chọn khách (dòng **Khách lẻ**) |
| Nhóm khách | Nhóm đối tượng (DM08) trên hồ sơ khách; trống = chưa phân nhóm |
| Cá nhân / DN | Ô Loại khách của hồ sơ; ô trống thì có mã số thuế = Doanh nghiệp (cột ẩn sẵn, bật ở nút chọn cột) |
| Hạng (cuối kỳ), Số dư điểm cuối kỳ | Theo sổ điểm tới hết ngày cuối kỳ (mọi cửa hàng); hạng theo tổng điểm đã tích, bảng hạng của chính sách tích điểm mới nhất |
| Mới / Cũ | **Mới** = lần mua đầu tiên của khách **trên toàn hệ thống** (mọi cửa hàng, kênh, đơn máy bán + phiếu BH10) rơi vào kỳ của dòng |
| Mua lần đầu, Mua gần nhất, Số ngày chưa mua | Toàn hệ thống; số ngày tính tới cuối kỳ (kỳ chưa hết: tới hôm nay); cam > 30 ngày, đỏ > 90 ngày |
| Đơn trung bình | Thực trả ÷ số đơn |
| Quà KM / Quà đổi điểm / Hàng 0đ khác (SL, giá bán) | Quà KM = dòng quà có chương trình khuyến mại; Quà đổi điểm = quà khách lấy bằng điểm; Hàng 0đ khác = dòng 0đ không chương trình (bill Z, hàng nội bộ). Cột tổng "Quà (SL)", "Giá trị quà" ẩn sẵn |
| Voucher được phát / đã dùng / còn hạn / hết hạn chưa dùng | Mã của khách (theo mã khách hoặc SĐT) ở module Voucher và voucher đổi điểm: phát trong kỳ; đã dùng ở các lần mua của dòng; chưa dùng còn hạn tới cuối kỳ; hạn rơi vào kỳ mà chưa dùng. Mã giảm % lấy trần giảm làm mệnh giá |
| Cửa hàng đã mua, Mua nhiều nhất ở, Kênh mua nhiều nhất | Tên (mã) cửa hàng; cửa hàng / kênh nhiều đơn nhất trong kỳ (bằng nhau thì thực trả lớn hơn) |

Cột mức khách (mới / cũ, lần đầu, gần nhất, điểm, hạng, voucher phát / còn / hết) không cộng ở dòng tổng — một khách có thể nhiều dòng khi tách theo cửa hàng. Chọn **Cửa hàng trên dòng = Gộp mọi cửa hàng** để có một dòng mỗi khách.

Giá vốn quà theo khách: màn **BH25 Quyết toán quà** (BH23 chỉ có giá trị theo giá bán).

### Thẻ "Khách × mặt hàng"
Mỗi dòng = khách × mặt hàng × ĐVT trong kỳ: SL, tiền hàng, giảm, thành tiền, **đơn giá bình quân** (thành tiền ÷ SL), **thấp nhất / cao nhất** (thành tiền từng dòng ÷ SL dòng), **số lần mua**, mua gần nhất, cửa hàng. Chỉ dòng hàng có tiền (quà xem ở thẻ Theo khách), chưa trừ hàng trả. Lọc thêm **Mã hàng**, **Nhóm hàng**, **Tìm hàng**. Kỳ tối đa **92 ngày**. Xuất Excel để làm danh sách gọi chăm sóc.

### Lọc nhóm / loại khách (cả hai thẻ, và BH22 Bán hàng theo kênh)
| Ô | Ý nghĩa |
|---|---|
| Nhóm khách | Mã nhóm DM08, cách nhau dấu phẩy; `-` = khách chưa phân nhóm |
| Thành viên / Vãng lai | Có / không chọn khách trên đơn |
| Cá nhân / Doanh nghiệp | Như cột Cá nhân / DN |
| Khách mới / cũ | Như cột Mới / Cũ |
| Hạng lúc mua | Tên hạng; đơn máy bán theo hạng ghi trên đơn, phiếu BH10 (và đơn không ghi hạng) theo hạng hiện tại. Lọc cắt **từng lần mua**: "Vàng" chỉ cộng các đơn lúc khách là Vàng |
| Tìm khách | Tên / SĐT / mã |
| Số ngày chưa mua ≥ | (thẻ Theo khách) khách lâu chưa quay lại |
| Còn voucher hết hạn trong (ngày) | (thẻ Theo khách) khách đang giữ voucher còn hạn mà hết hạn trong N ngày tới |

Báo cáo khách chỉ có ở open-ketoan; máy bán giữ Danh sách khách và Tra cứu lịch sử từng khách.

### API thêm
- `GET /api/v1/m/pos/reports/customers` thêm tham số `byBranch=0`, `groups`, `member`, `ctype`, `newOld`, `tiers`, `q`, `minDaysSince`, `voucherExpiringDays`
- `GET /api/v1/m/pos/reports/customer-items?from&to&branchCodes&channels&skus&itemGroups&itemQ&(lọc khách)` (`pos.report.customer-items`)
- `GET /api/v1/m/pos/reports/channels` nhận cùng các tham số lọc khách
- Action đọc của module khác: `voucher.customer.codes`, `loyalty.customer.summary`, `phieu-ban.customer.first-last`
