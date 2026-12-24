# BL-04 — Người lập không tự duyệt phiếu chuyển kho
<!-- [2026-12-24 04:45 PM kiennt] BL-04 — thiết kế trước khi viết mã (đóng góp) -->

Quy tắc R04, ca L4-C01. Màn KHO01.

## 1. Hiện trạng

- Người lập phiếu nháp tự duyệt xuất được; ca H4 ở `apps/api/test/kho01-pham-vi-theo-phia.test.ts` đang là `it.fails`.
- Phiếu đã lưu mã người lập, người sửa cuối, người duyệt xuất (`created_actor`, `edited_actor`, `shipped_actor`, S028-30); chưa luật nào đọc. Không cần migration.

## 2. Luật

| # | Luật |
|---|---|
| 1 | Người lập phiếu nháp không duyệt xuất phiếu đó: 403, phiếu vẫn là nháp, sổ kho không đổi |
| 2 | Người sửa nội dung cuối cùng cũng không duyệt xuất được |
| 3 | Sửa kèm duyệt trong một lần ghi (`PUT` với `mode: ship`) là tự duyệt phần mình vừa sửa: bị chặn |
| 4 | Không miễn cho chủ đơn vị, cùng nghĩa với `separation: not_creator` của lõi |
| 5 | Phiếu nháp cũ thiếu mã người lập: không duyệt được, báo lập lại phiếu |
| 6 | So bằng mã người, không so bằng tên; API không trả mã người, chỉ trả cờ được duyệt hay không |

## 3. Đường còn để ngỏ

"Lập và xuất luôn" (`POST` với `mode` khác `draft`) giữ như cũ theo Q-P3-3, chủ dự án chốt 19/12. Vì vậy R04 mới đạt cho phiếu nháp: người có cả quyền lập và quyền duyệt vẫn xuất được một mình bằng đường này. Có thêm công tắc theo đơn vị để chặn nốt hay không: chờ chủ dự án quyết.

## 4. Hai chỗ luồng màn hình phải đổi theo

1. **Nút "Ghi và duyệt xuất" trên phiếu nháp có sẵn** đang ghi rồi mới duyệt, nên người duyệt thành người sửa cuối. Đổi thành "Duyệt xuất" không kèm ghi; đang có thay đổi chưa lưu, hoặc phiếu của chính mình, thì nút khoá kèm lý do. Phiếu mới vẫn giữ nút cũ.
2. **Phiếu mới có dòng bỏ tích Xuất VAT** đang đi ba lệnh: lưu nháp, tách, duyệt cả hai. Luật 1 sẽ chặn lệnh cuối. Chuyển việc tách vào máy chủ, trong cùng một lần "lập và xuất luôn", để đường ở mục 3 không gãy.

## 5. Ảnh hưởng

- Phiếu trả phần nhận thiếu sinh ra ở dạng nháp: người lập phiếu trả cần người khác duyệt xuất.
- Người tách hàng không xuất VAT là người lập phiếu tách và người sửa phiếu chính, nên không duyệt được cả hai.
- Đơn vị chỉ có một người dùng: không duyệt được phiếu nháp của mình, dùng "lập và xuất luôn".

## 6. Ca kiểm

L4-C01 (đổi `it.fails` thành `it`); người sửa cuối bị chặn; sửa kèm duyệt bị chặn; người khác duyệt được; hai người trùng tên vẫn phân biệt đúng; phiếu cũ thiếu mã người lập; hai người duyệt cùng lúc chỉ một lần thành công; lập và xuất luôn phiếu có hàng không xuất VAT vẫn chạy.

Ngoài phạm vi: người mở điều chỉnh tự duyệt điều chỉnh của mình.

## 7. Kết quả
<!-- [2026-12-24 05:35 PM kiennt] BL-04 — kết quả sau khi vào dev (đóng góp) -->

#2656 đã vào `dev` (856ee4b7d); mã chưa lên `main`. Chạy lại trên `dev` sau khi gộp: 30/30 ca ở ba tệp `bl-04-khong-tu-duyet-chuyen-kho`, `kho01-pham-vi-theo-phia`, `kho01-ma-nguoi`.

| Ca | Kết quả |
|---|---|
| L4-C01 | Đạt, có ở hai tệp test; H4 đã đổi từ `it.fails` sang `it` |
| KT03-C02 | Đạt một phần: hai người duyệt cùng lúc thì một người được, người kia nhận 409, sổ ghi một lần. Chưa kiểm câu "đã duyệt bởi …" và số dòng nhật ký |
| KT07-C01 | Chưa có ca riêng cho hai ghế. Luật so mã người nên không phụ thuộc ghế |
| Bấm thử trên trình duyệt | Chưa làm |

Còn lại:

- "Lập và xuất luôn" vẫn cho một người xuất một mình (mục 3), chờ chủ dự án quyết có thêm công tắc theo đơn vị hay không.
- Hàng việc bỏ việc duyệt của người lập nhưng chưa bỏ của người sửa cuối: họ vẫn thấy việc, mở phiếu thì nút khoá kèm lý do.
- Sợi Silk `inventory.stock-transfer` (R09 và phần "tự lập rồi tự duyệt") và các bảng hiện trạng nhắc H4 cập nhật khi mã lên `main`, vì đang mô tả mã trên `main`.
