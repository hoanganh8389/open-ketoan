# 50 — Luồng công cụ dụng cụ, tài sản cố định, chi phí trả trước (09/12/2026)

<!-- [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — luồng trọn CCDC / TSCĐ / chi phí chờ phân bổ theo tài liệu yêu cầu nghiệp vụ của kế toán (mục 4, Epic 4 US-PBCP-08a/b/c), đối chiếu và phần đã bổ sung (đóng góp) -->

Chuẩn đối chiếu: Google Doc "Quy trình mua – bán hàng hoá thương mại" (kế toán soạn), mục **4. Phân hệ Chi phí chờ phân bổ và CCDC (TK 242)**
và **Epic 4** (US-PBCP-08a ghi tăng, 08b phân bổ hằng tháng, 08c điều chuyển / ghi giảm). Liên quan: tài liệu 48 (một định danh), 49 (lập chứng từ mua theo hoá đơn).

## 1. Nguyên tắc

1. **Mỗi đối tượng một thẻ, định danh duy nhất.**
   - Mua N cái CCDC / TSCĐ là N thẻ, N mã, mỗi thẻ số lượng 1.
   - Mỗi thẻ mang `seri_item_id` (ULID) không đổi suốt vòng đời. Mã thẻ chỉ là nhãn in tem.
   - Mọi nghiệp vụ sau đó (phân bổ / khấu hao, điều chuyển, cấp phát, thu hồi, kiểm kê, ghi giảm, thanh lý) gắn với đúng thẻ đó. Thanh lý một cái là thanh lý riêng thẻ của cái đó.
2. **Không tự sinh mã hàng ở danh mục hàng hoá** cho CCDC / TSCĐ. Thẻ khai ở phân hệ Công cụ dụng cụ / Tài sản cố định.
3. **Mọi nghiệp vụ là chứng từ ở sổ chứng từ chung** (`business_documents`, phân hệ `tai-san`) và có trạng thái:

   | Chứng từ | Loại |
   |---|---|
   | Ghi tăng | `asset.increase` |
   | Ghi giảm | `asset.decrease` |
   | Điều chuyển | `asset.transfer` |
   | Đánh giá lại | `asset.revalue` |
   | Kiểm kê | `asset.count` |
   | Cấp phát | `asset.issue` |
   | Thu hồi | `asset.recall` |
   | Khấu hao / phân bổ kỳ | `asset.depreciation` |

   - Chứng từ có hạch toán theo trạng thái phiếu kế toán: Chờ duyệt → Hoàn tất (đã ghi sổ) / Huỷ.
   - Chứng từ không hạch toán (điều chuyển cùng đơn vị, kiểm kê, cấp phát, thu hồi) ở trạng thái Hoàn tất ngay khi ghi.
   - Mỗi dòng chứng từ mang `seri` của thẻ (migration 0225). Sổ chứng từ tra được toàn bộ lịch sử của một đối tượng.
   - Liên kết: ghi tăng → chứng từ mua nguồn; mọi phiếu → phiếu kế toán đã ghi sổ.

## 2. Luồng nghiệp vụ

### Bước 1 — Khai báo loại (ACC37 Nhóm / loại tài sản)

Mỗi loại mang các thông số mặc định sau. Thẻ thuộc loại sẽ lấy sẵn, sửa được trên thẻ.

| Thông số | Ghi chú |
|---|---|
| TK tài sản / TK chờ phân bổ | TSCĐ dùng TK tài sản; CCDC, chi phí trả trước dùng TK chờ phân bổ (2421x / 2422x) |
| TK chi phí | 641x cửa hàng, 642x văn phòng |
| Số tháng mặc định | |
| **Phương pháp phân bổ** | **Theo số ngày thực tế** (mặc định) hoặc **Đều theo tháng** |

### Bước 2 — Ghi tăng (US-PBCP-08a)

| Nguồn | Thao tác | Hạch toán |
|---|---|---|
| Mua về dùng ngay, có hoá đơn | MH22 → Lập chứng từ mua ▾ → mục đích **Công cụ dụng cụ** / **Tài sản cố định**. Trên từng dòng bấm **+ Khai thẻ**: bảng N dòng (mã · tên · nguyên giá) điền sẵn, mã liên tiếp, nguyên giá chia đều. Duyệt chứng từ mua thì thẻ tự nối về chứng từ nguồn | Nợ 242x (hoặc 211x), 1331 / Có 331, 111, 112 |
| Xuất CCDC từ kho cho cửa hàng | KHO09 xuất dùng mục đích CCDC → ACC22 **Ghi tăng** → chọn phiếu xuất | Nợ 242 / Có 153 |
| Thuê mặt bằng trả trước, sửa chữa, bản quyền | Chứng từ mua mục đích Chi phí, TK 242 trên dòng → ACC23 **Ghi tăng** từ chứng từ | Nợ 242, 1331 / Có 331, 112 |
| Không qua mua (chuyển sổ, nhận góp vốn, được tặng…) | ACC22 / ACC28 → nút **Ghi tăng** (mặc định thêm thẻ độc lập): nhập nguyên giá, luỹ kế, số tháng còn lại | Theo nghiệp vụ nguồn; chuyển sổ không hạch toán lại |
| Chứng từ mua / xuất kho còn sót chưa lập thẻ | Mũi tên cạnh **Ghi tăng** → Lập thẻ từ chứng từ mua / xuất kho còn sót | Theo chứng từ nguồn đã ghi sổ |

Từ 09/12 mua CCDC / TSCĐ bắt buộc khai thẻ ngay trên chứng từ mua (luồng tập trung), nên ở ACC22 / ACC28 nút Ghi tăng mặc định là thêm thẻ độc lập. Riêng Chi phí chờ phân bổ (ACC23: thuê nhà, bảo hiểm…) không khai thẻ trên chứng từ mua nên vẫn lập thẻ từ chứng từ là chính.

Kiểm soát khi ghi tăng:
- Chưa khai đủ thẻ (mỗi cái một thẻ) thì không duyệt được chứng từ mua.
- Thẻ CCDC / chi phí trả trước có **nguyên giá từ 30.000.000 đ** (ngưỡng TSCĐ, TT 45/2013) thì phần mềm cảnh báo "cân nhắc ghi nhận ở phân hệ Tài sản cố định", chỉ ghi khi kế toán xác nhận (AC3).
- Chi nhánh (trung tâm chi phí) là bắt buộc. Bộ phận, khoản mục ghi trên thẻ để phân bổ đúng đối tượng chịu chi phí.

### Bước 3 — Phân bổ / khấu hao hằng tháng (US-PBCP-08b) — ACC31

- Bút toán: Nợ TK chi phí của thẻ (chi nhánh, bộ phận, khoản mục) / Có 242x (CCDC, chi phí trả trước) hoặc Có 214x (TSCĐ). Mỗi chi nhánh một phiếu.
- Tháng bắt đầu:
  - **Theo số ngày thực tế**: tính theo số ngày sử dụng.
  - **Đều theo tháng**: tính trọn tháng.
- Tháng cuối nhận phần lẻ, tổng phân bổ đúng bằng giá trị phân bổ.
- Thẻ phân bổ hết hiện trạng thái **Đã kết thúc phân bổ** (TSCĐ: **Đã khấu hao hết**).
- Chạy lại một kỳ không ghi đôi: phần mềm đảo bút toán cũ của kỳ rồi ghi lại theo số mới.
- Kế hoạch phân bổ các tháng tới xem ở TS01.

### Bước 4 — Điều chuyển (US-PBCP-08c) — ACC33

- **CCDC, chi phí trả trước**:
  - Không phát sinh bút toán, chỉ đổi chi nhánh chịu chi phí.
  - Tháng điều chuyển vẫn phân bổ cho nơi cũ; **từ tháng sau** phân bổ cho nơi nhận (BR-08c.1).
  - Lịch sử điều chuyển lưu ở chứng từ điều chuyển.
- **TSCĐ**: tháng điều chuyển chia theo số ngày sử dụng ở mỗi nơi.
- **Khác đơn vị hạch toán**: lập hai phiếu kết chuyển số dư qua 13681 / 33681.
  - CCDC: số dư tính đến hết tháng điều chuyển.
  - TSCĐ: số dư tính đến hết tháng trước.

### Bước 5 — Cấp phát, thu hồi, kiểm kê

- **Cấp phát / thu hồi**: giao thẻ cho người giữ, bộ phận, vị trí. Không bút toán.
- **Kiểm kê (ACC35)**:
  - Ghi kết quả (còn, hỏng, không dùng, thiếu) và số lượng thực tế.
  - Danh sách có cột **Chênh lệch** (thực tế − sổ). Số âm là thiếu, kế toán xử lý ghi giảm (BR-08c.4).

### Bước 6 — Ghi giảm, thanh lý (US-PBCP-08c) — ACC30

Mở thẻ → **Ghi giảm / thanh lý**. Phần mềm gợi ý định khoản; kế toán soát, sửa rồi ghi sổ.

| Trường hợp | Hạch toán gợi ý |
|---|---|
| CCDC / chi phí trả trước — **thông thường** (hết sử dụng, đóng cửa hàng, chấm dứt thuê sớm) | Nợ TK chi phí của thẻ / Có 242x: toàn bộ phần chưa phân bổ |
| CCDC / chi phí trả trước — **bất thường** (mất, hỏng ngoài dự kiến) | Nợ 8111 / Có 242x |
| TSCĐ | Nợ 2141 (hao mòn luỹ kế), Nợ 8111 (giá trị còn lại) / Có 211x |
| Thu tiền thanh lý (nút **Giá bán thanh lý**) | Nợ 1111 (sửa 112x / 131x) / Có 7111, Có 33311 |
| Chi phí thanh lý | Nợ 8111 / Có 1111 |

Luỹ kế trong định khoản ghi giảm **đã gồm phần trích của tháng ghi giảm** (tính tới ngày trước ngày giảm). Sau khi ghi sổ phiếu ghi giảm, kế toán chạy tính tháng đó. Phiếu ghi giảm cộng với lần tính tháng sẽ đúng bằng giá trị tài sản, 214 / 242 về 0 (sửa lỗi trích trùng trước đây). Ghi sổ xong thẻ chuyển **Đã ghi giảm**, thôi trích từ ngày giảm.

## 3. Đối chiếu yêu cầu của kế toán

| Yêu cầu | Trạng thái 09/12 |
|---|---|
| BR-08a.1 Loại mang số kỳ, phương pháp, TK chi phí | **Đã bổ sung** phương pháp phân bổ (0226); số kỳ, TK đã có |
| Bắt buộc trung tâm chi phí | Đạt theo chi nhánh; bộ phận ghi trên thẻ |
| AC3 Cảnh báo ngưỡng TSCĐ | **Đã bổ sung** (30.000.000 đ, xác nhận mới ghi) |
| BR-08a.4 Ghi tăng từ hoá đơn / từ phiếu xuất CCDC | Đạt |
| BR-08b.1 Phân bổ Nợ 641/642 / Có 242 | Đạt |
| BR-08b.2 Không chạy trùng kỳ | Đạt (chạy lại = đảo + ghi lại, không ghi đôi) |
| BR-08b.3 Kỳ đầu theo số ngày | Đạt, nay chọn được "Đều theo tháng" |
| BR-08b.4 Kỳ cuối nhận phần lẻ; trạng thái Đã kết thúc | Đạt; **đã bổ sung** hiển thị Đã kết thúc phân bổ |
| BR-08c.1 Điều chuyển không bút toán, từ kỳ sau | **Đã sửa**: CCDC tháng điều chuyển ở nơi cũ |
| BR-08c.2 Ghi giảm: phần còn lại vào chi phí, bất thường vào 811 | **Đã bổ sung** lựa chọn Thông thường / Bất thường; **sửa lỗi trích trùng tháng ghi giảm** |
| BR-08c.3 Thanh lý có thu: Nợ 111/112 / Có 711, 3331 | **Đã sửa** mặc định Nợ 1111 |
| BR-08c.4 Kiểm kê đối chiếu sổ | **Đã bổ sung** cột Chênh lệch |
| Sổ chứng từ + vòng đời | Đạt; **đã bổ sung** seri trên dòng chứng từ (0225) |

## 4. Việc còn lại (chờ kế toán chốt / làm sau)

1. **Hợp đồng thuê**: số kỳ phân bổ không vượt thời hạn thuê còn lại (BR-08a.2), tiền cọc 244. Cần nối thẻ với hợp đồng thuê (danh mục hợp đồng đã có), chưa chặn.
2. **Kiểm kê hàng loạt theo cửa hàng**: một phiếu nạp sẵn mọi thẻ của chi nhánh.
3. **Duyệt** cho phiếu không hạch toán (điều chuyển, cấp phát, kiểm kê): hiện Hoàn tất ngay; làm cùng phân quyền.
4. **Ngưỡng ghi thẳng chi phí** cho CCDC giá trị nhỏ: kế toán chốt mức (câu hỏi mở trong tài liệu).
5. **Thẻ khai rồi nhưng chứng từ mua không lưu** thành thẻ chưa có chứng từ nguồn.
   - Đã giảm rủi ro: khai thẻ xong, phiếu mua được đánh dấu có thay đổi chưa lưu, nên khi đóng phần mềm sẽ nhắc.
   - Thẻ thừa xoá ở ACC22 (thẻ chưa trích được xoá).
   - Hướng tiếp: thẻ khai từ dòng mua ở trạng thái nháp, chỉ hiệu lực khi chứng từ mua được duyệt.
6. Dữ liệu tài sản cũ trên máy chủ dev: người có quyền máy chủ chạy lệnh xoá (bản lệnh gửi riêng, chưa đưa vào repo vì là tệp khung cần chủ dự án duyệt).

## 5. Mua dịch vụ (mục đích Chi phí) — liên quan

Chứng từ mua mục đích **Chi phí** (điện, nước, viễn thông, vận chuyển…) không lập thẻ, nhưng mỗi dòng **bắt buộc ghép một mã dịch vụ** thuộc nhóm Dịch vụ để tham chiếu chi phí theo dịch vụ.

| Thao tác | Kết quả |
|---|---|
| Ô Ghép mã chỉ tìm trong nhóm Dịch vụ | Không chọn nhầm mã hàng hoá |
| **+** ở ô Ghép mã → Thêm nhanh mã dịch vụ | Chỉ nhập tên (bỏ phần kỳ "tháng 10 năm 2026"); mã tự sinh; không ĐVT, giá mua, giá bán. Tên đã có thì dùng lại mã đó |
| Ghép xong | Lần sau hoá đơn cùng NCC tự nhận mã; hoá đơn vẫn được gợi ý **Mua dịch vụ** |
| Thuế suất, đơn giá | Giữ theo hoá đơn NCC, không lấy theo danh mục |
| TK chi phí bắt buộc khoản mục (vd 6427x) | Chọn khoản mục trên đầu phiếu rồi duyệt |
