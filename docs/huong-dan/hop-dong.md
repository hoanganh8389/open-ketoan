# Hợp đồng (ACC25) và lịch thanh toán hợp đồng (HD01)

Theo dõi hợp đồng thuê nhà, tín dụng, mua tài sản, nhà cung cấp…: doanh thu, chi phí, công nợ theo từng hợp đồng, và **các kỳ phải trả** để không trễ hạn.

## Khai hợp đồng (ACC25)

Bấm **Thêm**, nhập:

| Ô | Ghi chú |
|---|---|
| Mã, tên | Mã không sửa được sau khi ghi |
| Loại hợp đồng | Thuê nhà, mặt bằng · Nhà cung cấp hàng hoá · Mua tài sản, chi phí, dịch vụ · Tín dụng, vay · Bán hàng · Khác |
| Hợp đồng gốc | Phụ lục hợp đồng thì chọn hợp đồng gốc |
| Khách hàng / nhà cung cấp | Mã ở danh mục Đối tượng (chủ nhà, ngân hàng, nhà cung cấp…) |
| Nhân viên phụ trách | Mã ở danh mục Nhân viên |
| Ngày ký, ngày kết thúc, giá trị | |
| Nộp thuế thay chủ nhà | Chỉ hiện với hợp đồng thuê nhà: đơn vị kê khai, nộp thay thuế GTGT, TNCN của cá nhân cho thuê |

Lọc danh sách theo loại hợp đồng; tìm theo mã, tên, ghi chú.

Mã hợp đồng chọn được trên dòng phiếu (phần chiều phân tích), trên thẻ tài sản; báo cáo chi phí ACC44 gom được theo hợp đồng.

## Lãi lỗ theo hợp đồng (ACC70, ACC71)

Ở nhóm **Báo cáo chung**:

- **ACC70 Tổng hợp**: mỗi hợp đồng một dòng — doanh thu, thu nhập (tài khoản loại 5, 7), giá vốn, chi phí (loại 6, 8), lãi / lỗ.
- **ACC71 Chi tiết**: tách thêm theo từng tài khoản.

Chỉ tính các dòng phiếu **có chọn hợp đồng**; không tính bút toán kết chuyển.

## Lịch thanh toán

Ở cuối hộp sửa hợp đồng, phần **Lịch thanh toán**:

1. **Sinh lịch đều**: nhập ngày kỳ đầu đến hạn, số kỳ, mỗi kỳ cách bao nhiêu tháng, số tiền mỗi kỳ, thuế nộp thay mỗi kỳ → bấm **Sinh lịch**. Ví dụ thuê nhà trả hằng tháng ngày 5, 36 kỳ.
2. Sửa từng kỳ nếu khác (tăng giá theo phụ lục, kỳ lẻ…), **Thêm kỳ**, xoá kỳ.
3. Bấm **Ghi** để lưu cả hợp đồng và lịch.

Sinh lại lịch khi đã có kỳ đã trả sẽ thay toàn bộ lịch (phần mềm hỏi lại trước).

## Lịch thanh toán hợp đồng (HD01)

Màn nhắc hạn, ở nhóm **Báo cáo công nợ**:

- Liệt kê các kỳ đến hạn tới ngày chọn (mặc định 60 ngày tới), kể cả kỳ đã quá hạn mà chưa trả (chữ đỏ).
- Lọc theo trạng thái (chưa trả / đã trả / huỷ) và loại hợp đồng.
- Bấm một kỳ chưa trả để **đánh dấu đã trả**, ghi số phiếu chi / uỷ nhiệm chi.
- Nút **Lập yêu cầu TT** (kỳ chưa trả, hợp đồng có đối tượng): lập **yêu cầu thanh toán** (CN05) điền sẵn đối tượng, số tiền (gồm thuế nộp thay), hạn chi, nội dung, số hợp đồng; chọn chi nhánh, hình thức, **TK ghi Nợ khi chi** (chi phí thuê, trả trước, phải trả, nợ vay…) rồi **Lưu nháp** hoặc **Gửi duyệt**. Cột *Yêu cầu thanh toán* hiện số yêu cầu đã lập. Mỗi kỳ chỉ một yêu cầu đang hiệu lực (bị từ chối hoặc huỷ thì lập lại được). Khi yêu cầu được duyệt và **lập phiếu chi / chi tiền gửi**, kỳ tự chuyển sang **đã trả** kèm số phiếu.

Đánh dấu đã trả bằng tay chỉ là ghi nhận trên lịch. Không đi qua yêu cầu thanh toán thì việc chi tiền vẫn lập **phiếu chi / chi tiền gửi** như bình thường (chọn hợp đồng ở dòng phiếu để chi phí, công nợ theo được hợp đồng).

## Một màn cho mọi loại hợp đồng

<!-- [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — tài liệu 30 GĐ2 (đóng góp) -->

- **Danh mục › Hợp đồng** liệt kê mọi loại (mua, bán, dịch vụ, thuê, trưng bày, sàn TMĐT…); **Mua hàng › Hợp đồng mua hàng (MH29)** mở cùng màn, chỉ loại Mua hàng hoá. Cùng một dữ liệu.
- Thẻ trên danh sách: Tất cả · Nháp · Đang hiệu lực · Sắp hết hạn (30 ngày) · Hết hạn · Đã thanh lý; lọc theo loại, đối tác.
- Thêm hợp đồng: chọn **Loại hợp đồng** trước — các bước, ô hiện theo loại (Danh mục › Loại hợp đồng):
  - có dòng mặt hàng → bước *Hàng hoá theo hợp đồng*; hợp đồng mua hàng hoá → *Giá mua và chính sách*, *Chứng từ và công nợ*;
  - có kỳ thanh toán → bước **Kỳ thanh toán** (chia đều nhanh theo số kỳ, kỳ đã trả giữ nguyên);
  - có cọc / gia hạn → ô *Tiền đặt cọc*, *Tự gia hạn*, *Báo trước (ngày)* ở bước Điều khoản;
  - trường riêng của loại (vd Địa điểm thuê, Nền tảng sàn) ở khối *Thông tin riêng*.
- Ô mới: **Đơn vị ký**, **Người phụ trách**, **Kiểu giá trị** (dự kiến: chỉ cảnh báo khi vượt · hạn mức cứng: chặn chứng từ vượt), **Đổi trả tối đa %** và **trong (ngày)**, **Điều khoản khác** (thêm từng dòng tiêu đề + nội dung).
- Loại hợp đồng không đổi được sau khi ghi; cần loại khác thì lập hợp đồng mới.

## Duyệt hợp đồng

<!-- [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — tài liệu 30 GĐ3 (đóng góp) -->

- Hợp đồng mới ghi ở **Nháp**. Ghi xong bấm **Gửi duyệt** → *Chờ duyệt* (không sửa được nữa).
- Người có quyền duyệt (chủ đơn vị, kế toán trưởng) bấm **Duyệt** → *Đang hiệu lực*, hoặc **Từ chối** (ghi lý do) → về Nháp, người lập thấy lý do để sửa rồi gửi lại.
- Không tự duyệt hợp đồng mình gửi (trừ chủ đơn vị). Người có quyền duyệt ghi thẳng *Đang hiệu lực* được khi thêm / sửa.
- **Huỷ hợp đồng** (nháp hoặc chờ duyệt, ghi lý do). Hợp đồng đã duyệt không huỷ — dùng **Thanh lý**.
- Đơn đặt, phiếu nhập… chỉ lập theo hợp đồng **đã duyệt**, **còn hiệu lực ở ngày phiếu** (chưa tới ngày hiệu lực hoặc đã hết hạn thì báo lỗi rõ).

## Phụ lục, điều chỉnh

<!-- [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — tài liệu 30 GĐ4 (đóng góp) -->

Hợp đồng đã duyệt chỉ điều chỉnh thời hạn, giá trị, thanh toán, điều khoản bằng **phụ lục** (bước *Phụ lục, điều chỉnh*): lập → gửi duyệt → duyệt thì áp vào hợp đồng. Ghi chú, hàng hoá, tệp, thanh lý vẫn sửa trực tiếp.

## Đăng ký thực hiện hợp đồng

<!-- [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — tài liệu 30 GĐ5 (đóng góp) -->

Loại hợp đồng có *đăng ký áp dụng* (mua hàng hoá, bán, dịch vụ, vận chuyển, trưng bày, sàn, hợp tác) có thêm bước này: HO đặt khung, từng đơn vị đăng ký giá trị phân bổ, hạn mức công nợ (tuần / tháng), chính sách — HO duyệt.

## Phiếu mua theo hợp đồng, mua lẻ

<!-- [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — tài liệu 30 GĐ6 (đóng góp) -->

- Bật ở **Cài đặt mua hàng (MH12)**: *Mọi phiếu mua phải theo hợp đồng*. Phiếu mới phải chọn hợp đồng; phiếu cũ không hợp đồng giữ nguyên, hiện *Lịch sử (trước chuyển đổi)*.
- Mua không có hợp đồng khung: bấm **Mua hàng phát sinh** cạnh ô hợp đồng — dùng hồ sơ mua hàng phát sinh đã duyệt của NCC (HO có thể lập sẵn theo chi nhánh, thời hạn, giá trị). Chưa có thì lập `ML-<mã NCC>-<năm>` và gửi duyệt; người không có quyền duyệt chờ duyệt xong mới lập phiếu.
- Hợp đồng hết hạn: không lập đơn đặt / nhập mới, nhưng vẫn trả tiền, trả hàng, nhập theo đơn đã đặt.
- Phiếu ghi **phiên bản hợp đồng** lúc lập (1 + số phụ lục đã duyệt).
- Hợp đồng ghi chi nhánh áp dụng / có đơn vị đăng ký: chỉ các đơn vị đó lập phiếu theo hợp đồng, trong thời gian đăng ký.
- Hạn mức của đơn vị đăng ký hiện ở phần hạn mức của phiếu: **công nợ** (dư nợ), **mua hàng / kỳ** (tuần, tháng, quý), **đặt hàng**; hợp đồng *Hạn mức cứng* thêm **giá trị hợp đồng**. Vượt thì xử lý như hạn mức hiện có.
- MH12 có ngưỡng: hợp đồng từ X đ trở lên chỉ chủ đơn vị duyệt (0 = không áp).

## Kiểm soát 3 mức, rà soát trước chuyển đổi

<!-- [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — tài liệu 30 GĐ6.3 (đóng góp) -->

- **Cài đặt mua hàng (MH12) › Quy tắc kiểm soát**: mỗi quy tắc chọn *Không kiểm* · *Cảnh báo* (hiện ở Kiểm tra của phiếu, ghi nhật ký kiểm) · *Chặn duyệt* (phiếu vẫn lưu Nháp). Quyền, kho, bút toán, hiệu lực hợp đồng luôn kiểm.
- **MH36 Rà soát phiếu mua theo hợp đồng**: xem số phiếu vi phạm từng quy tắc, nguyên nhân, mở phiếu. Làm theo thứ tự: rà soát → chuẩn hoá dữ liệu → Cảnh báo → Chặn.
- Phụ lục tính từ **ngày hiệu lực**: phiếu trước ngày đó vẫn theo điều khoản cũ.
- Hồ sơ mua hàng phát sinh: HO khai *Hạn mức mỗi giao dịch* và đăng ký theo đơn vị (hạn mức mua / kỳ); shop dùng nhiều lần, vượt khung thì duyệt ngoại lệ.

## Kỳ thanh toán: nghiệm thu, đối soát, cọc

<!-- [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — tài liệu 30 GĐ9 (đóng góp) -->

- Bước **Kỳ thanh toán**: mỗi kỳ chưa trả có nút **Lập yêu cầu TT** (yêu cầu thanh toán CN05). Số yêu cầu đã lập hiện ngay ở kỳ.
- Loại có **nghiệm thu** (dịch vụ, vận chuyển, trưng bày, marketing): bấm **Nghiệm thu**, ghi số biên bản — chưa nghiệm thu thì không lập được yêu cầu thanh toán.
- Loại có **đối soát** (sàn TMĐT, hợp tác): bấm **Đối soát**, nhập doanh thu, phí (gợi ý theo % phí trong Thông tin riêng của hợp đồng), khấu trừ khác → còn thu.
- Thuê có cọc: khi sửa kỳ bấm **Kỳ đặt cọc** để thêm kỳ đúng tiền cọc.

## Khai là dùng: giá, hạn mức, đổi trả

<!-- [2026-11-30 12:30 AM Nguyễn Văn Thủy] HD — tài liệu 30 GĐ11 (đóng góp) -->

Mỗi thứ khai **một nơi**, và ô nào trên hợp đồng cũng được phần mềm dùng.
- **Giá mua:** khai ở Thêm mặt hàng (bước Khai báo giá mua) mà NCC có hợp đồng đang hiệu lực → cột **Hợp đồng** tự chọn hợp đồng đó, giá gắn hợp đồng, mã tự vào hàng hoá hợp đồng. Nhà cung cấp chưa ký hợp đồng → giá "chưa theo hợp đồng"; lập hợp đồng sau thì ở bước **Giá mua và chính sách** bấm **Đưa N mã vào hợp đồng** (giá giữ nguyên, không khai lại).
- **Hạn mức công nợ:** một ô **Hạn mức công nợ** ở bước Điều khoản — gõ số rồi Ghi. Chia cho chi nhánh ở bước **Đăng ký thực hiện**; hạn mức đơn vị không vượt số cả hợp đồng.
- **Đổi trả:** *tối đa % giá trị* (vượt → cảnh báo / chặn) và *trong N ngày* (phiếu trả quá N ngày kể từ phiếu nhập gốc → cảnh báo / chặn). Mức ở Cài đặt mua hàng (MH12).
- **Báo trước (ngày)** (hợp đồng có gia hạn): việc cần làm báo sắp hết hạn trước số ngày này (trống = 30).
- **Điều khoản khác:** văn bản ghi trên hợp đồng (giao hàng, phạt, lãi chậm, người ký…), không tác động tính toán. Hợp đồng cũ có các ô này thì nội dung tự hiện thành dòng Điều khoản khác.
- **Đăng ký đơn vị:** **Hạn thanh toán (ngày)** của đăng ký đã duyệt là hạn trả của phiếu chi nhánh đó (cùng cách tính ngày như điều khoản hợp đồng, chỉ đổi số ngày); trống = theo hợp đồng. Hạn mức mua / kỳ, đặt hàng ở nút **+ Hạn mức mua / đặt hàng**.
- **Hồ sơ NCC (MH01):** ô *Giá mua đã khai* báo số mã chưa theo hợp đồng (bấm để đưa vào); thẻ *Giao dịch ngoài hợp đồng* có nút **Đưa N mã vào hợp đồng** khi NCC có hợp đồng đang hiệu lực; *Hạn mức công nợ chung* là một ô nhập thẳng.

## Trang hợp đồng: 3 thẻ

<!-- [2026-11-30 02:30 AM Nguyễn Văn Thủy] HD — tài liệu 30 GĐ13 (đóng góp) -->

- **Hợp đồng**: thông tin chung · thanh toán & công nợ · đổi trả · thoả thuận bổ sung · tệp hợp đồng.
- **Giá và chính sách**: hàng hoá theo hợp đồng, bảng giá mua, chính sách (hợp đồng dịch vụ / thuê: *Kỳ thanh toán*).
- **Chi nhánh**: chi nhánh được mua theo hợp đồng và đăng ký của từng chi nhánh (HO duyệt).
- Nháp: **Sửa** → **Ghi** → **Gửi duyệt**. Đã duyệt: **Điều chỉnh** → sửa → **Ghi** → bảng *Trước / Sau*, chọn *Hiệu lực từ*, ghi *Lý do* → **Gửi duyệt** (thành phụ lục; duyệt xong mới áp, phiếu trước ngày hiệu lực giữ nội dung cũ).
- **Thực hiện hợp đồng ›**: đơn, phiếu nhập, trả hàng, thanh toán theo hợp đồng và công nợ. Menu **⋯**: Nhân bản, Lịch sử điều chỉnh, Nhật ký, Thanh lý.
