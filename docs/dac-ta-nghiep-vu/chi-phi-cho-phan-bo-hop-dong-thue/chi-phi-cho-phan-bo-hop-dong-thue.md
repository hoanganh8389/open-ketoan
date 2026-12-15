<!-- [2026-12-14 07:20 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — Golden Case 2: tài liệu nghiệp vụ mẫu; tên và số liệu là dữ liệu mẫu; bản nháp, chưa bộ phận nào chốt -->

# Chi phí chờ phân bổ theo hợp đồng thuê nhà

Ngày 14/12/2026 · Phiên bản 0.1 · **Bản nháp, chờ kế toán duyệt** · Dữ liệu trong tài liệu là dữ liệu mẫu

> Yêu cầu gốc: "Research repo này để tạo tài liệu nghiệp vụ chi phí chờ phân bổ. Tôi muốn nhìn thấy các hợp đồng thuê nhà cùng với chi phí dự kiến sẽ phân bổ trong kỳ. Thể hiện flow và mockup, bôi đỏ phần cần bổ sung."

## 1. Tổng quan nghiệp vụ

Doanh nghiệp trả trước tiền thuê nhà nhiều tháng. Mỗi tháng kế toán cần biết: từng hợp đồng thuê tốn bao nhiêu, và tổng chi phí thuê của tháng là bao nhiêu.

Open-Kế Toán **đã làm được phần lớn**: từ kỳ thanh toán của hợp đồng, lập thẻ chi phí, xem số dự kiến từng tháng ở ACC23, ghi sổ ở ACC31. Phần còn thiếu là cái nhìn **theo hợp đồng**:

- ACC23 cộng số dự kiến theo thẻ. Hợp đồng chưa có thẻ thì chưa được cộng, nên tổng chi phí thuê của tháng bị thấp.
- Hợp đồng còn hiệu lực nhưng không có kỳ thanh toán nào cho tháng đang xem thì không hiện ra ở đâu.

Trong ví dụ tháng 08/2026 của tài liệu này, ACC23 cộng được 41.000.000, trong khi chi phí thuê đã biết là 61.000.000, và còn một hợp đồng chưa có số.

**Đề xuất:** thêm chế độ xem "Theo hợp đồng" ngay trong ACC23. Không thêm màn mới, không đổi cách ghi sổ. **Cần kế toán quyết trước khi làm:** số tiền của kỳ thanh toán có gồm thuế hay không (Q1).

## 2. Hiện trạng

Đọc tài liệu, mã và test trên nhánh `main`, commit `0f750d869`, ngày 14/12/2026. Chưa chạy phần mềm để viết tài liệu này.

| Đã có | Ở đâu | Nguồn |
|---|---|---|
| Kỳ thanh toán có số tiền, "Sử dụng từ – đến" | MH29, thẻ Kỳ thanh toán | Tài liệu 56; migration 0244 |
| Lập yêu cầu thanh toán từ kỳ, chi tiền thì ghi Nợ 242 | MH29, Quỹ | Tài liệu 56, bước 2 |
| Lập thẻ chi phí từ kỳ, điền sẵn hợp đồng, kỳ, thời gian | MH29, ACC23 | Tài liệu 56, bước 3 |
| Số từng tháng của mỗi thẻ: dự kiến, đã ghi, luỹ kế, còn lại; lọc tháng, hợp đồng, chi nhánh; tổng cộng; Xuất Excel | ACC23 | API `/api/v1/assets/ky` |
| Khung "Kỳ thanh toán hợp đồng chờ lập thẻ chi phí", nêu lý do chưa đủ điều kiện | ACC23 | API `/api/v1/assets/ky-cho-lap-the` |
| Xem trước, ghi sổ, bỏ ghi sổ từng tháng | ACC31 | `asset-plan.ts`, `depreciation.ts` |
| Test tự động cho luồng trên | — | `apps/api/test/cptt-theo-hop-dong.test.ts` |

Tài liệu 56 là `docs/nghiep-vu/56-chi-phi-cho-phan-bo-theo-hop-dong.md`.

## 3. Mục tiêu và phạm vi

**Mục tiêu:** chọn một tháng, thấy mọi hợp đồng thuê nhà còn hiệu lực cùng chi phí của tháng đó, kể cả hợp đồng chưa có thẻ, và biết hợp đồng nào còn thiếu dữ liệu.

**Trong phạm vi:** chế độ xem theo hợp đồng ở ACC23; số tạm tính cho kỳ chưa có thẻ; báo hợp đồng chưa có kỳ; tổng cộng; Xuất Excel.

**Ngoài phạm vi:** cách ghi sổ ở ACC31; lập thẻ, chi tiền; hoàn cọc; chấm dứt hợp đồng trước hạn; thuê trả sau; tài sản thuê tài chính.

## 4. Bản đồ tri thức Silk

| Silk (ID, phiên bản) | Repo, commit | Dùng thật không | Trạng thái của Silk | Quy tắc kế thừa |
|---|---|---|---|---|
| `accounting.posting-traceability` 0.1.0 | open-ketoan, `7157f5cc` | Có, cho mục 13 và 15 | spec decided · implementation partial · verification reported · acceptance not-recorded | R02 một cửa ghi sổ; R03 cân Nợ Có, kỳ khoá thì từ chối |

- **`NOT_FOUND`:** không có Silk nào về chi phí chờ phân bổ. Đã tìm trong `docs/silk/index.json` (11 Silk) với các từ: phân bổ, chi phí trả trước, 242, hợp đồng thuê, prepaid, lease. Năng lực thì **đã có** trong mã và tài liệu 56.
- **Tri thức mới:** BR05–BR10.
- **Ứng viên:** `assets.prepaid-by-contract`, **chưa tạo**. Nên gom cả quy tắc đang chạy (BR01–BR04) lẫn phần bổ sung.
- **Mâu thuẫn giữa các nguồn:** không thấy.

## 5. Phần còn thiếu

| Người dùng muốn | Repo đã có | Còn thiếu |
|---|---|---|
| Thấy các hợp đồng thuê nhà | ACC23 liệt kê **thẻ**, có cột Hợp đồng và ô lọc một hợp đồng | Mỗi hợp đồng một dòng; lọc riêng loại "Thuê nhà" |
| Chi phí dự kiến trong kỳ | Có cho hợp đồng đã có thẻ | Số tạm tính cho kỳ chưa có thẻ |
| Không sót hợp đồng | Khung cảnh báo chỉ nêu kỳ đã khai | Hợp đồng không có kỳ nào cho tháng đang xem |
| Tổng chi phí thuê của tháng | Tổng của các thẻ | Tổng gồm cả phần chưa có thẻ, nói rõ còn thiếu hợp đồng nào |

## 6. Quy trình nghiệp vụ

![Quy trình](flow.svg)

Ô viền xám đang chạy. Ô viền đỏ là phần cần bổ sung.

| Bước | Ai | Ở đâu | Làm gì | Ra gì | Tình trạng |
|---|---|---|---|---|---|
| 1 | Người quản lý hợp đồng | MH29 | Duyệt hợp đồng, khai kỳ thanh toán và thời gian sử dụng | Lịch thanh toán | Đã có |
| 2 | Kế toán thanh toán | MH29, Quỹ | Lập yêu cầu thanh toán, chi tiền | Chứng từ Nợ 242 | Đã có |
| 3 | Kế toán tổng hợp | ACC23 | Lập thẻ chi phí từ kỳ | Thẻ gắn hợp đồng và kỳ | Đã có |
| 4 | Kế toán tổng hợp | ACC23 | Chọn tháng, xem **Theo hợp đồng** | Chi phí thuê của tháng theo từng hợp đồng | **Bổ sung** |
| 5 | Kế toán tổng hợp | ACC23 | Xử lý dòng đỏ: lập thẻ, hoặc bổ sung kỳ | Không còn hợp đồng thiếu | **Bổ sung** |
| 6 | Kế toán tổng hợp | ACC31 | Xem trước, ghi sổ tháng | Bút toán phân bổ | Đã có |

## 7. Kết quả mong đợi

Kế toán mở ACC23, chọn tháng 08/2026, bấm "Theo hợp đồng":

- Thấy đủ bốn hợp đồng thuê đang hiệu lực.
- Dự kiến đã có thẻ **41.000.000**, tạm tính chưa có thẻ **20.000.000**, cộng **61.000.000**.
- Thấy dòng báo: tổng này chưa gồm HD-THUE-04 vì chưa có kỳ thanh toán cho tháng 08.
- Sau khi ghi sổ tháng 08 ở ACC31: cột Đã ghi là 41.000.000, dự kiến đã có thẻ về 0, tạm tính vẫn 20.000.000, cộng vẫn 61.000.000.

## 8. Mockup

### M01. ACC23 xem theo hợp đồng

![M01](mockup-m01.svg)

*Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Số | Thay đổi | Yêu cầu |
|---|---|---|
| 1 | Nút chuyển "Theo thẻ / Theo hợp đồng". "Theo thẻ" là màn đang có, giữ nguyên | FR01 |
| 2 | Lọc loại hợp đồng, mặc định Thuê nhà | FR02 |
| 3 | Cột "Tạm tính chưa có thẻ" và cột cộng | FR03, FR05 |
| 4 | Hợp đồng hiệu lực mà không có kỳ cho tháng đang xem: hiện "chưa rõ", không hiện 0 | FR04 |
| 5 | Dòng tổng, kèm câu nêu số hợp đồng chưa có số | FR05 |

### M02. Các kỳ của một hợp đồng

![M02](mockup-m02.svg)

*Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Số | Thay đổi | Yêu cầu |
|---|---|---|
| 6 | Bấm một dòng ở M01 thì mở bảng này: tháng nào có kỳ, tháng nào thiếu, và đường sang MH29 | FR06 |

## 9. Quy tắc nghiệp vụ

| Mã | Quy tắc | Trạng thái | Nguồn |
|---|---|---|---|
| BR01 | Dự kiến của thẻ = số ACC31 sẽ ghi khi chạy tháng đó, cùng một hàm tính | Kế thừa, đang chạy | Tài liệu 56, mục 2 |
| BR02 | Mức tháng = giá trị ÷ số tháng sử dụng. Tháng đầu tính theo số ngày dùng ÷ số ngày của tháng, làm tròn đến đồng. Tháng cuối nhận phần còn lại | Kế thừa; kế toán chưa chốt (Q2) | `depreciation.ts` |
| BR03 | Tháng đã ghi sổ: số nằm ở "Đã ghi", dự kiến về 0 | Kế thừa, đang chạy | Tài liệu 56, mục 2 |
| BR04 | Tháng trước bỏ sót thì không tự dồn sang tháng này | Kế thừa, đang chạy | Tài liệu 56, mục 3 |
| BR05 | Kỳ chưa có thẻ, hợp đồng hiệu lực, có thời gian sử dụng: tạm tính theo BR02 trên số tiền kỳ, cho đúng tháng đang xem | Đề xuất | Tài liệu này; Q1 |
| BR06 | Số tạm tính đứng cột riêng, không vào ACC31, không ghi sổ | Đề xuất | Tài liệu này |
| BR07 | Hợp đồng hiệu lực trong tháng mà không có kỳ nào phủ: ghi "chưa rõ", đếm vào câu cảnh báo, không coi là 0 | Đề xuất | Tài liệu này |
| BR08 | Một hợp đồng có nhiều kỳ chạm tháng đang xem thì cộng các kỳ | Đề xuất | Tài liệu này |
| BR09 | Kỳ đã có thẻ cho một phần giá trị: chỉ tạm tính phần còn lại, không âm | Đề xuất | Tài liệu này |
| BR10 | Dòng đặt cọc trong lịch thanh toán không phải chi phí, không tạm tính | Đề xuất | Tài liệu này |

## 10. Ví dụ số

**Ví dụ 1. Tháng 08/2026, bốn hợp đồng**

| Hợp đồng | Số tiền kỳ | Số tháng | Mức tháng | Đã có thẻ | Chi phí tháng 08 |
|---|---:|---:|---:|---|---:|
| HD-THUE-01 | 66.000.000 | 6 | 11.000.000 | Có | 11.000.000 |
| HD-THUE-02 | 90.000.000 | 3 | 30.000.000 | Có | 30.000.000 |
| HD-THUE-03 | 120.000.000 | 6 | 20.000.000 | Chưa | 20.000.000 (tạm tính) |
| HD-THUE-04 | chưa có kỳ | — | — | — | chưa rõ |

Đã có thẻ: 11.000.000 + 30.000.000 = **41.000.000**. Cộng tạm tính 20.000.000 = **61.000.000**.

**Ví dụ 2. Cả vòng đời kỳ 1 của HD-THUE-01** (66.000.000, từ 26/07/2026 đến 25/01/2027)

| Tháng | Cách tính | Số phân bổ | Còn lại |
|---|---|---:|---:|
| 07/2026 | 11.000.000 × 6 ÷ 31 | 2.129.032 | 63.870.968 |
| 08 – 12/2026 | 5 × 11.000.000 | 55.000.000 | 8.870.968 |
| 01/2027 | phần còn lại | 8.870.968 | 0 |
| **Cộng** | | **66.000.000** | |

**Ví dụ 3. Kỳ chưa có thẻ, bắt đầu giữa tháng** (36.000.000, từ 11/08/2026 đến 10/11/2026). Mức tháng 12.000.000. Tháng 08 tạm tính 12.000.000 × 21 ÷ 31 = **8.129.032**. Tháng 09 và 10 mỗi tháng 12.000.000. Tháng 11 là 3.870.968. Cộng đủ 36.000.000.

**Ví dụ 4. Kỳ đã có thẻ một phần.** Kỳ 120.000.000 cho 6 tháng, đã lập thẻ 90.000.000. Tháng trọn: dự kiến đã có thẻ 15.000.000, tạm tính phần còn lại 30.000.000 ÷ 6 = 5.000.000, cộng 20.000.000.

## 11. Yêu cầu chức năng

| Mã | Yêu cầu | Quy tắc | Mockup |
|---|---|---|---|
| FR01 | ACC23 có chế độ xem "Theo hợp đồng"; chế độ "Theo thẻ" giữ nguyên, là mặc định | — | M01 ① |
| FR02 | Lọc loại hợp đồng, mặc định Thuê nhà; kết hợp được với tháng và chi nhánh | — | M01 ② |
| FR03 | Tính số tạm tính cho kỳ chưa có thẻ hoặc mới có thẻ một phần, bằng đúng hàm đang tính cho thẻ | BR02, BR05, BR08, BR09, BR10 | M01 ③ |
| FR04 | Liệt kê hợp đồng hiệu lực trong tháng mà không có kỳ nào phủ | BR07 | M01 ④ |
| FR05 | Cộng riêng: đã ghi, dự kiến đã có thẻ, tạm tính; nêu số hợp đồng chưa có số | BR01, BR03, BR06, BR07 | M01 ③⑤ |
| FR06 | Bấm một hợp đồng thì xem các kỳ phủ theo tháng và mở được MH29, thẻ chi phí | BR07 | M02 ⑥ |
| FR07 | Chế độ xem này chỉ đọc. Số tạm tính không tới ACC31 và sổ cái | BR06 | — |
| FR08 | Xuất Excel đúng các cột đang xem, cột tạm tính giữ chữ "tạm tính" | BR06 | M01 |
| FR09 | Người không có quyền xem báo cáo thì không gọi được dữ liệu này, kể cả qua API | — | — |

## 12. Dữ liệu

| Trường | Kiểu | Nguồn | Bắt buộc | Tình trạng |
|---|---|---|---|---|
| Mã, tên, loại hợp đồng | chữ | Danh mục hợp đồng (`dimensions`, loại `rent`) | Có | Đã có |
| Bên cho thuê | chữ | Đối tác của hợp đồng | Không | Đã có |
| Hiệu lực từ, đến | ngày | Hợp đồng; trống ngày đến = không thời hạn | Không | Đã có |
| Số kỳ, số tiền, sử dụng từ – đến | số, tiền, ngày | `contract_schedules` | Có để tạm tính | Đã có |
| Thuế nộp thay | tiền | `contract_schedules.tax_amount` | Không | Đã có; cách dùng chờ Q1 |
| Thẻ của kỳ, giá trị thẻ | chữ, tiền | `assets.contract_code`, `contract_seq` | Không | Đã có |
| Tạm tính trong tháng | tiền | Tính khi xem | — | **Thêm vào kết quả API, không lưu** |
| Tình trạng hợp đồng trong tháng | chữ | Tính khi xem | — | **Thêm vào kết quả API, không lưu** |

Không cần bảng mới hay migration.

## 13. Ảnh hưởng kế toán

Phần bổ sung **không sinh bút toán**. Bút toán phân bổ vẫn do ACC31 ghi như hiện nay. Ví dụ tháng 08/2026, thẻ của HD-THUE-01:

| Nợ | Có | Số tiền | Khi nào |
|---|---|---:|---|
| TK chi phí khai trên thẻ | TK 242 khai trên thẻ | 11.000.000 | Ghi sổ tháng 08 ở ACC31 |

Tạm tính 20.000.000 của HD-THUE-03 **không có bút toán** cho tới khi có chứng từ Nợ 242 và thẻ. Báo cáo tài chính chỉ lấy số đã ghi sổ, nên không bị ảnh hưởng.

Nếu cuối tháng dịch vụ đã dùng mà chưa có chứng từ, việc trích trước chi phí là quyết định của kế toán trưởng. Tài liệu này không tự làm việc đó.

## 14. Phân quyền

Dùng quyền đang có, không thêm quyền mới. Vai trò là đề xuất (Q4).

| Thao tác | Kế toán tổng hợp | Kế toán trưởng | Người quản lý hợp đồng | Cửa hàng |
|---|---|---|---|---|
| Xem chi phí theo hợp đồng (quyền xem báo cáo) | Có | Có | Chờ Q4 | Không |
| Xuất Excel | Có | Có | Chờ Q4 | Không |
| Bổ sung kỳ ở MH29 (quyền ghi danh mục) | Theo quyền đang có | Theo quyền đang có | Theo quyền đang có | Không |

## 15. Ngoại lệ và điều không được sai

| Mã | Trường hợp | Phần mềm phải |
|---|---|---|
| EX01 | Kỳ chưa có "Sử dụng từ – đến" | Không tạm tính; ghi "Kỳ chưa có thời gian sử dụng" |
| EX02 | Hợp đồng nháp, chờ duyệt, đã huỷ, đã thanh lý | Không đưa vào tổng |
| EX03 | Kỳ đã huỷ | Bỏ qua; nếu vì thế mà tháng trống thì áp BR07 |
| EX04 | Chứng từ nguồn của thẻ bị huỷ | Giữ cách ACC31 đang làm: thẻ đó không ghi tháng này, báo rõ số phiếu. Không tự chuyển sang tạm tính |
| EX05 | Kỳ kế toán đã khoá | Vẫn xem được; không ghi gì |
| EX06 | Thời gian sử dụng của hai kỳ chồng ngày nhau | Cảnh báo, vẫn hiện số để kế toán sửa |
| EX07 | Dòng đặt cọc | Không tạm tính, không báo thiếu |

| Mã | Điều không được sai |
|---|---|
| INV01 | Một phần giá trị của kỳ không bao giờ nằm ở cả "đã có thẻ" lẫn "tạm tính" |
| INV02 | Tạm tính không làm thay đổi sổ cái, thẻ hay ACC31 |
| INV03 | "Dự kiến đã có thẻ" bằng số ACC31 xem trước của cùng các thẻ và tháng |
| INV04 | Thiếu dữ liệu thì nói thiếu, không hiện 0 |
| INV05 | Tổng các tháng tạm tính của một kỳ bằng đúng giá trị kỳ |

## 16. Nghiệm thu

| Mã | Điều kiện đầu và thao tác | Kết quả mong đợi | Yêu cầu | Đạt / Không |
|---|---|---|---|---|
| UAT01 | Dữ liệu ví dụ 1. ACC23, tháng 08/2026, Theo hợp đồng | Bốn dòng; 41.000.000 / 20.000.000 / 61.000.000 | FR01, FR03, FR05 | |
| UAT02 | Như UAT01, nhìn dòng HD-THUE-04 | "Chưa có kỳ cho tháng 08/2026", số tiền "chưa rõ"; câu cảnh báo nêu 1 hợp đồng | FR04, FR05 | |
| UAT03 | Ghi sổ tháng 08 ở ACC31, quay lại | Đã ghi 41.000.000; dự kiến đã có thẻ 0; tạm tính 20.000.000; cộng 61.000.000 | FR05, FR07 | |
| UAT04 | ACC31 Xem trước tháng 08 | Không có HD-THUE-03; tổng 41.000.000 | FR07 | |
| UAT05 | Có chứng từ và lập thẻ cho HD-THUE-03 | 20.000.000 chuyển từ tạm tính sang đã có thẻ; cộng vẫn 61.000.000 | FR03 | |
| UAT06 | Dữ liệu ví dụ 3 | Tháng 08 là 8.129.032; tháng 11 là 3.870.968; cộng bốn tháng 36.000.000 | FR03 | |
| UAT07 | Dữ liệu ví dụ 4 | 15.000.000 đã có thẻ, 5.000.000 tạm tính | FR03 | |
| UAT08 | Xoá "Sử dụng từ – đến" của kỳ HD-THUE-03 | Không có số tạm tính, có lý do | FR03, FR04 | |
| UAT09 | Hợp đồng để nháp; thêm một dòng đặt cọc 50.000.000 | Cả hai không vào tổng | FR03, FR05 | |
| UAT10 | Đổi loại sang "Mọi loại" rồi về Thuê nhà; chọn một chi nhánh | Danh sách và tổng đổi theo, khớp nhau | FR02 | |
| UAT11 | Bấm HD-THUE-04 | Sáu tháng có kỳ, sáu tháng thiếu; nút sang đúng hợp đồng ở MH29 | FR06 | |
| UAT12 | Xuất Excel | Đúng dòng, cột, tổng như màn; có chữ "tạm tính" | FR08 | |
| UAT13 | Người không có quyền xem báo cáo gọi API | Bị từ chối | FR09 | |
| UAT14 | Khoá kỳ 08/2026 rồi mở lại màn | Xem được, số không đổi, không ghi gì | FR07 | |
| UAT15 | Chuyển về "Theo thẻ" | Màn như trước khi có tính năng này | FR01 | |

Chưa tình huống nào được chạy.

## 17. Bảng điểm sẵn sàng của tài liệu

| Tiêu chí | Trọng số | Mức | Điểm | Căn cứ |
|---|---:|---|---:|---|
| Xác minh hiện trạng | 10 | Đã kiểm chứng | 10 | Đọc mã, migration và test ở commit `0f750d869` |
| Mục tiêu và phạm vi | 10 | Đã đặc tả | 7 | Mục 3 |
| Quy trình | 10 | Đã đặc tả | 7 | Mục 6, có nhánh thiếu dữ liệu |
| Mockup và kết quả mong đợi | 10 | Đã đặc tả | 7 | Sáu vùng đỏ đều nối FR |
| Quy tắc và ví dụ | 15 | Đã đặc tả | 10,5 | Bốn ví dụ, đã cộng lại khớp |
| Yêu cầu chức năng | 10 | Đã đặc tả | 7 | 9 FR, FR nào cũng có UAT |
| Kế toán và toàn vẹn dữ liệu | 10 | Đang chờ | 3 | Chờ Q1 |
| Ngoại lệ và phân quyền | 10 | Đã đặc tả | 7 | Mục 14, 15 |
| Nghiệm thu | 10 | Đã đặc tả | 7 | 15 tình huống, chưa chạy |
| Truy vết và Silk | 5 | Đã đặc tả | 3,5 | Mục 4, 20 |
| **Cộng** | **100** | | **69** | |

**Điều kiện chặn: còn 1** (Q1). Kết luận: **chưa sẵn sàng triển khai**, chờ kế toán trả lời Q1.

## 18. Bảng điểm Silk

| Chỉ tiêu | Kết quả |
|---|---|
| Discovery | Tìm trong 11 Silk: 1 Silk liên quan, 0 Silk đúng nghiệp vụ |
| Reuse | 4 / 10 quy tắc kế thừa từ phần đang chạy; 2 quy tắc ghi sổ từ Silk |
| Coverage | Silk phủ phần ghi sổ; chưa phủ phần phân bổ theo hợp đồng |
| Delta | 6 quy tắc mới (BR05–BR10) |
| Traceability | 9 / 9 FR có nguồn và UAT |
| Continuity | CREATE, một ứng viên |
| Handoff Readiness | Đủ khối bàn giao; còn 4 câu hỏi mở |
| Rediscovery Cost Saved | Chưa đo |

## 19. Điều cần quyết

| Mã | Câu hỏi | Đề xuất | Nếu chọn khác | Ai quyết | Chặn |
|---|---|---|---|---|---|
| Q1 | Số tiền kỳ thanh toán có gồm thuế GTGT được khấu trừ không? Thuế nộp thay chủ nhà có tính vào chi phí thuê không? | Tạm tính trên số chưa gồm thuế GTGT được khấu trừ; thuế nộp thay tính vào chi phí nếu hợp đồng ghi bên thuê chịu | Nếu số tiền kỳ đang gồm thuế được khấu trừ thì tạm tính cao hơn số thẻ sẽ ghi sau này | Kế toán trưởng | **Có** |
| Q2 | Tháng đầu tính theo số ngày, phần lẻ dồn tháng cuối: có giữ không? | Giữ như đang chạy | Đổi thì đổi cho cả thẻ và tạm tính cùng lúc | Kế toán trưởng | Không |
| Q3 | Hợp đồng chưa có kỳ: để "chưa rõ" hay lấy mức tháng của kỳ trước? | Để "chưa rõ", hiện mức kỳ trước để tham khảo | Lấy mức cũ thì tổng đủ hơn nhưng có thể sai khi giá thuê đổi | Kế toán trưởng | Không |
| Q4 | Người quản lý hợp đồng có được xem chi phí tháng không? | Có, nếu đã có quyền xem báo cáo | — | Chủ doanh nghiệp | Không |

## 20. Bàn giao Silk và nguồn

```yaml
silk_handoff:
  intent: Xem chi phí thuê nhà của một tháng theo từng hợp đồng, gồm cả hợp đồng chưa có thẻ và chưa có kỳ
  decision: CREATE
  existing:
    - {id: accounting.posting-traceability, version: 0.1.0, repo: hoanganh8389/open-ketoan, commit: 7157f5ccff761243c959603024c56bf2a55a5860}
  candidate: assets.prepaid-by-contract          # chưa tạo
  base_commit: 0f750d869
  rules: [BR01, BR02, BR03, BR04, BR05, BR06, BR07, BR08, BR09, BR10]
  invariants: [INV01, INV02, INV03, INV04, INV05]
  exceptions: [EX01, EX02, EX03, EX04, EX05, EX06, EX07]
  requirements: [FR01, FR02, FR03, FR04, FR05, FR06, FR07, FR08, FR09]
  uat: [UAT01, UAT02, UAT03, UAT04, UAT05, UAT06, UAT07, UAT08, UAT09, UAT10, UAT11, UAT12, UAT13, UAT14, UAT15]
  confirmed: []
  open_decisions: [Q1, Q2, Q3, Q4]
  blocking: [Q1]
  sources:
    - docs/nghiep-vu/56-chi-phi-cho-phan-bo-theo-hop-dong.md
    - db/migrations/0244_chi_phi_cho_phan_bo_theo_hop_dong.sql
    - apps/api/src/modules/assets/asset-plan.ts
    - apps/api/src/modules/assets/depreciation.ts
    - apps/web/src/phan-he/tai-san/assets/AssetPages.tsx
    - apps/api/test/cptt-theo-hop-dong.test.ts
  contributors: []
  sharing: private
```

Đưa tệp PDF này cho Claude, Codex hoặc Cursor đang mở repo và nói: *"Triển khai nghiệp vụ này."*
