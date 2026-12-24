---
silk: bizcity_silk_thread@1
id: sales.pos-store-day-realtime
title: Store Day realtime — nhận chứng từ POS ngay ở ACC14, ghi sổ sau khi chốt ngày khớp
intent: Chứng từ POS vào danh sách chờ ghi sổ ACC14 ngay khi phát sinh; kho, doanh thu, công nợ quản trị cập nhật ngay; cuối ngày Store Day kiểm khớp, cửa hàng trưởng đóng ngày và khoá tập chứng từ, Kernel mới ghi Nợ/Có hàng loạt.
keywords: [Store Day, chốt ngày, BH31, ACC14, chờ ghi sổ, ghi sổ cuối ngày, cổng ghi sổ, POS, realtime]
version: 0.1.0
language: vi
repo: hoanganh8389/open-ketoan
commit: d65170e1ac55b6870e7c9196b8c69bcaf8cec49c
updated: 2026-12-24
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: []
contributors: [Võ Hoàng]
---

# Silk — Store Day realtime: nhận chứng từ POS ngay ở ACC14, ghi sổ sau khi chốt ngày khớp

## Ý định

Chứng từ POS vào danh sách chờ ghi sổ ACC14 ngay khi phát sinh; kho, doanh thu, công nợ quản trị cập nhật ngay; cuối ngày Store Day kiểm khớp, cửa hàng trưởng đóng ngày và khoá tập chứng từ, Kernel mới ghi Nợ/Có hàng loạt.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Chứng từ POS phát sinh là vào kế toán ngay, nằm ở ACC14 trạng thái chờ; chưa phát sinh bút toán Nợ/Có | `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md` §1 |
| R02 | Đóng ngày không phải đã ghi sổ: đóng ngày khoá đúng tập docKey + version, cho phép chuyển; Kernel kiểm lại cổng rồi mới ghi | `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md` §1 |
| R03 | Chưa chốt ngày thì không đường nào ghi được chứng từ Store Day, kể cả ACC14 định khoản tay và chế độ tự định khoản | `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md` §2 |
| R04 | Không khớp thì xử lý sai lệch rồi kiểm lại; kho không trừ hai lần | `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md` §1 |
| R05 | Hiện trạng mã: POS giữ chứng từ ở hàng chờ riêng, chốt ngày nộp sổ trong một lệnh | `modules/pos/api/ghi-so.ts#chotNgay` |

## Chưa quyết

- Q01 Ma trận ngoại lệ ghi ngay (đơn ghi nợ, thu nợ, bill đến sau ngày đã chốt, cửa hàng ghi ngay).
- Q02 Cổng theo bộ sổ × cửa hàng × ngày hay theo đơn vị.
- Q03 Trạng thái của POS khi Kernel trả pending trong lúc chưa có cổng.
- Q04 Chuyển tiền QR, chứng từ kho cửa hàng, phiếu bán nhập tay có thuộc Store Day không.

## Ghi công

- Võ Hoàng — bản đồ S0 (kiểm tĩnh) theo luồng chủ dự án chốt 24/12.

## Lịch sử

- 2026-12-24: tạo nháp (native) cùng bản đồ S0 @d65170e1a; chưa có mã thực thi cổng, chưa nghiệm thu.

## Nguồn

- `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md`
- `modules/pos/api/ghi-so.ts`
