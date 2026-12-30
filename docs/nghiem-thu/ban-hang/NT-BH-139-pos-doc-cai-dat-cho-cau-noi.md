# NT-BH-139 · Lệnh đọc hẹp cài đặt bán hàng cho cầu nối website (`pos.settings.read`)
<!-- [2026-12-23 11:45 PM Võ Hoàng] NGHIEM-THU — phiếu nghiệm thu, Hoàng duyệt thiết kế và chốt 23/12 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — máy bán POS (`modules/pos/`), cầu nối website (bản sao cài đặt bán hàng `tgs_acc_md_sale_setting`, đợt G4b) |
| Màn hình | Không có màn mới (lệnh đọc cho máy) — nguồn là BH17 Cài đặt bán hàng |
| Ngày tạo | 23/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng chốt 23/12/2026 |
| Mã việc | POS-SETTINGS-READ |

## 1. Hiện trạng

Cầu nối website giữ bản sao một phần cài đặt BH17 (hạn trả, trả khác shop, công tắc máy bán) để website đọc mà không gọi kế toán mỗi lần. Đường duy nhất hiện có là `GET /api/v1/m/pos/admin/settings` (`pos.admin.settings`), gác bằng quyền quản trị `pos:report` và trả **mọi** khoá `bizcity.pos.*` (két, kho, lý do, chế độ ghi sổ…). Khoá cài đặt website (`documents:write`) không có `pos:report`, mà cấp quyền đó cho khoá thì mở cả màn quản trị bán lẻ.

## 2. Quyết định (Hoàng duyệt thiết kế 23/12)

- Action `pos.settings.read`, route `GET /api/v1/m/pos/sale-settings`, chỉ đọc, `ai: deny`, không MCP.
- Quyền mới `pos:settings-read` (rủi ro thấp), khai ở `modules/phan-quyen/permissions/pos.json` nhóm dùng chung (phạm vi đơn vị), **không gán cho vai người dùng**.
- Thêm vào phạm vi khoá API `documents:write` (`packages/ketoan-legacy/src/authz-ke-toan.ts`), như `pos:einvoice-result` (NT-BH-110).
- Trả đúng khuôn `{ values, keys }` của `pos.admin.settings`, chỉ **11 khoá an toàn**: `returnDays`, `returnDaysByShop`, `returnCrossShop`, `returnCrossShopOffShops`, `featureCustomerEdit`, `featureStockOthers`, `featureManualPromoAll`, `featureSellOnCredit`, `featureOnlineOrders`, `featureInvoiceHold`, `featureShipCollect`. Cầu nối giữ đúng các khoá này nên băm của hai đường bằng nhau.
- Cầu nối đọc lệnh hẹp trước, gặp 403 / 404 (bản kế toán cũ, khoá chưa có phạm vi) thì lùi về `admin/settings`. Mã tenant (`<tenant>|pos`) lấy từ `GET /api/v1/tenant`, kho quà theo chi nhánh từ `GET /api/v1/m/pos/gift-warehouse?branch=` — lệnh này không đổi hai đường đó.
- Không cần chữ chốt riêng theo RULE-FLOW §3: thêm một action theo khuôn module đã có, không đổi API runtime, SDK hay hợp đồng dùng chung.

## 3. Quy tắc

- **R1** · Khoá thiếu `pos:settings-read` → 403; không xác thực → 401.
- **R2** · Chỉ 11 khoá trên; khoá khác của `bizcity.pos.*` không bao giờ có trong kết quả.
- **R3** · Giá trị là giá trị đang áp của **đơn vị của khoá** (chưa đặt = mặc định); khoá đơn vị này không thấy cài đặt đơn vị khác.
- **R4** · Cài đặt là cả đơn vị (hạn riêng shop nằm trong `returnDaysByShop`); lệnh không nhận / không lọc theo chi nhánh.
- **R5** · Lệnh hẹp không mở `pos:report`: cùng khoá vẫn 403 ở `admin/settings`.

## 4. Tình huống nghiệm thu

Test `apps/api/test/pos-settings-read.test.ts` (CSDL test `ketoan_test`) và một dòng kỳ vọng ở `apps/api/test/ketoan-legacy-ban-sao.test.ts`:

| UAT | Tình huống | Kết quả mong đợi |
|---|---|---|
| UAT1 | Phạm vi `documents:write` / `reports:read` | Có / không có `pos:settings-read` |
| UAT2 | Khoá website đơn vị A đọc `/sale-settings` sau khi đặt hạn trả 7, tắt trả khác shop, bật bán nợ, hạn riêng CN02, ngưỡng két | 200, đúng 11 khoá, giá trị đã đặt, không có khoá két / kho / lý do / ghi sổ (R2) |
| UAT3 | So với `admin/settings` của người quản trị | Cùng giá trị trên 11 khoá |
| UAT4 | Cùng khoá gọi `admin/settings` | 403 (R5) |
| UAT5 | Khoá `reports:read` / không khoá | 403 / 401 (R1) |
| UAT6 | Khoá website đơn vị B | Giá trị mặc định của B, không thấy giá trị của A (R3) |
| UAT7 | Gửi kèm `?branch=CN02` | Không đổi kết quả (hoặc 400 vì lệnh không nhận tham số) (R4) |
