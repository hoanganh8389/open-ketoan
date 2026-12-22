# Đơn đặt hàng (BH20)
<!-- [2026-11-17 Võ Hoàng] NGHIEM-THU — NT-BH-023: hướng dẫn màn Đơn đặt hàng (đóng góp) -->
<!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-032: thông tin giao, chuyến giao qua kho KHG, phí ship, COD, copy đơn (đóng góp) -->
<!-- [2026-11-25 Võ Hoàng] NGHIEM-THU — NT-BH-041: Lập chuyển kho + Giữ lại hàng khi kho bán thiếu (đóng góp) -->

Lập đơn đặt hàng / báo giá cho khách buôn, khách nợ, đơn livestream; giữ hàng cho đơn; giao nhiều lần, mỗi lần sinh một **phiếu bán nháp (BH10)** để kế toán duyệt. Đơn đặt hàng **không** ghi doanh thu — doanh thu, giá vốn ghi khi duyệt phiếu bán. Phiếu nghiệm thu: [NT-BH-023](../nghiem-thu/ban-hang/NT-BH-023-don-dat-hang.md), giao hàng + copy đơn: [NT-BH-032](../nghiem-thu/ban-hang/NT-BH-032-giao-hang-copy-don.md).

## Mở màn
Menu trái → **Phần riêng** → **Phiếu bán nhập tay** → **Đơn đặt hàng**. Xem cần quyền `phieu-ban:read`; lập / sửa / gửi / giao cần `phieu-ban:write` (kế toán, kế toán trưởng, chủ đơn vị); **duyệt / từ chối** đơn chờ duyệt cần `phieu-ban:order-approve` (mặc định kế toán trưởng, chủ đơn vị). Lập chuyến giao cần `phieu-ban:delivery-create`, cập nhật trạng thái chuyến (Đi giao / Đã giao / Hoàn) cần `phieu-ban:delivery-update` (mặc định kế toán, kế toán trưởng, chủ đơn vị; người không có quyền bị chặn 403).

## Trạng thái đơn

| Trạng thái | Ý nghĩa | Làm được |
|---|---|---|
| Nháp | Báo giá: có **hạn hiệu lực**, in được (**In báo giá**). Chưa giữ hàng | Sửa, Gửi, Huỷ |
| Chờ duyệt | Gửi mà khách vượt hạn mức nợ hoặc có nợ quá hạn — lý do hiện ở đầu đơn | Duyệt, Từ chối (về Nháp), Huỷ; sửa thì đơn về Nháp, gửi lại |
| Đã gửi | Đang giữ hàng ở kho KCB, giao dần | Lập chuyến giao, Giao tại quầy, sửa số lượng (chuyển bù hàng giữ), Đóng đơn, Huỷ (khi chưa giao gì); còn chuyến Chờ lấy / Đang giao thì không đóng / huỷ được |
| Đã đóng | Giao đủ, hoặc bấm Đóng đơn (phần chưa giao trả về kho bán) | Chỉ xem |
| Đã huỷ | Huỷ khi chưa giao gì | Chỉ xem |

## Lập đơn
1. Bấm **+ Lập đơn**. Chọn **cửa hàng**; **kho bán** để trống = kho mặc định của cửa hàng.
2. **Ngày đơn**, **Hiệu lực đến** (báo giá có hạn — quá hạn thì không gửi được, sửa ngày hiệu lực để gia hạn).
3. Khách: **mã khách** (khách có hạn mức nợ), hoặc tên + số điện thoại người đặt (đơn livestream). Đơn chưa có mã khách thì phải chọn khách trước khi giao.
4. Dòng hàng: mã, số lượng; **đơn giá** để trống = giá bán của cửa hàng; chiết khấu, quà như phiếu bán. Bấm **Ghi** — máy chủ tính lại tiền, thuế.
5. **Thông tin giao** (tuỳ chọn): người nhận, SĐT, địa chỉ giao, **phí ship thu khách**, **hãng vận chuyển** (`SELF` = tự giao, hoặc mã hãng: GHN, GHTK…), mã vận đơn, **tiền COD**. Hiện trên đơn và trên phiếu **In báo giá**. Phí ship và COD là mặc định của chuyến giao đầu tiên.

### Kênh bán (từ 29/11/2026, phiếu NT-BH-067)
<!-- [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067: ô Kênh bán của đơn đặt hàng (đóng góp) -->
- Ô **Kênh bán** chọn từ danh mục [Kênh bán hàng](pos-kenh-ban.md); trống = *Gần shop* (offline).
- Khi Ghi, máy chủ tính khuyến mại theo kênh của đơn: chương trình *Chỉ online* chỉ áp cho đơn kênh online (vd Zalo, Livestream). Copy đơn giữ kênh của đơn gốc.
- Giao hàng (tại quầy / chuyến giao) → phiếu bán nháp mang kênh của đơn; duyệt phiếu kiểm lại kênh với khuyến mại trên phiếu.

### Loại bán: Bán lẻ / Bán buôn (từ 02/12/2026, phiếu NT-BH-079)
<!-- [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079: ô Loại bán của đơn đặt hàng, lý do xuất bán buôn (đóng góp) -->
- Ô **Loại bán**: *Bán lẻ* (mặc định) hoặc *Bán buôn*. Chọn *Bán buôn* cần quyền **Lập phiếu bán buôn** (mặc định chủ đơn vị, kế toán trưởng, kế toán; bỏ / gán ở Phân quyền HT12).
- Khi Ghi, khuyến mại tính theo **Loại đơn** của BH18: đơn *Bán lẻ* = loại *đơn đặt hàng*, đơn *Bán buôn* = loại *bán sỉ*. Ví dụ chương trình "chỉ đơn bán sỉ, giảm 10 %" chỉ áp cho đơn Bán buôn.
- Đơn **Đã gửi** (đang giữ hàng) không đổi Loại bán. Giao hàng → phiếu bán nháp mang Loại bán của đơn. Copy đơn giữ Loại bán của đơn gốc.
- Danh sách có cột và ô lọc **Loại bán**.
- Thẻ **Cài đặt** → **Lý do xuất bán buôn**: chọn lý do (DM18, ví dụ "Xuất bán buôn"). Phiếu bán Bán buôn ghi sổ mang lý do này — sổ chi tiết lọc theo lý do để xem riêng bán buôn. Tài khoản doanh thu hiện vẫn theo Quy tắc hạch toán (ACC41).

### Xuất VAT trên dòng (từ 15/12/2026, phiếu NT-BH-124)
<!-- [2026-12-15 01:14 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: ô Xuất VAT trên dòng đơn đặt hàng (đóng góp) -->
- Mỗi dòng có ô **Xuất VAT**, mặc định có tích (có hoá đơn, kê khai GTGT). Bỏ tích = không hoá đơn.
- Dòng áp chương trình khuyến mại (BH18) tự lấy ô Xuất VAT của chương trình khi Ghi; không có chương trình thì theo ô **Khai thuế** của mặt hàng. Sửa chương trình không đổi đơn đã lưu; đơn lập sau mới theo chương trình mới.
- Đổi ô cần quyền **Bỏ tích Xuất VAT** (HT12). Không có quyền vẫn nhận giá trị kế thừa của chương trình, nhưng không bỏ tích / tích lại được.
- Giao hàng → phiếu bán nháp giữ đúng ô của từng dòng; dòng bỏ tích tách sang phiếu số + Z khi Ghi / Duyệt phiếu bán (xem [Phiếu bán nhập tay](phieu-ban-nhap-tay.md)).

## Gửi, duyệt
- **Gửi**: phần mềm kiểm
  - **hạn mức nợ** của khách (danh mục đối tượng): nợ hiện tại + các đơn đang mở chưa giao + đơn này > hạn mức → **Chờ duyệt** ("Vượt hạn mức …: nợ … + đơn mở … + đơn này …"); hạn mức trống / 0 = không giới hạn;
  - **nợ quá hạn**: nợ cũ hơn *hạn thanh toán* của khách (trống = 30 ngày) chưa trả → **Chờ duyệt**;
  - không vướng → **Đã gửi**, giữ hàng ngay.
- **Duyệt / Từ chối**: kế toán trưởng / chủ đơn vị, ghi lý do. Người lập đơn **không tự duyệt** đơn của mình.
- Tồn kho bán thiếu thì vẫn gửi được: phần mềm giữ được bao nhiêu giữ bấy nhiêu và báo thiếu.

## Giữ hàng
Đơn Đã gửi được giữ hàng bằng **phiếu chuyển kho nội bộ** từ kho bán sang kho loại **KCB "Kho hàng chờ bán"** của cửa hàng (số lượng chưa giao). Sổ kho và báo cáo tồn theo kho thấy rõ hàng đang giữ; **máy bán chỉ bán tồn kho mặc định** nên không bán lấn hàng đã giữ. Sửa số lượng đơn → phiếu chuyển bù; Đóng / Huỷ → chuyển phần còn giữ về kho bán.

Loại chứng từ "Chuyển kho" đặt chế độ *chờ duyệt* (ACC14) thì phiếu giữ hàng nằm chờ kế toán duyệt rồi mới chuyển tồn.

### Kho bán thiếu hàng: Lập chuyển kho, Giữ lại hàng
Khung **Giữ hàng** (cột phải của form đơn) báo "thiếu N" khi đơn Đã gửi chưa giữ đủ. Khi đó có hai nút ([NT-BH-041](../nghiem-thu/ban-hang/NT-BH-041-nut-chuyen-kho-bh20.md)):
1. **Lập chuyển kho** — hộp thoại liệt kê kho có hàng các mã thiếu: kho khác của cùng cửa hàng (không tính kho bán, KCB, KHG) → chi nhánh cha → cửa hàng cùng cha, kèm tồn từng mã. Chọn **một** kho xuất; số lượng điền sẵn = số thiếu (trừ phần đang chuyển của phiếu trước, nếu có), không quá tồn kho xuất — sửa được. Bấm **Lưu** → phiếu chuyển kho **KHO01** về **kho bán của đơn**, xuất luôn, ghi chú "Chuyển hàng cho đơn đặt hàng DH…". Cùng chi nhánh thì nhận luôn; khác chi nhánh thì chờ thủ kho cửa hàng nhận ở KHO01. Thiếu ở nhiều kho thì lập nhiều lần.
2. **Giữ lại hàng** — khi hàng đã về kho bán (phiếu đã nhận): phần mềm giữ phần còn thiếu sang KCB như lúc gửi. Chưa có thêm hàng thì báo "Kho bán … chưa có thêm hàng (phiếu CK… chưa nhận)".

Dưới hai nút là các phiếu chuyển của đơn với trạng thái đọc ở KHO01 (Đang chuyển / Đã nhận / Từ chối / Huỷ). Phiếu bị từ chối thì lập lại. Sửa / huỷ phiếu chuyển làm ở KHO01. Cần quyền **Lập phiếu chuyển kho (KHO01)** — không có thì nút Lập chuyển kho mờ, rê chuột thấy quyền thiếu.

## Giao hàng qua chuyến giao (hai bước qua kho KHG)
Ở đơn Đã gửi, nhập **Giao lần này** ở từng dòng (≤ số còn lại) rồi bấm **Lập chuyến giao** → chuyến ở trạng thái **Chờ lấy hàng** (hàng còn ở KCB). Bảng **Chuyến giao** dưới dòng hàng có nút theo trạng thái; mỗi lần đổi ghi nhật ký ai đổi, lúc nào:

| Bấm | Từ → sang | Sổ sách |
|---|---|---|
| **Đi giao** (hỏi mã vận đơn) | Chờ lấy → **Đang giao** | Phiếu chuyển kho KCB → kho loại **KHG "Kho hàng gửi bán"** của cửa hàng (tài khoản theo loại kho). Hàng rời cửa hàng, **chưa ghi doanh thu** |
| **Đã giao** | Đang giao → **Đã giao** | Phiếu bán **BH10 nháp xuất từ KHG**: hàng của chuyến (giá / giảm / khuyến mại theo đơn) + dòng **phí ship** + dòng thanh toán **"COD — <hãng>"** = tiền COD. Kế toán duyệt BH10 → doanh thu, giá vốn, **phải thu hãng** (phần COD) và phải thu khách (phần còn lại) |
| **Hoàn** | Đang giao → **Hoàn** | Phiếu chuyển kho KHG → KCB; hàng giữ lại cho đơn, đơn vẫn mở phần chưa giao (giao lại, đóng hoặc huỷ như cũ) |
| **Huỷ chuyến** | Chờ lấy → Hoàn | Không chứng từ — trả số lượng về đơn |

- Phí ship, COD, hãng, mã vận đơn của chuyến lấy từ Thông tin giao của đơn lúc lập chuyến (phí và COD chỉ cho chuyến đầu chưa hoàn; chuyến sau = 0).
- Phiếu bán nháp của chuyến **không đổi số lượng hàng** được; khách không nhận thì **xoá** phiếu nháp (chuyến về Đang giao, hàng vẫn ở KHG) rồi bấm **Hoàn**.
- Cửa hàng chưa có kho KHG → báo "khai kho KHG ở danh mục kho", không lập chuyến được. Chuyến có phí ship mà chưa khai mã dịch vụ phí ship, hoặc có COD mà hãng chưa có hình thức thanh toán COD → báo, không ghi Đã giao được. Ba khoá này kế toán khai ở **Cài đặt bán hàng (BH17)**, khối ⑤.
- Kho KHG phải được tick vào nghiệp vụ "Xuất bán" ở Danh mục → Loại kho (DM18), như KCB.

## Giao tại quầy
Khách nhận ngay ở cửa hàng: nhập **Giao lần này** rồi bấm **Giao tại quầy** → phần mềm lập **phiếu bán nháp** (BH10) xuất từ kho KCB, giá / chiết khấu / khuyến mại theo đơn, ghi "Giao theo đơn đặt hàng DH…". Kế toán duyệt phiếu bán ở BH10 là vào sổ. Giao đủ thì đơn tự **Đã đóng**.
- Hai người giao cùng lúc vượt số còn lại: một lần được, lần kia bị chặn.
- Sửa số lượng phiếu bán nháp đó → đơn cập nhật số đã giao; **xoá** phiếu nháp → đơn trả lại số đã giao (hàng vẫn ở kho KCB, giữ lại cho đơn).
- Kho KCB phải được tick vào nghiệp vụ "Xuất bán" ở Danh mục → Loại kho (DM18).

## Lịch sử
Thẻ **Lịch sử** của đơn: mọi lần lập, copy, sửa (giá, chiết khấu, số lượng, khách, hạn, thông tin giao), gửi, duyệt, từ chối, giữ / trả hàng, giao, lập / đổi trạng thái chuyến giao, đóng, huỷ — người, lúc, giá trị cũ → mới, ghi chú.

## Copy đơn
- Trong đơn: bấm **Copy đơn** → đơn **nháp mới** cùng cửa hàng, khách, mặt hàng, số lượng, thông tin giao (bỏ mã vận đơn).
- Khách mua lại theo hoá đơn lẻ: ở danh sách bấm **Copy từ hoá đơn**, chọn nguồn **Đơn máy bán** (nhập mã đơn, vd `CN02BT10005`), **Phiếu bán BH10 đã duyệt** (số phiếu + cửa hàng) hoặc **Đơn đặt hàng** (số đơn) → đơn đặt hàng nháp mới cùng khách, cùng hàng.
- **Giá và khuyến mại tính lại theo ngày lập mới**: đơn giá = giá cửa hàng hôm nay; quà / giảm theo chương trình cũ bỏ, Core tính lại chương trình đang hiệu lực (như nút Áp khuyến mại). Dòng phí ship của phiếu BH10 không copy. Đơn mới ghi "Copy từ <số gốc>".

## Nạp đơn livestream
Thẻ **Nạp đơn livestream**: chọn cửa hàng, dán bảng từ Excel — mỗi dòng một mặt hàng: **Tên | SĐT | Mã hàng | SL | Đơn giá (trống = giá cửa hàng) | Mã khách (tuỳ chọn)**; cùng SĐT gom thành một đơn. Đơn **trùng** (cùng SĐT + cùng mã hàng trong 24 giờ): chọn *Chỉ báo* (không lập), *Gộp vào đơn cũ* hoặc *Giữ riêng*. Lập tay đơn livestream trùng thì form hiện nút **Gộp vào đơn này** / **Giữ riêng**.

## Cài đặt
Thẻ **Cài đặt**: chọn kho KCB giữ hàng cho từng cửa hàng (cần quyền ghi cấu hình). Cửa hàng chưa có kho KCB → khai ở Danh mục kho trước; chưa chọn thì gửi đơn báo "Cửa hàng … chưa có kho loại KCB". Kho KHG, mã phí ship, hình thức COD theo hãng: **Cài đặt bán hàng (BH17)** khối ⑤.

## Chưa có (đợt sau)
- Tự giữ hàng ngay khi thủ kho nhận phiếu chuyển ở KHO01 (hiện bấm Giữ lại hàng tay — NT-BH-041 Q5).
- Đơn đặt hàng ở máy bán (Q9).
- Nối API hãng vận chuyển (tự cập nhật trạng thái chuyến, mã vận đơn) — NT-BH-032 để người dùng cập nhật tay.
