# NT-BH-091 · Hạch toán điểm thưởng theo doanh thu chờ phân bổ (3387)
<!-- [2026-12-04 04:20 PM khanhtd] NGHIEM-THU — soạn thiết kế từ câu trả lời của kế toán TGS 04/12 (V-02 bàn giao BH19); chưa chốt, chưa giữ chỗ code (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — Điểm thành viên (`modules/loyalty`), máy bán (`modules/pos`: voucher đổi điểm) |
| Màn hình | BH19 Tích điểm (cài đặt giá trị điểm); ACC41 Quy tắc hạch toán (lý do); máy bán |
| Bộ phận yêu cầu | Kế toán TGS (04/12/2026) |
| Ngày tạo | 04/12/2026 |
| Trạng thái | **Đã chốt mặc định** (Khánh, 04/12/2026 — kế toán xem lại §5) · chủ dự án **duyệt** hướng ở §4 ngày 01/01/2027, chưa có mã; kế toán chưa ký §5 |
| Trụ cột / tiêu chí | không |

## 1. Kế toán đã chốt (04/12/2026)

| Lúc | Bút toán |
|---|---|
| Bán, khách được tích điểm | Nợ 1311 (tổng thanh toán) / Có 5111 (phần hàng đã giao) / **Có 3387** (giá trị điểm thưởng) / Có 3331 (thuế trên tổng, hoá đơn đủ tổng) |
| Khách dùng điểm | **Nợ 3387 / Có 1311** khách hàng (cấn trừ) |
| Điểm hết hạn / bị xoá (công ty quy định kỳ) | **Nợ 3387 / Có 5111** |
| Khách trả hàng (điểm bị trừ lại) | Đảo phần 3387 tương ứng |

Kèm theo:
- Giá trị 1 điểm do công ty quy định (khai ở cài đặt).
- Không cần số dư đầu 3387: chương trình cũ đã dừng, điểm đã xoá hết từ 2025.
- Cộng điểm tay không thuộc chương trình này; tặng khách là chương trình tặng voucher, khi dùng ghi chi phí.

Thay cho cách tạm NT-BH-060 (Nợ 5211 / Có 511, lý do `POS-VOUCHER-DIEM`).

## 2. Hiện trạng

- Module tích điểm **không gửi chứng từ nào vào sổ** ("Điểm chỉ hạch toán lúc đổi" — manifest `loyalty`).
- Voucher đổi từ điểm được **chia vào dòng hàng** như giảm giá: doanh thu **và thuế** tính trên giá sau voucher; module pos nộp thêm phiếu `-VD` Nợ 5211 / Có 511 phần chưa thuế.

## 3. Đề xuất cách làm (chờ duyệt)

1. **Lúc tích** — module tích điểm nộp **phiếu kế toán** (`manual_journal`, qua cửa nạp, không viết số tài khoản) lý do mới `LOYALTY-DIEM-TICH`: **Nợ 5111 / Có 3387**, số tiền = điểm × giá trị 1 điểm. Cộng với phiếu bán (Nợ 1311 / Có 5111 / Có 3331) ra đúng bút toán ở §1.
2. **Lúc dùng điểm** — voucher đổi từ điểm thành **dòng thanh toán** (như voucher hãng NT-BH-026) theo một hình thức thanh toán "Voucher điểm" khai tài khoản 3387 → Kernel ghi **Nợ 3387 / Có 1311**. Hoá đơn và thuế tính trên **giá đủ**. Bỏ phiếu `-VD` 5211.
3. **Lúc hết hạn** — mỗi ngày gom điểm hết hạn (dòng `expire` của sổ điểm) và voucher đổi từ điểm hết hạn chưa dùng → một phiếu kế toán lý do `LOYALTY-DIEM-HET-HAN`: **Nợ 3387 / Có 5111**.
4. **Lúc trả hàng** — dòng hoàn điểm → phiếu kế toán lý do `LOYALTY-DIEM-TRA`: **Nợ 3387 / Có 5111** (đảo phần đã phân bổ của điểm bị trừ).
5. **Cài đặt** — BH19 thêm ô **Giá trị 1 điểm (đồng)**; trống thì không nộp phiếu, cổng nhắc "Chưa khai giá trị điểm".
6. Cặp tài khoản nằm trên lý do (ACC41), kế toán đổi được không sửa code. Lý do khai ở đơn vị, không thêm vào gói định khoản nền.

## 4. Rủi ro / việc phải duyệt

- **Mô hình một cửa hàng một sổ (P-0)**: khách tích ở cửa hàng A, dùng ở cửa hàng B → 3387 nằm ở sổ A, cấn trừ ở sổ B. Với một sổ nhiều chi nhánh thì không sao. Cần chủ dự án chốt cách chuyển giữa hai sổ.
- Đổi voucher đổi điểm từ giảm giá sang thanh toán làm **đổi thuế và hoá đơn** của đơn có voucher điểm (thuế tính trên giá đủ).

### Chủ dự án duyệt 01/01/2027 (chưa có mã)

<!-- [2027-01-01 05:44 PM Johnny Chu - Chu Hoàng Anh] OSFL-D — ghi quyết định của chủ dự án về voucher đổi điểm (open-kiot ADR-0013, GIA-Q5) -->
- **Voucher đổi điểm là hình thức thanh toán.** Doanh thu, thuế và hoá đơn tính trên giá đủ, theo §3. Voucher cửa hàng phát vẫn là giảm giá.
- **Điểm chỉ dùng trong cùng một sổ.** Dùng khác sổ thì chờ kế toán có bút toán đối trừ. Câu P-0 ở trên vì vậy không còn chặn 091a, 091b trong phạm vi một sổ.
- Phần "chủ dự án duyệt" ở cột Chặn bởi của §6 đã xong. 091a và 091b vẫn phải lên **cùng lúc**.
- Phần kế toán xem lại ở §5 **chưa có chữ ký**. Đây là chính sách của dự án, không phải xác nhận đúng luật thuế.

Nguồn: [open-kiot ADR-0013](https://github.com/hoanganh8389/open-kiot/blob/main/docs/adr/ADR-0013-gia-goc-truoc-thue.md).

## 5. Mặc định Khánh chốt (kế toán bận, xem lại khi rảnh)
<!-- [2026-12-04 05:40 PM khanhtd] NGHIEM-THU — chốt mặc định 4 câu còn treo, chia đợt, ghi việc chặn (đóng góp) -->

| # | Câu | Mặc định | Lý do |
|---|---|---|---|
| 1 | Dùng điểm = Nợ 3387 / Có 1311 nghĩa là hoá đơn đủ giá, thuế trên giá đủ, voucher điểm là khoản thanh toán? | **Có** | Đúng nghĩa bút toán kế toán đưa (cấn trừ công nợ khách, doanh thu đã ghi đủ lúc tích) |
| 2 | Số ghi 3387 lúc tích | **Số điểm × giá trị 1 điểm**, không tách thuế | Khớp số cấn trừ lúc dùng (Có 1311 là số gồm thuế); kế toán bảo khác thì đổi công thức một chỗ |
| 3 | Voucher đổi từ điểm hết hạn chưa dùng | **Kết chuyển Nợ 3387 / Có 5111** như điểm hết hạn | Cùng bản chất: phần điểm khách không dùng |
| 4 | Thời điểm kết chuyển hết hạn | **Gom theo ngày**, một phiếu mỗi ngày mỗi cửa hàng | Khớp việc hết hạn chạy hằng đêm; cuối tháng không phải làm tay |

## 6. Chia đợt và việc chặn

| Đợt | Việc | Chặn bởi |
|---|---|---|
| 091a | Voucher điểm thành dòng thanh toán (hình thức `VC-DIEM` → 3387), bỏ phiếu `-VD` 5211; hoá đơn đủ giá | **Chủ dự án duyệt đổi thuế / hoá đơn** (NT-BH-088 đã nhả `modules/pos/api/order-service.ts` ngày 04/12) |
| 091b | Loyalty nộp phiếu tích / hoàn / hết hạn (Nợ 5111 / Có 3387, Nợ 3387 / Có 5111); ô Giá trị 1 điểm | Phải lên **cùng lúc** với 091a (làm riêng thì 3387 chỉ tăng, phần dùng vẫn vào 5211); chủ dự án chốt mô hình P-0 (tích ở sổ A, dùng ở sổ B) |

Không đợt nào đổi gói định khoản nền: ba lý do `LOYALTY-DIEM-*` và hình thức `VC-DIEM` kế toán khai ở ACC41 / DM05 của đơn vị; lý do chưa khai thì Core từ chối phiếu kế toán, đơn bán vẫn ghi (như `POS-VOUCHER-DIEM`).

## 7. Nơi sửa (dự kiến, sau khi chốt)

| Tệp | Đổi |
|---|---|
| `modules/loyalty/…` | Nộp phiếu kế toán khi tích / hoàn / hết hạn; cài đặt giá trị điểm |
| `modules/pos/api/domain/point-voucher.ts`, `voucher.ts`, `order-service.ts` | Voucher điểm thành dòng thanh toán; bỏ phiếu `-VD` |
| `docs/huong-dan/loyalty-diem.md`, `hinh-thuc-thanh-toan.md` | Hướng dẫn |
