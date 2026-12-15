# Nhật ký thay đổi — app `tgs-wp` (website bán hàng TGS)
<!-- [2026-12-05 08:39 AM Võ Hoàng] NGHIEM-THU — NT-BH-094 S1: nhật ký thay đổi của app tgs-wp (đóng góp) -->

## 0.2.2 — 11/12/2026 (NT-BH-110)

<!-- [2026-12-13 12:27 AM Johnny Chu - Chu Hoàng Anh] NGHIEM-THU — bổ sung mục 0.2.2 còn thiếu -->

- App nghe thêm `pos.einvoice.requested`: kế toán phát hành nhiều đơn POS đang chờ hoá đơn (công tắc BH17, màn BH27), cầu nối
  website chuyển yêu cầu sang `tgs_pos`; website báo kết quả qua `POST /einvoice-holds/:orderId/result`.
- **Thay đổi định khoản:** không.

## 0.2.1 — 05/12/2026 (NT-BH-094 S1)

- **Sửa:** địa chỉ webhook mặc định đổi từ `…/wp-json/tgs-pos/v1/ketoan-events` sang `…/wp-json/tgs-acc/v1/ketoan-events` —
  cửa nhận của cầu nối website (`open-ketoan-bridge`), có ở mọi shop và ghi được mọi loại sự kiện app nghe (`pos.*`, `phieu-ban.*`,
  `bizcity.masterdata.catalog.changed`). Cửa cũ của plugin `tgs_pos` trả 2xx cho loại sự kiện nó không ghi nên phiếu trả / phiếu bán
  BH10 / đổi danh mục gửi tới đó bị mất im lặng.
- **Giữ nguyên:** biến `APP_WEBHOOK_URL_TGS_WP` vẫn đè địa chỉ của manifest theo từng môi trường (`apps/api/src/ung-dung/index.ts`).
- **Nâng cấp cần làm:** môi trường đang đặt `APP_WEBHOOK_URL_TGS_WP` = `https://<website>/wp-json/tgs-pos/v1/ketoan-events` đổi sang
  `https://<website>/wp-json/tgs-acc/v1/ketoan-events`. Không đặt biến thì dùng mặc định mới (chỉ hợp với máy local `http://localhost`).
- **Thay đổi định khoản:** không.

## 0.2.0 (NT-BH-062)

- App nghe thêm `bizcity.masterdata.catalog.changed` (đổi danh mục hàng ở kế toán, website kéo về ngay).

## 0.1.0

- App nghe `pos.order.recorded`, `pos.return.recorded`, `pos.order.cancelled` (máy bán) và `phieu-ban.doc.recorded`,
  `phieu-ban.doc.cancelled` (phiếu bán / trả BH10 / BH11, NT-BH-017) để website ghi bản sao vào `local_ledger`.
