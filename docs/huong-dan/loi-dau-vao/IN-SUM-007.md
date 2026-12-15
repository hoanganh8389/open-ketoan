# IN-SUM-007 · Thực lĩnh dòng bảng lương khác lương gộp trừ các khoản khấu trừ
<!-- [2026-12-09 02:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3: trang bài học IN-SUM-007 (R-INTAKE-11) -->

> **Mức:** Chặn — phải sửa · **Giai đoạn:** cửa nạp từ chối, chưa thành sự việc · **Lớp:** L2 · **Căn cứ:** R-EVENT-5, assertTotals

## Vì sao kế toán cần

Phải trả người lao động (334) theo từng người phải bằng số thực lĩnh; lệch thì công nợ nhân viên và số chi lương không khớp bảng lương đã duyệt.

## Ví dụ sai

```json
{ "gross": 10000000, "employeeContrib": { "bhxh": 800000, "bhyt": 150000, "bhtn": 100000 }, "pit": 0, "advance": 0, "otherDeductions": [], "net": 9000000 }
```

## Ví dụ đúng

```json
{ "gross": 10000000, "employeeContrib": { "bhxh": 800000, "bhyt": 150000, "bhtn": 100000 }, "pit": 0, "advance": 0, "otherDeductions": [], "net": 8950000 }
```

Thực lĩnh = 10.000.000 − 800.000 − 150.000 − 100.000 = 8.950.000.

## Sửa ở đâu

Ở phân hệ nhân sự: thực lĩnh = lương gộp − BH người lao động − thuế TNCN − tạm ứng − khoản trừ khác, tính tới đồng.
