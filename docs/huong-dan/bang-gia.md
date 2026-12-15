# Bảng giá bán (DM14)

Danh sách bảng giá của công ty và **chi nhánh nào áp bảng giá nào**. Đây là nơi duy nhất khai việc này. Các website cửa hàng tự kéo về vài phút một lần.

## Cửa hàng nhận bảng giá thế nào

```
Bảng giá  →  gán cho chi nhánh (DM02)  →  website cửa hàng có cùng mã chi nhánh  →  bán theo bảng giá đó
```

- Mỗi website cửa hàng đã nối sẵn với **một mã chi nhánh** (cũng là mã chi nhánh trên chứng từ gửi sang kế toán). Gán bảng giá cho chi nhánh nào thì website của chi nhánh đó dùng bảng giá ấy.
- Mỗi chi nhánh áp **một** bảng giá. Gán chi nhánh sang bảng giá mới thì nó tự rời bảng giá cũ (form có ghi "đang ở … (sẽ chuyển sang đây)").
- Chi nhánh **chưa gán** bảng giá nào → dùng **bảng giá công ty**. Lưới hiện các chi nhánh này ở cột *Chi nhánh áp dụng* của bảng giá công ty, kèm chữ **(chưa gán)**.
- Chi nhánh chưa có ở DM02 thì không gán được: thêm chi nhánh ở DM02 trước, mã phải trùng mã website cửa hàng.

## Luật lấy giá khi bán

| Loại hàng | Thứ tự lấy giá |
|---|---|
| Hàng chính | **Bảng giá công ty** → mã chưa có giá công ty thì **bảng giá tự động**. Không lấy giá chi nhánh. <!-- [2026-12-14 12:20 PM Võ Hoàng] NGHIEM-THU — NT-DM-024, migration 0245 (đóng góp) --> |
| Hàng thường | **Bảng giá chi nhánh** của cửa hàng → không có thì **bảng giá tự động** → không có thì bảng giá công ty. |

Đánh dấu hàng chính ở form mặt hàng (DM10, thẻ Trạng thái).

## Bảng giá tự động — giá bán cố định (theo tỷ lệ lãi)
<!-- [2026-12-14 10:44 PM Võ Hoàng] NGHIEM-THU — NT-DM-025: đặc tả giá bán cố định 14/12 — làm tròn gần nhất 500 đ, không lấy giá mua NCC, thiếu dữ liệu giữ giá cũ; chốt Q1 nhân thuế bán ra (đóng góp) -->

Phần mềm tự tạo một bảng giá **Tự động** (mã `TU-DONG`) và tự ghi giá, không gõ tay. Cột giá của bảng này tên là **Giá bán cố định**, chỉ xem:

**Giá bán cố định = giá làm gốc × hệ số quy đổi ĐVT × (1 + tỷ lệ lãi) × (1 + thuế GTGT bán ra)**, làm tròn **gần nhất 500 đ** (đúng điểm giữa thì làm tròn lên). Ví dụ: vốn 450.000 / Lon, lãi 10%, thuế 10% → 544.500; mặt hàng không chịu thuế → 495.000; Thùng 6 Lon, thuế 10% → 3.267.000.

Bảng giá bán là giá **đã gồm thuế** nên phải nhân thuế: lãi trên giá chưa thuế mới đúng bằng tỷ lệ khai. Mỗi ĐVT tính và làm tròn riêng, nên giá Thùng có thể khác số Lon × giá Lon vài trăm đồng.

- **Tỷ lệ lãi**: khai ở ô **Tỷ lệ lãi yêu cầu (%)** trên form mặt hàng (thẻ Giá bán). Để trống thì lấy % của **nhóm → nhãn → ngành** (nút Tỷ lệ lãi theo nhóm hàng).
- **Giá làm gốc** (ĐVT gốc, chưa thuế): **giá mua NCC cao nhất** đang hiệu lực trên mọi NCC, mọi chi nhánh (cả giá chung) ở MH38 Bảng giá mua — dòng gồm thuế được chia thuế, dòng ĐVT lớn được chia hệ số. Mã chưa khai giá mua thì lấy **giá vốn bình quân** kỳ đã tính gần nhất (ACC49). Form mặt hàng (thẻ Giá bán) và màn Tính giá theo tỷ lệ lãi ghi rõ giá lấy từ đâu (NCC, chi nhánh, giá, ĐVT, hoặc kỳ giá vốn), bấm **Xem** để mở MH38 lọc sẵn dòng đó hoặc ACC49. <!-- [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027: giá mua NCC cao nhất thay giá vốn (kế toán 15/12) (đóng góp) -->
- Phần mềm ghi lại giá khi: lưu mặt hàng (kể cả mặt hàng mới, kể cả hàng chính), đổi tỷ lệ lãi theo nhóm hàng, **sửa / xoá giá mua** (MH38, thẻ Giá mua), **tính giá vốn kỳ mới** (tự ghi; nếu bước ghi bảng giá lỗi thì lượt tính giá vốn vẫn giữ). Nút **Cập nhật giá tự động** trên thanh công cụ màn này vẫn dùng được để ghi lại toàn bộ.
- Thiếu cả giá mua NCC lẫn giá vốn, giá làm gốc bằng 0, chưa khai tỷ lệ lãi hoặc hệ số quy đổi sai → **cảnh báo và giữ giá cũ** (nút Cập nhật giá tự động ghi số cảnh báo, rê chuột xem từng mã); chưa từng có giá thì bán theo giá công ty. Chỉ bỏ dòng khi mặt hàng ngừng theo dõi / không bán, hoặc ĐVT đã gỡ. Tỷ lệ 0% được phép, tỷ lệ âm bị chặn.
- Mỗi lần ghi lại có nhật ký: giá cũ, giá mới, giá vốn, tỷ lệ lãi, thời điểm, trạng thái (*thành công* / *ghi một phần* khi có mã bị cảnh báo). Bảng giá công ty và chứng từ đã lập không đổi. Hàng chính có giá tự động nhưng chỉ dùng khi chưa có giá công ty. <!-- [2026-12-14 12:20 PM Võ Hoàng] NGHIEM-THU — NT-DM-024 (đóng góp) -->
- Giá gõ tay ở bảng giá chi nhánh luôn thắng giá tự động. Bảng giá tự động không xoá được; muốn thôi dùng thì bỏ tích **Đang dùng**.

## Thao tác

| Việc | Cách làm |
|---|---|
| Thêm bảng giá | Bấm **Thêm**, nhập Mã bảng giá, Tên bảng giá, tích các chi nhánh áp dụng, bấm **Ghi**. |
| Đổi bảng giá công ty | Sửa bảng giá muốn làm bảng giá công ty, tích **Bảng giá công ty**. Chỉ có **một** bảng giá công ty, bảng cũ tự thành bảng giá thường. |
| Gán / gỡ chi nhánh | Sửa bảng giá, tích / bỏ tích ở mục **Chi nhánh áp dụng**. Đơn vị có sơ đồ tổ chức (DM16): chọn trên **cây** — tích một nhóm (miền, chi nhánh, tỉnh…) là chọn mọi điểm kinh doanh trong nhóm, ô gạch ngang = chọn một phần; ô tìm lọc theo mã / tên. Chi nhánh chưa gắn sơ đồ tổ chức tích ở danh sách **Chưa gắn sơ đồ tổ chức** dưới cây. Đơn vị chưa có sơ đồ tổ chức: cây theo **phân cấp kho tổng → cửa hàng** (Phân cấp chi nhánh, MH15) — tích một kho tổng là chọn kho tổng và mọi cửa hàng của nó, chi nhánh chưa xếp nằm ở nhóm **Chưa xếp**; chưa khai phân cấp thì danh sách chi nhánh, có ô tìm và **Chọn hết đang hiện** / **Bỏ hết đang hiện**. Chi nhánh đang ở bảng giá khác mà tích sang thì form ghi "Chuyển từ bảng giá khác sang đây"; ghi xong chi nhánh rời bảng giá cũ. |
| Ngừng bảng giá | Bỏ tích **Đang dùng**. |
| Xoá bảng giá | Chỉ xoá được bảng giá không phải bảng giá công ty và đã gỡ hết chi nhánh. Giá đã khai ở bảng đó bị xoá theo. |

Cột **Số ô giá** = số ô đã khai giá ở bảng giá đó, để biết bảng giá nào còn trống.

## Giá theo mặt hàng (phần dưới)

<!-- [2026-11-17 11:33 AM kiennt] DM14 — màn gọn: hướng dẫn trên lưới chuyển vào đây (đóng góp) -->
Bấm chọn một bảng giá ở lưới trên, phần dưới hiện **mọi mặt hàng × đơn vị tính** của bảng giá đó, kể cả ô chưa khai giá. Chưa chọn bảng giá nào thì phần dưới hiện bảng giá công ty. Góc tiêu đề phần dưới ghi số ô đã có giá / tổng số ô (rê chuột để xem số mã hàng).

| Cột | Ghi chú |
|---|---|
| Mã hàng, Tên hàng, ĐVT, Quy đổi, Bán chính | Lấy từ khai báo mặt hàng (DM10). Thiếu ĐVT thì bấm đúp dòng để mở mặt hàng, thêm ĐVT. |
| Giá công ty | Hiện khi đang xem bảng giá chi nhánh, để so. |
| Đơn giá | Giá của bảng giá đang chọn. Bình thường chỉ xem; bấm **Sửa giá** thì ô mới nhập được. Ô đang sửa tô vàng. Xoá trắng ô = bỏ giá. |
| Hàng chính | Ô giá chi nhánh của hàng chính tô mờ: cửa hàng chỉ bán hàng chính theo giá công ty, giá chi nhánh không dùng. |

- Nút **Tất cả / Đã có giá / Còn trống / Đang sửa** lọc nhanh. Ô lọc trên đầu từng cột lọc theo mã, tên, ĐVT… như mọi lưới.
- **Điền theo tỉ lệ** (chỉ hiện khi đang sửa giá): với các mặt hàng đang hiện, ô trống = giá ĐVT đã có ÷ tỉ lệ × tỉ lệ cần (vd Lon 450.000 → Thùng 24 = 10.800.000). Điền xong vẫn phải bấm Ghi giá.
- Bấm **Sửa giá** → nút đổi thành **Ghi giá**, ô Đơn giá nhập được. Sửa xong bấm **Ghi giá (n ô)** để lưu, hoặc **Bỏ sửa** để huỷ; xong cả hai đều quay về chỉ xem, nút trở lại **Sửa giá**. Cửa hàng nhận giá mới sau vài phút.
- **Bấm đúp một dòng** để mở mặt hàng (DM10).
- **Xuất Excel** để gửi duyệt giá / đối chiếu.
- **DM14 là nơi duy nhất khai giá.** Form mặt hàng (DM10 → thẻ Giá bán) chỉ xem giá các bảng giá và có nút **Mở Bảng giá bán** (mở màn này lọc sẵn mã đó, bấm *Bỏ lọc* để xem hết). Lưu mặt hàng không ghi giá.
- Đang sửa dở mà bấm sang bảng giá khác thì phần mềm hỏi lại trước khi bỏ phần đang sửa.
- Hai người cùng sửa một ô: người ghi sau nhận báo *"Giá đã bị sửa sau lúc kiểm tra… tải lại và kiểm tra lại"*, không ô nào được ghi.

## Nhập giá từ Excel
<!-- [2026-11-17 09:13 PM kiennt] NT-DM-003 — nhập giá bán từ Excel ở lưới giá (đóng góp) -->

<!-- [2026-11-18 03:40 PM kiennt] NT-DM-008 — nhập giá bằng trình nhập chung như các màn khác (đóng góp) -->
1. Bấm dòng bảng giá → ở lưới giá bên dưới bấm **Xuất Excel** để lấy tệp (cột Mã hàng, Tên hàng, ĐVT, Quy đổi, …, **Đơn giá**), hoặc **Tải tệp mẫu** trong trình nhập.
   <!-- [2026-11-20 kiennt] NT-DM-017 — tệp mẫu có sẵn mặt hàng (đóng góp) -->
   **Tải tệp mẫu** đã liệt kê sẵn mọi mặt hàng / ĐVT của bảng giá đang chọn (Mã hàng, Tên hàng, ĐVT, Đơn giá); giá đang có điền sẵn, ô chưa có giá để trống — điền vào rồi nhập luôn.
2. Sửa cột **Đơn giá** trên Excel (thêm giá cho ô còn trống, đổi giá ô đã có). Có thể xoá bớt dòng không đổi. Ô giá trống: giữ nguyên giá đang có (muốn bỏ giá: Sửa giá trên lưới, xoá ô).
3. Bấm **Nhập Excel đơn giá** ở lưới giá — trình nhập chung: **Chọn tệp → Ghép dữ liệu → Kiểm tra dữ liệu → Kết quả nhập**. Đầu trình nhập ghi **Bảng đích** (bảng giá đang chọn).
   Khoá dòng là *Mã hàng + ĐVT*. Kiểm tra báo: thêm mới = ô chưa có giá được thêm giá, cập nhật = ô đổi giá. <!-- [2026-12-14 10:44 PM Võ Hoàng] NGHIEM-THU — NT-DM-025: nhập tất cả hoặc không (đóng góp) -->
   **Còn một dòng lỗi là không ghi dòng nào** (nút ghi bị khoá, báo *"Không thể nhập tệp. Có N dòng lỗi. Đã ghi 0/M dòng"*). Lỗi ghi rõ: *Chưa có mã hàng … trong DM10*, *ĐVT … chưa khai cho mã …*, trùng dòng, đơn giá không phải số. Trên bảng kết quả có dòng **tổng hợp các mã chưa có trong DM10** và các mã thiếu ĐVT, nút **Chép danh sách**; khai các mã đó ở DM10 rồi tải lại cùng tệp. Tải được tệp lỗi để sửa.
   Giá "580000", "580.000", "580,000" đều hiểu là 580.000.
4. Bấm **Ghi giá từ Excel** — máy chủ ghi trọn tệp trong một lần; bấm lặp không ghi hai lần; ô nào bị người khác sửa sau lúc kiểm tra thì không ghi gì, kiểm tra lại tệp.

Mặt hàng thêm bằng Nhập Excel ở danh mục mặt hàng chưa có giá: khai giá ở đây (lọc **Còn trống**) hoặc nhập Excel như trên.

## Nhập danh sách bảng giá từ Excel
<!-- [2026-11-18 11:20 AM kiennt] NT-DM-004, NT-DM-005 — nhập Excel cho mọi màn danh mục (đóng góp) -->

Danh sách bảng giá (phần trên) có nút **Nhập Excel** nhận tệp Xuất: mã, tên, bảng giá công ty, chi nhánh áp dụng (mã chi nhánh cách nhau dấu phẩy), ghi chú, đang dùng. Giá từng mặt hàng nhập ở lưới giá (mục *Nhập giá từ Excel*).
