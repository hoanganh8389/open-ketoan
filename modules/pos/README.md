# Module `pos` — phía máy chủ của máy bán POS

Kế hoạch: `tgs_pos_react/docs/module-pos/` (repo của nhóm POS TGS — quyết định D-MP-*, đề xuất Core P-MP-*, các đợt W1–W4). Phiếu nghiệm thu: [NT-BH-005](../../docs/nghiem-thu/ban-hang/NT-BH-005-pos-hoan-doi-huy.md) (đợt W2: hoàn, đổi, huỷ), [NT-BH-004](../../docs/nghiem-thu/ban-hang/NT-BH-004-pos-don-ban-tai-quay.md). Hợp đồng phía máy: `tgs_pos_react/openapi/pos.yaml`. Máy bán đặt gốc API `/api/v1/m` là gọi đúng các đường dưới.

| Đường | Action | Quyền | Việc |
|---|---|---|---|
| `GET /api/v1/m/pos/bootstrap?branch=` | `pos.bootstrap.get` | `pos:sell` | Chi nhánh, hình thức thanh toán (danh mục của đơn vị), ca theo ngày |
| `POST /api/v1/m/pos/sequences/reserve` | `pos.sequence.reserve` | `pos:sell` | Cấp trước dải số phiếu `HD<yyMM><6 số>` |
| `POST /api/v1/m/pos/orders` | `pos.order.create` | `pos:sell` | Đơn bán → chứng từ `sale` (`ctx.ledger.submit`), cùng giao dịch với đơn |
| `GET /api/v1/m/pos/orders/:id` | `pos.order.get` | `pos:sell` | Bản chụp đơn (theo id đơn, hoặc mã phiếu kèm `branch`) |
| `GET /api/v1/m/pos/orders/lookup?code=&branch=` | `pos.order.lookup` | `pos:sell` | W2 — tra đơn theo mã phiếu (không phân biệt hoa thường) |
| `POST /api/v1/m/pos/orders/:id/cancel` | `pos.order.cancel` | `pos:cancel` | W2 — huỷ đơn chờ thanh toán (`ctx.ledger.cancel`); đơn hoàn tất → `POS_CANCEL_COMPLETED` |
| `GET /api/v1/m/pos/orders/:id/returnable?branch=` | `pos.order.returnable` | `pos:return` | W2 — còn trả được từng dòng, hạn trả, lý do không trả được |
| `POST /api/v1/m/pos/returns` | `pos.return.create` | `pos:return` | W2 — phiếu trả `TH<yyMM><6 số>` → chứng từ `sale_return` nối đơn gốc (`originalDocKey`), trả TM / CK |
| `GET /api/v1/m/pos/returns?from&to&q&page&pageSize` | `pos.return.list` | `pos:return` | W2 — phiếu trả của chi nhánh; `meta.sums.refundTotal` |
| `POST /api/v1/m/pos/exchanges` | `pos.exchange.create` | `pos:return` | W2 — đổi hàng: `sale_return` không trả tiền + `sale` mới có `offsets` đối trừ phiếu trả, cùng giao dịch |
| `GET /api/v1/m/pos/customers?q=` | `pos.customer.search` | `pos:sell` | W2 — tìm khách theo SĐT / tên không dấu / mã (đọc `bizcity_read.partners`) |
| `GET /api/v1/m/pos/customers/lookup?phone=` | `pos.customer.lookup` | `pos:sell` | W2 — khách theo đúng SĐT |
| `GET /api/v1/m/pos/customers/:id/orders` | `pos.customer.orders` | `pos:sell` | W2 — đơn máy bán của khách; `meta.sums.total` |

**Hoàn / đổi (W2, NT-BH-005).** Tiền hoàn theo tiền khách đã trả của dòng × SL trả ÷ SL bán; trả hết dòng → đúng phần còn lại, chưa thuế còn lại (tổng khớp đơn gốc). Hạn 3 ngày theo ngày bán (tham số; quá hạn cần `approval`), trả ở cửa hàng đã bán, quà vượt suất phải trả kèm, đổi hàng phải bằng hoặc cao hơn hàng trả (họp kế toán 04/11). Phiếu trả ở `mod_pos.returns` / `return_lines` (migration `0003`). Chưa có: trả khác cửa hàng cùng MST (chờ chốt R2), tạo khách riêng (`POST /customers` — module không ghi được danh mục đối tượng; khách mới đi kèm đơn), khuyến mại / quà (S-MP-12).

**Quyền `pos:sell`** (khai ở `permissions` của manifest, rủi ro thấp): quyền riêng của máy bán — chỉ bốn action trên. Thu ngân đăng nhập bằng vé của hệ thống quản trị (`POST /api/v1/auth/wp-sso`, vé mang `perms: ["pos:sell"]`), không cần `documents:write`: phiên đó không lập / huỷ / ghi sổ được chứng từ khác qua Core. Chủ đơn vị (owner) có sẵn mọi quyền module.

Đợt W1 chỉ nhận đơn tiền mặt / chia tiền (không QR, ghi nợ, đối trừ), giảm giá tay; đơn có CTKM, quà, đổi điểm bị chặn với `details.reason = POS_NOT_SUPPORTED_YET` (D-MP-7).

**Mã số cha – con (D-MP-12).** Mã hàng chỉ còn là số; module xét ô của mặt hàng, không đọc chữ cuối mã (khung nhìn `bizcity_read.products`, cột `variant_code`, `send_to_tax` — migration Core 0102, đề xuất P-MP-6):
- dòng 0đ của mã không gửi thuế (bill Z ở POS đang chạy, vd hàng Nội bộ, quà mã Z) → nhận (NT-BH-019): trên chứng từ bán là **dòng quà** 0đ (`isGift`, không doanh thu, không thuế, giá vốn tháng theo luật hàng khuyến mãi), đơn trả máy tách sang `zBill` (mã đơn + `Z`) khi mọi dòng không gửi thuế cộng lại 0đ → máy bán in bill Z riêng, hoá đơn điện tử bỏ dòng, bản sao website ghi `zsale` / `zexport`; đơn đã xong chuyển thêm dòng 0đ sang bill Z bằng `POST /orders/:id/lines/:lineId/move-to-z` (sổ không đổi); phiếu trả mang cờ quà cho dòng quà;
- hàng Nội bộ máy gửi giá khác 0 → `POS_PRICE_CHANGED`;
- mã không gửi thuế mà thu tiền → bán như dòng thường, đơn trả máy ghi `sendTax = false` (không lên hoá đơn điện tử);
- mọi dòng chứng từ mang `itemId` của mặt hàng.

<!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: voucher TGS / hãng trên đơn máy bán (đóng góp) -->
**Voucher TGS / hãng (NT-BH-026).** Đơn gửi `vouchers: [mã]` (module `voucher`). Máy chủ khoá theo mã (`hashtext('voucher:'||mã)`), kiểm mã đang dùng ở đơn khác (`mod_pos.voucher_uses`, migration `0008`, mã đang dùng duy nhất), hỏi `voucher.order.quote` (ctx.actions.call) rồi trừ sau khuyến mại: TGS = chiết khấu chia vào dòng (`voucherDiscount`), hãng = dòng thanh toán theo hình thức của đợt (khách trả phần còn lại: `cashGiven` / các phần chia tiền / QR theo số còn phải trả). Đơn trả máy mang `voucherUses`, và `issuedVouchers` (voucher lần mua sau tự phát — in trên bill). Huỷ đơn chờ thanh toán trả mã; `pos.return.recorded` mang `orderFullyReturned` (module voucher thu hồi voucher lần mua sau chưa dùng).

<!-- [2026-11-25 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-042: tài khoản chênh lệch két khai ở Quy tắc hạch toán, BH17 chỉ xem (đóng góp) -->
**Đơn giao trả trước (NT-BH-073).** Đơn gửi thêm `delivery = { receiver, phone, address, note?, fee, carrier? }`; khách trả trước đủ (ghi nợ vẫn bị chặn), đơn ghi bán ngay. Phí > 0 → dòng dịch vụ mã `bizcity.pos.delivery_fee_sku` (BH17 ghi cùng giá trị với `bizcity.phieu_ban.ship_fee_sku`) đúng bằng phí, không xét bảng giá; thiếu mã → `PHIEU_BAN_NO_SHIP_FEE_ITEM`, lệch phí → `POS_PRICE_CHANGED`. Thông tin + trạng thái giao ở `mod_pos.deliveries` (migration `0014`, không lên sổ): `GET /deliveries` (màn Đơn giao, phạm vi shop như NT-BH-055), `POST /deliveries/:orderId` (Chờ lấy → Đang giao → Đã giao | Không thành; sai bước / đơn chưa thu đủ → `PHIEU_BAN_SHIPMENT_STATE`). Đơn Không thành trả hàng không tính hạn trả. BH13 `delivery=any|open|stale|<trạng thái>` + `meta.deliveryStale` (N = `bizcity.pos.delivery_stale_days`, mặc định 5).

<!-- [2026-12-01 12:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-077: đơn mất mạng gửi bù không bị từ chối vì lệch giá / khuyến mại — ghi theo tiền đã thu, chờ duyệt (đóng góp) -->
**Đơn bán lúc mất mạng gửi bù (NT-BH-077, khuôn sổ nhận open-silk ADR-0003).** Đơn có `offlineCreatedAt` không bị từ chối vì lệch giá / khuyến mại: tổng máy (`clientTotal` = tiền đã thu) khác tổng tính từ dòng → ghi sổ theo tiền đã thu (chia phần chênh vào dòng); máy chủ tính lại khuyến mại (`core.policy.list` tại ngày bán + `core.policy.evaluate` cùng giỏ, kênh, giờ bán). Khớp → biên nhận `order.offlineReview = { outcome: 'posted' }`; lệch → vẫn ghi sổ, `outcome: 'pending_approval'`, `reasons[]` (`PROMO_VERSION_STALE`, `PROMO_MISMATCH`, `PROMO_REF_MISSING`, `TOTAL_MISMATCH`, `PRICE_MISMATCH`, `PROMO_QUOTA`, `PROMO_CHANNEL`, `STOCK_SHORT` — lý do trong dữ liệu, không phải mã lỗi) + dòng `mod_pos.offline_reviews` (migration `0015`). Khách nhập SĐT lúc mất mạng (`customer: { phone, name }`) khớp danh mục theo SĐT; chưa có → "Khách <SĐT>". BH13 thẻ "Đơn mất mạng chờ duyệt": `GET /admin/offline-reviews` (`pos:report`, `meta.pending`), `POST /admin/offline-reviews/:orderId/approve` (quyền `pos:offline-approve`).

<!-- [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-085 (đóng góp) -->
**BH18 thẻ Kiểm soát (NT-BH-085, đợt B kiểm soát CTKM).** `GET /reports/promo-control?from&to&branchCodes` (quyền mới `pos:promo-control`; người bị giới hạn cửa hàng chỉ thấy cửa hàng mình; kỳ mặc định đầu tháng → hôm nay, tối đa 92 ngày): chương trình đang chạy / chưa phát sinh đơn / sắp hết hạn (khoá `bizcity.pos.promo_expiry_days`, mặc định 3) / hết hạn trong kỳ; hạn mức lượt sắp hết (≥ 80 %) / đã hết; hậu kiểm đơn máy bán so với bản chương trình đúng ngày bán (`core.policy.list`, không tính lại): cửa hàng / mã hàng ngoài phạm vi, ngoài thời gian, chồng chương trình "áp riêng"; chiết khấu nhập tay; tặng ít hơn mức chương trình (máy bán gửi `draft.giftEntitlements[] = { policyKey, sku, entitled, given }`, chỉ mô tả — không đổi tiền / khuyến mại). `orderId=` → chi tiết một đơn. Không có giá vốn. Hàm thuần ở `api/domain/promo-control.ts`.

<!-- [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 (đóng góp) -->
**Quà tay / giảm tay trên máy bán (NT-BH-087, đợt C kiểm soát CTKM).** Danh sách nhân viên `mod_pos.manual_promo_staff` (migration `0016`, module 0.8.0): `GET /manual-promo/staff` (`pos:promo-control`; `{ staff, candidates }`, `meta.canEdit`) và `PUT /manual-promo/staff { userIds }` (quyền mới `pos:manual-promo-grant`, owner + kế toán trưởng, thay cả danh sách). Người chọn được = tài khoản đã lập đơn / phiếu trả / mở ca ở module (module không đọc bảng người dùng Core → `email: null`). `GET /bootstrap` trả `manualPromo` theo người đăng nhập. Đơn: dòng giảm tay (`manualDiscount` > 0) / quà tay (`isGift`, `giftKey = 'tay:<lineId>'`, không `policyRef` / `promotionId`, `clientUnitPrice` = giá bảng giá chỉ để xem) cần người gửi có trong danh sách — có mạng không có tên → `POS_MANUAL_DISCOUNT`; mất mạng gửi bù → nhận, lý do chờ duyệt `MANUAL_PROMO_NO_RIGHT`. Lý do `manualReason` (1–200 ký tự) bắt ở dòng giảm tay / quà tay và `giftEntitlements[].reason` khi `given < entitled`: đơn có mạng thiếu → `VALIDATION_ERROR` với `details.field` = `manualReason` / `giftEntitlements`, vị trí ở `details.items[].path` (không mã mới), mất mạng → nhận. Hạ quà chương trình Core (dòng quà `policyRef` ít hơn mức, hoặc bỏ dòng khi về 0) không cần quyền, máy chủ nhận (Core chỉ cảnh báo IN-POL-004). Quà tay không cần căn cứ chương trình (`POS_GIFT_WITHOUT_POLICY` / `PROMO_REF_MISSING` bỏ qua `tay:`), dòng 0đ ở kho quà KKM, chứng từ ghi lý do vào `note` dòng; giảm tay trừ vào giá dòng (`lineMoney`). Trả hàng: dòng trả được (`GET /orders/:id/returnable`) mang `giftKey` của dòng quà; quà tay một nhóm mỗi đơn, trả hết hàng mua → `POS_GIFT_REQUIRED` nếu thiếu quà tay. Thẻ Kiểm soát: `manualGifts[]` (giá bán; `unitCost` / `costAmount` chỉ khi `pos:report`, `meta.cost`), `manual[].giver / reason`, `findings[gift-short].reason`, `summary.manualGiftLines / manualGiftValue`, dòng chi tiết đơn `manualGift / reason`. BH24: nhóm `@qua-tay` "Quà ngoài chương trình". Hàm thuần ở `api/domain/manual-promo.ts`.

**Chênh lệch két khi chốt ca (NT-BH-014, NT-BH-042).** Chốt ca lệch → một `manual_journal` một dòng `reasonCode` = `POS-THIEU-KET` (thiếu) / `POS-THUA-KET` (thừa) — mã lấy ở khoá `bizcity.pos.cash_short_reason` / `cash_over_reason` (manifest `ledger.submits[manual_journal].reasonCodes`), khoá chứng từ `pos:shift:<ca>:cash-diff`. Module **không có số tài khoản nào** (kể cả giao diện): cặp Nợ / Có nằm trên lý do loại `journal`, Core cài sẵn (migration 0185, không đè lý do đơn vị đã khai) và kế toán đổi ở Quy tắc hạch toán ACC41, nghiệp vụ "Chênh lệch két máy bán" (`/cau-hinh/quy-tac-hach-toan?nghiep-vu=pos_cash_diff`). BH17 chỉ còn bật / tắt, ngưỡng báo, dòng chỉ đọc "Nợ … / Có …" và nút sang ACC41. Lý do chưa khai lúc chốt: ca vẫn chốt, biên bản ghi "chưa lập" → khai ở ACC41 rồi "Lập lại phiếu" ở Sổ ca.

## Chạy

```bash
npm run module -w @ketoan/api -- migrate pos      # tạo schema mod_pos (orders, code_counters)
npm test -w @bizcity-module/pos                    # test thuần (tính tiền, chứng từ)
cd apps/api && npx vitest run test/nt-bh-004-pos-don-ban.test.ts   # phiếu NT-BH-004 trên CSDL test
npx bizcity module check pos                       # luật module + kế toán + kiểu + test hợp đồng
npx bizcity module accounting-check pos            # AC-1…AC-6; kèm BIZCITY_SERVER + BIZCITY_API_KEY để chạy examples/*.json tới L5
npx bizcity event check modules/pos/examples/sale-tien-mat.json --server <địa chỉ> --key <khoá API "Gửi chứng từ">
```

## Cấu trúc

- `api/domain/` — hàm thuần: khuôn đơn (`schema.ts`), tiền dòng / tách thuế / thanh toán / chứng từ (`order.ts`).
- `api/read.ts` — đọc danh mục qua `bizcity_read.*`; `api/codes.ts` — bộ đếm số phiếu.
- `api/actions/` — bốn action; `migrations/0001_mod_pos.sql`.
- `examples/` — chứng từ `sale` mẫu đúng khuôn module nộp (lấy từ đơn chạy thật, đổi `docKey` / `docNo` sang số mẫu, bỏ `itemId` của CSDL thử): tiền mặt một dòng; khách thành viên, giảm tay, hai thuế suất, chia tiền mặt + chuyển khoản. Qua `event check` L1–L5 trên kế toán Docker.

## Số phiếu: vì sao module tự đếm, chưa dùng `ctx.documents.nextNumber`

Core có năng lực `documents.numbering` (`ctx.documents.nextNumber`, bộ đếm `document_sequences` của Kernel). Module `pos` W1 vẫn đếm ở `mod_pos.code_counters` vì hai điều `nextNumber` chưa đáp ứng:

1. **Khuôn số.** Phiếu bán của chuỗi là `HD` + `yyMM` + 6 số (12 ký tự, theo chi nhánh × tháng, hợp đồng máy bán `maxLength: 12`, cùng khuôn POS đang chạy). `nextNumber` cấp dạng `<tiền tố>-<năm>-<số>`.
2. **Cấp dải trước cho máy mất mạng.** Máy bán xin trước một dải số (`pos.sequence.reserve`) để chốt đơn khi không gọi được máy chủ; số đã cấp mà không dùng thì bỏ (nhảy số chấp nhận). `nextNumber` cấp từng số một.

Bảng đếm chỉ nằm trong schema `mod_pos` (không ghi `document_sequences`, AC-1 đạt). Khi Core hỗ trợ khuôn số theo cấu hình và cấp dải, module chuyển sang `nextNumber` (đề xuất P-MP-8 ở kế hoạch module POS).
