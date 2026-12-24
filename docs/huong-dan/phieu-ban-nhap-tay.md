# Phiếu bán hàng, hàng bán trả lại nhập tay (BH10, BH11)
<!-- [2026-11-13 11:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-015: hướng dẫn phiếu bán / trả nhập tay vào sổ thật (đóng góp) -->

Dùng cho bán buôn, bán nợ, bán ngoài quầy — những phiếu kế toán tự lập. Bán lẻ tại quầy đi máy bán POS. Từ 13/11/2026 hai màn này **ghi phiếu thật vào sổ kế toán** (trước đây là dữ liệu thử ở trình duyệt).

## Lập phiếu bán

1. **Bán hàng → Phiếu bán hàng → Thêm.**
2. Chọn **Chi nhánh**, **Kho xuất hàng**, **Khách hàng**. Bán nợ (thu chưa đủ) bắt buộc chọn khách.
3. **Số phiếu** để trống: phần mềm cấp theo cửa hàng, dạng `BH2611000001` (BH + năm tháng + 6 số). Mỗi cửa hàng một dãy riêng. Gõ tay số đã có ở cùng cửa hàng → báo trùng.
4. Thêm dòng hàng: chọn mã, số lượng, đơn giá, chiết khấu. Tên, ĐVT, thuế lấy theo danh mục mặt hàng; tiền và thuế phần mềm tính lại khi Ghi.
5. Thu tiền: nhập theo hình thức (tiền mặt, chuyển khoản…); để trống = ghi công nợ.
6. Đã xuất hoá đơn ở phần mềm hoá đơn: ghi **Số hoá đơn**, **Ký hiệu** để phiếu lên bảng kê bán ra.
7. **Ghi** → phiếu nháp, sửa / xoá được.

## Kênh bán của phiếu (NT-BH-031)
<!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: kênh bán trên phiếu bán nhập tay (đóng góp) -->
- Phiếu mang **kênh bán** (vd *Livestream CT*) chọn từ danh mục [Kênh bán hàng](pos-kenh-ban.md) của module Máy bán POS: chỉ kênh đang dùng; kênh lạ / đã ngừng → báo lỗi `POS_SALE_SOURCE`. Phiếu đang mang một kênh đã ngừng vẫn sửa / duyệt được với kênh đó.
- Không chọn kênh = tính vào *Gần shop* khi lọc và báo cáo.
- Danh sách phiếu lọc theo kênh (tham số `saleChannel` = mã kênh). Phiếu đã duyệt cộng vào báo cáo **Bán hàng theo kênh**; phiếu trả tính vào kênh của phiếu bán gốc.
- Ô chọn kênh trên khung màn BH10 đang chờ sửa khung giao diện phiếu hàng; hiện kênh gửi qua API phiếu bán (`saleChannel`).
<!-- [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067: khuyến mại theo kênh trên phiếu bán (đóng góp) -->
- **Áp khuyến mại** tính theo kênh của phiếu (không chọn = *Gần shop*, offline): chương trình *Chỉ online* chỉ áp khi phiếu chọn kênh online (vd Zalo). Đổi kênh sau khi áp → màn nhắc áp lại.
- Ghi / Duyệt: phiếu mang khuyến mại theo kênh mà kênh của phiếu không khớp → báo lỗi kiểm dữ liệu ở ô Kênh bán (`field: saleChannel`), không ghi; đổi kênh hoặc áp khuyến mại lại.

## Loại bán: Bán lẻ / Bán buôn (NT-BH-079)
<!-- [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079: ô Loại bán trên phiếu bán (đóng góp) -->
- Ô **Loại bán** cạnh ô Kênh bán: *Bán lẻ* (mặc định) / *Bán buôn*. Chọn *Bán buôn* cần quyền **Lập phiếu bán buôn** (`phieu-ban:wholesale`); không có quyền thì ô khoá, gửi API Bán buôn bị từ chối (403).
- Nút **Áp khuyến mại** gửi loại đơn theo Loại bán (*bán lẻ* / *bán sỉ*): chương trình BH18 tick "chỉ bán sỉ" chỉ áp cho phiếu Bán buôn. Đổi Loại bán sau khi áp → nhắc áp lại.
- Ghi / Duyệt: phiếu mang dòng khuyến mại của chương trình có điều kiện Loại đơn không khớp → báo ở ô Loại bán (`field: saleType`), không ghi.
- Duyệt phiếu Bán buôn: chứng từ ghi sổ mang **Lý do xuất bán buôn** khai ở BH20 › Cài đặt (trống = lý do mặc định). Danh sách có cột **Loại bán**; API lọc `saleType=wholesale`.

## Khuyến mại trên phiếu bán
<!-- [2026-11-14 11:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-015 §5 dòng 4: khuyến mại trên phiếu bán nhập tay (đóng góp) -->

1. Nhập xong dòng hàng → khối **Khuyến mại** → **Áp khuyến mại** (có mã giảm giá thì gõ vào ô bên cạnh trước).
2. Phần mềm tính **như máy bán**: mọi chương trình bán (BH12) và khuyến mại (BH18) đang chạy ở cửa hàng tại ngày phiếu. Dòng được giảm điền chiết khấu và ghi *KM <mã>*; quà thêm dòng 0đ.
3. Bảng kết quả: bỏ chọn một chương trình → bỏ phần giảm / quà của chương trình đó. Dòng *Không áp* cho biết lý do (ngoài cửa hàng, chưa đủ số lượng, thiếu mã giảm giá…).
4. Sửa dòng hàng, cửa hàng hoặc ngày sau khi áp → màn nhắc **Áp khuyến mại lại**. **Bỏ khuyến mại** xoá hết phần đã áp.
- Tiền giảm Core tính **gồm thuế**; phiếu ghi chiết khấu **trước thuế** = tiền giảm ÷ (1 + thuế suất), làm tròn đồng — tổng phiếu có thể lệch vài đồng so với máy bán.
- Chiết khấu của dòng mang chương trình không sửa tay được; muốn giảm thêm thì lập dòng riêng hoặc bỏ chương trình.
- Phiếu có quà / giảm theo chương trình có hạn mức (BH12): hạn mức cửa hàng tự trừ khi phiếu vào sổ.
- Cửa hàng đã chọn **kho quà** (loại KKM) ở *Cài đặt bán hàng (BH17)*: dòng quà tự vào kho quà, dòng bán theo kho xuất của phiếu — quà cùng mã hàng bán vẫn tách tồn hai kho. Bật *Chặn bán quá tồn* thì quà kiểm tồn kho quà, hàng bán kiểm tồn kho xuất, không cộng chung. Kho quà khai sai (không phải KKM, khác cửa hàng, ngừng dùng) → báo khi lưu / duyệt. <!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-028 (đóng góp) -->

## Duyệt, lập điều chỉnh, huỷ

- **Duyệt**: phiếu vào sổ — ghi ngay, hoặc chờ kế toán duyệt ở Trạm chứng từ ACC14 theo *Cài đặt bán hàng (BH17)*. Phiếu đã duyệt không sửa, không xoá.
- Phiếu đã ghi sổ — chỉ xem; sửa bằng **Lập điều chỉnh**, huỷ bằng **Huỷ** (phần mềm đảo bút toán, ghi số âm). Phiếu bán đã có phiếu trả đã duyệt thì phải huỷ phiếu trả trước.

## Hàng bán trả lại

- Ghi **Phiếu gốc** là số phiếu bán nhập tay (cùng cửa hàng): phiếu trả nối phiếu gốc, phần mềm không cho trả quá số đã bán (đã trừ các lần trả trước).
- Hàng trả từ đơn máy bán POS: trả ở máy bán (BH14), không lập ở đây.

## Lưu ý

- Bán vượt tồn **không bị chặn** (như máy bán); giá vốn tính cuối tháng.
- Tồn kho lấy theo sổ kế toán. Cửa hàng chưa chuyển kho sang phần mềm kế toán thì số tồn có thể khác tồn thực tế.
- Phiếu thử lập trên máy trước đây (dữ liệu giả) không chuyển sang sổ: màn báo một lần, bấm *Đã hiểu* để ẩn.
- Đơn giá điền theo bảng giá của cửa hàng; bán vượt tồn sổ hiện "tồn sổ còn X".
- Phiếu sinh từ **chuyến giao** của Đơn đặt hàng (NT-BH-032, ghi "Giao theo đơn đặt hàng DH… — chuyến N"): xuất từ kho KHG, có dòng **phí ship** (mã dịch vụ khai ở BH17) và dòng thanh toán **"COD — hãng"** (phải thu hãng). Không đổi số lượng hàng được; khách không nhận thì xoá phiếu nháp rồi bấm *Hoàn* ở chuyến giao. Dòng phí ship không kiểm tồn khi bật chặn bán quá tồn. <!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-032 (đóng góp) -->
- Chưa có: phát hành hoá đơn điện tử từ phiếu — làm ở đợt sau.

## Phiếu trả BH11 và lượt khuyến mại có hạn mức (NT-BH-030)
<!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-030 Q4: BH11 trả cả phiếu bán gốc thì trả lượt khuyến mại (đóng góp) -->
Phiếu trả hàng BH11 nối phiếu bán gốc (ô *Số phiếu bán gốc*) mà **trả hết hàng bán** của phiếu gốc (cộng cả các phiếu trả đã duyệt trước, không kể dòng quà) thì khi duyệt, lượt khuyến mại có hạn mức theo cửa hàng mà phiếu gốc đã dùng được **trả lại** — như máy bán trả cả đơn. Trả một phần thì không trả lượt. Bỏ duyệt phiếu trả đó thì lượt tính lại cho phiếu gốc. Xem lượt ở *Chương trình khuyến mại* (BH18) → *Báo cáo khuyến mại*: đơn đã trả lượt ghi lý do `return`.

## Cột Xuất VAT — dòng không hoá đơn (từ 15/12/2026, phiếu NT-BH-124)
<!-- [2026-12-12 Nguyễn Văn Thủy] TACHZ (đóng góp) -->
<!-- [2026-12-15 01:14 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: cột Z thành cột Xuất VAT (đóng góp) -->
- Mỗi dòng có ô **Xuất VAT**, mặc định **có tích**: mặt hàng có hoá đơn, kê khai thuế GTGT đầu ra.
- **Bỏ tích** = dòng **không hoá đơn**, không lên bảng kê thuế GTGT đầu ra. Doanh thu, giá vốn, tồn kho vẫn ghi như dòng thường.
- Mặc định của dòng mới: dòng áp chương trình khuyến mại (BH18) theo ô Xuất VAT của chương trình; không có chương trình thì theo ô **Khai thuế** của mặt hàng (bỏ tích Khai thuế → dòng mặc định bỏ tích). Sửa chương trình sau đó không đổi phiếu đã lưu.
- Đổi ô (bỏ tích hoặc tích lại) cần quyền **Bỏ tích Xuất VAT** (gán theo vai trò ở Phân quyền HT12, dùng chung Mua và Bán). Không có quyền: ô giữ nguyên, báo *"Bạn không có quyền thay đổi Xuất VAT. Vui lòng liên hệ quản trị hệ thống."*
- Bấm **Ghi**: phần mềm hỏi *Tách hàng không xuất VAT (phiếu số + Z)?* → dòng bỏ tích sang phiếu mới số = số phiếu + **Z**, cùng khách, cùng ngày, không hoá đơn. Hoá đơn của phiếu chính chỉ còn dòng có Xuất VAT. Tiền khách trả giữ ở phiếu chính đủ tổng, phần dư sang phiếu Z.
- Bấm **Duyệt** khi còn dòng bỏ tích: hỏi tách rồi duyệt cả hai. Chưa tách thì không duyệt được.
- Mọi dòng bỏ tích: không nhập được số hoá đơn — báo *"Đơn hàng không có mặt hàng cần xuất hóa đơn."*
- Phiếu đã xuất hoá đơn (có số hoá đơn và đã duyệt, kể cả bỏ duyệt mà còn số hoá đơn): ô Xuất VAT khoá — báo *"Không thể thay đổi Xuất VAT do chứng từ đã xuất hóa đơn/kê khai thuế."* Kỳ đã lưu tờ khai GTGT chưa xét (đợt sau).
- Dưới ô SL: dòng bỏ tích so **tồn không hoá đơn**, dòng có tích so **tồn có hoá đơn** (tra ở KHO11).
- Cài đặt BH17 *Bill Z nhận* chỉ còn áp cho quà Z ở máy bán; phiếu bán BH10 tách cả dòng có tiền.
