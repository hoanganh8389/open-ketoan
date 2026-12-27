# BL-16 — Giải thích quyền, hạn mức theo phân công, uỷ quyền theo giờ, quyền lúc ký
<!-- [2026-12-27 12:40 PM Johnny Chu - Chu Hoàng Anh] BL-16 — thiết kế trước khi viết mã; lane 1 làm thay lane 4 theo lệnh chủ 27/12 -->

> **Trạng thái 27/12/2026:** thiết kế xong, đang làm lát 1 (API).

Yêu cầu FR28, FR29, FR31, FR32; ca UAT28, UAT29, UAT31, UAT32 ([nghiệp vụ M03](van-hanh-chuoi.md)). Kiểm soát KT07-C02, C03, C09, C10 ([bổ sung kiểm soát](BO-SUNG-KIEM-SOAT.md)). Theo BACKLOG: mở rộng mục "Xem như" đang có, không làm màn mới.

## 1. Hiện trạng

Lõi open-silk (bản 0.9.15 đang ghim) đã có đủ phần chung. Phần này do lane 1 làm ở L1-02, L1-04, L1-05 và đều đã đạt:

| Phần của lõi | Có gì |
|---|---|
| Δ1 uỷ quyền theo giờ | `core.roles.assign` nhận `validFromAt`, `validUntil` (giờ phút); bộ tính coi 17:00 là đã hết |
| Hạn mức theo phân công | `core.roles.assign` nhận `amountMax`. Bộ tính lấy số nhỏ hơn giữa luật và lần gán. **Chỉ áp cho quyền khai `operation: "approve"`** |
| Δ3 bằng chứng lúc ký | `ctx.authz.require(quyền, tài nguyên)` trong action ghi quyết định cùng các bước vào bằng chứng (bảng `audit_logs`, mục `authz` trong `after_data`), kể cả khi bị từ chối |
| Giải thích | `explain()` trả từng bước: sổ quyền, lần gán chứa tài nguyên, luật Cấm, luật Cho, điều kiện (hạn mức), tách nhiệm |

open-ketoan chưa nối phiếu chuyển kho vào phần nào trong số đó:

- Lệnh duyệt xuất `kho.transfer.ship` chỉ kiểm quyền toàn đơn vị (`kho:transfer-approve-issue`). Người chỉ có ghế ở một kho không gọi được lệnh này. Người có quyền toàn đơn vị thì duyệt được mọi kho.
- Quyền `kho:transfer-approve-issue` chưa khai `operation`, nên `amountMax` của lần gán không có tác dụng. Khuôn manifest (`docs/contracts/BIZCITY-MODULE-v1.schema.json`) còn cấm trường này.
- Phiếu chuyển kho không có cột tiền. Giá vốn tính theo tháng, sau khi ghi sổ.
- Không có câu trả lời "ai làm được", và không có chỗ đọc lại thẩm quyền lúc ký.

## 2. Quyết định của chủ dự án (27/12/2026)

| Câu | Chốt |
|---|---|
| Giá trị phiếu chuyển kho để so hạn mức | Số lượng × đơn giá bình quân của tháng gần nhất đã tính giá vốn (`inventory_costs`), theo nhóm giá vốn của chi nhánh xuất và loại kho như kiểm kê. Không thêm cột, không migration. Giá trị là ước tính và được ghi vào bằng chứng |
| Dòng chưa từng có giá vốn | Cho duyệt, có nhắc (R-GATE-9): không cộng vào tổng; câu trả lời và bằng chứng ghi "n dòng chưa có giá, hạn mức chưa xét đủ" |

## 3. Luật

| # | Luật | Ca |
|---|---|---|
| 1 | Duyệt xuất (`kho.transfer.ship`) và "lập và xuất luôn" (`kho.transfer.create` không nháp) gọi bộ tính quyền của lõi trên **chính phiếu**: chi nhánh, kho, đường dẫn đơn vị của bên xuất, giá trị ước tính. Vị trí đọc ở máy chủ từ phiếu, không lấy từ thân yêu cầu | UAT29 |
| 2 | Quyền `kho:transfer-approve-issue` là thao tác duyệt (`operation: "approve"`): hạn mức của lần gán có tác dụng | UAT28 |
| 3 | Bị từ chối vì hạn mức: câu báo nêu giá trị ước tính, hạn mức lớn nhất người đó có, và tối đa 5 người duyệt được phiếu này ngay lúc này. Danh sách không gồm người lập, người sửa cuối (BL-04) và chính người hỏi | UAT28, KT07-C03 |
| 4 | Uỷ quyền có giờ hết: hết giờ thì máy chủ từ chối, gọi thẳng API cũng vậy. Hạn mức riêng của lần uỷ quyền áp như luật 2. Người lập vẫn không tự duyệt (BL-04 giữ nguyên) | UAT31, KT07-C02 |
| 5 | Duyệt xuất xong, bằng chứng của lệnh giữ phân công đã dùng, kết quả từng bước và giá trị đã so | UAT32 |
| 6 | Đọc thẩm quyền của chữ ký xuất: **lúc ký** "Đúng thẩm quyền" / "Không đúng thẩm quyền" theo bằng chứng; phiếu cũ không có bằng chứng thì "Không kết luận được" (R11), không đoán. **Hôm nay** người đó "Còn quyền" / "Không còn quyền" tính lại theo phân công hiện tại. Chữ ký đúng lúc ký vẫn đúng dù hôm nay không còn quyền | UAT32, KT07-C09, KT07-C10 |
| 7 | Giải thích cho người hỏi: trả từng bước của bộ tính trên phiếu này. Hỏi thay người khác cần `users:write` (luật của lõi) | FR28 |

Q-09 (cộng dồn phiếu bị chia nhỏ để lách hạn mức) chưa chốt nên không làm ở BL-16; KT07-C04 để sau.

## 4. Cách làm

**Lát 1 — API (không migration, không đổi packages):**

- Khuôn manifest thêm trường tuỳ chọn `operation` cho quyền (thêm, không bỏ gì; module cũ không đổi). Bộ sinh `sinh:quyen` chép trường này từ tệp quyền sang manifest.
- `modules/phan-quyen/permissions/kho.json`: `kho:transfer-approve-issue` có `operation: "approve"`.
- Tệp mới (đề xuất) tham-quyen-xuat.ts ở phân hệ kho: giá trị ước tính, tài nguyên của phiếu, kiểm thẩm quyền (gọi `ctx.authz.require`, bị từ chối thì dựng câu báo từ `explain` và danh sách người làm được), đọc thẩm quyền lúc ký từ bằng chứng.
- `kho.transfer.ship` khai `seat: 'optional'` để người có ghế theo kho gọi được; quyền thật quyết ở luật 1. `kho.transfer.create` không nháp kiểm cùng luật trước khi ghi sổ đầu xuất.
- API đọc mới (đề xuất), đường dẫn `tham-quyen` dưới một phiếu chuyển kho, trả giải thích cho người hỏi (luật 7), giá trị ước tính, người duyệt được (luật 3) và thẩm quyền của chữ ký xuất (luật 6).
- Test qua API thật (đề xuất) bl-16-tham-quyen-xuat.test.ts: UAT28, UAT29, UAT31, UAT32 và dòng chưa có giá.

**Lát 2 — màn (giữ chỗ thêm khi bắt đầu):** câu từ chối và "ai làm được" ở phiếu chuyển kho; khối "Thẩm quyền chữ ký" trên phiếu; ô giờ hết và hạn mức trong hộp gán vai của HT12; mục "Xem như" thêm thử quyền trên một phiếu.
