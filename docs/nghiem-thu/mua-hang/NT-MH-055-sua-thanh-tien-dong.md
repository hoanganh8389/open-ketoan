# NT-MH-055 · Phiếu mua: sửa tay Thành tiền chưa thuế và Tiền thuế của dòng cho khớp hoá đơn GTGT
<!-- [2026-12-10 kiennt] NGHIEM-THU — NT-MH-055: tạo phiếu theo yêu cầu người dùng 10/12/2026 ("sửa thành tiền có thể nhập được vì thi thoảng lệch 1 đồng do làm tròn so với hoá đơn GTGT"); chốt qua câu trả lời 10/12: lệch chỉ cảnh báo, không chặn; cho sửa cả Tiền thuế. -->

| | |
|---|---|
| Phân hệ | Mua hàng |
| Màn hình | Chứng từ mua hàng: lưới hàng của PhieuMuaForm (phiếu nhập mua, đơn đặt, trả hàng…) và lưới mua dịch vụ / chi phí mua hàng / mua không qua kho (DongDichVu) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 10/12/2026 |
| Trạng thái | Chờ nghiệm thu |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị
Thành tiền chưa thuế (SL × đơn giá − CK) và tiền thuế do phần mềm làm tròn đôi khi lệch 1 đồng so với hoá đơn GTGT của NCC.
Kế toán cần ghi đúng số trên hoá đơn để:
- tiền hàng, thuế đầu vào và công nợ NCC khớp hoá đơn;
- đối chiếu hoá đơn không báo lệch.

## 2. Khai báo trước
- Dòng hàng mua (`buy`) có thêm `invoiceFix = { beforeTax?, tax?, base, taxCode }` (lưu trong `data` của phiếu, không thêm cột). Trong đó:
  - `beforeTax`, `tax`: số sửa tay;
  - `base`: thành tiền chưa thuế phần mềm tính lúc sửa;
  - `taxCode`: thuế suất lúc sửa.
- Máy chủ và màn hình tính lại bằng cùng một hàm (`computeDoc`). Số sửa tay **chỉ áp khi** thành tiền tính ra và thuế suất còn đúng như lúc sửa.
  - Đổi SL, đơn giá, chiết khấu hay thuế suất thì số sửa tay tự bỏ, quay về số phần mềm tính. Không có chuyện giữ số cũ sai.
- Tiền thuế:
  - sửa tay thì lấy số sửa;
  - chỉ sửa thành tiền thì thuế tính lại từ thành tiền mới (giá chưa thuế: × thuế suất, làm tròn; giá gồm thuế: tổng gồm thuế giữ nguyên, thuế = tổng − thành tiền).
- Không chặn mức lệch (người dùng chọn). Lệch quá **số lượng của dòng** đồng (tối thiểu 1 đồng) so với số phần mềm tính thì ô tô vàng, rê chuột thấy số tính và mức lệch.
- Không migration, không đổi luật hạch toán: bút toán đọc thành tiền / thuế của dòng như cũ.

- Lưới mua dịch vụ (bổ sung theo yêu cầu 10/12/2026: "cho sửa thành tiền cả ở lưới mua dịch vụ"):
  - ô **Thành tiền**: dòng **đã có đơn giá** lúc bấm vào ô → giữ đơn giá, ghi số sửa tay như lưới hàng hoá; dòng **chưa có đơn giá** → như cũ, đơn giá = thành tiền ÷ số lượng;
  - ô **Tiền thuế** nhập được, có ↺ và tô vàng như lưới hàng hoá.

## 3. Các bước thao tác
1. Mở phiếu mua (mới hoặc nháp). Cột **Thành tiền chưa thuế (sau CK)** và **Tiền thuế** của dòng hàng mua là ô nhập số.
2. Gõ số trên hoá đơn vào Thành tiền chưa thuế. Tiền thuế, Thành tiền gồm thuế, dòng Cộng và Tổng tiền thanh toán tính lại theo.
3. Gõ số thuế trên hoá đơn vào Tiền thuế nếu cũng lệch.
4. Ô đã sửa tay có dấu (chữ đậm + nút ↺ "Về số tính"). Bấm ↺ hoặc xoá trống ô thì quay về số phần mềm tính.
5. Đổi SL / đơn giá / CK / thuế suất của dòng thì số sửa tay bỏ, ô về số tính.
6. Phiếu đã duyệt (chỉ xem): ô chỉ hiện số, không sửa.

## 4. Kết quả mong đợi
- Dòng 3 × 33.333 = 99.999, thuế 8% = 8.000. Sửa thành tiền 100.000 → thuế 8.000, gồm thuế 108.000. Ghi rồi mở lại thì vẫn 100.000.
- Sửa Tiền thuế 7.999 → gồm thuế 107.999; công nợ NCC và bút toán thuế theo số này.
- Đổi SL thành 4 → ô về 133.332, thuế tính lại.
- Lệch 5.000 đồng trên dòng SL 3 → ô tô vàng, rê chuột thấy "Phần mềm tính 99.999 — lệch 5.001"; vẫn ghi được.

7. Lưới mua dịch vụ: dòng 3 × 33.333 (thành tiền 99.999), gõ Thành tiền 100.000 → đơn giá vẫn 33.333, ô đậm + ↺; dòng mới chưa có đơn giá, gõ Thành tiền 50.000 → đơn giá 50.000.

## 5. Kết quả chạy
Ngày 10/12/2026, nhánh `feat/mh-sua-thanh-tien`:
- `apps/api/test/nt-mh-055-sua-thanh-tien-dong.test.ts`: 9/9 qua (thêm `invoiceFixWith` dùng chung hai lưới và chứng từ mua dịch vụ `cost`).
  - Bộ tính: các ví dụ ở mục 4; giá gồm thuế (sửa 100.000 → 100.001 thì thuế 7.999, tổng 108.000 giữ nguyên); dòng quà không áp.
  - Máy chủ: lưu → đọc lại giữ `invoiceFix`; duyệt → Nợ 15x 100.000, Nợ 133 7.999, Có 331 107.999. Gửi `invoiceFix` không có số sửa thì bỏ qua.
- Bộ test phiếu mua (`mua-hang*`, `nt-mh*`): 22 tệp, 209/209 qua.
- Thử tay trên bản sao dữ liệu thật (phiếu nháp, không ghi):
  - sửa thành tiền 42.000.000 → 42.000.001: ô đậm, có ↺, Cộng và Tổng thanh toán 46.200.001;
  - tiền thuế 4.200.050 trên dòng SL 1: ô vàng, rê chuột "phần mềm tính 4.200.000, lệch +50";
  - bấm ↺ thì thành tiền về 42.000.000; đổi SL 2 thì cả hai ô về số tính 84.000.000 / 8.400.000;
  - chi phí mua hàng (lưới dịch vụ), chứng từ mới không ghi: 3 × 33.333 → gõ 100.000, đơn giá giữ 33.333, Tổng 108.000; thuế 7.999 → Tổng 107.999;
    dòng mới chưa có đơn giá gõ 50.000 → đơn giá 50.000.
