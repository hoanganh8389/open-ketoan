# IN-BIZ-008 · Lần thu đã ghi tiền ở chứng từ khác
<!-- [2026-12-20 11:47 PM Johnny Chu - Chu Hoàng Anh] BL-03 — trang bài học IN-BIZ-008 (R-INTAKE-11) -->

> **Mức:** Chặn · **Giai đoạn:** nhận, giữ chờ, không ghi sổ · **Lớp:** L4 · **Căn cứ:** BL-03

## Vì sao kế toán cần

Một lần khách trả 400.000 đến từ phiếu bán và từ phiếu thu. Ghi cả hai thì quỹ thành 800.000.

## Ví dụ sai

```json
{ "docType": "customer_payment", "collectionId": "CH01-T000123", "note": "phiếu bán trước đó đã ghi lần thu CH01-T000123" }
```

## Ví dụ đúng

```json
{ "docType": "sale", "payments": [{ "methodCode": "TM", "amount": 400000, "collectionId": "CH01-T000123" }] }
```

Mỗi lần nhận tiền chỉ gửi một chứng từ tiền; nếu gửi cả hai cửa thì cùng một mã, phần mềm ghi một lần.

## Sửa ở đâu

Ở hệ thống bán hàng: không lập phiếu thu cho khoản đã nằm trong phiếu bán; lập nhầm thì huỷ phiếu thu đang chờ.
