# Bổ sung kiểm soát: mười nhóm KT-01 tới KT-10
<!-- [2026-12-20 11:45 PM Nguyễn Văn Thủy] BIZ-SPEC — bổ sung KT-01..KT-10 cho vận hành chuỗi và không gian làm việc (đóng góp, chờ chủ dự án duyệt) -->

Viết cho BA, dev bốn lane và chủ dự án. Rà trên `main` ở `575e0f660` (20/12/2026 23:05 +0700). Tài liệu này bổ sung cho [vận hành chuỗi](van-hanh-chuoi.md) và [không gian làm việc](../khong-gian-lam-viec/khong-gian-lam-viec.md). Nó không thay mã FR, UAT, BL đã duyệt.

**Cách đọc.**
- Ca nghiệm thu mới mang mã `KTxx-Cn` và có trạng thái **đề xuất**. Chủ dự án duyệt thì người giữ việc chuyển ca vào bảng "Ca nghiệm thu riêng" của lane mình. Tới lúc đó scoreboard mới tính.
- Cột "Việc" chỉ ra BL hiện có sẽ nhận ca. Không mở BL mới.
- Mọi ca ở đây đều **NOT_TESTED**, vì chưa có mã để chạy.
- Phần mềm hiện tại được đo ở [ma trận hiện trạng](MA-TRAN-HIEN-TRANG.md) và [hiện trạng không gian làm việc](../khong-gian-lam-viec/HIEN-TRANG.md).

**Ranh giới.**
- OpenSilk cung cấp: cây tổ chức, ghế, thẩm quyền, audit, Web Shell, vòng đời phiếu dở, task, sync, chống xử lý lặp.
- Open-Kế toán đặc tả: ai thao tác được chứng từ nào, ở phía nào, trong kỳ nào, và cách kiểm lại số.
- Mỗi nhóm có bảng "Ranh giới" nêu: mã đã có, phần tái dùng, phần tích hợp, phần lõi cần bổ sung.
- Không sửa repo OpenSilk. Không tạo engine trùng. Không mở đường ghi sổ mới.

## Tóm tắt

| Nhóm | Vấn đề chính | Mâu thuẫn hoặc khoảng trống phát hiện | Việc nhận | Lane | Chặn bởi |
|---|---|---|---|---|---|
| KT-01 | Phiếu dở khi nhân sự vắng | INV07 nói "trừ người được giao", Q-13 cho kế toán trưởng mở mà không cần giao | BL-24, BL-29 | 2, 4 | L1-12, Δ3 |
| KT-02 | Mất mạng, máy dùng chung | EX15 giữ phiếu trên máy, R22 dọn máy khi kết phiên: bản chưa đồng bộ thì làm gì chưa có quyết định | BL-20, BL-24 | 2 | L1-12; **Q-17 mới** |
| KT-03 | Đồng thời, gửi lại | Chỉ S048-23 T3 và BL-19 (gửi trùng mã) có ca hai phiên; gửi trùng mã còn đỏ | Nhiều BL | 1–4 | Lõi chống xử lý lặp |
| KT-04 | Một hồ sơ nhiều phát hiện | R02 "một chứng từ, một hồ sơ" chưa nói hồ sơ có nhiều phát hiện | BL-05 | 4 | L1-07, L1-09 |
| KT-05 | Độ đủ và tin cậy dữ liệu | R01 có tám trạng thái số nhưng chưa định nghĩa mẫu số "số giao dịch dự kiến" | BL-08, BL-14, BL-01 | 4 | Hợp đồng open-pos (L1-13) |
| KT-06 | Tái cấu trúc tổ chức | M02 chỉ có ca đổi chi nhánh một cửa hàng | BL-15 | 4 | Không |
| KT-07 | Quyền, chống gian lận | Q-11 đếm việc mọi ghế: chưa nói chống trùng khi cùng người đủ quyền ở hai ghế | BL-16, BL-04, BL-13, BL-17 | 1, 3, 4 | Δ1, Δ2, Δ3, L1-06 |
| KT-08 | Khoá kỳ liên đơn vị | Q-06 nói chặn và cảnh báo trong một đơn vị, chưa nói giao dịch hai đơn vị mà một bên đã khoá | BL-11, BL-12 | 4 | BL-02 ✅, BL-08 |
| KT-09 | Khung chứng từ dùng chung | UAT73 mới bấm được với phiếu chuyển kho | BL-27 | 3 | S047-49, BL-19 |
| KT-10 | Điều tra, truy vết | Hành trình BL-19 dừng ở chứng từ; chưa nối tới ghế, quyền lúc ký, hồ sơ | BL-19 (đã xong phần chứng từ), BL-14, BL-16 | 3, 4 | Δ3 |

## KT-01 · Phiếu dở khi nhân sự vắng mặt

**Mâu thuẫn.**
- INV07: "không ai đọc được phiếu dở của người khác, trừ người đang được giao".
- Q-13 (đã chốt): "kế toán trưởng mở được, phải ghi lý do". Như vậy là kế toán trưởng mở mà chưa ai giao.
- Đề xuất sửa INV07: *"Không ai đọc được nội dung phiếu dở của người khác, trừ (a) người đang được giao, hoặc (b) kế toán trưởng mở khẩn có ghi lý do theo Q-13 trong phạm vi bộ sổ và đơn vị của mình. Mỗi lần đọc đều ghi nhật ký."*
- Chủ dự án duyệt câu chữ. Q-13 không đổi.

**Bốn quyền tách nhau.** Việc xem không làm đổi chủ phiếu.

| Quyền | Ai | Thấy gì | Đổi chủ phiếu |
|---|---|---|---|
| Thấy có phiếu | Quản lý trực tiếp của chủ phiếu | Loại phiếu, giờ lưu cuối, đơn vị. Không thấy số tiền, đối tác, dòng hàng | Không |
| Xem khẩn | Kế toán trưởng trong phạm vi, có lý do | Toàn bộ nội dung, chỉ đọc | Không |
| Giao | Kế toán trưởng | Giao cho người làm được đúng bước (R20) | Chỉ khi người nhận bấm nhận |
| Sửa | Chủ phiếu, hoặc người đã nhận | Sửa và ghi | Có, sau khi nhận |

**Nhật ký** (chỉ thêm, theo INV11): người, ghế, máy, thời điểm, lý do, mã phiếu dở, thao tác (xem, giao, nhận, từ chối).

| Ca | Tình huống | Kết quả mong đợi | Việc | Lane |
|---|---|---|---|---|
| KT01-C1 | Kế toán trưởng mở phiếu của thủ kho nghỉ ốm, ghi lý do | Xem được, chỉ đọc; nhật ký có đủ năm trường; chủ phiếu không đổi | BL-24 | 2 |
| KT01-C2 | Mở khẩn, để trống lý do | Từ chối; không lộ dòng nào của phiếu, kể cả qua API | BL-24 | 2 |
| KT01-C3 | Kế toán trưởng chi nhánh A mở phiếu của nhân viên chi nhánh B | Từ chối vì sai đơn vị; nói rõ phạm vi | BL-24 | 2 |
| KT01-C4 | Mở phiếu dở thuộc bộ sổ khác | Từ chối vì sai bộ sổ | BL-24 | 2 |
| KT01-C5 | Đang xem khẩn, bấm Ghi hoặc gọi API ghi | Từ chối: chỉ có quyền xem; phải giao rồi người nhận bấm nhận | BL-24 | 2 |
| KT01-C6 | Quản lý trực tiếp mở danh sách | Chỉ thấy loại phiếu, giờ lưu; API cũng không trả nội dung | BL-24 | 2 |
| KT01-C7 | Tra nhật ký sau 3 lần xem, 1 lần giao | Đủ 4 dòng, không sửa hay xoá được | BL-29 | 4 |

**Ranh giới.**
- Đã có: vòng đời phiếu dở của PHASE-047 (bản nháp), nhật ký ghế, máy (BL-29, chờ Δ3).
- Lõi cần thêm: quyền "xem khẩn có lý do" là một thẩm quyền riêng, không phải quyền đọc chung.
- Open-Kế toán: lý do bắt buộc và phạm vi bộ sổ.
- Đầu vào: mã phiếu dở, ghế, lý do. Đầu ra: nội dung chỉ đọc kèm mã nhật ký. Lỗi: `KHONG_PHAM_VI`, `THIEU_LY_DO`, `CHI_XEM`.

## KT-02 · Mất mạng, phiếu dở và máy dùng chung

**Luồng cần vẽ** (đặt vào hình W06 khi dựng lại prototype):

```
Nhập phiếu ─► mất mạng ─► lưu trên máy, khoá theo người (EX15)
   ─► hết ca bán BH15 (không phải kết phiên workspace) ─► người khác đăng nhập cùng máy
   ─► người sau KHÔNG thấy gì của người trước (R22, BL-20)
   ─► người cũ đăng nhập lại có mạng ─► kiểm quyền, kỳ, chứng từ gốc ─► đẩy lên hoặc hỏi
```

**Hai việc phải tách:**
- **Kết ca bán (BH15):** chốt tiền và hàng của ca. Không đụng thẻ hay phiếu dở.
- **Kết phiên workspace:** dọn thẻ, phiếu dở, bộ lọc khỏi máy (R22).

Một người kết ca xong vẫn có thể làm tiếp phiếu khác. Một người kết phiên thì không còn gì của họ trên máy.

**Khoảng trống phải chốt: Q-17 (mới).**
- R22 bảo dọn khỏi máy khi kết phiên.
- EX15 bảo giữ trên máy khi mất mạng.
- Bản chưa đồng bộ lúc kết phiên thì cả hai không nói.
- Đề xuất:
  - Không cho kết phiên khi còn bản chưa đồng bộ. Màn nêu số phiếu đang chờ đồng bộ.
  - Nếu người dùng vẫn bấm kết phiên, bản đó được mã hoá theo người và giữ lại máy tối đa 30 ngày (Q-12).
  - Người khác không mở được bản đó. Chỉ chính người đó đăng nhập lại mới đẩy lên được.
- Phụ thuộc lõi: kho lưu mã hoá trên trình duyệt và khoá theo người (L1-12).
- Người quyết: chủ dự án. Chặn: BL-24 phần ngoại tuyến. BL-20 không bị chặn.

**Trạng thái khi đồng bộ lại.** Kiểm quyền trước khi gửi, không dựa vào quyền lúc nhập.

| Tình huống | Màn hiện | Hành động được làm | Không được |
|---|---|---|---|
| Chứng từ gốc đã đổi (EX11) | "Đơn đặt ĐH-118 đã sửa lúc 14:02, 2 dòng khác" | Xem chỗ khác, nhận bản mới rồi ghi | Ghi đè bản mới |
| Kỳ đã khoá (EX12) | "Kỳ 11/2026 của CN Nghệ An đã khoá" | Lưu dở tiếp, hoặc đổi sang kỳ mở **do người dùng chọn** | Tự dời ngày, kho, kỳ, đơn vị |
| Quyền bị thu hồi | "Ghế Kế toán CN Phú Thọ hết hiệu lực lúc 18:00" | Giao cho người còn quyền (R20) | Gửi bằng quyền cũ |
| Máy chủ đã nhận, máy khách chưa nhận phản hồi | Hỏi lại máy chủ bằng mã gửi; thấy đã có thì báo "Đã ghi lúc …" | Mở chứng từ đã ghi | Gửi lần hai thành chứng từ thứ hai |
| Phiếu sắp hết hạn lưu | Từ ngày 23 kể từ lần lưu cuối: "Còn 7 ngày" | Mở, lưu lại (tính lại 30 ngày) hoặc bỏ | Xoá âm thầm |
| Hết hạn 30 ngày | Phiếu rời danh sách, nhật ký ghi "hết hạn" | Không | Mất mà không có dòng nhật ký |

| Ca | Kết quả mong đợi | Việc | Lane |
|---|---|---|---|
| KT02-C1 | Mất mạng lúc nhập, hết ca, người B đăng nhập: B không thấy thẻ, phiếu, bộ lọc của A (đo bằng `do-phieu-do.mjs` trên bản có máy chủ) | BL-20 | 2 |
| KT02-C2 | A đăng nhập lại, có mạng: phiếu đẩy lên đúng một lần, đúng ngày, kho, kỳ lúc nhập | BL-24 | 2 |
| KT02-C3 | Máy chủ đã nhận nhưng mất phản hồi, máy khách gửi lại: vẫn một chứng từ, một lần ghi sổ | BL-24 | 2 |
| KT02-C4 | Kỳ khoá trong lúc mất mạng: không tự dời ngày, màn nêu kỳ | BL-24 | 2 |
| KT02-C5 | Quyền bị thu hồi trong lúc mất mạng: gửi lại bị từ chối, phiếu còn nguyên | BL-24, BL-26 | 2 |
| KT02-C6 | Phiếu lưu cuối 31 ngày trước: không còn trong danh sách, có dòng nhật ký hết hạn; ngày 23 có nhắc | BL-24 | 2 |
| KT02-C7 | Kết ca bán BH15 không đóng thẻ, không dọn phiếu dở | BL-20 | 2 |

## KT-03 · Thao tác đồng thời và gửi lại

**Cách viết mỗi ca.**
- Dùng hai phiên trở lên (hai token, hai ghế), chạy trên API và cơ sở dữ liệu thử riêng (cổng 5435). Không dùng bản cài thật.
- Ghi đủ: trạng thái đầu, người và ghế của từng phiên, thứ tự thao tác, điểm giao nhau, kết quả từng phiên, dữ liệu cuối, số lần ghi, số bút toán, dòng nhật ký.
- Kết quả nút bấm trên màn không phải là bằng chứng.

| Ca | Tình huống | Trạng thái đầu | Kết quả mong đợi | Bằng chứng hiện có | Kết quả | Việc | Lane |
|---|---|---|---|---|---|---|---|
| KT03-C01 | Hai thủ kho cùng nhận hai hộp cuối của một phiếu | Xuất 100, đã nhận 98 | Một phiên nhận 2; phiên kia bị từ chối "vượt số còn chờ"; tổng nhận 100, một phiếu nhập | BL-19 có ca nhận quá trong **một** phiên | NOT_TESTED | BL-19 (bổ sung) | 3 |
| KT03-C02 | Hai người cùng duyệt một chứng từ | Phiếu chờ duyệt | Một lần duyệt; phiên sau thấy "đã duyệt bởi …"; một dòng nhật ký duyệt | — | NOT_TESTED | BL-04 | 4 |
| KT03-C03 | Hai kế toán cùng ghép một giao dịch ngân hàng | Hai bill chờ | Một lần tiền về; phiên sau bị từ chối | S048-23 nghiệm thu T3 "hai người lưu cùng lúc chỉ một người được" (lane 1, #2229) | Theo PHASE-048 | BL-18 | 3 |
| KT03-C04 | Hai nhân viên cùng nhận một việc độc quyền | Việc giao cho ghế | Một người nhận; người kia thấy "đã có người nhận" | — | NOT_TESTED | BL-05 | 4 |
| KT03-C05 | Hai người cùng đóng một hồ sơ ngoại lệ | Hồ sơ đã kiểm lại đạt | Một lần đóng; không có hai bản ghi đóng | — | NOT_TESTED | BL-05 | 4 |
| KT03-C06 | Quyền bị thu hồi trong lúc duyệt | Phiên A mở phiếu; quản trị thu hồi ghế | Lệnh duyệt của A bị từ chối ở máy chủ (EX10) | KW66b trên prototype, không phải API | NOT_TESTED | BL-16, L2-01 | 4, 2 |
| KT03-C07 | Đơn vị khoá kỳ trong lúc ghi | A đang ghi, B khoá kỳ | Hoặc A ghi trước khoá, hoặc bị từ chối. Không có chứng từ lọt vào kỳ đã khoá sau thời điểm khoá | BL-19 có ca đảo trong kỳ khoá, **tuần tự** | NOT_TESTED | BL-11 | 4 |
| KT03-C08 | Hai người cùng phân bổ chi phí | Một khoản chờ phân bổ | Một lần phân bổ; tổng phân bổ không vượt khoản gốc | — | NOT_TESTED | BL-10 | 3 |
| KT03-C09 | Hai người cùng lập hoặc duyệt một bộ BCTC | Kỳ đã khoá đủ | Một lần lập mới tăng số lần lập; bộ đã duyệt không bị ghi đè | — | NOT_TESTED | BL-12 | 4 |
| KT03-C10 | Một bill gửi lại qua nhiều nguồn (phiếu bán và phiếu thu; POS gửi lại) | Bill 400.000 | Tiền ghi đúng một lần (D10, R12) | D10 tái hiện được ghi 800.000; BL-19 ca "gửi trùng mã" đỏ `[lỗ còn]` | **FAIL** (D10) | BL-03 | 1 |

**Phát hiện mới (đã báo lane 1).**
- Cổng nạp chứng từ coi cặp cùng `docKey` và `version` nhưng khác nội dung là `unchanged`. Nó không từ chối và không cảnh báo.
- Đây là điểm vào của KT03-C10 khi nguồn gửi lại với nội dung khác.
- Ca `[lỗ còn]` trong `bl-19-hanh-trinh-chuyen-kho.test.ts` giữ nguyên hiện trạng cho tới khi lõi sửa.

**Ranh giới.**
- Lõi lo khoá lạc quan theo phiên bản, khoá chống xử lý lặp theo khoá gửi, và hàng việc độc quyền.
- Open-Kế toán lo quy tắc nghiệp vụ: cái gì được coi là "cùng một lần".
- Ví dụ: cùng mã thanh toán thì là cùng lần (R12). Cùng phiếu chuyển thì không nhận vượt số đã xuất.

## KT-04 · Một hồ sơ, nhiều phát hiện

**Giữ R02** (một chứng từ, một hồ sơ đang mở) để chống trùng hồ sơ. Bổ sung: *một hồ sơ có nhiều phát hiện; mỗi phát hiện đóng riêng; hồ sơ đóng khi mọi phát hiện đã đóng.*

**Ví dụ CK2600128** (xuất 100 hộp từ kho HO sang CH Sơn Dương):

| # | Phát hiện | Loại | Mức | Nguồn | Dòng | Ghế phụ trách | Hạn | Bằng chứng cần |
|---|---|---|---|---|---|---|---|---|
| 1 | Thiếu 2 hộp | Lượng | Cao | Phiếu nhập NK-052 | Dòng 1 | Cửa hàng trưởng Sơn Dương | 2 ngày | Biên bản đếm, ảnh tem |
| 2 | Sai lô 3 hộp (gửi L-0912, nhận L-0915) | Lô | Trung bình | Dòng lô xuất và nhận | Dòng 1 | Thủ kho HO | 2 ngày | Ảnh nhãn lô |
| 3 | Chênh giá vốn sau tính lại (100.000 → 105.000) | Giá trị | Thấp | Sự kiện giá vốn kỳ | Dòng 1 | Kế toán kho | Cuối kỳ | Bảng tính giá |
| 4 | Nhận chậm 5 ngày | Thời gian | Thấp | Ngày xuất, ngày nhận | Phiếu | Cửa hàng trưởng | 1 ngày | Giải trình |
| 5 | Người lập tự duyệt xuất | Quyền | Cao | Nhật ký duyệt | Phiếu | Kiểm soát nội bộ | 1 ngày | Nhật ký ghế lúc ký |

**Quy tắc bổ sung.**
1. **Ba vai tách nhau:**
   - người giữ hàng: thủ kho, cửa hàng trưởng;
   - người thực hiện: người lập phiếu, người nhận;
   - người chịu trách nhiệm: ghế phụ trách phát hiện.
   Một người có thể giữ nhiều vai, nhưng không tự kiểm lại phần mình giải trình (R04).
2. **Tính lại giá không mở hồ sơ mới.**
   - Giá đổi thì cập nhật số của phát hiện #3 trên chính hồ sơ đang mở.
   - Kết quả kiểm lại cũ của #3 chuyển thành "hết hiệu lực vì nguồn đổi", kèm phiên bản giá cũ và mới.
3. **Đóng một phát hiện không đóng cả hồ sơ.** Hồ sơ đóng khi phát hiện cuối cùng đóng (R03 áp cho từng phát hiện).
4. **Kiểm lại bị vô hiệu khi nguồn đổi:**
   - các trường hợp: chứng từ gốc có phiên bản mới, có phiếu nhận tiếp, có biên bản mới, hoặc giá tính lại;
   - xử lý: phát hiện liên quan về "Chờ kiểm lại", giữ dấu vết lần kiểm cũ.
5. **Mở lại phát hiện:**
   - điều kiện: nguồn đổi sau khi đóng, hoặc người kiểm phát hiện sai;
   - mở lại phải có lý do;
   - ghế mở lại khác ghế đã giải trình.
6. **Ghế trống** (Q-01 chưa chốt, không chặn):
   - phát hiện vẫn tạo và vẫn đếm;
   - trạng thái là "Chờ người nhận" cùng tên ghế trống;
   - không tự chuyển cấp cho tới khi Q-01 chốt;
   - chỉ có chính sách chuyển cấp là phải chờ Q-01.

| Ca | Kết quả mong đợi | Việc | Lane |
|---|---|---|---|
| KT04-C1 | CK2600128 sinh một hồ sơ với 5 phát hiện, không phải 5 hồ sơ | BL-05 | 4 |
| KT04-C2 | Tính giá lần 2: vẫn một hồ sơ; phát hiện #3 đổi số, lần kiểm cũ hết hiệu lực | BL-05 | 4 |
| KT04-C3 | Đóng #1 và #4: hồ sơ vẫn mở với 3 phát hiện | BL-05 | 4 |
| KT04-C4 | Người giải trình #2 bấm kiểm lại #2: từ chối (R04) | BL-05 | 4 |
| KT04-C5 | Nhận tiếp 2 hộp sau khi #1 đã đóng: #1 mở lại, có lý do tự sinh "nguồn đổi: NK-052:2" | BL-05 | 4 |
| KT04-C6 | Ghế phụ trách #5 trống: phát hiện ở trạng thái "Chờ người nhận", không biến mất khỏi đếm | BL-05 | 4 |

**Ranh giới.**
- Lõi: `entity_tasks` với giao theo ghế và hạn (Δ4, L1-07), các bước workflow có bằng chứng bắt buộc (L1-09).
- Open-Kế toán: danh mục loại phát hiện, mức độ, quy tắc vô hiệu khi nguồn đổi.
- Lõi chưa có khái niệm "nhiều phát hiện trong một hồ sơ". Đề xuất lane 1 xem ở L1-09: dùng task con hoặc dòng phát hiện trong bảng module.

## KT-05 · Độ đủ và tin cậy của dữ liệu

**Tám trạng thái của một ô số.** Mở rộng R01. Mỗi ô số hiện đúng một trạng thái, không bao giờ hiện 0 thay cho trạng thái khác.

| Trạng thái | Nghĩa | Hiện | Ví dụ |
|---|---|---|---|
| 0 thật | Có nguồn, đủ, tổng bằng 0 | `0` | Ca có bán, hoàn hết |
| Không phát sinh | Có nguồn, không có giao dịch | `—` kèm chú "không phát sinh" | Cửa hàng đóng cửa ngày lễ, đã gửi ca rỗng |
| Thiếu nguồn | Dự kiến có mà chưa nhận | "Chưa nhận" | CH Đoan Hùng chưa gửi ca |
| Chưa có giá | Có lượng, chưa có giá vốn | "Chưa có giá" (D1) | Hàng mới chưa tính giá |
| Không có quyền | Người xem không được xem | "Không có quyền", không có số | Thủ kho xem công nợ |
| Bị che | Được xem lượng, không xem giá | "•••" ở cột giá; tổng cũng che | Thủ kho xem HH01 (BL-13) |
| Dữ liệu cũ | Đủ nhưng lần cập nhật quá hạn | Số kèm "cập nhật 26 giờ trước" | Đồng bộ dừng |
| Lỗi nguồn | Nguồn trả lỗi | "Lỗi nguồn", nút thử lại | API 500 |

**Mẫu số "số giao dịch dự kiến".** Lần online cuối không đủ để coi là đủ dữ liệu.
- **Ca bán:** dự kiến = số ca đã mở trên POS (open-pos gửi sự kiện mở ca). Đã nhận = số ca đã chốt và gửi.
  - Chưa có sự kiện mở ca (hợp đồng L1-13) thì mẫu số dùng lịch mở cửa của cửa hàng, và ghi rõ "ước theo lịch".
- **Tiền:** dự kiến = tổng thu ca theo POS. Đã nhận = phiếu nộp đã xác nhận cộng tiền đang đi.
- **Kho:** dự kiến = số phiếu xuất có đích là cửa hàng. Đã nhận = số phiếu nhận, kể cả nhận thiếu.
- **Công nợ:** dự kiến = số cặp đơn vị có phát sinh. Đã khớp = số cặp không còn chứng từ lệch (BL-02).
- **Chưa biết số dự kiến:** hiện "Chưa xác định mẫu số", không hiện %.

**Mockup ma trận** (bổ sung M01 và W01 khi dựng lại prototype; số giả lập):

| Cửa hàng | POS | Tiền | Kho | Công nợ | Lần gửi cuối | Chênh | Người xử lý | Trạng thái |
|---|---|---|---|---|---|---|---|---|
| 695 cửa hàng | Đủ | Đủ | Đủ | Khớp | ≤ 2 giờ | 0 | — | Đủ |
| CH Đoan Hùng | Chưa nhận 1 ca | — | Đủ | Khớp | 19/12 21:10 | Chưa xác định | CHT Đoan Hùng | Chưa gửi |
| CH Thanh Ba | Chưa nhận 2 ca | — | Đủ | Khớp | 18/12 22:05 | Chưa xác định | CHT Thanh Ba | Chưa gửi |
| CH Sơn Dương | Đủ | Thiếu 10.000 | Đủ | Khớp | 19/12 22:00 | −10.000 | KT chi nhánh | Thiếu tiền |
| CH Lâm Thao | Đủ | Đủ | Thiếu 1 phiếu nhận | Khớp | 19/12 22:00 | 2 hộp | Thủ kho | Thiếu phiếu kho |
| CH Việt Trì 3 | Đủ | Đủ | Đủ | Đang đối soát | 19/12 22:00 | 400.000 | KT nội bộ | Đang đối soát |
| **700** | **698 / 700** | **699 / 700** | **699 / 700** | **699 / 700** | | | | **695 đủ** |

| Ca | Kết quả mong đợi | Việc | Lane |
|---|---|---|---|
| KT05-C1 | Ma trận 700 cửa hàng ra đúng 695 / 2 / 1 / 1 / 1; mỗi nhóm bấm vào ra đúng số dòng | BL-08 | 4 |
| KT05-C2 | Đoan Hùng gửi bù ca: chuyển sang "Đủ", tổng doanh thu chuỗi tăng đúng số ca đó, không cộng hai lần | BL-08 | 4 |
| KT05-C3 | Đoan Hùng gửi lại cùng ca lần hai: không đổi tổng (KT03-C10) | BL-08, BL-03 | 4, 1 |
| KT05-C4 | Chỉ số trên M01 bằng tổng danh sách chi tiết cùng phạm vi, kỳ (INV09) | BL-14 | 4 |
| KT05-C5 | Tám trạng thái: mỗi trạng thái có một ô mẫu, không ô nào hiện 0 thay trạng thái khác | BL-01, BL-14 | 4 |
| KT05-C6 | Nguồn trả 403 thì hiện "Không có quyền", không phải "Không có việc" (UAT34, D9) | BL-01 | 4 |

**Ranh giới.**
- Lõi: Sync, Outbox/Inbox, lần nhận cuối theo nguồn, Conformance và Reconciliation đang có.
- Open-Kế toán: định nghĩa mẫu số theo loại chứng từ, tám trạng thái ô số.
- Phụ thuộc open-pos: sự kiện mở ca và mã ca trên phiếu nộp (L1-13).

## KT-06 · Tái cấu trúc tổ chức

Nguyên tắc chung:
- Đổi cơ cấu theo ngày hiệu lực, có xem trước ảnh hưởng.
- Không tự sửa chứng từ hay sổ đã ghi.
- Báo cáo có hai góc nhìn:
  - **theo cơ cấu tại thời điểm phát sinh**: dùng cho kế toán và thuế, không đổi;
  - **theo cơ cấu hiện tại**: dùng cho quản trị, ghi rõ "theo cơ cấu ngày …".

| Ca | Tình huống | Xem trước phải nêu | Kết quả mong đợi | Việc | Lane |
|---|---|---|---|---|---|
| KT06-C01 | Chuyển 1 cửa hàng từ CN Phú Thọ sang CN Tuyên Quang từ 01/01/2027 | Quyền hiện tại, việc mở, hàng đi đường, công nợ nội bộ, giá vốn | Chứng từ 2026 vẫn thuộc Phú Thọ; từ 01/01 vào Tuyên Quang | BL-15 | 4 |
| KT06-C02 | Chuyển 50 cửa hàng cùng ngày | Tổng hợp theo nhóm ảnh hưởng, không 50 hộp thoại | Một lần duyệt; nhật ký từng cửa hàng | BL-15 | 4 |
| KT06-C03 | Tách CN Nghệ An thành hai chi nhánh | Công nợ nội bộ chia thế nào, đơn vị công nợ mới | Chặn ghi nếu đơn vị mới chưa khai đơn vị công nợ (R07) | BL-15 | 4 |
| KT06-C04 | Gộp hai chi nhánh | Cặp công nợ nội bộ giữa hai bên trở thành nội bộ một đơn vị | Không tự bù trừ (R06); nêu số dư phải xử lý | BL-15, L3-01 | 4, 3 |
| KT06-C05 | Đóng cửa hàng còn tồn và công nợ | Tồn, hàng đang đi tới, công nợ, ca chưa gửi | Không cho đóng tới khi tồn = 0 và không còn ca chưa gửi; công nợ chuyển theo biên bản | BL-15 | 4 |
| KT06-C06 | Chuyển cửa hàng khi hàng đang đi tới nó | Phiếu CK chưa nhận | Phiếu giữ đơn vị lúc xuất; bên nhận theo đơn vị tại ngày nhận; nêu rõ trên hành trình | BL-15, BL-19 | 4, 3 |
| KT06-C07 | Thay nhóm giá vốn giữa kỳ | Giá vốn kỳ hiện tại | Không cho đổi giữa kỳ; hiệu lực từ kỳ sau | BL-15 | 4 |
| KT06-C08 | Đổi đơn vị công nợ hoặc đơn vị kê khai thuế giữa kỳ | Công nợ, tờ khai | Hiệu lực từ kỳ sau; báo cáo cũ không đổi | BL-15 | 4 |
| KT06-C09 | Nhân viên chuyển đơn vị khi còn phiếu chờ duyệt | Phiếu chờ của họ | Phiếu ở lại ghế cũ (R05); người mới vào ghế nhận | BL-15, BL-17 | 4 |
| KT06-C10 | Nhân viên nghỉ việc còn phiếu dở | Phiếu dở | Theo KT-01: kế toán trưởng xem khẩn, giao cho người làm được | BL-24 | 2 |
| KT06-C11 | Ghế không còn ai đủ quyền | Việc mở, hồ sơ | Việc ở lại ghế trống, đếm "Chờ người nhận" (KT04-C6) | BL-17 | 4 |
| KT06-C12 | Báo cáo quý theo cơ cấu phát sinh và theo cơ cấu hiện tại | — | Hai bản ra hai số khác nhau, cùng tổng chuỗi | BL-14 | 4 |

**Ranh giới.**
- Lõi: cây tổ chức có phiên bản theo ngày, phạm vi ghế.
- Open-Kế toán đã có DM16, TI16 và đơn vị công nợ.
- Còn thiếu: xem trước ảnh hưởng cho nhiều đơn vị, và quy tắc đóng cửa hàng.

## KT-07 · Phân quyền và kiểm soát gian lận

| Ca | Tình huống | Kết quả mong đợi | Việc | Lane |
|---|---|---|---|---|
| KT07-C01 | Một người giữ ghế lập ở PT và ghế duyệt ở PT, lập rồi duyệt | Từ chối tự duyệt, kể cả qua ghế khác (R04, H4) | BL-04 | 4 |
| KT07-C02 | Uỷ quyền hết lúc 18:00 khi đang mở phiếu | Rời ghế, bỏ nút duyệt; API từ chối (EX10, UAT31) | BL-16, L2-01 | 4, 2 |
| KT07-C03 | Duyệt phiếu 60 triệu bằng uỷ quyền hạn mức 20 triệu | Từ chối, nêu hạn mức và người làm được | BL-16 | 4 |
| KT07-C04 | Chia phiếu 60 triệu thành 3 phiếu 20 triệu cùng người lập, nơi nhận, ngày | Theo Q-09 (đề xuất, chưa chốt): cộng dồn và chuyển cấp. Chưa chốt thì chỉ cảnh báo | BL-16 | 4 |
| KT07-C05 | Thu hồi quyền khi thẻ phiếu còn mở | Thẻ khoá, không tải nội dung; API từ chối (UAT69) | BL-26 | 2 |
| KT07-C06 | Cùng một việc đủ quyền ở hai ghế | Đếm ở cả hai ghế, nhưng **một** việc trong tổng "việc của tôi"; xử lý ở ghế này thì biến mất ở ghế kia | BL-17 | 4 |
| KT07-C07 | Thủ kho xem lượng: API, tổng cộng, tệp xuất, báo cáo, dashboard, ghi chú, thông báo đều không có giá | Không trường giá nào trong phản hồi JSON (không chỉ ẩn trên màn) | BL-13 | 3 |
| KT07-C08 | Người giải trình cũng là người xác nhận đã nhận đủ | Từ chối (R04) | BL-05 | 4 |
| KT07-C09 | Xét chữ ký theo quyền tại lúc ký; quyền đã bị thu hồi sau đó | Vẫn hợp lệ, hiện "đúng quyền lúc ký" | BL-16 | 4 |
| KT07-C10 | Chứng từ cũ không có bằng chứng thẩm quyền lúc ký | Hiện "Không kết luận được" (R11), không hiện "đúng" hay "sai" | BL-16 | 4 |

**Ghi chú.**
- Q-09 và mọi hạn mức chưa chốt chỉ là đề xuất. Ca KT07-C04 viết cả hai nhánh.
- Theo Q-11, đếm việc ở mọi ghế, nhưng ghi bằng đúng một ghế. Màn phải cho thấy đang dùng ghế nào để ghi.

**Ranh giới.** Δ1 (giờ phút uỷ quyền), Δ2 (người duyệt khác người lập), Δ3 (bằng chứng lúc ký) là của lõi, qua L1-02, L1-03, L1-05. Che trường `maskFields` qua L1-06. Open-Kế toán chỉ khai trường nào là giá.

## KT-08 · Khoá kỳ liên đơn vị và báo cáo tổng hợp

**Tình huống mẫu.**
- Nghệ An đã khoá tháng 11. Phú Thọ chưa khoá.
- Phú Thọ điều chỉnh một phiếu chuyển kho tháng 11 có bên nhận là Nghệ An.
- Hai bên phát sinh chênh lệch. HO đã lập, hoặc đã duyệt, bộ báo cáo tổng hợp tháng 11.

| Thao tác | Cho phép? | Điều kiện | Kỳ ghi nhận | Người duyệt | Ảnh hưởng |
|---|---|---|---|---|---|
| Phú Thọ sửa phía mình trong tháng 11 | Có | Kỳ Phú Thọ mở | 11/2026 phía Phú Thọ | KT Phú Thọ | Cặp Phú Thọ – Nghệ An thành "lệch, một phía đã khoá" |
| Ghi phía Nghệ An vào tháng 11 | **Không** | Kỳ đã khoá | — | — | Gợi ý: mở lại kỳ, hoặc ghi điều chỉnh ở kỳ mở |
| Ghi điều chỉnh phía Nghệ An vào tháng 12 | Có | Có tham chiếu chứng từ gốc tháng 11 | 12/2026 | KT Nghệ An | Chênh tháng 11 còn trên đối soát tháng 11, hết ở tháng 12 |
| Mở lại kỳ tháng 11 Nghệ An | Có, có lý do | Kế toán trưởng | 11/2026 | Kế toán trưởng | Bộ tổng hợp đã duyệt có liên quan bị đánh dấu "nguồn đổi" |
| HO tự cân phần chênh trong bộ tổng hợp | **Không** | — | — | — | R10: không tự cân phần chưa giải thích |
| Lập lại bộ tổng hợp tháng 11 | Có | Bộ cũ giữ nguyên; bộ mới tăng số lần lập | 11/2026 | Kế toán trưởng | Hai bộ cùng tồn tại; chỉ một bộ là "đã duyệt" |

**Chặn và cảnh báo** (Q-06 đã chốt, chỉ bổ sung phần liên đơn vị):
- **Chặn khoá kỳ:**
  - cặp nội bộ lệch thật mà chưa giải thích;
  - một đơn vị chưa khai đơn vị công nợ;
  - dữ liệu đến muộn sau khi đã loại trừ, làm đổi số loại trừ.
- **Chỉ cảnh báo:**
  - bên kia chưa khoá;
  - hàng hoặc tiền đang đi giữa hai bên;
  - mới ghi một phía.
- Chính sách liên đơn vị chưa chốt, chuyển cho kế toán trưởng: **Q-18 (mới)** — điều chỉnh tháng đã khoá của một bên thì ghi ở kỳ mở của bên đó, hay buộc mở lại?

| Ca | Kết quả mong đợi | Việc | Lane |
|---|---|---|---|
| KT08-C1 | Khoá kỳ Nghệ An trong lúc Phú Thọ đang đồng bộ phiếu tháng 11: phiếu tới sau thời điểm khoá bị từ chối phía Nghệ An, phía Phú Thọ ghi được | BL-11 | 4 |
| KT08-C2 | Dữ liệu tháng 11 đến muộn sau khi lập bộ tổng hợp: bộ đánh dấu "nguồn đổi", không tự sửa | BL-12 | 4 |
| KT08-C3 | Mở lại kỳ: có lý do, có người duyệt, nhật ký; bộ đã duyệt không bị ghi đè | BL-11, BL-12 | 4 |
| KT08-C4 | Nguồn đổi sau loại trừ: loại trừ cũ hết hiệu lực, cần kiểm lại | BL-12 | 4 |
| KT08-C5 | Một đơn vị chưa khai đơn vị công nợ: chặn khoá kỳ tổng hợp, nêu tên đơn vị | BL-11 | 4 |
| KT08-C6 | Chênh không giải thích được: hiện trên bảng loại trừ, không tự cân; số dòng sổ cái không đổi | BL-12 | 4 |

**Phạm vi.** Chỉ báo cáo tài chính tổng hợp nội bộ một pháp nhân, không mở rộng sang hợp nhất công ty mẹ và công ty con.

## KT-09 · Khung chứng từ dùng chung

**Một khung, ba loại phiếu.** Theo PHASE-047 Document Workspace (View Framework §8.2), không làm ba renderer riêng.

| Vùng của khung | Phiếu chuyển kho | Phiếu mua hàng | Phiếu thu, chi |
|---|---|---|---|
| Trạng thái | Nháp / chờ duyệt / đã xuất / đã nhận đủ / nhận thiếu | Nháp / ghi sổ / đã có hoá đơn | Nháp / ghi sổ |
| Bước tiếp theo, ai làm | "Kho nhận CH Sơn Dương nhận 2 hộp còn lại" | "Kế toán mua ghép hoá đơn" | "Thủ quỹ xác nhận" |
| Lý do không làm được | Theo `viec` của BL-19 (đã có API) | Cần API tương đương | Cần API tương đương |
| Chứng từ liên quan, hành trình | BL-19 (đã có) | Hành trình mua | Hành trình tiền |
| Trao đổi, bằng chứng, ngoại lệ | BL-27 | BL-27 | BL-27 |
| Phiên bản | Có | Có | Có |
| Bút toán | Khi có quyền xem sổ | Khi có quyền | Khi có quyền |

**Đo 5 giây.**
- Mục tiêu: người dùng nói đúng trạng thái và hành động chính trong 5 giây.
- Cách đo: mỗi loại phiếu 3 trạng thái, tổng 9 màn. Mỗi màn hiện 5 giây rồi che. Người dùng trả lời hai câu: "Phiếu đang ở đâu?" và "Việc tiếp theo là gì, ai làm?".
- Đạt khi ít nhất 8 trên 9 màn đúng cả hai câu, với ít nhất 3 người: một kế toán, một thủ kho, một cửa hàng trưởng.
- Ghi riêng hai loại kết quả:
  - **người dùng thật:** biên bản có tên vai trò, ngày, bản phần mềm;
  - **kiểm thử tự động:** chỉ kiểm vùng trạng thái và nút chính có mặt và đúng chữ.
- Kiểm thử tự động không thay cho người dùng thật.

| Ca | Kết quả mong đợi | Việc | Lane |
|---|---|---|---|
| KT09-C1 | Ba loại phiếu dùng cùng một thành phần khung (kiểm trong mã: một renderer) | BL-27 | 3 |
| KT09-C2 | Đo 5 giây đạt 8/9 với 3 người dùng thật | BL-27 | 3 |
| KT09-C3 | Nút bị khoá đều có lý do (đúng như `viec` của BL-19), trên cả ba loại phiếu | BL-27 | 3 |

## KT-10 · Điều tra và truy vết nội bộ

**Hành trình điều tra**, mở rộng màn có sẵn, không làm màn mới:

```
M01 chỉ số "Hàng đi đường" bất thường
 → danh sách chứng từ (BL-14)
 → CK2600128 (KHO01) → dòng hàng, lô (BL-06)
 → hành trình: sinh ra nhau / cùng giao dịch (BL-19 ✅)
 → bút toán (ACC3) → người thực hiện, ghế, quyền lúc ký (BL-16, Δ3)
 → lịch sử phiên bản → bằng chứng → hồ sơ ngoại lệ EXC-0412 (BL-05) → kết quả kiểm lại
```

**Mười câu kế toán trưởng phải trả lời được**, mỗi câu chỉ ra nơi lấy:

| Câu hỏi | Nơi trả lời | Hiện có |
|---|---|---|
| Vì sao số thay đổi? | Danh sách chứng từ của chỉ số, so hai thời điểm | Một phần (TC02) |
| Từ khi nào? | Phiên bản chứng từ, giờ ghi sổ | Có (HT18) |
| Ai làm? | Người lập, người duyệt trên hành trình | Có |
| Dùng quyền gì? | Ghế và bằng chứng thẩm quyền lúc ký | Chưa (Δ3) |
| Dựa trên chứng từ nào? | Hành trình nét liền | Có (BL-19) |
| Nguồn đã đủ chưa? | Ma trận độ đủ (KT-05) | Chưa (BL-08) |
| Có trùng hoặc bị che bởi số thuần không? | Công nợ hai chiều (BL-02 ✅); chặn trùng (BL-03) | Một phần |
| Bao nhiêu đơn vị bị ảnh hưởng? | Hành trình nét đứt, cùng giao dịch | Có cho chuyển kho |
| Báo cáo đã duyệt có liên quan không? | Bộ tổng hợp đánh dấu "nguồn đổi" (KT-08) | Chưa (BL-12) |
| Ai xử lý, hạn nào? | Hồ sơ ngoại lệ (KT-04) | Chưa (BL-05) |

| Ca | Kết quả mong đợi | Việc | Lane |
|---|---|---|---|
| KT10-C1 | Từ chỉ số M01 tới bút toán của CK2600128 trong không quá 5 lần bấm, giữ phạm vi và kỳ khi quay lại (UAT22) | BL-14 | 4 |
| KT10-C2 | Từ bút toán tới người, ghế, quyền lúc ký | BL-16 | 4 |
| KT10-C3 | Hành trình chuyển kho có nút sang hồ sơ ngoại lệ đang mở của phiếu | BL-05, BL-19 | 4, 3 |

## Câu hỏi mới cần quyết định

Đánh số tiếp theo Q-01 tới Q-16.

| Mã | Câu hỏi | Đề xuất | Ai quyết | Chặn |
|---|---|---|---|---|
| Q-17 | Bản phiếu chưa đồng bộ lúc kết phiên trên máy dùng chung xử lý ra sao? | Không cho kết phiên khi còn bản chưa đồng bộ; nếu vẫn kết thì giữ trên máy, mã hoá theo người, tối đa 30 ngày | Chủ dự án | Phần ngoại tuyến của BL-24 |
| Q-18 | Điều chỉnh giao dịch liên đơn vị khi một bên đã khoá kỳ: ghi ở kỳ mở hay buộc mở lại? | Ghi ở kỳ mở của bên đã khoá, có tham chiếu; mở lại chỉ khi trọng yếu | Kế toán trưởng | Phần liên đơn vị của BL-11 |
| Q-19 | Sửa câu chữ INV07 cho khớp Q-13 (KT-01) | Như đề xuất ở KT-01 | Chủ dự án | Không |
| Q-20 | Hồ sơ ngoại lệ có nhiều phát hiện: lõi làm task con, hay module tự giữ dòng phát hiện? | **Đã chốt 25/12: module giữ dòng phát hiện, mỗi phát hiện một việc của lõi** <!-- [2026-12-25 12:55 PM Johnny Chu - Chu Hoàng Anh] BL-05-L1 — lane 1 trả lời, chủ đồng ý 25/12 --> | Chủ dự án (lane 1) | Không còn chặn |

## Ma trận phụ thuộc OpenSilk

| Cần từ lõi | Nhóm KT | Việc lõi | Trạng thái lõi |
|---|---|---|---|
| Δ1 uỷ quyền theo giờ phút | KT-07, KT-03 | L1-02 | Chưa |
| Δ2 người duyệt khác người lập | KT-07, KT-04 | L1-03 | Ghi xong, ca L4-C01 còn đỏ |
| Δ3 bằng chứng thẩm quyền lúc ký | KT-01, KT-07, KT-10 | L1-05 | Chưa |
| Δ4 `entity_tasks` theo ghế, hạn | KT-04, KT-06 | L1-07 | Chưa |
| `maskFields` che trường ở máy chủ | KT-05, KT-07 | L1-06 | Chưa |
| Phiếu dở trên máy chủ, kho ngoại tuyến theo người | KT-01, KT-02 | L1-12 | Chưa |
| Chống xử lý lặp: cùng khoá khác nội dung | KT-03 | Chưa có việc; đề xuất thêm vào L1-12 hoặc việc lõi mới | Chưa |
| Hợp đồng mã ca, sự kiện mở ca, dòng sao kê | KT-05 | L1-13 | Chưa |
| Khung chứng từ của lõi | KT-09 | S047-49 | Chưa |

"Trạng thái lõi" ở đây lấy theo [scoreboard bốn lane](../chia-viec/SCOREBOARD.md) lúc rà. Tình trạng mới nhất xem ở đó, không chép lại.
