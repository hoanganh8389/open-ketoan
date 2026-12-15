<!-- [2026-12-14 07:45 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — Golden Case 1: dựng lại từ phiếu NT-DM-025 và Silk pricing.fixed-selling-price; tên hàng và số liệu là dữ liệu mẫu; bản nháp -->

# Giá bán cố định tính theo giá vốn và tỷ lệ lãi

Ngày 14/12/2026 · Phiên bản 0.1 · **Bản nháp, chờ bộ phận nghiệp vụ duyệt** · Dữ liệu trong tài liệu là dữ liệu mẫu

> Yêu cầu: "Research repo này để tạo tài liệu nghiệp vụ giá bán cố định tự tính theo giá vốn và tỷ lệ lãi. Thể hiện flow và mockup màn mặt hàng và bảng giá, bôi đỏ phần cần bổ sung."

## 1. Tổng quan nghiệp vụ

Người quản lý giá khai **tỷ lệ lãi** cho mặt hàng ở DM10. Phần mềm tự tính giá bán cho từng đơn vị tính và đưa vào bảng giá **CO-DINH** ở DM14, không phải tính tay.

Công thức đề xuất: giá vốn × hệ số quy đổi × (1 + tỷ lệ lãi), làm tròn đến 500 đồng gần nhất, **chưa gồm thuế**. Ví dụ vốn 450.000 một lon, lãi 10% thì giá là 495.000.

Open-Kế Toán đang có bảng giá tự động TU-DONG với công thức khác: có nhân thuế, làm tròn lên 1.000 đồng. Phần lớn máy móc tính và ghi giá dùng lại được.

**Việc phải quyết trước khi làm.** Mọi bảng giá bán hiện nay là giá **đã gồm thuế**. Nếu máy bán lấy 495.000 như giá gồm thuế 10% thì doanh thu chưa thuế còn 450.000, đúng bằng giá vốn: lãi thực là **0%**. Đề xuất: đợt đầu chỉ hiện giá để tham khảo, máy bán chưa lấy.

## 2. Hiện trạng

Đọc Silk, phiếu NT-DM-025, NT-DM-024 và mã trên nhánh `main`, commit `0f750d869`, ngày 14/12/2026. Chưa chạy phần mềm để viết tài liệu này.

| Đã có | Nguồn |
|---|---|
| Bảng giá tự động TU-DONG, tính lại khi lưu mặt hàng, đổi % nhóm, tính giá vốn xong | `apps/api/src/modules/catalog/gia-ty-le-lai.ts` |
| Tỷ lệ lãi của mặt hàng; trống thì lấy của nhóm, nhãn, ngành | như trên |
| Một ô giá cho mỗi bảng giá × mã hàng × đơn vị tính | ràng buộc của `product_prices` |
| Bảng giá tự động không cho gõ tay | `savePriceRows` |
| Mỗi đơn vị chỉ được một bảng giá tự động | migration 0242 |
| Thứ tự máy bán lấy giá | migration 0245, `docs/huong-dan/bang-gia.md` |

## 3. Mục tiêu và phạm vi

**Mục tiêu:** khai tỷ lệ lãi một lần, thấy ngay giá bán đạt tỷ lệ đó cho mọi đơn vị tính, kèm lịch sử thay đổi.

**Trong phạm vi:** tính và ghi giá CO-DINH; hiện ở DM10, DM14; cảnh báo thiếu dữ liệu; lịch sử giá.

**Ngoài phạm vi:** máy bán lấy giá CO-DINH; cách tính giá vốn; bảng giá công ty; sổ cái và định khoản.

## 4. Bản đồ tri thức Silk

| Silk (ID, phiên bản) | Repo, commit | Dùng thật không | Trạng thái của Silk | Quy tắc kế thừa |
|---|---|---|---|---|
| `pricing.fixed-selling-price` 0.1.0 | open-ketoan, `a8904c60` | Có, là nguồn chính | spec proposed · implementation spec-only · verification none · acceptance not-recorded | R01–R10, mọi quy tắc ở mức **đề xuất** |

- **`NOT_FOUND`:** không có Silk về thứ tự lấy giá của máy bán hay về bảng giá TU-DONG. Đã tìm trong `docs/silk/index.json` (11 Silk) với các từ: giá bán, bảng giá, tỷ lệ lãi, price list, markup. Cả hai đang chạy trong mã.
- **Tri thức mới:** cách trình bày hai giá cạnh nhau ở DM10, cột lãi trên giá vốn (FR07).
- **Ứng viên:** không. Bổ sung vào Silk đang có.
- **Mâu thuẫn:** bốn điểm ở mục 5, lấy nguyên từ Silk.

## 5. Phần còn thiếu

| Chủ đề | TU-DONG đang chạy | CO-DINH cần có | Việc |
|---|---|---|---|
| Thuế | Nhân thuế bán ra | Không nhân | Tách phần tính thành hàm nhận chính sách |
| Làm tròn | Lên 1.000 | 500 gần nhất, điểm giữa làm tròn lên | Bổ sung |
| Thiếu giá vốn | Lấy giá mua nhà cung cấp | Cảnh báo, giữ giá cũ | Bổ sung |
| Bỏ tỷ lệ lãi | Xoá dòng giá | Giữ giá cũ, cảnh báo | Bổ sung |
| Số bảng giá tự động | Tối đa một | Hai | Migration |
| Lịch sử giá | Chỉ đếm số dòng đã ghi | Giá cũ, giá mới, lúc nào, trạng thái | Bổ sung |

## 6. Quy trình nghiệp vụ

![Quy trình](flow.svg)

Ô viền xám đang chạy. Ô viền đỏ là phần cần bổ sung.

| Bước | Ai | Ở đâu | Làm gì | Ra gì |
|---|---|---|---|---|
| 1 | Người quản lý giá | DM10, thẻ Giá bán | Khai tỷ lệ lãi, Lưu | Yêu cầu tính lại |
| 2 | Phần mềm | — | Kiểm giá vốn, tỷ lệ, hệ số | Đủ thì tính; thiếu thì cảnh báo, giữ giá cũ |
| 3 | Phần mềm | — | Tính và làm tròn từng đơn vị tính | Giá mới |
| 4 | Phần mềm | DM14 | Ghi bảng CO-DINH và lịch sử | Giá chỉ đọc |
| 5 | Người quản lý giá | DM10, DM14 | Xem giá, xem lịch sử | — |

Tính lại còn xảy ra khi giá vốn được xác nhận, đổi hệ số quy đổi, thêm đơn vị tính. Thoát không lưu thì không đổi gì.

## 7. Kết quả mong đợi

Mặt hàng mẫu SP-MAU-01 có giá vốn 450.000 một lon, thùng 6 lon. Khai lãi 10% rồi Lưu:

- DM10 và DM14 cùng hiện **495.000** cho lon, **2.970.000** cho thùng.
- Lịch sử có thêm một dòng: giá cũ, giá mới, thời điểm, lý do.
- Bảng giá công ty, TU-DONG và chứng từ đã lập không đổi.

## 8. Mockup

### M01. DM10, thẻ Giá bán

![M01](mockup-m01.svg)

*Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Số | Thay đổi | Yêu cầu |
|---|---|---|
| 1 | Cột giá CO-DINH cạnh TU-DONG, ghi rõ có thuế hay chưa; cột lãi trên giá vốn | FR01, FR03, FR07 |
| 2 | Câu nhắc giá chưa thuế, lúc tính, giá vốn kỳ nào; mở lịch sử | FR02, FR09 |

### M02. DM14, bảng giá CO-DINH

![M02](mockup-m02.svg)

*Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Số | Thay đổi | Yêu cầu |
|---|---|---|
| 3 | Bảng giá CO-DINH, chỉ đọc | FR04, FR08 |
| 4 | Cột "Giá bán cố định", lúc cập nhật, trạng thái; thiếu giá vốn thì giữ giá cũ và báo | FR07, FR11 |
| 5 | Lịch sử giá | FR09 |

## 9. Quy tắc nghiệp vụ

Giữ nguyên mã của Silk. Tất cả là **đề xuất**, chưa bộ phận nào chốt.

| Mã | Quy tắc | Nguồn |
|---|---|---|
| R01 | Giá = giá vốn cơ sở × hệ số quy đổi × (1 + tỷ lệ lãi ÷ 100), làm tròn đến 500 đồng gần nhất, đúng điểm giữa thì làm tròn lên | Silk |
| R02 | Không nhân thuế GTGT; giá là giá chưa thuế | Silk |
| R03 | Mỗi đơn vị tính tính và làm tròn riêng, nên giá thùng có thể khác số lon × giá lon | Silk |
| R04 | Không ghi đè bảng giá khác, không hồi tố chứng từ đã lập | Silk |
| R05 | Một ô giá cho mỗi bảng giá × mã hàng × đơn vị tính; lưu lại không tạo trùng | Silk |
| R06 | Thiếu giá vốn, giá vốn bằng 0, thiếu tỷ lệ lãi, hệ số sai: cảnh báo, giữ giá hợp lệ cũ | Silk |
| R07 | Tỷ lệ 0% được phép, tỷ lệ âm thì không; hàng ngừng sử dụng không áp cho giao dịch mới | Silk |
| R08 | Tự tính lại khi lưu tỷ lệ lãi, giá vốn được xác nhận, đổi hệ số, thêm đơn vị tính | Silk |
| R09 | Giá chỉ đọc; mỗi lần đổi có lịch sử | Silk |
| R10 | Lỗi thì chạy lại an toàn; lượt tính cũ không ghi đè giá mới | Silk |

## 10. Ví dụ số

| Giá vốn | Hệ số | Lãi | Trước làm tròn | Giá CO-DINH |
|---:|---:|---:|---:|---:|
| 450.000 | 1 | 10% | 495.000 | **495.000** |
| 450.000 | 6 | 10% | 2.970.000 | **2.970.000** |
| 450.000 | 1 | 20% | 540.000 | **540.000** |
| 450.000 | 1 | 0% | 450.000 | **450.000** |
| 450.100 | 1 | 10% | 495.110 | **495.000** |
| 450.300 | 1 | 10% | 495.330 | **495.500** |
| 460.227 | 1 | 10% | 506.249,7 | **506.000** |

Số trước làm tròn 506.250 nằm đúng giữa 506.000 và 506.500 nên ra **506.500**.

**Vì sao lon và thùng có thể lệch.** Vốn 450.100, lãi 10%: lon ra 495.000, thùng 6 ra 2.970.660 → 2.970.500, trong khi 6 × 495.000 = 2.970.000.

**Vì sao phải chốt thuế trước.**

| Máy bán hiểu 495.000 là | Doanh thu chưa thuế | Giá vốn | Lãi | Lãi trên giá vốn |
|---|---:|---:|---:|---:|
| Giá chưa thuế | 495.000 | 450.000 | 45.000 | 10% |
| Giá đã gồm thuế 10% | 450.000 | 450.000 | 0 | **0%** |
| Giá đã gồm thuế 8% | 458.333 | 450.000 | 8.333 | **1,85%** |

Cùng dữ liệu, TU-DONG ra 450.000 × 1,1 × 1,1 = 544.500, làm tròn lên 545.000.

## 11. Yêu cầu chức năng

Giữ nguyên mã của phiếu NT-DM-025.

| Mã | Yêu cầu | Quy tắc | Đã có tới đâu | Mockup |
|---|---|---|---|---|
| FR01 | Một hàm tính ở máy chủ, dùng chung | R01, R02 | Có cho TU-DONG, cần tách | M01 ① |
| FR02 | Lấy giá vốn, tỷ lệ lãi, hệ số quy đổi | R06 | Có; chờ Q2, Q5 | M01 ② |
| FR03 | Tính, làm tròn theo từng đơn vị tính | R01, R03 | Cần bổ sung cách làm tròn | M01 ① |
| FR04 | Tự đồng bộ sang CO-DINH | R08 | Có cho TU-DONG, dùng lại điểm kích hoạt | M02 ③ |
| FR05 | Ghi theo bảng giá, mã hàng, đơn vị tính, phạm vi | R05 | Có ba phần đầu; chờ Q4 | — |
| FR06 | Không tạo trùng | R05 | Có | — |
| FR07 | Nhãn "Giá bán cố định" | R02 | Chưa | M01 ①, M02 ④ |
| FR08 | Chỉ đọc | R09 | Có cho bảng tự động | M02 ③ |
| FR09 | Lịch sử: giá cũ, giá mới, thời điểm, trạng thái | R09 | Chưa | M02 ⑤ |
| FR10 | Không ghi đè bảng giá khác, chứng từ cũ | R04 | Có, thêm test | — |
| FR11 | Xử lý lỗi đồng bộ | R06, R10 | Một phần | M02 ④ |
| FR12 | Chạy lại an toàn | R10 | Có | — |
| FR13 | Lượt tính cũ không ghi đè giá mới | R10 | Chưa | — |

## 12. Dữ liệu

| Trường | Kiểu | Nguồn | Tình trạng |
|---|---|---|---|
| Giá vốn cơ sở | tiền | Giá vốn đã tính (ACC49) | Đã có; số nào là chính thức: Q2 |
| Tỷ lệ lãi | phần trăm, ≥ 0 | Mặt hàng; trống thì nhóm, nhãn, ngành | Đã có; kế thừa: Q5 |
| Hệ số quy đổi | số, > 0 | Đơn vị tính của mặt hàng | Đã có |
| Giá CO-DINH | tiền | Ô giá của bảng giá | Đã có chỗ lưu; cần cho phép hai bảng tự động |
| Lịch sử: giá cũ, giá mới, thời điểm, lý do, trạng thái | — | — | **Thêm mới, cần migration** |

## 13. Ảnh hưởng kế toán

**Không có bút toán.** Tính giá không đụng sổ cái, kho hay giá vốn. Chứng từ đã lập giữ giá của nó.

Ảnh hưởng gián tiếp: nếu sau này máy bán lấy giá CO-DINH, cách hiểu giá có thuế hay chưa sẽ làm đổi doanh thu và thuế đầu ra của mỗi hoá đơn. Vì vậy Q1 là điều kiện chặn.

## 14. Phân quyền

Đề xuất dùng quyền đang có của DM10 và DM14 (Q7).

| Thao tác | Quản lý giá | Kế toán | Cửa hàng |
|---|---|---|---|
| Sửa tỷ lệ lãi | Có | Chờ Q7 | Không |
| Xem giá CO-DINH | Có | Có | Có |
| Sửa tay giá CO-DINH | Không | Không | Không |
| Xem giá vốn, lịch sử | Có | Có | Chờ Q7 |

## 15. Ngoại lệ và điều không được sai

| Mã | Trường hợp | Phần mềm phải |
|---|---|---|
| EX01 | Thiếu giá vốn, giá vốn bằng 0 | Cảnh báo, giữ giá cũ, không lấy giá mua thay |
| EX02 | Thiếu tỷ lệ lãi ở mọi cấp | Cảnh báo, giữ giá cũ |
| EX03 | Tỷ lệ âm | Không cho lưu |
| EX04 | Hệ số trống hoặc ≤ 0 | Báo đúng đơn vị tính bị sai; đơn vị khác vẫn tính |
| EX05 | Hàng ngừng sử dụng | Không áp cho giao dịch mới |
| EX06 | Lỗi giữa chừng | Giữ giá cũ, ghi trạng thái lỗi, chạy lại được |

| Mã | Điều không được sai |
|---|---|
| INV01 | DM10 và DM14 luôn cùng một số |
| INV02 | Không bảng giá nào khác bị đổi (R04) |
| INV03 | Một ô giá duy nhất (R05) |
| INV04 | Máy bán không lấy giá CO-DINH khi Q1 chưa chốt |

## 16. Nghiệm thu

UAT01–UAT17 giữ mã của phiếu NT-DM-025.

| Mã | Tình huống | Kết quả mong đợi | Yêu cầu | Đạt / Không |
|---|---|---|---|---|
| UAT01 | Vốn 450.000 một lon, lãi 10% | 495.000 | FR01, FR02, FR03 | |
| UAT02 | Cùng mã, thùng × 6 | 2.970.000 | FR03, FR05 | |
| UAT03 | Đổi lãi thành 20% | 540.000 | FR04 | |
| UAT04 | Vốn 500.000, lãi 10% | 550.000 | FR03 | |
| UAT05 | Vốn 450.000, lãi 0% | 450.000 | FR03 | |
| UAT06 | Thiếu giá vốn | Cảnh báo, giữ giá cũ | FR11 | |
| UAT07 | Lưu lại cùng dữ liệu | Không trùng | FR06 | |
| UAT08 | Đối chiếu DM10 và DM14 | Giá bằng nhau, nhãn "Giá bán cố định" | FR04, FR07 | |
| UAT09 | Bảng giá công ty | Không đổi | FR10 | |
| UAT10 | Xem lịch sử | Có dòng giá cũ, giá mới, thời điểm | FR09 | |
| UAT11 | Thoát không lưu | Không cập nhật | FR04 | |
| UAT12 | Lỗi đồng bộ | Giữ giá cũ, chạy lại được | FR11, FR12 | |
| UAT13 | Chứng từ cũ | Không hồi tố | FR10 | |
| UAT14 | Sửa tay giá CO-DINH | Chặn | FR08 | |
| UAT15 | Trước làm tròn 495.110 | 495.000 | FR03 | |
| UAT16 | Trước làm tròn 495.330 | 495.500 | FR03 | |
| UAT17 | Trước làm tròn 506.250 | 506.500 | FR03 | |
| UAT18 | Hai lượt tính chồng nhau, lượt cũ xong sau | Giá của lượt mới còn nguyên | FR13 | |
| UAT19 | Bán hàng ở máy bán khi đã có CO-DINH | Giá bán như trước | FR10 | |

UAT18 và UAT19 là đề nghị thêm. Chưa tình huống nào được chạy.

## 17. Bảng điểm sẵn sàng của tài liệu

| Tiêu chí | Trọng số | Mức | Điểm | Căn cứ |
|---|---:|---|---:|---|
| Xác minh hiện trạng | 10 | Đã kiểm chứng | 10 | Silk, phiếu và mã ở commit `0f750d869` |
| Mục tiêu và phạm vi | 10 | Đã đặc tả | 7 | Mục 3 |
| Quy trình | 10 | Đã đặc tả | 7 | Mục 6, có nhánh thiếu và lỗi |
| Mockup và kết quả mong đợi | 10 | Đã đặc tả | 7 | Năm vùng đỏ đều nối FR |
| Quy tắc và ví dụ | 15 | Đã đặc tả | 10,5 | R01–R10, bảng ví dụ tính lại được |
| Yêu cầu chức năng | 10 | Đã đặc tả | 7 | 13 FR, FR nào cũng có UAT |
| Kế toán và toàn vẹn dữ liệu | 10 | Đang chờ | 3 | Chờ Q1, Q2 |
| Ngoại lệ và phân quyền | 10 | Đang chờ | 3 | Chờ Q7 |
| Nghiệm thu | 10 | Đã đặc tả | 7 | 19 tình huống, chưa chạy |
| Truy vết và Silk | 5 | Đã đặc tả | 3,5 | Mục 4, 20 |
| **Cộng** | **100** | | **65** | |

**Điều kiện chặn: còn 4** (Q1, Q2, Q3, Q4). Kết luận: **chưa sẵn sàng triển khai**.

## 18. Bảng điểm Silk

| Chỉ tiêu | Kết quả |
|---|---|
| Discovery | Tìm trong 11 Silk: thấy 1, đúng nghiệp vụ |
| Reuse | 10 / 10 quy tắc lấy từ Silk |
| Coverage | Silk phủ công thức, ngoại lệ, kích hoạt; chưa phủ cách trình bày |
| Delta | 0 quy tắc mới; 2 tình huống nghiệm thu đề nghị thêm |
| Traceability | 13 / 13 FR có nguồn và UAT |
| Continuity | EVOLVE `pricing.fixed-selling-price` |
| Handoff Readiness | Đủ khối bàn giao; còn 8 câu hỏi mở |
| Rediscovery Cost Saved | Chưa đo |

## 19. Điều cần quyết

| Mã | Câu hỏi | Đề xuất | Ai quyết | Chặn |
|---|---|---|---|---|
| Q1 | Giá CO-DINH chưa thuế. Khi lập chứng từ thì cộng thuế thế nào? | Đợt đầu chỉ để tham khảo, máy bán chưa lấy | Kế toán trưởng | **Có** |
| Q2 | Giá vốn chính thức là số nào, lúc nào coi là "được xác nhận"? | Giá vốn bình quân kỳ đã tính gần nhất, sau khi ACC49 chạy xong | Kế toán trưởng | **Có** |
| Q3 | CO-DINH đứng đâu trong thứ tự lấy giá? | Đợt đầu không vào thứ tự lấy giá | Quản lý giá | **Có** |
| Q4 | Một giá toàn công ty hay theo chi nhánh? | Một bảng chung | Quản lý giá | **Có** |
| Q5 | Không khai tỷ lệ riêng thì có lấy của nhóm, nhãn, ngành không? | Có, giống TU-DONG | Quản lý giá | Không |
| Q6 | Giữ cả hai bảng tự động hay thay thế? | Giữ cả hai, ghi công thức cạnh tên | Quản lý giá | Không |
| Q7 | Ai được sửa tỷ lệ lãi, xem giá vốn và lịch sử? | Quyền đang có của DM10, DM14 | Chủ doanh nghiệp | Không |
| Q8 | Giữ lịch sử bao lâu? | Giữ toàn bộ | Chủ doanh nghiệp | Không |

> **Q2 đổi 15/12/2026 ([NT-DM-027](../../nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md)):** kế toán chọn giá làm gốc là **giá mua NCC cao nhất** (mọi NCC, mọi chi nhánh, chưa thuế, ĐVT gốc); chưa khai giá mua thì giá vốn bình quân như trên. <!-- [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027 (đóng góp) -->

## 20. Bàn giao Silk và nguồn

```yaml
silk_handoff:
  intent: Tự tính giá bán cố định cho từng đơn vị tính từ giá vốn và tỷ lệ lãi
  decision: EVOLVE
  existing:
    - {id: pricing.fixed-selling-price, version: 0.1.0, repo: hoanganh8389/open-ketoan, commit: a8904c60bb224a6d8dad1aad872cbc0e9af68862}
  candidate: null
  base_commit: 0f750d869
  rules: [R01, R02, R03, R04, R05, R06, R07, R08, R09, R10]
  invariants: [INV01, INV02, INV03, INV04]
  exceptions: [EX01, EX02, EX03, EX04, EX05, EX06]
  requirements: [FR01, FR02, FR03, FR04, FR05, FR06, FR07, FR08, FR09, FR10, FR11, FR12, FR13]
  uat: [UAT01, UAT02, UAT03, UAT04, UAT05, UAT06, UAT07, UAT08, UAT09, UAT10, UAT11, UAT12, UAT13, UAT14, UAT15, UAT16, UAT17, UAT18, UAT19]
  confirmed: []
  open_decisions: [Q1, Q2, Q3, Q4, Q5, Q6, Q7, Q8]
  blocking: [Q1, Q2, Q3, Q4]
  sources:
    - docs/silk/pricing.fixed-selling-price.silk.md
    - docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md
    - docs/nghiem-thu/danh-muc/NT-DM-024-gia-tu-dong-ty-le-lai.md
    - apps/api/src/modules/catalog/gia-ty-le-lai.ts
  contributors: []
  sharing: private
```

Đưa tệp PDF này cho Claude, Codex hoặc Cursor đang mở repo và nói: *"Triển khai nghiệp vụ này."*
