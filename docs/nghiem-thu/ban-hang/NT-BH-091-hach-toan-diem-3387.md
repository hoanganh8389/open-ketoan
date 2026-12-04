# NT-BH-091 · Hạch toán điểm thưởng theo doanh thu chờ phân bổ (3387)
<!-- [2026-12-04 04:20 PM khanhtd] NGHIEM-THU — soạn thiết kế từ câu trả lời của kế toán TGS 04/12 (V-02 bàn giao BH19); chưa chốt, chưa giữ chỗ code (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — Điểm thành viên (`modules/loyalty`), máy bán (`modules/pos`: voucher đổi điểm) |
| Màn hình | BH19 Tích điểm (cài đặt giá trị điểm); ACC41 Quy tắc hạch toán (lý do); máy bán |
| Bộ phận yêu cầu | Kế toán TGS (04/12/2026) |
| Ngày tạo | 04/12/2026 |
| Trạng thái | **Đang soạn** — chờ kế toán xác nhận §5 và chủ dự án duyệt §3 (đụng gói định khoản dùng chung) trước khi giữ chỗ code |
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
6. Cặp tài khoản nằm trên lý do (ACC41), kế toán đổi được không sửa code. Thêm ba lý do vào gói định khoản nền = **đổi thứ dùng chung** → cần chữ chốt của chủ dự án.

## 4. Rủi ro / việc phải duyệt

- **Mô hình một cửa hàng một sổ (P-0)**: khách tích ở cửa hàng A, dùng ở cửa hàng B → 3387 nằm ở sổ A, cấn trừ ở sổ B. Với một sổ nhiều chi nhánh thì không sao. Cần chủ dự án chốt cách chuyển giữa hai sổ.
- Đổi voucher đổi điểm từ giảm giá sang thanh toán làm **đổi thuế và hoá đơn** của đơn có voucher điểm (thuế tính trên giá đủ).

## 5. Câu hỏi còn lại cho kế toán

1. Dùng điểm ghi Nợ 3387 / Có 1311 nghĩa là **hoá đơn ghi đủ giá, thuế GTGT tính trên giá đủ**, phần voucher điểm là khoản thanh toán — đúng không?
2. Số ghi 3387 lúc tích = số điểm × giá trị 1 điểm (đã gồm thuế, không tách thuế) — đúng không?
3. Voucher đổi từ điểm mà hết hạn chưa dùng cũng kết chuyển Nợ 3387 / Có 5111 như điểm hết hạn — đúng không?
4. Kết chuyển hết hạn ghi theo ngày hết hạn, hay gom cuối tháng?

## 6. Nơi sửa (dự kiến, sau khi chốt)

| Tệp | Đổi |
|---|---|
| `db/packs/vn-tt99-nen.posting-pack.json` | Ba lý do `LOYALTY-DIEM-*` |
| `modules/loyalty/…` | Nộp phiếu kế toán khi tích / hoàn / hết hạn; cài đặt giá trị điểm |
| `modules/pos/api/domain/point-voucher.ts`, `voucher.ts`, `order-service.ts` | Voucher điểm thành dòng thanh toán; bỏ phiếu `-VD` |
| `docs/huong-dan/loyalty-diem.md`, `hinh-thuc-thanh-toan.md` | Hướng dẫn |
