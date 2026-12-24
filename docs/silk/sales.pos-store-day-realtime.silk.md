---
silk: bizcity_silk_thread@1
id: sales.pos-store-day-realtime
title: Store Day realtime — nhận chứng từ POS ngay ở ACC14, ghi sổ sau khi chốt ngày khớp
intent: Chứng từ POS vào danh sách chờ ghi sổ ACC14 ngay khi phát sinh; kho, doanh thu, công nợ quản trị cập nhật ngay; cuối ngày Store Day kiểm khớp, cửa hàng trưởng đóng ngày và khoá tập chứng từ, Kernel mới ghi Nợ/Có hàng loạt.
keywords: [Store Day, chốt ngày, BH31, ACC14, chờ ghi sổ, ghi sổ cuối ngày, cổng ghi sổ, POS, realtime]
version: 0.4.0
language: vi
repo: hoanganh8389/open-ketoan
commit: 39cafd35b7b954441fa34e985112edc4d45ef5ee
updated: 2026-12-24
origin: native
spec: proposed
implementation: partial
verification: run
runs: [20261224T091841182Z-8d04605096800be3]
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
| R06 | Cổng chỉ chặn chứng từ nguồn POS (`pos:`) ở cửa hàng đã bật Store Day; tiền QR không chặn ở cổng, QR chưa báo có xử lý ở bước kiểm cuối ngày. Ngoài cổng, ghi ngay: đơn ghi nợ, thu nợ tại quầy (luôn, vẫn là nguồn của ngày khi kiểm); bill đến sau ngày đã đóng (kể cả đơn mất mạng gửi bù) ghi ngay, thêm lần kiểm mới và bắt đánh giá lại ngày đó; cửa hàng ngoại lệ ghi ngay nhưng vẫn đóng ngày để kiểm, không vào pilot (D-SDRT-1…4) | `docs/nghiem-thu/ban-hang/NT-BH-141-store-day-realtime.md` §2 |
| R07 | Chặn theo cửa hàng × ngày kinh doanh; một Store Day lỗi không khoá cửa hàng khác (D-SDRT-5) | `docs/nghiem-thu/ban-hang/NT-BH-141-store-day-realtime.md` §2 |
| R08 | Một cờ `bizcity.pos.posting_mode` = chốt ngày, không khoá thứ hai; cầu POS gửi ACC14 ngay bật cùng lúc POS đăng ký phạm vi với cổng BL-30, Kernel giữ `pending` + `SD-HOLD`; chưa đăng ký thì cổng không làm gì (D-SDRT-8) | `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md` §4 |
| R09 | Chốt ngày POS: chỉ Kernel trả `posted` mới là Đã ghi sổ (`da-ghi`); `pending` → "Đã chuyển kế toán, chờ ghi sổ" (`da-chuyen`); `unchanged` hỏi lại Kernel (`LEDGER.get`). `pending` / `unchanged` không bao giờ là `posted`. Biên bản tách số đã ghi / chờ ghi; ngày còn chứng từ chờ là `cho-ghi-so` | `modules/pos/api/ghi-so.ts#chotNgay` |
| R10 | Chứng từ `da-chuyen` không chặn ngày sau, không nộp lại khi chốt lại; tồn POS trừ nó tới khi Kernel có dòng sổ kho rồi thôi (không trừ hai lần); huỷ bill khi còn chờ ở kế toán → `huy`, tồn trả lại | `modules/pos/api/ghi-so.ts#luongCho` |

## Quyết định

Võ Hoàng tự quyết định ngày 24/12/2026 (sếp hoanganh8389 giao xử lý Store Day realtime). Không phải duyệt của sếp hay kế toán trưởng. Chi tiết và lý do: `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md` §4; phiếu nghiệm thu `docs/nghiem-thu/ban-hang/NT-BH-141-store-day-realtime.md` (Đã chốt). <!-- [2026-12-24 03:25 PM Võ Hoàng] STORE-DAY-RT — chuyển Q01, Q02, Q04 sang Quyết định (D-SDRT-1…5), thu hẹp Q03 (D-SDRT-6); phiên bản 0.2.0 (đóng góp) -->

- Q01 → **D-SDRT-1** (sửa 24/12/2026, theo `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 3 và `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md` §3): đơn ghi nợ, thu nợ tại quầy (`opt.ngay`) **luôn ghi ngay**, không chuyển sang chờ; vẫn là nguồn của ngày khi kiểm. Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026; lần đầu chốt khác, đã sửa cùng ngày. <!-- [2026-12-24 04:41 PM Võ Hoàng] STORE-DAY-RT — 0.4.0: sửa D-SDRT-1, 3, 4 và R06 theo chốt của chủ dự án; Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026 (đóng góp) -->
- Q01 → **D-SDRT-2** (sửa 24/12/2026, theo chốt của chủ dự án ở `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md` §3 và `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 4, 7): bill đến sau ngày đã đóng (`ngayDaChot`), kể cả đơn mất mạng gửi bù, **ghi ngay**, thêm lần kiểm mới và bắt đánh giá lại ngày đó (U30-05). Lần đầu chốt "không ghi ngay, vào chờ" đã bỏ; chốt của chủ dự án đứng trên. Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026. <!-- [2026-12-24 04:33 PM Võ Hoàng] STORE-DAY-RT — 0.3.0: sửa D-SDRT-2, thêm R08 / D-SDRT-8 (một cờ), bổ sung D-SDRT-6; Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026 (đóng góp) -->
- Q01 → **D-SDRT-3** (sửa 24/12/2026, theo `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md` §3 G6 và `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 10): cửa hàng trong `bizcity.pos.posting_now_shops` ghi ngay, không qua lần chuyển, nhưng **vẫn phải đóng ngày để kiểm**, không vào pilot; `bizcity.pos.posting_mode = ngay` nằm ngoài phạm vi (một cờ, D-SDRT-8). Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026; lần đầu chốt khác, đã sửa cùng ngày.
- Q04 → **D-SDRT-4** (sửa 24/12/2026, theo `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md` §3 và `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 6): cổng chỉ chặn chứng từ nguồn POS (`pos:`) ở cửa hàng đã bật Store Day; **tiền QR không chặn ở cổng** (cổng không đọc QR), QR chưa báo có xử lý ở bước kiểm cuối ngày. Ngoài: phiếu kho, chuyển kho, kiểm kê; mua hàng; phiếu bán nhập tay (giai đoạn đầu). Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026; lần đầu chốt khác, đã sửa cùng ngày.
- Q02 → **D-SDRT-5**: chặn theo cửa hàng × ngày kinh doanh (`StoreDayRef`), không theo cả đơn vị.
- Q03 (phần còn lại) → **D-SDRT-7** (chữ chốt S0 §4, PR #2637): tên trạng thái POS khi Kernel trả `pending` là **"Đã chuyển kế toán, chờ ghi sổ"** (`da-chuyen`); chỉ `posted` là `da-ghi`; `unchanged` hỏi lại Kernel. Võ Hoàng tự quyết định (sếp giao). <!-- [2026-12-24 05:20 PM Võ Hoàng] STORE-DAY-RT — chuyển phần còn mở của Q03 sang Quyết định (D-SDRT-7), thêm R09 R10, phiên bản 0.4.0 (gộp với 0.3.0 của D-SDRT-8) (đóng góp) -->
- Q03 (một phần) → **D-SDRT-6**: lane 2 làm trước giao diện chỉ đọc ACC14, sửa lỗi `chotNgay` coi `pending` là `da-ghi`, cầu POS gửi sang ACC14 ở trạng thái chờ; luồng mới chỉ bật theo cửa hàng sau khi Lane 1 có cổng ở Kernel; cổng ở Kernel vẫn do Lane 1 làm. Bước 2 (cầu POS gửi ACC14 ngay) chờ API đăng ký phạm vi của cổng BL-30 (D-SDRT-8).
- **D-SDRT-8** (bật / tắt): một cờ `bizcity.pos.posting_mode` = chốt ngày, không thêm khoá thứ hai; bước 2 bật cùng lúc POS đăng ký phạm vi với cổng BL-30 của Lane 1 (Kernel giữ `pending` + `SD-HOLD`; chưa đăng ký thì cổng không làm gì). Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026.

## Chưa quyết

- (không còn câu mở của bước 1)

## Ghi công

- Võ Hoàng — bản đồ S0 (kiểm tĩnh) theo luồng chủ dự án chốt 24/12; quyết định D-SDRT-1…6 (tự quyết, sếp giao xử lý).

## Lịch sử

- 2026-12-24: tạo nháp (native) cùng bản đồ S0 @d65170e1a; chưa có mã thực thi cổng, chưa nghiệm thu.
- 2026-12-24: 0.2.0 (EVOLVE) — chốt D-SDRT-1…6, thêm phiếu NT-BH-141; chưa có mã, chưa nghiệm thu.
- 2026-12-24: 0.3.0 (EVOLVE) — sửa D-SDRT-2 cho khớp chốt của chủ dự án (bill đến muộn ghi ngay + kiểm lại), thêm R08 / D-SDRT-8 (một cờ, bước 2 chờ API đăng ký BL-30).
- 2026-12-24: 0.4.0 (EVOLVE) — bước 1 có mã @1ffc22cd8: D-SDRT-7, R09, R10; test `apps/api/test/bh31-store-day-rt-b1.test.ts` (run xanh `20261224T091841182Z-8d04605096800be3`). Cổng Kernel, cầu POS, ACC14 chưa có.
- 2026-12-24: 0.4.0 (EVOLVE) — sửa D-SDRT-1 (luôn ghi ngay), D-SDRT-3 (cửa hàng ngoại lệ vẫn đóng ngày để kiểm), D-SDRT-4 (QR không chặn ở cổng), R06 cho khớp chốt của chủ dự án.

## Nguồn

- `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md`
- `modules/pos/api/ghi-so.ts`
- `docs/nghiem-thu/ban-hang/NT-BH-141-store-day-realtime.md`
- `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md`
- `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md`
- `apps/api/test/bh31-store-day-rt-b1.test.ts`
