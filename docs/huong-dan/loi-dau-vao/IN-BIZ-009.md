# IN-BIZ-009 · Mã lần thu trùng nhưng số tiền, hình thức, chi nhánh hoặc bill khác
<!-- [2026-12-20 11:47 PM Johnny Chu - Chu Hoàng Anh] BL-03 — trang bài học IN-BIZ-009 (R-INTAKE-11) -->

> **Mức:** Chặn · **Giai đoạn:** nhận, giữ chờ, không ghi sổ · **Lớp:** L4 · **Căn cứ:** BL-03

## Vì sao kế toán cần

Một mã lần thu chỉ nói về một khoản tiền. Dùng lại mã cho khoản khác thì phần mềm không biết bên nào đúng.

## Ví dụ sai

```json
{ "payments": [{ "methodCode": "TM", "amount": 300000, "collectionId": "CH01-T000123" }], "note": "CH01-T000123 đã là 400.000" }
```

## Ví dụ đúng

```json
{ "payments": [{ "methodCode": "TM", "amount": 300000, "collectionId": "CH01-T000124" }] }
```

Mỗi lần nhận hoặc hoàn tiền có mã riêng.

## Sửa ở đâu

Ở hệ thống bán hàng: cấp mã lần thu mới cho mỗi lần nhận tiền, sửa chứng từ sai rồi gửi phiên bản mới.
