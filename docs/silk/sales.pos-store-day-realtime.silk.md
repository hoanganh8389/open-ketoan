---
silk: bizcity_silk_thread@1
id: sales.pos-store-day-realtime
title: Store Day realtime — nhận chứng từ POS ngay ở ACC14, ghi sổ sau khi chốt ngày khớp
intent: Chứng từ POS vào danh sách chờ ghi sổ ACC14 ngay khi phát sinh; kho, doanh thu, công nợ quản trị cập nhật ngay; cuối ngày Store Day kiểm khớp, cửa hàng trưởng đóng ngày và khoá tập chứng từ, Kernel mới ghi Nợ/Có hàng loạt.
keywords: [Store Day, chốt ngày, BH31, ACC14, chờ ghi sổ, ghi sổ cuối ngày, cổng ghi sổ, POS, realtime]
version: 0.2.0
language: vi
repo: hoanganh8389/open-ketoan
commit: 85537e04bafe9dc8a6aa0ebaf25183109082a162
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
| R06 | Cổng chỉ chặn chứng từ nguồn POS và tiền QR trong ngày bán, ở cửa hàng đã bật Store Day; ngoại lệ ghi ngay giai đoạn đầu: ghi nợ, thu nợ tại quầy; bill đến sau ngày đã chốt vào chờ và mở kiểm lại ngày đó (D-SDRT-1…4) | `docs/nghiem-thu/ban-hang/NT-BH-141-store-day-realtime.md` §2 |
| R07 | Chặn theo cửa hàng × ngày kinh doanh; một Store Day lỗi không khoá cửa hàng khác (D-SDRT-5) | `docs/nghiem-thu/ban-hang/NT-BH-141-store-day-realtime.md` §2 |

## Quyết định

Võ Hoàng tự quyết định ngày 24/12/2026 (sếp hoanganh8389 giao xử lý Store Day realtime). Không phải duyệt của sếp hay kế toán trưởng. Chi tiết và lý do: `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md` §4; phiếu nghiệm thu `docs/nghiem-thu/ban-hang/NT-BH-141-store-day-realtime.md` (Đã chốt). <!-- [2026-12-24 03:25 PM Võ Hoàng] STORE-DAY-RT — chuyển Q01, Q02, Q04 sang Quyết định (D-SDRT-1…5), thu hẹp Q03 (D-SDRT-6); phiên bản 0.2.0 (đóng góp) -->

- Q01 → **D-SDRT-1**: bán ghi nợ, thu nợ tại quầy (`opt.ngay`) giai đoạn đầu giữ ghi ngay (công nợ, hạn mức, đối chiếu 131 đang đọc sổ); chuyển sang chờ khi công nợ vận hành đọc được chứng từ chờ (S3).
- Q01 → **D-SDRT-2**: bill đến sau ngày đã chốt (`ngayDaChot`) không ghi ngay; vào ACC14 chờ, giữ ngày gốc, Store Day ngày đó "cần kiểm lại", cửa hàng trưởng duyệt phần bổ sung rồi mới ghi.
- Q01 → **D-SDRT-3**: cửa hàng trong `bizcity.pos.posting_now_shops` hoặc đơn vị để `bizcity.pos.posting_mode = ngay` giữ như cũ, coi như chưa bật Store Day; đây là nút bật / tắt Store Day theo cửa hàng.
- Q04 → **D-SDRT-4**: cổng chỉ chặn chứng từ nguồn POS và tiền QR trong ngày bán ở cửa hàng đã bật Store Day. Trong: xác nhận tiền QR (`cash_transfer` của đối soát QR). Ngoài: phiếu kho, chuyển kho, kiểm kê (xuất kho do POS sinh khi bán đi theo chứng từ bán); mua hàng; phiếu bán nhập tay (giai đoạn đầu).
- Q02 → **D-SDRT-5**: chặn theo cửa hàng × ngày kinh doanh (`StoreDayRef`), không theo cả đơn vị.
- Q03 (một phần) → **D-SDRT-6**: lane 2 làm trước giao diện chỉ đọc ACC14, sửa lỗi `chotNgay` coi `pending` là `da-ghi`, cầu POS gửi sang ACC14 ở trạng thái chờ; luồng mới chỉ bật theo cửa hàng sau khi Lane 1 có cổng ở Kernel; cổng ở Kernel vẫn do Lane 1 làm.

## Chưa quyết

- Q03 (thu hẹp) Tên trạng thái POS khi Kernel trả `pending` trong lúc chưa có cổng (đề xuất "đã chuyển kế toán, chờ ghi sổ"; chỉ `posted` là `da-ghi`; `unchanged` hỏi lại Kernel). Chốt trong PR code sửa lỗi.

## Ghi công

- Võ Hoàng — bản đồ S0 (kiểm tĩnh) theo luồng chủ dự án chốt 24/12; quyết định D-SDRT-1…6 (tự quyết, sếp giao xử lý).

## Lịch sử

- 2026-12-24: tạo nháp (native) cùng bản đồ S0 @d65170e1a; chưa có mã thực thi cổng, chưa nghiệm thu.
- 2026-12-24: 0.2.0 (EVOLVE) — chốt D-SDRT-1…6, thêm phiếu NT-BH-141; chưa có mã, chưa nghiệm thu.

## Nguồn

- `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md`
- `modules/pos/api/ghi-so.ts`
- `docs/nghiem-thu/ban-hang/NT-BH-141-store-day-realtime.md`
