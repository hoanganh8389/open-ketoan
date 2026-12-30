# IN-BIZ-010 · Cần xác minh: có thể một lần thu được gửi từ hai cửa
<!-- [2026-12-20 11:47 PM Johnny Chu - Chu Hoàng Anh] BL-03 — trang bài học IN-BIZ-010 (R-INTAKE-11) -->

> **Mức:** Cảnh báo · **Giai đoạn:** cửa nạp vẫn nhận (đơn vị bật nghiêm thì giữ chờ) · **Lớp:** L4 · **Căn cứ:** BL-03

## Vì sao kế toán cần

Cùng bill, cùng hình thức, cùng số tiền mà không có mã lần thu: có thể khách trả hai lần thật, cũng có thể một lần bị gửi hai lần.

## Ví dụ sai

```json
{ "docType": "customer_payment", "methodCode": "TM", "totals": { "total": 400000 }, "note": "phiếu bán cùng bill đã thu 400.000, không bên nào có collectionId" }
```

## Ví dụ đúng

```json
{ "docType": "customer_payment", "methodCode": "TM", "collectionId": "CH01-T000124", "totals": { "total": 400000 }, "note": "phiếu bán cũng gửi collectionId của lần thu trước" }
```

Khi cả hai bên có mã, phần mềm tự biết là một hay hai lần trả.

## Sửa ở đâu

Đối chiếu sao kê / quỹ; ở hệ thống bán hàng gửi collectionId cho mỗi lần thu. Đơn vị muốn giữ chờ thay vì chỉ nhắc: đặt `bizcity.intake.collection_check` = strict.
