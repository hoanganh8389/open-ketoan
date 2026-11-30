# Cài đặt bán hàng (BH17)
<!-- [2026-11-12 11:10 PM Võ Hoàng] POS-ADMIN — hướng dẫn màn BH17 (đóng góp) -->
<!-- [2026-11-13 10:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-014: BH17 gom 4 khối cài đặt bán hàng (đóng góp) -->

Một chỗ cho mọi cài đặt bán lẻ. Mở: **Bán hàng → Cài đặt → Cài đặt bán hàng**. Sửa được khi có quyền ghi cấu hình (kế toán trưởng / quản trị); người khác chỉ xem.

## ① Máy bán tại quầy

| Ô | Ý nghĩa |
|---|---|
| Hạn trả hàng không cần duyệt | Số ngày (0–60) tính từ ngày bán, áp cho cả công ty. Mặc định 3. Quá hạn thì máy bán **gửi yêu cầu trả quá hạn**, người có quyền *Duyệt trả quá hạn* (mặc định kế toán trưởng, chủ đơn vị) duyệt / từ chối ở BH14 thẻ *Yêu cầu trả quá hạn* (NT-BH-030) |
| Hạn trả riêng của cửa hàng <!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-030 Q3 (đóng góp) --> | Bảng từng cửa hàng: gõ số ngày riêng (0–60), để trống = theo hạn công ty (khoá `bizcity.pos.return_days_by_shop`, dạng `CN02=7`). Hạn tính theo **cửa hàng nhận trả** — khách mua ở CN01 mang trả ở CN02 thì lấy hạn của CN02 |
| Cho trả / đổi hàng khác shop (cùng MST) <!-- [2026-11-29 03:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-070 (đóng góp) --> | **Bật** (mặc định): khách mua ở shop này mang ra shop khác **cùng MST chi nhánh** trả / đổi được; phiếu trả, hàng nhập kho, tiền chi két và giảm doanh thu ghi ở shop nhận. **Tắt**: không shop nào nhận — máy bán báo *"Đơn mua ở CN01 — cửa hàng này không nhận trả / đổi hàng của cửa hàng khác, mời khách ra CN01"* và khoá nút Hoàn / Đổi. Một công tắc cho cả **trả** và **đổi** hàng. Khác MST luôn chặn. Khách vẫn muốn trả / đổi ở shop bị chặn: thu ngân bấm **Gửi yêu cầu trả / đổi khác shop**, kế toán trưởng duyệt ở BH14 thẻ *Yêu cầu cần duyệt* → shop đó trả / đổi được đúng đơn đó, một lần (khoá `bizcity.pos.return_cross_shop`) <!-- [2026-11-29 05:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-070 H2 (đóng góp) --> |
| Shop không nhận trả / đổi hàng của shop khác | Bảng từng cửa hàng: đánh dấu cửa hàng **không nhận** (ví dụ shop nhỏ ít tiền két) — khi công tắc trên Bật, các cửa hàng khác vẫn nhận. Đơn bán ở chính cửa hàng đó vẫn trả bình thường. Công tắc Tắt thì cả bảng hiện *Không nhận* (khoá `bizcity.pos.return_cross_shop_off_shops`) |
| Bắt buộc mở ca trước khi bán | Chưa bật: máy bán vẫn nhận đơn khi chưa mở ca |
| Ca bán | Một ca chung cho cả chi nhánh (đợt này chỉ áp dụng cách này) |
| Ngưỡng chênh lệch két | Sổ ca bán tô đỏ ca có chênh lệch từ ngưỡng này; 0 = mọi chênh lệch |
| Kho nhận hàng khách trả bị lỗi / hết hạn | Kho loại KTL của từng cửa hàng (NT-BH-024) |
| Kho quà (hàng khuyến mại cùng mã hàng bán) <!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-028 (đóng góp) --> | Chọn kho loại **KKM** "Kho hàng khuyến mại" của từng cửa hàng (khoá `bizcity.pos.gift_warehouses`, dạng `CN01=KHO01-KM`). Dòng quà của máy bán và phiếu bán BH10 trừ tồn ở kho này, hàng bán trừ kho bán; tồn hai kho không cộng chung — hết quà ở kho KM thì máy bán báo *Hết quà* (không tặng), kho bán hết thì không bán được dù kho KM còn. Chưa chọn: quà trừ kho bán như cũ. Thuế, bill Z, giá vốn không đổi (vẫn theo mã). Chưa có kho KKM: khai ở Danh mục kho (DM18), loại *Kho hàng khuyến mại* |

**Số bill máy bán không cần cài đặt** <!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-027 (18/11 anh chốt): bỏ mục "Số bill theo dạng shop" (đóng góp) -->: mọi cửa hàng mặc định dùng dạng shop — phiếu bán `{mã shop}BT{5 số}`, phiếu hoàn `{mã shop}.B{5 số}`, bill Z = mã bill + `Z`. Số bắt đầu do POS website tự báo số cuối của shop khi mở máy bán (shop mới: bán từ `10000`, hoàn từ `00001`); phần mềm chỉ nâng số lên, không bao giờ cho số chạy lùi. Cửa hàng có mã chi nhánh không dựng được mã 12 ký tự (vd `CN-NA` — có ký tự không phải chữ / số hoặc dài hơn 5 ký tự) giữ `HD` / `TH` + năm tháng như cũ.

## ② Ghi sổ chứng từ bán

Phiếu bán hàng và phiếu trả hàng: **Ghi ngay** (lên sổ khi máy bán gửi — bán lẻ mặc định, như POS cũ) hoặc **Chờ duyệt** (nằm ở Trạm chứng từ ACC14 chờ kế toán duyệt). Đổi ở đây không làm đổi chế độ của loại chứng từ khác.

## ③ Chênh lệch két khi chốt ca

- **Lập phiếu kế toán khi chốt ca lệch két** (mặc định bật): ca có tiền thiếu / thừa thì phần mềm lập một phiếu kế toán, đối tượng là chi nhánh.
<!-- [2026-11-25 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-042: tài khoản chênh lệch két khai ở Quy tắc hạch toán, BH17 chỉ xem (đóng góp) -->
- Hai dòng **Thiếu tiền** (lý do `POS-THIEU-KET`, gợi ý Nợ 1381 / Có 1111) và **Thừa tiền** (`POS-THUA-KET`, gợi ý Nợ 1111 / Có 3381) **chỉ để xem**: hiện cặp Nợ / Có đang lưu trên lý do và *Đã khai* hoặc *Chưa khai tài khoản*.
- Đổi tài khoản: bấm **Khai ở Quy tắc hạch toán** → màn ACC41 mở thẳng nghiệp vụ *Chênh lệch két máy bán* → **Đổi** (cần quyền ghi cấu hình). Chỉ chọn tài khoản chi tiết: thiếu Nợ 138 / 334 / 632 / 811 – Có 111; thừa Nợ 111 – Có 338 / 711. Đổi chỉ áp cho phiếu lập sau.
- Chưa khai tài khoản lúc chốt ca: ca vẫn chốt, biên bản ghi "chưa lập" — khai ở ACC41 rồi bấm **Lập lại phiếu** ở Sổ ca bán.
- Phiếu lập xong ghi sổ ngay hay chờ duyệt theo chế độ của loại "phiếu kế toán" (dùng chung cho mọi phiếu kế toán phân hệ lập, vd kiểm kê kho) — đổi ở ACC14.
- Tắt: chỉ lưu biên bản ca, kế toán xử lý tay.

## ④ Tài khoản hạch toán bán hàng

Danh sách loại chứng từ nhóm *Bán hàng* của Tài khoản ngầm định (ACC41) với TK Nợ / TK Có đang dùng. Chỉ xem; bấm **Sửa ở ACC41** để đổi.

## ⑤ Giao hàng đơn đặt hàng
<!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-032: khối cài đặt giao hàng (đóng góp) -->

Cho chuyến giao của Đơn đặt hàng (BH20, [hướng dẫn](don-dat-hang.md)) — khoá của module phiếu bán, ghi bằng nút **Ghi cài đặt giao hàng** của khối:

- **Kho hàng đang giao (KHG)** của từng cửa hàng: kho loại KHG "Kho hàng gửi bán". Chuyến *Đang giao* chuyển hàng KCB → KHG (chưa doanh thu), *Đã giao* bán từ KHG, *Hoàn* chuyển KHG → KCB. Chưa có kho KHG: khai ở Danh mục kho (DM18) và tick KHG vào nghiệp vụ "Xuất bán" của Loại kho. Chưa chọn thì không lập chuyến giao được.
- **Mã dịch vụ phí ship thu khách**: mặt hàng (dịch vụ) thành dòng phí ship trên phiếu bán của chuyến. Chưa khai mà chuyến có phí ship thì không ghi *Đã giao* được.
  <!-- [2026-11-30 09:58 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: mã phí ship dùng chung cho đơn giao máy bán, N ngày cảnh báo treo (đóng góp) -->
  Cùng mã này cho **đơn giao của máy bán** (NT-BH-073): dòng phí ship lấy giá theo phí thu ngân nhập (không theo bảng giá). Nút Ghi lưu cùng lúc khoá của đơn đặt hàng và khoá của máy bán (`bizcity.pos.delivery_fee_sku`); hai khoá khác nhau thì khối hiện nhắc. Mặt hàng dịch vụ này phải **khai ĐVT** (vd *Lần*) ở danh mục mặt hàng (mã chưa có ĐVT thì khối hiện **cảnh báo đỏ** ngay dưới ô mã, vẫn cho ghi): chưa có ĐVT thì mã không về danh mục website, bản sao đơn giao ở website báo mã lạ (máy bán chờ "Đơn đang được đồng bộ sang website…") cho tới khi khai.
- **Cảnh báo đơn giao máy bán treo quá (ngày)**: 1–60, mặc định 5 (khoá `bizcity.pos.delivery_stale_days`). Đơn giao còn Chờ lấy hàng / Đang giao quá số ngày này: BH13 hiện ô cảnh báo + lọc *Treo*, màn Đơn giao trên máy bán tô đỏ số ngày.
- **Hình thức thanh toán "COD — hãng"**: mỗi hãng (mã hãng như trên đơn, tự giao = `SELF`) một hình thức thanh toán — khai trước ở danh mục hình thức thanh toán với tài khoản phải thu hãng và đối tượng là hãng. Tiền COD của chuyến thành dòng thanh toán theo hình thức này (phải thu hãng); hãng chuyển tiền thì đối trừ như công nợ thường.

Bấm **Ghi**: giá trị mới có hiệu lực từ hôm nay; lịch sử ai đổi, lúc nào lưu ở *Thiết lập → Cấu hình hệ thống*. **Bỏ sửa** để trả lại giá trị đang áp.
