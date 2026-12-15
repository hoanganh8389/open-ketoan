# NT-BH-094 · Sửa lỗi sau kiểm thử luồng POS 04/12: địa chỉ webhook mặc định về website, thẻ Kiểm soát hiểu chương trình quà BH12, "Giảm KM" ở bảng điều hành
<!-- [2026-12-05 08:34 AM Võ Hoàng] NGHIEM-THU — NT-BH-094: tạo phiếu, Đã chốt (Hoàng 05/12): sửa ngay cho go-live 21/12 các lỗi kiểm thử luồng POS (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — module `pos` + ứng dụng `tgs-wp` (đẩy sự kiện về website) |
| Bộ phận yêu cầu | Bán hàng (Hoàng) — kiểm thử luồng POS 04/12 (`docs123/tong-quan-he-thong/kiem-tra-luong-pos-04-12.md`) |
| Ngày tạo | 05/12/2026 |
| Trạng thái | **Chờ nghiệm thu** — Võ Hoàng chốt 05/12/2026 (§2); phần open-ketoan S1–S3 xong, cầu nối website (trả lỗi với loại sự kiện lạ) làm ở repo plugin |
| Liên quan | [NT-BH-085](NT-BH-085-bh18-the-kiem-soat.md), [NT-BH-092](NT-BH-092-xu-ly-canh-bao-km.md), [NT-BH-075](NT-BH-075-bang-dieu-hanh-theo-kenh.md) |
| Trụ cột / tiêu chí | không đổi sổ / chứng từ |

## 1. Hiện trạng (kiểm thử 04/12)

- Ứng dụng `tgs-wp` khai địa chỉ webhook mặc định `…/wp-json/tgs-pos/v1/ketoan-events`; cầu nối website nhận ở `tgs-acc/v1`. Máy local có bản ghi đè nên chạy đúng; môi trường thật dùng mặc định thì phiếu trả / phiếu bán BH10 gửi về website bị **mất im lặng** (website trả 2xx).
- BH18 thẻ Kiểm soát chỉ đọc chương trình `sale.promo.*`; chương trình quà lập ở BH12 (`sale.program.*`) bị báo nhầm "Không có bản hiệu lực" và không có trong danh sách đang chạy.
- Bảng điều hành (BH16 / POS) ô "Giảm KM" luôn 0 (giá trị gán cứng).

## 2. Cách làm (Hoàng chốt 05/12)

| # | Việc | Chốt |
|---|---|---|
| S1 | Webhook | Mặc định đổi sang `…/wp-json/tgs-acc/v1/ketoan-events` (đúng cầu nối); ghi CHANGELOG. Cầu nối trả lỗi (không 2xx) với loại sự kiện lạ làm ở plugin cầu nối (repo riêng) |
| S2 | Thẻ Kiểm soát | Đọc cả chương trình BH12 (`sale.program.*`) như chương trình BH18: đang chạy / sắp hết hạn / lệch phạm vi theo bản đúng ngày bán; hết báo nhầm "Không có bản hiệu lực" |
| S3 | Giảm KM | Ô "Giảm KM" ở bảng điều hành lấy đúng tổng tiền giảm khuyến mại của đơn trong kỳ |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| Đọc khai báo `tgs-wp` | Webhook mặc định `tgs-acc/v1/ketoan-events` |
| Bán đơn có quà theo chương trình BH12, mở thẻ Kiểm soát | Chương trình có trong "đang chạy", không có cảnh báo "Không có bản hiệu lực" |
| Bán đơn giảm KM 50.000đ, xem bảng điều hành | "Giảm KM" = 50.000đ |

## 4. Ngoài phạm vi

- Cầu nối website trả lỗi (không 2xx) với loại sự kiện lạ, cửa `tgs-pos/v1` cũ của plugin `tgs_pos`: repo plugin riêng.
- `CHANGELOG.md` gốc của repo (dòng hướng dẫn cũ `APP_WEBHOOK_URL_TGS_WP = …/tgs-pos/v1/…`) ngoài tệp giữ chỗ — ghi ở `apps/api/src/ung-dung/tgs-wp/CHANGELOG.md`.
- Hạn mức theo cửa hàng của chương trình BH12 (`sale_program_quotas`) chưa đưa vào bảng hạn mức của thẻ Kiểm soát; ô "Theo khuyến mại" (`byPromotion`) và tổng `promoDiscount` ở danh sách đơn máy bán chưa làm (lỗi 10 / 16 của báo cáo kiểm thử, ngoài §2).

## 5. Kết quả chạy
<!-- [2026-12-05 08:47 AM Võ Hoàng] NGHIEM-THU — NT-BH-094: kết quả chạy S1–S3 (đóng góp) -->

Chạy thử trên máy local 05/12/2026 (nhánh `fix/nt-bh-094-sua-loi-kiem-thu-pos`, từ `origin/main`).

| Bước §3 | Phần mềm |
|---|---|
| Đọc khai báo `tgs-wp` | `app.webhook.url` = `http://localhost/wp-json/tgs-acc/v1/ketoan-events` (app 0.2.1); `APP_WEBHOOK_URL_TGS_WP` vẫn đè theo môi trường |
| Bán đơn có quà theo chương trình BH12, mở thẻ Kiểm soát | CT094 (BH12, `sale.program.gift@1`, mua 2 sữa tặng 1 ly, hết hạn sau 2 ngày) có trong **Đang chạy** (1 đơn, còn 2 ngày) và **Sắp hết hạn**; không có dòng hậu kiểm nào, không có câu "Không có bản hiệu lực". Cảnh báo nhầm cũ đang Mới tự **Đã xử lý** "Hết điều kiện" (người `system`, có lịch sử Mới → Đã xử lý); mở lại không đóng thêm, không còn cảnh báo theo đơn chưa xử lý |
| Bán đơn giảm KM 50.000đ, xem bảng điều hành | `GET /api/v1/m/pos/reports/dashboard` CN01 hôm nay: 2 đơn, doanh thu 1.110.000, **Giảm KM = 50.000** (dòng quà BH12 không cộng) |

| Bộ test | Kết quả |
|---|---|
| `modules/pos/test/promo-control.test.ts` (thêm: khuôn xét, bản BH12 → chương trình, phạm vi mã BH12, đơn quà BH12 không cảnh báo, lệch phạm vi BH12, dọn cảnh báo nhầm) | 22 / 22 đạt |
| `modules/pos/test/shifts-dashboard.test.ts` (mới: Giảm KM 50.000, bill Z, bỏ quà / không chương trình / đơn chưa hoàn tất, làm tròn đồng) | 3 / 3 đạt |
| Toàn bộ `modules/pos` | 41 tệp, 380 / 380 đạt |
| `apps/api/test/nt-bh-094-sua-loi-kiem-thu-pos.test.ts` (máy chủ thật, theo §3) | 4 / 4 đạt |
| Test máy chủ liên quan NT-BH-005, 007, 075, 076, 085, 087, 088, 092, `apps.test.ts` | 10 tệp, 88 / 88 đạt (gồm 094) |
| `tsc` module `pos` | 0 lỗi |
| `npx bizcity module check pos` | đạt trừ lỗi kiểu `PolicyForm.tsx` có sẵn trên main |
| `selfcheck --strict` | chỉ SC-FLOW-1, SC-LOG-2 có sẵn trên main (không phát hiện nào ở tệp của phiếu này); `kiem-chuan.sh` đạt |

Cách làm đã chọn (trong khung §2):
- **S2 — đọc**: thẻ Kiểm soát nhận khuôn `sale.promo.*` và `sale.program.*` từ cùng `core.policy.list` theo ngày (bản đúng ngày bán). BH12 không khai phạm vi cửa hàng → mọi cửa hàng; phạm vi mã = mặt hàng mua (dòng quà không xét, như BH18). Tên BH12 không có trong tham số luật → thẻ hiện mã chương trình.
- **S2 — cảnh báo nhầm đã lưu**: cảnh báo theo đơn vốn không tự đóng (NT-BH-092); riêng loại "Không có bản hiệu lực" của đơn máy bán (chưa huỷ) trong kỳ đang mở, lần tính lại không còn → tự Đã xử lý "Hết điều kiện" như cảnh báo chương trình; còn khoá mà câu khác (vd nay đọc được bản và đơn ngoài thời gian) → cập nhật ảnh chụp; vẫn không có bản thật → giữ.
- **S3**: Giảm KM = Σ tiền giảm khuyến mại (gồm thuế) các dòng có chương trình, không tính dòng quà, của đơn hoàn tất trong kỳ — cùng cách cộng "Giảm theo CT" của thẻ Kiểm soát; làm tròn `roundMoney`. Không trừ phiếu trả.
