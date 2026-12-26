# NT-BH-140 · Kế toán nhận nguyên số phiếu WordPress cấp (shop nguồn `local`, G5/G6)
<!-- [2026-12-24 02:00 PM Võ Hoàng] NGHIEM-THU — phiếu nghiệm thu, Võ Hoàng chốt 24/12 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — máy bán POS (`modules/pos/`), đường nhận đơn `POST /api/v1/m/pos/orders` (`pos.order.create`) |
| Màn hình | Không có màn mới, không đổi form (lệnh cho máy / cầu nối) |
| Ngày tạo | 24/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng chốt 24/12/2026 |
| Mã việc | POS-WP-CODE (lộ trình độc lập kế toán G5–G6, tgs_pos ADR G0 đã ký 23/12/2026) |

## 1. Hiện trạng

- tgs_pos G5: shop ở nguồn `local` (`tgs_pos_source_mode = local`) ghi gốc đơn ở WordPress; WP cấp số `{shop}BT{5 số}` (cùng luật mã chế độ "bt" mà kế toán đang dùng, NT-BH-027), liên tục, không đặt lại theo năm, mỗi máy giữ dải 200 số. Đơn nằm ở hộp thư đi `{prefix}tgs_pos_outbox` (topic `pos.order`), thân `draft` = OrderDraft máy gửi + `reservedCode` = số WP + `branchCode` + `shiftId` + `offlineCreatedAt`.
- Kế toán hôm nay chỉ dùng `reservedCode` khi số đó **kế toán đã cấp** (≤ bộ đếm `mod_pos.code_counters`) và chưa dùng; còn lại cấp số mới. Số WP lớn hơn bộ đếm kế toán ⇒ kế toán **đánh lại số** — sai với ADR G0 ("số WP cấp là số chính thức, kế toán nhận số của POS, không cấp lại").
- Hai bên dùng **cùng một dãy** `{shop}BT…` của chi nhánh: nếu kế toán không nâng bộ đếm thì số kế toán tự cấp sau này (máy React nguồn `ketoan`, xin dải `/sequences/reserve`) có thể trùng số WP đã in cho khách. Phiếu bán BH10 dùng dãy khác (`BH` + yyMM + 6 số, module phieu-ban) nên không bao giờ trùng.

## 2. Quyết định (Võ Hoàng chốt 24/12)

- **Giữ hợp đồng cũ**, thêm **một trường tuỳ chọn** vào thân `POST /api/v1/m/pos/orders`: `codeSource: 'wp'`. Vắng trường = hành vi cũ, không đổi gì cho máy React.
- `codeSource = 'wp'` ⇒ kế toán dùng **đúng** mã ở `reservedCode` làm số phiếu (chuẩn hoá chữ hoa), không cấp lại; rồi **nâng** bộ đếm dạng shop của chi nhánh lên ≥ số đó (`raiseShopCounters`, không bao giờ hạ), cùng giao dịch với đơn.
- Idempotent theo **id đơn** (`id`, UUID của WP) như hôm nay: gửi lại cùng id, cùng nội dung ⇒ trả đơn cũ; cùng id, khác nội dung ⇒ 409 `POS_ORDER_ID_REUSED` (đã có).
- Số WP đã thuộc **đơn khác** (id khác) của chi nhánh ⇒ 409 CONFLICT `POS_CODE_TAKEN` kèm `codeSource: 'wp'` (mã lý do có sẵn ở danh mục lõi, không thêm mã mới), không ghi đơn (đường số máy xin trước vẫn như cũ: số đã dùng thì cấp số mới).
- Quyền không đổi: `pos:sell` (vai thu ngân / quản lý). Không thêm quyền, không thêm action, không migration.
- Không cần chữ chốt riêng theo RULE-FLOW §3: thêm một trường tuỳ chọn vào khuôn đầu vào của action module có sẵn; không đổi API runtime, SDK, `packages/contracts`, chính sách idempotency.

## 3. Quy tắc

- **R1** · `codeSource = 'wp'` mà `reservedCode` trống ⇒ 400 VALIDATION_ERROR, `details.field = 'reservedCode'`.
- **R2** · Mã không thuộc dãy `{shop}BT…` của **chính chi nhánh** trong đơn (mã shop khác, có đuôi `Z`, chi nhánh dạng cũ HD / TH, vượt `SHOP_LAST_MAX`) ⇒ 400 VALIDATION_ERROR, `details.field = 'reservedCode'` (kèm `code`, `branchCode`). `reservedCode` tối đa 12 ký tự (khuôn cũ).
- **R3** · Số đã thuộc đơn khác của chi nhánh ⇒ 409 CONFLICT `POS_CODE_TAKEN` (`details`: `codeSource: 'wp'`, `code`, `branchCode`, `field: 'reservedCode'`). Không thêm mã lý do mới: SC-ERR-2 đòi mã có ở `ERROR_REASONS` của lõi open-silk; `POS_CODE_TAKEN` ("mã phiếu đã được dùng") đã có.
- **R4** · Nhận số WP ⇒ bộ đếm = max(bộ đếm, số WP): số kế toán tự cấp sau đó luôn > số WP lớn nhất đã nhận. Số WP nhỏ hơn bộ đếm mà chưa đơn nào dùng vẫn nhận; bộ đếm không hạ.
- **R5** · Cô lập: bộ đếm và kiểm trùng theo **đơn vị × chi nhánh** (`UNIQUE (tenant_id, branch_code, code)` của `mod_pos.orders`); số WP của chi nhánh này không nâng bộ đếm chi nhánh khác, đơn vị khác.
- **R6** · Khoá theo mã `pos:code:<chi nhánh>:<mã>` (cùng khoá với đường số máy xin trước): hai đơn cùng số chạy nối tiếp.
- **R7** · Đơn `offlineCreatedAt` đi như đơn gửi bù hôm nay (không chặn vì ca / giá / tồn / hạn mức, ghi cờ + chờ duyệt NT-BH-077). Kế toán không kiểm "ca mở" cho đơn WP (ca nằm ở WP).

## 4. Tình huống nghiệm thu

Test `apps/api/test/nt-bh-140-so-phieu-wp.test.ts` (CSDL test riêng có chữ "test"):

| UAT | Tình huống | Kết quả mong đợi |
|---|---|---|
| UAT1 | Đơn WP `08140BT10500` (`codeSource: 'wp'`) | 201, số phiếu `08140BT10500`, một đơn |
| UAT2 | Gửi lại cùng id, cùng thân | Trả đơn cũ, vẫn một đơn, cùng số |
| UAT3 | Id khác, cùng số `08140BT10500` | 409 `POS_CODE_TAKEN` + `codeSource: 'wp'`, không ghi đơn |
| UAT4 | Đơn kế toán tự cấp sau UAT1; máy xin 3 số | `08140BT10501`; dải `10502–10504` (R4) |
| UAT5 | Đơn WP số `08140BT10400` (< bộ đếm, chưa dùng), rồi đơn kế toán tự cấp | Nhận `08140BT10400`; đơn sau `08140BT10505` (không hạ) |
| UAT6 | Mã shop khác / mã sai khuôn / chi nhánh dạng cũ / thiếu số | 400 VALIDATION_ERROR ×4, `field: 'reservedCode'` |
| UAT7 | Chi nhánh 08141 | Đơn tự cấp đầu tiên `08141BT10000` (không bị 08140 nâng); số WP `08141BT10500` nhận riêng |
| UAT8 | Đơn vị B, cùng mã chi nhánh 08140, cùng số WP | Nhận; đơn tự cấp sau đó của B `08140BT10501`; A không đổi |
| UAT9 | Không xác thực / khoá không có `pos:sell` (phạm vi `documents:write` của khoá website, `reports:read`) | 401 / 403 |
| UAT10 | `GET /shifts/current?branch=` khi kế toán không có ca mở | 200, `data: null` |

## 5. Hợp đồng cho cầu nối (G6 — đường gửi `tgs_pos_local_outbox_transport`)

**Gửi đơn:** `POST /api/v1/m/pos/orders`, header `Idempotency-Key` (dùng `event`/`outbox_id` ổn định, vd `wp-outbox:<blog>:<outbox_id>`), `Authorization: Bearer <token>` = phiên đổi từ vé thu ngân qua wp-sso (xem "Khoá cầu nối dùng" bên dưới), có `pos:sell`, khoá ở chi nhánh của shop.

Thân = `payload.draft` của dòng hộp thư đi (không sửa trường nào), **thêm** `codeSource: "wp"`:

| Trường | Bắt buộc | Nguồn ở WP | Ghi chú |
|---|---|---|---|
| `id` | có | id đơn WP (UUID) | khoá idempotent; gửi lại phải **đúng thân cũ** |
| `branchCode` | có | `tgs_site_code` của shop = mã chi nhánh kế toán | |
| `reservedCode` | có | số WP đã cấp `{shop}BT{5 số}` (≤ 12 ký tự) | kế toán dùng nguyên số |
| `codeSource` | có | hằng `"wp"` | **mới** (NT-BH-140) |
| `offlineCreatedAt` | có | `order.createdAt` (ISO UTC) | đơn đi đường gửi bù: không chặn, ghi cờ, có thể chờ duyệt |
| `businessDate`, `shiftId` | có | ngày bán, ca WP | `shiftId` chỉ lưu, kế toán không kiểm ca WP |
| còn lại (`lines`, `payment`, `customer`, `clientTotal`, `exportReasonCode`, `coreVersion`, `promotionsVersion`, `promotionSelections`, …) | như OrderDraft | `payload.draft` | không đổi khuôn |

**Kết quả → xử lý ở hộp thư đi:**

| Phản hồi | Nghĩa | Hộp thư đi |
|---|---|---|
| 201 `{ order: { code, offlineReview: { outcome: 'posted' \| 'pending_approval', reasons } }, … }` | đã nhận (đúng số WP) | `sent`, biên nhận = `{ orderCode: order.code, outcome, docKey? }` |
| 200 / 201 trả đơn cũ (gửi lại cùng id) | đã nhận trước đó | `sent` |
| 409 `POS_CODE_TAKEN` + `details.codeSource = 'wp'` | số WP trùng đơn khác ở kế toán | `dead` (lỗi hẳn) — đối chiếu bộ đếm WP. (`POS_CODE_TAKEN` **không** có `codeSource` = va chạm đồng thời của đường cũ → gửi lại) |
| 409 `POS_ORDER_ID_REUSED` | cùng id, thân khác | `dead` — thân trong hộp thư bị sửa |
| 400 VALIDATION_ERROR (vd `field: 'reservedCode'`) | thân sai | `dead` |
| 401 / 403 | phiên / quyền | `pending` (thử lại sau khi sửa khoá) |
| 5xx, mạng, `PERIOD_LOCKED`, `POSTING_FAILED` | tạm thời / kỳ khoá | `pending` + giãn cách |

**Lệnh đọc dùng lại (không thêm action):**

- *Còn ca mở ở kế toán của shop không* (trước khi đổi nguồn ghi `ketoan → local`): `GET /api/v1/m/pos/shifts/current?branch=<mã>` (`pos.shift.current`, quyền `pos:sell`) — `data: null` = không có ca mở; khác null = còn ca (có `shiftId`, `openedAt`…).

**Khoá cầu nối dùng: (a) wp-sso, Võ Hoàng chốt 24/12** <!-- [2026-12-24 05:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-140 §5: chốt cách xác thực của cầu nối (a) wp-sso, vé quét BH10 phương án (1), lượt đọc phiếu huỷ (đóng góp) -->

- Không thêm `pos:sell` hay `phieu-ban:read` vào phạm vi khoá cài đặt website. Phương án (b) bỏ.

*Gửi đơn và đọc ca:* cầu nối đăng nhập bằng phiên của chính thu ngân đã bán đơn.

1. Ở WP: `switch_to_blog(<blog của shop>)`, rồi `wp_set_current_user(<user_id của đơn trong local_orders>)`.
2. Gọi `TGS_POS_React_Shell::ticket()` để lấy vé, như máy bán vẫn làm. Vé:
   - sống 60 giây và chỉ dùng được một lần;
   - mang quyền mặc định của vai đó (thu ngân có `pos:sell`), sửa được qua bộ lọc `tgs_pos_react_ticket_perms`;
   - ghi `branch_code` = chi nhánh của shop;
   - không cấp được cho người không dùng được POS (SEC-07).
3. Gửi `POST /api/v1/auth/wp-sso`, thân `{ "ticket": "<vé>" }`, **không** kèm `refreshTransport`.
4. Lấy `data.token` làm `Authorization: Bearer …` cho `POST /m/pos/orders` và `GET /m/pos/shifts/current`.

Phiên này bị khoá ở chi nhánh của vé (SEC-08, NT-BH-138): nêu chi nhánh khác thì bị 403 `BRANCH_OUT_OF_SCOPE`.

Hai điều cầu nối phải giữ:

- **Giữ token theo shop × người dùng tới khi hết hạn.** Đừng đổi vé cho mỗi đơn: wp-sso giới hạn 30 lần / 15 phút / IP (`LOGIN_LIMITS.ssoPerIp`), quá thì 429. Gặp 401 thì đổi vé mới một lần, rồi gửi lại.
- **Phụ thuộc khuôn `{ token }` đã gắn `Deprecation`** (chủ lõi phải biết **trước khi** gỡ):
  - Đổi vé không kèm `refreshTransport` thì trả khuôn cũ `{ token }`, và route gắn header `Deprecation: true`. Lõi ghi là sẽ gỡ ở bản phát hành sau (PHASE-045 S045-23).
  - Vé có `branch_code` (không phải quản trị) **không** đổi được lấy phiên lõi: kèm `refreshTransport` thì 401 (`wp-sso.ts`, nhánh `chiNhanh`).
  - Vậy hôm nay cầu nối, cùng với máy bán React, chỉ chạy được bằng khuôn cũ. Gỡ khuôn `{ token }` trước khi lõi có "phiên ngoài mang phạm vi chi nhánh" (đề xuất ở phiếu SEC-08) thì cầu nối và máy bán **cùng hỏng**.
  - Người gỡ phải báo nhóm tgs_pos và chủ lộ trình POS-WP-CODE trước.

*Quét bù BH10 hằng đêm (G6b): vé quét riêng, phương án (1), Võ Hoàng chốt 24/12.*

- WP ký một vé riêng cho tài khoản kỹ thuật của từng shop (vd `biz:tgs-pos-sweep-b<blog>`). Vé có `perms: ['phieu-ban:read']` và `branch_code` = chi nhánh của shop, rồi đổi phiên qua wp-sso như trên.
- Đã thử ở NT-BH-142 (`apps/api/test/nt-bh-142-phieu-ban-ledger-version.test.ts`, trên dev):
  - wp-sso nhận vé này. Không có danh sách quyền riêng cho vé WP: quyền của phiên = quyền ghi trong vé, lọc còn những quyền lõi biết. Phiên chỉ có đúng `phieu-ban:read`.
  - Danh sách `GET /m/phieu-ban/docs` bị khoá ở chi nhánh của vé: nêu chi nhánh khác thì 403, không nêu `branchCodes` thì chỉ thấy chi nhánh của vé.
- Hai chỗ còn hở, ghi ở NT-BH-142 §4 và §6, chờ Võ Hoàng quyết:
  - Chi tiết `GET /m/phieu-ban/docs/:id` chưa khoá theo chi nhánh của bản ghi. Cầu nối chỉ dùng danh sách: mỗi dòng đã đủ khuôn TradeDoc.
  - Ở chế độ phân quyền chặt HT12 (`bizcity.phan_quyen.gioi_han_chat`), tài khoản chưa được giao nơi làm bị 403 `NO_WORKPLACE`. Điều này đúng cho cả tài khoản quét lẫn thu ngân.

*Lệnh quét:*

- `GET /api/v1/m/phieu-ban/docs?docType=sale&status=approved&branchCodes=<mã>&from=<YYYY-MM-DD>&to=<YYYY-MM-DD>&page=&pageSize=≤500` (`phieu-ban.doc.list`, quyền `phieu-ban:read`). Dùng `meta.total` để lật trang.
- Con trỏ là **ngày chứng từ**: phiếu ngày cũ mà duyệt muộn vẫn mang ngày cũ. Vì vậy quét lại cửa sổ vài ngày gần nhất và khử trùng theo `pg:<id>` (cầu nối đã idempotent).
- Quét cả `docType=sale_return` (BH11).
- Mỗi dòng có `ledgerVersion` (NT-BH-142): số bản sổ, 0 = chưa nộp sổ, tăng mỗi lần duyệt lại. `ledgerVersion` lớn hơn bản cầu nối đã nhận nghĩa là phiếu đã đổi, phải cập nhật.

*Lượt đọc phiếu huỷ (cầu nối thêm, chỉ đọc):*

- Sau lượt `status=approved`, cầu nối chạy thêm một lượt cùng cửa sổ, cùng `docType` (`sale`, `sale_return`), với `status=cancelled`. Phiếu đã nhận mà nay huỷ thì đánh dấu huỷ ở WP.
- Lượt này chỉ đọc, không ghi gì sang kế toán, không cần quyền nào khác `phieu-ban:read`.
