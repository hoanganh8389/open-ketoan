---
silk: bizcity_silk_thread@1
id: sales.pos-store-day-realtime
title: Store Day realtime — nhận chứng từ POS ngay ở ACC14, ghi sổ sau khi chốt ngày khớp; phạm vi nguồn ngoài POS
intent: Chứng từ POS vào danh sách chờ ghi sổ ACC14 ngay khi phát sinh; kho, doanh thu, công nợ quản trị cập nhật ngay; cuối ngày Store Day kiểm khớp, cửa hàng trưởng đóng ngày và khoá tập chứng từ, Kernel mới ghi Nợ/Có hàng loạt.
keywords: [Open CRM, nguồn không quầy, COD, KH-HOLD, Kiot, nguồn bán lẻ, cổng chốt ngày, giờ cắt ngày, bảng kê ngày, store day gate, retail source, Store Day, chốt ngày, BH31, ACC14, chờ ghi sổ, ghi sổ cuối ngày, cổng ghi sổ, POS, realtime]
version: 0.11.0
language: vi
repo: hoanganh8389/open-ketoan
commit: 1c79aaa544d5d15a3ffcdccc2d5f3c0a3f62b988
updated: 2027-01-01
origin: native
spec: mixed
implementation: partial
verification: reported
runs: [20261224T091841182Z-8d04605096800be3, 20261225T013416138Z-019190344124babd, 20261225T013523150Z-827fd45088259cf1, 20261226T021038142Z-4f6f63f184d79533, 20261226T172253996Z-bb4661a55b278ea6]
acceptance: not-recorded
sharing: repo
related: [accounting.posting-traceability]
contributors: [Võ Hoàng, Johnny Chu - Chu Hoàng Anh]
---

<!-- [2027-01-01 05:46 PM Johnny Chu - Chu Hoàng Anh] OSFL-D — EVOLVE 0.10.0: cổng đối với nguồn ngoài POS (Kiot) hôm nay và ba quyết định 01/01/2027 chưa có mã -->

# Silk — Store Day realtime: nhận chứng từ POS ngay ở ACC14, ghi sổ sau khi chốt ngày khớp

## Ý định

Chứng từ POS vào danh sách chờ ghi sổ ACC14 ngay khi phát sinh; kho, doanh thu, công nợ quản trị cập nhật ngay; cuối ngày Store Day kiểm khớp, cửa hàng trưởng đóng ngày và khoá tập chứng từ, Kernel mới ghi Nợ/Có hàng loạt.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Chứng từ POS phát sinh là vào kế toán ngay, nằm ở ACC14 trạng thái chờ; chưa phát sinh bút toán Nợ/Có | `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md` §1 |
| R02 | Đóng ngày không phải đã ghi sổ: đóng ngày khoá đúng tập docKey + version, cho phép chuyển; Kernel kiểm lại cổng rồi mới ghi | `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md` §1 |
| R03 | Chưa chốt ngày thì không đường nào ghi được chứng từ Store Day, kể cả ACC14 định khoản tay và chế độ tự định khoản. Mã có ở cổng Kernel (`storeDayGate` gọi trong `postDocumentInner`), **chưa bật**: chỉ áp khi app đăng ký phạm vi (L1-H4) | `packages/kernel/src/modules/store-day/gate.ts#storeDayGate` |
| R04 | Không khớp thì xử lý sai lệch rồi kiểm lại; kho không trừ hai lần | `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md` §1 |
| R05 | Hiện trạng mã: POS giữ chứng từ ở hàng chờ riêng, chốt ngày nộp sổ trong một lệnh | `modules/pos/api/ghi-so.ts#chotNgay` |
| R06 | Cổng chỉ chặn chứng từ nguồn POS (`pos:`) ở cửa hàng đã bật Store Day; tiền QR không chặn ở cổng, QR chưa báo có xử lý ở bước kiểm cuối ngày. Ngoài cổng, ghi ngay: đơn ghi nợ, thu nợ tại quầy (luôn, vẫn là nguồn của ngày khi kiểm); bill đến sau ngày đã đóng (kể cả đơn mất mạng gửi bù) ghi ngay, thêm lần kiểm mới và bắt đánh giá lại ngày đó; cửa hàng ngoại lệ ghi ngay nhưng vẫn đóng ngày để kiểm, không vào pilot (D-SDRT-1…4) | `docs/nghiem-thu/ban-hang/NT-BH-141-store-day-realtime.md` §2 |
| R07 | Chặn theo cửa hàng × ngày kinh doanh; một Store Day lỗi không khoá cửa hàng khác (D-SDRT-5) | `docs/nghiem-thu/ban-hang/NT-BH-141-store-day-realtime.md` §2 |
| R08 | Một cờ `bizcity.pos.posting_mode` = chốt ngày, không khoá thứ hai; cầu POS gửi ACC14 ngay bật cùng lúc POS đăng ký phạm vi với cổng BL-30, Kernel giữ `pending` + `SD-HOLD`; chưa đăng ký thì cổng không làm gì (D-SDRT-8) | `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md` §4 |
| R09 | Chốt ngày POS: chỉ Kernel trả `posted` mới là Đã ghi sổ (`da-ghi`); `pending` → "Đã chuyển kế toán, chờ ghi sổ" (`da-chuyen`); `unchanged` hỏi lại Kernel (`LEDGER.get`). `pending` / `unchanged` không bao giờ là `posted`. Biên bản tách số đã ghi / chờ ghi; ngày còn chứng từ chờ là `cho-ghi-so` | `modules/pos/api/ghi-so.ts#chotNgay` |
| R10 | Chứng từ `da-chuyen` không chặn ngày sau, không nộp lại khi chốt lại; tồn POS trừ nó tới khi Kernel có dòng sổ kho rồi thôi (không trừ hai lần); huỷ bill khi còn chờ ở kế toán → `huy`, tồn trả lại | `modules/pos/api/ghi-so.ts#luongCho` |
| R11 | Kế toán ghi sổ ở ACC14 chứng từ `da-chuyen` (Kernel `posted` đúng phiên bản) ⇒ POS đối chiếu lười (`LEDGER.get`) khi đọc bảng / chi tiết ngày và đầu lần chốt: dòng thành `da-ghi` có `ghi_luc`, đơn / phiếu trả `posted`, biên bản cộng số đã ghi, đếm lại chờ ghi, hết chờ thì `cho-ghi-so` → `da-chot`. Kernel huỷ / lỗi: giữ `da-chuyen`, chỉ báo trạng thái sổ. Tồn chỉ trừ một lần | `modules/pos/api/ghi-so.ts#doiChieuDaChuyen` |
| R12 | ACC14 thẻ **Chờ Store Day** chỉ đọc: chứng từ nguồn `pos` đang `pending` (tham số sẵn có của danh sách chứng từ), không chọn dòng, không nút định khoản; cột Trạng thái gắn nhãn Chờ Store Day cho chứng từ máy bán chờ hoặc bị cổng giữ (`SD-HOLD`) | `apps/web/src/features/documents/store-day.ts#laChoStoreDay` |
| R13 | Một cơ chế đóng ngày (hội tụ, chủ chốt 24/12): cửa hàng trưởng ký nghĩa vụ lõi `pos.close-day`; Kernel nghe `core.duty.signed` thì cấp và chạy lần chuyển, `core.duty.reopened` thì dừng; POS không gọi API đóng / chuyển sổ. Hàng chờ POS và `da-chuyen` là tạm, bỏ ở L2-H6 | `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-HOI-TU-LANE-2.md` §2 |
| R14 | Dữ liệu muộn hoặc huỷ chứng từ của ngày đã ký ⇒ Kernel phát `ke-toan.store-day.late`, nghĩa vụ chuyển "cần kiểm lại" (giữ chữ ký, không đảo chứng từ, không mở kỳ) — mục R06 của tài liệu hội tụ | `packages/kernel/src/modules/store-day/gate.ts#storeDayOnCancel` |
| R15 | Nghĩa vụ lõi `pos.close-day` do module POS khai, **tắt mặc định** (`bizcity.pos.close_day_enabled`; tắt ⇒ lõi báo "chưa đo"): mỗi cửa hàng × ngày một nghĩa vụ; ca còn mở (`POS-SHIFT-OPEN`) và mỗi ca chênh két khác 0 (`POS-CASH-DIFF`, không bù trừ giữa các ca) chặn ký; QR chưa về quá `bizcity.pos.qr_wait_hours` (`POS-QR-OVERDUE`) chặn, chưa quá thì chỉ báo (`POS-QR-WAITING`); ký cần `pos:close-day`, mở lại cần `pos:close-day-reopen`, hai quyền tách nhau | `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BA-G3-1-DONG-NGAY-BAN-LAM-VIEC.md` §2, §6 |
| R16 | "Hôm nay" của chốt ngày và của đơn QR là **ngày kinh doanh của cửa hàng** theo mốc cắt (`bizcity.pos.day_cutoff` / `day_cutoff_by_shop`, giờ +07:00 cố định), không phải ngày lịch: không chốt ngày kinh doanh chưa tới; việc cần làm chỉ đếm ngày kinh doanh đã qua; làm mới mã QR chỉ trong ngày kinh doanh của ngày bán. Mốc 04:00, lúc 01:30 ngày 15 ⇒ ngày 14; mốc 00:00 cùng giờ ⇒ ngày 15 (L2-H9, BL-30-HOI-TU §4) | `modules/pos/api/actions/chot-ngay.ts#chotNgayClose` |
| R17 | **Mã hôm nay:** cổng chưa giữ chứng từ nào của Kiot. Ngoài bộ thử không nơi nào gọi `registerStoreDayScope`, mà chưa đăng ký thì cổng cho qua, không báo. Đăng ký bằng phạm vi có sẵn cũng chỉ nhận tiền tố `pos:`, mã `kiot.` vẫn qua | `packages/kernel/src/modules/store-day/gate.ts#inScope` · `apps/api/src/phan-he/ke-toan/dong-ngay/pham-vi.ts#posStoreDayScope` |
| R18 | **Mã hôm nay:** chế độ duyệt của loại chứng từ xét **trước** cổng. Chứng từ chờ duyệt nằm `pending`, không có mã `SD-HOLD`. Chứng từ Kiot đang chờ là nhờ chế độ duyệt: kế toán bấm ghi thì sổ nhận ngay, dù ngày chưa chốt | `packages/kernel/src/modules/documents/document.service.ts#needsApproval` · `packages/kernel/src/modules/store-day/gate.ts#storeDayGate` |
| R19 | **Đã duyệt 01/01/2027, chưa có mã (V2-D-2).** Nguồn đã khai có chốt ngày mà thiếu phạm vi hoặc cấu hình: giữ chờ và báo; quầy vẫn bán. Thay hành vi cho qua ở R17 đối với nguồn đã khai; nguồn chưa khai giữ như cũ | `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 16 |
| R20 | **Đã duyệt 01/01/2027, chưa có mã (V2-D-3).** Giờ cắt ngày của cửa hàng Kiot do Kiot giữ, gửi kèm bảng kê ngày; Kế toán thấy khác thì báo. R16 chỉ áp cho POS | `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 17 |
| R21 | **Đã duyệt 01/01/2027, chưa có mã (V2-D-4).** Thiếu đơn so với bảng kê thì không ai được chốt vượt. Đơn mất mạng đã khai lý do tính là "muộn" (theo R06), không phải "thiếu" | `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 18 |
| R22 | **Đề xuất 01/01/2027, chưa có mã.** Nguồn bán không quầy (Open CRM) giữ cả đơn chưa thu đủ, phiếu thu, phiếu trả tới khi đóng ngày. Ngoại lệ "ghi ngay" ở R06 là luật của quầy, không áp cho nguồn này | `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 19 · `docs/dac-ta-nghiep-vu/van-hanh-chuoi/NGUON-CRM-STORE-DAY.md` §4 |
| R23 | **Đề xuất, chưa có mã.** Chứng từ Open CRM tới sau khi ngày đã đóng thì chờ, ngày phải kiểm lại; không ghi ngay như quầy | `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 20 · `docs/dac-ta-nghiep-vu/van-hanh-chuoi/NGUON-CRM-STORE-DAY.md` §10 |
| R24 | **Đề xuất, chưa có mã.** Nguồn không quầy có phần ngày riêng ở cùng chi nhánh; ký ngày quầy không kéo và không chặn phần này | `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 21 · `docs/dac-ta-nghiep-vu/van-hanh-chuoi/NGUON-CRM-STORE-DAY.md` §5 |
| R25 | **Đề xuất, chưa có mã.** Nguồn chưa bật thì từ chối, không lưu; tắt là đặt ngày cuối, chứng từ đang chờ không được nhả ra tự động | `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 24 · `docs/dac-ta-nghiep-vu/van-hanh-chuoi/NGUON-CRM-STORE-DAY.md` §13 |
| R26 | **Đề xuất, chưa có mã.** Khách chưa khớp chắc thì chờ riêng, xét trước cổng ngày; chứng từ chờ không tạo, không sửa danh mục; còn đơn như vậy thì chưa đóng được ngày | `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 23 · `docs/dac-ta-nghiep-vu/van-hanh-chuoi/NGUON-CRM-STORE-DAY.md` §7 |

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
- Q05 → **D-SDRT-9**: kế toán huỷ ở ACC14 một chứng từ POS đang `da-chuyen` — trước mắt POS giữ nguyên (không tự huỷ bill, tồn vẫn trừ), trường hợp này vào danh sách lệch ở bước kiểm cuối ngày (mục cảnh báo `ke-toan-huy`, lưu vào biên bản) để cửa hàng xử lý; khi có cổng BL-30 thì chặn huỷ chứng từ POS ở ACC14, bắt huỷ từ POS (Lane 1). Võ Hoàng tự quyết 25/12/2026, theo phân công sếp giao BH31. <!-- [2026-12-25 09:29 AM Võ Hoàng] BH31 — Q05 → D-SDRT-9 (đóng góp) -->
- Q09 (Q-CRM-1) → cửa hàng có cả quầy và Open CRM: đóng hai phần ngày riêng. Chủ dự án chốt 2027-01-02. <!-- [2027-01-02 12:45 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — chủ dự án trả lời Q-CRM-1, Q-CRM-2 -->
- Q10 (Q-CRM-2) → khách mới không trùng số điện thoại hay mã số thuế với ai: tự tạo lúc ghi sổ; có dấu trùng thì chờ người chọn. Chủ dự án chốt 2027-01-02.

- **Hội tụ 25/12** (theo tài liệu chủ dự án `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-HOI-TU-LANE-2.md`, STORE-DAY §7 dòng 15): sửa D-SDRT-6 (cửa hàng trưởng ký nghĩa vụ lõi, Kernel tự chuyển sổ), D-SDRT-7 (hàng chờ / `da-chuyen` tạm tới L2-H6), D-SDRT-9 (cảnh báo giữ, chặn huỷ ngày chưa đóng thành Q07). Q01 / Q02 của tài liệu hội tụ đã là D-SDRT-1…5 theo STORE-DAY §7. <!-- [2026-12-25 04:44 PM Võ Hoàng] BH31 — L2-H7: theo hội tụ đóng ngày của chủ dự án (BL-30-HOI-TU-LANE-2.md, STORE-DAY §7 dòng 15) (đóng góp) -->

## Chưa quyết

- Q06 — thời điểm bật L2-H2 (POS gửi ngay lúc bán): chờ sếp; đề xuất gộp cùng L1-H4 (D-SDRT-8).
- Q08 (V2-D-1) — đơn chờ tiền QR có chờ chốt ngày mới vào sổ không. Chủ dự án đồng ý hướng "có" ngày 01/01/2027, **chờ kế toán trưởng ký**; ký xong mới sửa dòng 11 của `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7. Mã hôm nay: đơn có tiền thu nhỏ hơn tổng đơn được coi là ghi nợ và ghi ngay (`postsNowByPolicy`), nên khi bật cổng thì đơn chờ QR của Kiot, vốn không gửi phần QR trong tiền thu, cũng lọt.
- Q07 — kế toán huỷ ở ACC14 chứng từ POS của ngày chưa đóng: hỏi Lane 1 (đề xuất Kernel chặn trong phạm vi cổng).


## Việc phải đi cùng khi mở cho Kiot

Thêm tiền tố `kiot.` một mình là chưa đủ và có thể làm chứng từ kẹt. Danh sách việc KT-MOI-D-1…7 và các ca thử: [trang 41 của Kiot](https://github.com/hoanganh8389/open-kiot/blob/main/docs/phases/P9-QUAN-TRI-CUA-HANG/41-CHUNG-TU-VA-NGAY-CUA-HANG.md) §3.4, §9. Ca của bán hàng, ca quầy ở sợi của Kiot: [retail.sale-receipt](https://github.com/hoanganh8389/open-kiot/blob/main/docs/silk/retail.sale-receipt.silk.md), [retail.shift-cash](https://github.com/hoanganh8389/open-kiot/blob/main/docs/silk/retail.shift-cash.silk.md). Đóng ca và khoá sổ ở Kiot không phải chốt ngày.

Còn hai điểm hở, đọc mã mà suy ra, **chưa chạy thử**:

- Chứng từ muộn ở chế độ duyệt dừng trước cổng (R18), nên ngày đã đóng không được đánh dấu cần kiểm lại như R14. Sau đó bấm ghi thì bị từ chối vì phải qua lần chuyển, mà lần chuyển đã cấp không có chứng từ này. Gỡ bằng cách mở lại rồi đóng lại ngày.
- Hợp đồng nguồn bán lẻ (`docs/contracts/BIZCITY-RETAIL-SOURCE-v1.md`) còn là nháp. R19–R21 cần phần khai nguồn và bảng kê ngày của hợp đồng đó.

## Màn và mockup

- **BH31 Chốt ngày** (có mã): cột Chờ kế toán / Đã ghi, trạng thái ngày Chờ kế toán ghi sổ; chứng từ `da-chuyen` mà kế toán huỷ / ghi lỗi ở ACC14 thì cột Lỗi ghi rõ — `modules/pos/web/screens/ChotNgayPage.tsx`.
- **ACC14 Chứng từ chờ vào sổ** (có mã): thẻ Chờ Store Day (chỉ đọc), nhãn Chờ Store Day ở cột Trạng thái — `apps/web/src/features/documents/DocumentsPage.tsx`.
- Chưa có: ba trục trạng thái ở ACC14 (D-SDRT-6) — chờ cầu POS (bước 2).

## Ghi công

- Võ Hoàng — bản đồ S0 (kiểm tĩnh) theo luồng chủ dự án chốt 24/12; quyết định D-SDRT-1…6 (tự quyết, sếp giao xử lý).

## Lịch sử

- 2027-01-01: 0.10.1 — `verification` hạ từ `run` xuống `reported`: các lượt chạy 24–26/12 có trước khi `chot-ngay.ts` và `order.ts` đổi, và không lượt nào thử R17–R21. Mã lượt giữ lại làm lịch sử. Luật không đổi. <!-- [2027-01-01 07:21 PM Johnny Chu - Chu Hoàng Anh] OSFL-F — sửa theo lượt soát độc lập -->
- 2026-12-24: tạo nháp (native) cùng bản đồ S0 @d65170e1a; chưa có mã thực thi cổng, chưa nghiệm thu.
- 2026-12-24: 0.2.0 (EVOLVE) — chốt D-SDRT-1…6, thêm phiếu NT-BH-141; chưa có mã, chưa nghiệm thu.
- 2026-12-24: 0.3.0 (EVOLVE) — sửa D-SDRT-2 cho khớp chốt của chủ dự án (bill đến muộn ghi ngay + kiểm lại), thêm R08 / D-SDRT-8 (một cờ, bước 2 chờ API đăng ký BL-30).
- 2026-12-24: 0.4.0 (EVOLVE) — bước 1 có mã @1ffc22cd8: D-SDRT-7, R09, R10; test `apps/api/test/bh31-store-day-rt-b1.test.ts` (run xanh `20261224T091841182Z-8d04605096800be3`). Cổng Kernel, cầu POS, ACC14 chưa có.
- 2026-12-24: 0.4.0 (EVOLVE) — sửa D-SDRT-1 (luôn ghi ngay), D-SDRT-3 (cửa hàng ngoại lệ vẫn đóng ngày để kiểm), D-SDRT-4 (QR không chặn ở cổng), R06 cho khớp chốt của chủ dự án.
- 2026-12-25: 0.5.0 (EVOLVE) — bước 3 có mã @c58d6ed07: R11 (đồng bộ `da-chuyen` → `da-ghi` khi kế toán ghi ở ACC14), R12 (ACC14 thẻ Chờ Store Day chỉ đọc); test `apps/api/test/bh31-store-day-rt-b3.test.ts`, `apps/web/src/features/documents/bh31-store-day-rt-b3.test.ts` (run xanh `20261225T013416138Z-019190344124babd`, `20261225T013523150Z-827fd45088259cf1`; PR #2724); thêm Q05 (kế toán huỷ ở ACC14). <!-- [2026-12-25 08:27 AM Võ Hoàng] BH31 — bước 3: 0.5.0 (đóng góp) -->
- 2026-12-25: 0.6.0 (EVOLVE) — Q05 → D-SDRT-9 (báo lệch cuối ngày khi kế toán huỷ ở ACC14 chứng từ `da-chuyen`, sau chặn ở cổng BL-30); mã @425bed913 chưa vào dev; test BH31-B3-e (run xanh `20261225T022420943Z-8f69ac386428c364`). <!-- [2026-12-25 09:29 AM Võ Hoàng] BH31 — 0.6.0 (đóng góp) -->
- 2026-12-25: 0.7.0 (EVOLVE) — theo hội tụ của chủ dự án (L2-H7): R03 nguồn cổng Kernel (có mã, chưa bật), thêm R13 (một cơ chế qua nghĩa vụ lõi), R14 (huỷ / muộn ngày đã ký ⇒ kiểm lại); thêm Q06, Q07. <!-- [2026-12-25 04:44 PM Võ Hoàng] BH31 — L2-H7: theo hội tụ đóng ngày của chủ dự án (BL-30-HOI-TU-LANE-2.md, STORE-DAY §7 dòng 15) (đóng góp) -->
- 2026-12-26: 0.8.0 (EVOLVE) — BA-G3-1 (L2-H3 + L2-H4) có mã @0de5348ae (PR #2802 vào `dev`, chưa lên `main`): thêm R15 (nghĩa vụ `pos.close-day` tắt mặc định, phát hiện ca mở / chênh két từng ca / QR quá giờ chờ, hai quyền ký và mở lại tách nhau); 8 ca BA-G3-1 cùng b1, b3, chốt ngày, BL-30 (run xanh `20261226T021038142Z-4f6f63f184d79533`). Chỗ hở: HT12 chưa gán được mục đích `approve` nên cửa hàng trưởng thật chưa ký được — chờ Lane 1. <!-- [2026-12-26 09:21 AM Võ Hoàng] BA-G3-1 — 0.8.0 (đóng góp) -->
- 2026-12-27: 0.9.0 (EVOLVE) — L2-H9 phần còn lại có mã @300cd3a70: thêm R16 (chốt ngày, việc cần làm, làm mới mã QR theo ngày kinh doanh của cửa hàng); test `apps/api/test/l2-h9-ngay-kinh-doanh.test.ts` cùng bộ chốt ngày, BA-G3-1, BL-30, L1-C18/C20/C26, QR (run xanh `20261226T172253996Z-bb4661a55b278ea6`). Xác nhận QR tay (`order-qr-confirm.ts`) và hoá đơn chờ trễ chưa đổi: tệp thuộc dòng HT12-CHUAN, chờ nhường. <!-- [2026-12-27 12:55 AM Võ Hoàng] L2-H9 — 0.9.0 (đóng góp) -->
- 2027-01-01: 0.10.0 (EVOLVE, hồi cứu phần R17, R18) — đọc lại cổng tại `d07c537ef`; #2658 và #2706 ghi NO-OP, hẹn nâng sợi sau. Thêm R19–R21 theo quyết định của chủ dự án 01/01/2027, Q08 chờ kế toán trưởng. Không đổi mã, không chạy thử; `verification` và `runs` giữ nguyên cho phần POS. <!-- [2027-01-01 05:46 PM Johnny Chu - Chu Hoàng Anh] OSFL-D — 0.10.0 -->
- 2027-01-01: 0.11.0 (EVOLVE, mức đặc tả) — thêm R22–R26 cho nguồn không quầy (Open CRM) và Q09, Q10; chốt thiết kế ở `docs/dac-ta-nghiep-vu/van-hanh-chuoi/NGUON-CRM-STORE-DAY.md`, phiếu nháp NT-BH-153. Không mã, không chạy thử; `implementation`, `verification`, `runs` giữ nguyên cho phần POS. <!-- [2027-01-01 10:43 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — EVOLVE 0.11.0 -->

## Nguồn

- `packages/kernel/src/modules/documents/document.service.ts`
- `apps/api/src/phan-he/ke-toan/dong-ngay/pham-vi.ts`
- `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-HOI-TU-LANE-2.md`
- `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BA-G3-1-DONG-NGAY-BAN-LAM-VIEC.md`
- `packages/kernel/src/modules/store-day/gate.ts`
- `docs/dac-ta-nghiep-vu/chia-viec/store-day-rt-s0.md`
- `modules/pos/api/ghi-so.ts`
- `docs/nghiem-thu/ban-hang/NT-BH-141-store-day-realtime.md`
- `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md`
- `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md`
- `apps/api/test/bh31-store-day-rt-b1.test.ts`
- `apps/api/test/bh31-store-day-rt-b3.test.ts`
- `apps/web/src/features/documents/store-day.ts`
- `modules/pos/api/actions/chot-ngay.ts`
- `apps/api/test/l2-h9-ngay-kinh-doanh.test.ts`
