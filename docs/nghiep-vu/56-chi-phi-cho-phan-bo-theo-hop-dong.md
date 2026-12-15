# 56 — Chi phí chờ phân bổ theo hợp đồng (thuê nhà, mặt bằng…)

<!-- [2026-12-14 03:00 PM Nguyễn Văn Thủy] CPTT — sửa theo luồng tự động: kế toán không lập phiếu tay; nguồn Nợ 242 sinh từ yêu cầu thanh toán của kỳ (đóng góp) -->
<!-- [2026-12-14 06:40 PM Nguyễn Văn Thủy] UXMH — luồng kỳ thanh toán hợp đồng → thẻ ACC23 → ghi sổ từng tháng ACC31, theo bản "Flow và mockup chi phí chờ phân bổ" (M01–M04); kịch bản kiểm thử (đóng góp) -->

> Viết cho kế toán và người kiểm thử. Luồng: **hợp đồng thuê → kỳ thanh toán → thẻ chi phí chờ phân bổ → ghi sổ từng tháng → đối chiếu**.
>
> **Kế toán không lập phiếu tay.** Chứng từ Nợ 242 sinh ra từ việc chi tiền cho kỳ (yêu cầu thanh toán). Kỳ nào đủ điều kiện thì hệ thống tự báo; kế toán chỉ bấm nút.

## 1. Luồng 6 bước

| Bước | Ở đâu | Làm gì |
|---|---|---|
| 1. Chọn kỳ thanh toán | Mua hàng › Hợp đồng (MH29) › thẻ **Kỳ thanh toán** | Hợp đồng đã duyệt, đang hiệu lực. Mỗi kỳ có hạn, số tiền và **Sử dụng từ – đến** (thời gian hưởng chi phí). |
| 2. Xác nhận nguồn | cùng chỗ | Kỳ chưa chi tiền thì hiện **Chờ chứng từ Nợ 242** và nút **Lập yêu cầu thanh toán** (TK ghi Nợ tự điền 242 theo nhóm chi phí trả trước). Duyệt → **Chi tiền** (chọn bộ phận nếu TK theo dõi bộ phận) → phiếu chi tự ghi Nợ 242, kỳ tự nhận nguồn. |
| 3. Lập thẻ | nút **Lập thẻ chi phí chờ phân bổ** trên dòng kỳ, hoặc khung cảnh báo ở ACC23 | Mở thẳng form thẻ, bảng **Dữ liệu điền sẵn**: hợp đồng · kỳ · thời gian hưởng chi phí · chứng từ nguồn / giá trị; mã thẻ, nhóm, TK chi phí, ngày bắt đầu, số tháng điền sẵn. Kiểm lại rồi **Ghi**. Kỳ đã có thẻ thì nút đổi thành **Mở thẻ chi phí đã liên kết**. |
| 4. Xem dự kiến trong kỳ | Tài sản › **ACC23** Chi phí chờ phân bổ | Chọn **Tháng**: mỗi thẻ có Luỹ kế đã ghi · Còn theo sổ · **Dự kiến trong kỳ** · **Đã ghi trong kỳ** · nút **Mở lịch**. Dưới bảng: Còn lại cuối kỳ dự kiến, cảnh báo tháng thiếu. |
| 5. Ghi sổ tháng | Tài sản › **ACC31** Tính khấu hao, phân bổ | Chọn tháng → **Xem trước** (tính như lúc ghi, chưa ghi gì) → **Ghi sổ** (hỏi xác nhận, nêu phạm vi). Mỗi lần **một tháng**. **Bỏ ghi sổ** khi cần làm lại. |
| 6. Đối chiếu | ACC23 / **Mở lịch** / Sổ chứng từ HT18 | Đã ghi trong kỳ = thực tế, dự kiến về 0, còn theo sổ giảm. Chứng từ **KH mm/yyyy &lt;chi nhánh&gt;** ở sổ chứng từ (Hoàn tất; bỏ ghi → Huỷ). |

**Chưa đủ điều kiện lập thẻ.** Nút Lập thẻ chi phí bị khoá, rê chuột vào thì thấy lý do, khi:
- hợp đồng còn nháp / chờ duyệt;
- kỳ chưa có thời gian sử dụng;
- kỳ đã huỷ.

Lịch thanh toán vẫn giữ để theo dõi.

**Mỗi thẻ thuộc tối đa một kỳ. Một kỳ có thể có nhiều thẻ**, ví dụ nhiều dòng nguồn khác nhau.

## 2. Cách tính

Ví dụ trong tài liệu (dời sang năm 2026):
- Kỳ 1 trị giá **66.000.000**, sử dụng từ **26/07/2026 đến 25/01/2027**, tức **6 tháng**.
- Mức tháng = 66.000.000 ÷ 6 = **11.000.000**.

| Tháng | Theo lịch | Luỹ kế theo lịch | Còn theo lịch |
|---|---|---|---|
| 07/2026 | 2.129.032 (6/31 ngày) | 2.129.032 | 63.870.968 |
| 08/2026 | 11.000.000 | 13.129.032 | 52.870.968 |
| 09 – 12/2026 | 11.000.000 / tháng | … | … |
| 01/2027 | 8.870.968 (phần còn lại) | 66.000.000 | 0 |

| Chỉ tiêu (ACC23) | Nghĩa |
|---|---|
| **Dự kiến trong kỳ** | Số sẽ ghi khi chạy tháng đang xem ở ACC31 (cùng một hàm tính). Tháng đã ghi sổ thì = 0. |
| **Đã ghi trong kỳ** | Số đã ghi sổ thực tế của tháng. |
| **Luỹ kế đã ghi** | Luỹ kế chuyển sổ đầu kỳ + mọi tháng đã ghi sổ đến hết tháng chọn. |
| **Còn theo sổ** | Giá trị phân bổ − luỹ kế đã ghi. |
| **Còn lại cuối kỳ dự kiến** | Còn theo sổ − dự kiến trong kỳ. Tháng trước bỏ sót (⚠) thì khác lịch toàn vòng đời. |

**Bút toán khi ghi sổ tháng** (ngày cuối tháng):
- chi phí chờ phân bổ, CCDC: **Nợ TK chi phí / Có 242x**;
- TSCĐ: **Nợ TK chi phí / Có 214x**.

Mã hợp đồng của thẻ được ghi lên dòng Nợ chi phí, để truy về hợp đồng.

## 3. Kiểm soát

- **Xem trước** không ghi gì. ACC23 và ACC31 cùng ra một số dự kiến.
- **Tháng thiếu** (tháng trước chưa ghi sổ):
  - mặc định không dồn, chỉ cảnh báo và chỉ ra tháng gốc;
  - tích **Dồn các tháng chưa trích** thì phần bổ sung tách riêng ở cột "Trong đó tháng trước".
- **Kỳ sau đã ghi sổ:**
  - ghi lại tháng trước với số không đổi, hoặc ghi bù tháng thiếu: được;
  - số thay đổi, hoặc bỏ ghi sổ tháng trước: **chặn**. Phải bỏ ghi lần lượt từ tháng sau về.
- **Kỳ kế toán đã khoá** thì không ghi / bỏ ghi được; số sổ cái và số thẻ giữ nguyên.
- **Lưu lịch thanh toán:**
  - không bỏ được kỳ đã có thẻ;
  - trên màn không xoá được kỳ đã có thẻ, cũng không xoá được các kỳ đứng trước nó (để số kỳ không dịch).
- **Thẻ theo hợp đồng đã ghi sổ** không đổi được hợp đồng / kỳ / giá trị / ngày bắt đầu / số kỳ: Bỏ ghi sổ các tháng đó ở ACC31 trước, sửa xong ghi lại (có truy vết).
- **Chứng từ nguồn (Nợ 242) bị huỷ sau khi thẻ đã trích:** tháng chưa ghi của thẻ đó không ghi sổ; ACC31 báo đỏ "chứng từ nguồn đã huỷ" kèm số phiếu. Xử lý: lập lại chứng từ chi cho kỳ, hoặc ghi giảm thẻ, rồi Xem trước lại. Tháng đã ghi giữ nguyên số. Nguồn của thẻ không sửa được trên form thẻ.
- **Thẻ cũ không gắn hợp đồng** vẫn hiện đủ và chạy phân bổ như trước.

## 4. Kịch bản kiểm thử

Chuẩn bị:
- nhà cung cấp **Đỗ Văn Luyện**;
- hợp đồng thuê **UHKH** (loại thuê nhà), **duyệt** cho hiệu lực.

Không cần lập phiếu chi / phiếu kế toán tay: bước 2b – 2d dưới đây sinh chứng từ Nợ 242.

| # | Làm gì | Mong đợi |
|---|---|---|
| 1 | MH29 › UHKH › Kỳ thanh toán › **Sửa**: kỳ 1 hạn 04/08/2026, 66.000.000, sử dụng 26/07/2026 – 25/01/2027 · **Ghi** | Lưu được; cột Sử dụng từ – đến hiện đúng. Ghi ngày đến trước ngày từ thì báo lỗi. |
| 2 | Hợp đồng còn **Nháp**: xem cột Chi phí chờ phân bổ | "Chưa đủ điều kiện", rê chuột: hợp đồng chưa duyệt / chưa hiệu lực. |
| 2b | Hợp đồng đã duyệt, kỳ 1 chưa chi | Cột Chi phí chờ phân bổ: chữ đỏ **Chờ chứng từ Nợ 242**. |
| 2c | Kỳ 1 › **Lập yêu cầu thanh toán** | TK ghi Nợ tự điền **24218**, số tiền 66.000.000, nhà cung cấp Đỗ Văn Luyện. Ghi → Gửi duyệt → Duyệt. |
| 2d | Quỹ › Yêu cầu thanh toán › **Chi tiền** | TK 242 theo dõi bộ phận thì hiện ô **Bộ phận** (bắt buộc), chọn xong mới chi được. Ra phiếu chi PC…; kỳ 1 chuyển "Đã trả". |
| 3 | Kỳ 1 › **Lập thẻ chi phí chờ phân bổ** (hoặc ACC23 › khung cảnh báo › nút cùng tên) | Mở thẳng form thẻ, Dữ liệu điền sẵn: UHKH · Kỳ 1 · 26/07/2026 – 25/01/2027 · PC… · 66.000.000; 6 tháng. **Ghi**. |
| 4 | Quay lại kỳ thanh toán | Kỳ 1 hiện nút **Mở thẻ chi phí đã liên kết**; bấm mở đúng thẻ. Sửa lịch: dòng kỳ 1 không có nút bỏ. Kỳ 2 vẫn "Chờ chứng từ Nợ 242". |
| 5 | ACC23 · Tháng **07/2026** | Dự kiến trong kỳ 2.129.032 · Đã ghi 0 · Còn theo sổ 66.000.000. |
| 6 | **Mở lịch** | 7 dòng 07/2026 → 01/2027 đúng bảng mục 2; chứng từ ghi sổ trống. |
| 7 | ACC31 · 07/2026 · **Xem trước** | Dòng thẻ: Số phân bổ kỳ này 2.129.032, Đã ghi sổ 0, TK Nợ / Có đúng thẻ. Sổ cái chưa đổi. |
| 8 | **Ghi sổ** → xác nhận | Tình trạng tháng: Đã ghi sổ, chứng từ KH 07/2026 &lt;CN&gt;. ACC23 07: dự kiến 0, đã ghi 2.129.032, còn theo sổ 63.870.968. |
| 9 | ACC23 · Tháng **08/2026** (chưa ghi) | Đã ghi 0 · Dự kiến 11.000.000 · Còn theo sổ 63.870.968 · Còn cuối kỳ dự kiến 52.870.968. |
| 10 | ACC31 · 08/2026 · Ghi sổ | ACC23 08: dự kiến 0, đã ghi 11.000.000, còn theo sổ 52.870.968. Tháng 09 vẫn chỉ là dự kiến. |
| 11 | ACC31 · 07/2026 · **Bỏ ghi sổ** | Bị chặn: "tháng 08/2026 đã ghi sổ — bỏ ghi sổ lần lượt từ tháng sau về trước". |
| 12 | ACC31 · 08/2026 · Bỏ ghi sổ | Chứng từ KH 08/2026 ở Sổ chứng từ HT18 chuyển **Huỷ**; ACC23 08 về dự kiến 11.000.000. |
| 13 | Bỏ qua 09 – 12, ACC31 · **01/2027** · Xem trước | Cảnh báo "còn tháng trước chưa ghi sổ (từ 09/2026)"; số kỳ này chỉ của tháng 01. Tích Dồn → cột "Trong đó tháng trước" hiện phần bổ sung. |
| 14 | Ghi lần lượt 08 → 01/2027 | ACC23 01/2027: luỹ kế 66.000.000, còn theo sổ 0. |
| 15 | Khoá sổ tháng 08 (HT) rồi Ghi sổ / Bỏ ghi sổ 08 | Bị từ chối; số sổ cái và số thẻ giữ nguyên. |
| 16 | Thẻ cũ không gắn hợp đồng | Vẫn hiện ở ACC23 / ACC31 và phân bổ như trước. |
| 17 | Thẻ đã ghi sổ tháng 07: mở thẻ, đổi giá trị hoặc số kỳ → Ghi | Bị chặn: "đã ghi sổ phân bổ đến tháng … — Bỏ ghi sổ các tháng đó ở ACC31 trước". Đổi tên thẻ vẫn được. |
| 18 | Hợp đồng khác cùng chủ nhà, cùng số tiền, kỳ dùng từ 26/01/2027 | Không ghép nhầm phiếu chi của UHKH hay chứng từ cũ từ nửa năm trước: kỳ vẫn "Chờ chứng từ Nợ 242". |
| 19 | Thẻ đã trích tháng 08, huỷ chứng từ nguồn của nó ở Sổ chứng từ, rồi ACC31 · 09 · Xem trước | Báo đỏ "1 thẻ theo hợp đồng không ghi sổ tháng này vì chứng từ nguồn đã huỷ: &lt;mã thẻ&gt; (&lt;số phiếu&gt;)"; thẻ không có dòng tháng 09; tháng 08 vẫn giữ số đã ghi. |

Bản test tự động: `apps/api/test/cptt-theo-hop-dong.test.ts` (luồng 01 – 07, chặn sửa thẻ đã ghi sổ 04b, huỷ nguồn 08, kỳ khoá 09).

## 4b. Đối chiếu với bản "Flow và mockup chi phí chờ phân bổ" (8 trang)

| Mục trong bản PDF | Đáp ứng | Kiểm bằng |
|---|---|---|
| Trang 1 · bước 1 – 6 | Đủ 6 bước, đúng màn (MH29 kỳ thanh toán → ACC23 → ACC31 → lịch thẻ) | Kịch bản 1 – 14 |
| Trang 1 · hợp đồng nháp / thiếu nguồn | "Chưa đủ điều kiện lập thẻ" + lý do; "Chờ chứng từ Nợ 242" | Kịch bản 2, 2b · test 00 |
| Trang 1 · tháng thiếu / kỳ khoá / đã có kết quả | Cảnh báo tháng thiếu + nút về tháng gốc; kỳ khoá từ chối; ghi lại kỳ mở đảo bản cũ, chặn khi kỳ sau bị ảnh hưởng | Kịch bản 11, 13, 15 · test 04, 06, 09 |
| Trang 1 · một kỳ nhiều thẻ, một thẻ một kỳ | Thẻ lưu hợp đồng + số kỳ; kỳ hiện danh sách thẻ đã liên kết | test 01 |
| Trang 2 · số liệu | 2.129.032 · 11.000.000 × 5 · 8.870.968; mốc tháng 08: 0 / 11.000.000 / 63.870.968 / 52.870.968; sau ghi 52.870.968 | Kịch bản 9, 10 · test 02, 03 |
| Trang 3 · 01 lịch thanh toán | Có thời gian sử dụng (từ – đến), tự đọc từ diễn giải "Kỳ 1: dd/mm/yyyy – dd/mm/yyyy"; kỳ đã có thẻ không bỏ / huỷ được | test 000, 01 |
| Trang 3 · 02 ACC23 | Cột Hợp đồng, Kỳ TT / nguồn, Dự kiến, Đã ghi, Mở lịch; lọc tháng / hợp đồng / chi nhánh; Tổng cộng; Xuất Excel; lập thẻ từ kỳ có điền sẵn | Kịch bản 3, 5, 9 |
| Trang 3 · 03 dự kiến | ACC23 và ACC31 dùng cùng một hàm tính | test 02, 03 |
| Trang 3 · 04 ACC31 | Xem trước / Ghi sổ tách nút; mặc định một tháng, không dồn; truy chứng từ tháng | Kịch bản 7, 8 |
| Trang 4 · tình huống 01 – 06 | 01: test 01 · 02: test 02 · 03: test 03 · 04: test 06 (chờ chứng từ), 09 (kỳ khoá) · 05: test 06 (tháng thiếu), 08 (huỷ nguồn), 04b (đổi thẻ đã trích) · 06: test 06 (luỹ kế 66.000.000), 18 bộ test tài sản cũ vẫn đạt | — |
| Trang 5 · M01 | Một nút trên dòng kỳ theo trạng thái; form điền sẵn hợp đồng, kỳ, thời gian, chứng từ nguồn / giá trị | Kịch bản 3, 4 |
| Trang 6 · M02 | Như mockup | Kịch bản 5, 9, 10 |
| Trang 7 · M03 | Như mockup; cột Đã ghi sổ hiện 0 khi chưa ghi | Kịch bản 7, 8 |
| Trang 8 · M04 | Tháng · Trạng thái · Theo lịch · Đã ghi sổ · Luỹ kế · Còn · Chứng từ (bấm mở) | Kịch bản 6 |

Khác mockup có chủ ý: bản PDF lập nguồn bằng phiếu kế toán PK27-000018; phần mềm lấy nguồn tự động từ phiếu chi của yêu cầu thanh toán (kế toán không lập phiếu tay). Phiếu kế toán Nợ 242 có sẵn vẫn được nhận làm nguồn.

## 5. Điểm cần kế toán chốt

- **Tháng lẻ:** đang tính theo số ngày của tháng đầu (07: 6/31 ngày), phần lẻ dồn vào tháng cuối, như công thức hiện có.
- **Chứng từ ghi nhận sau tháng bắt đầu:** ví dụ phiếu Nợ 242 ghi tháng 09 cho kỳ dùng từ 26/07. Khi đó thẻ có tháng 07, 08 là tháng thiếu: ghi bù lần lượt, hoặc tích Dồn khi ghi tháng 09.
