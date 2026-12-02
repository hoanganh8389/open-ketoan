<!-- [2026-12-01 11:25 AM Võ Hoàng] NGHIEM-THU — NT-BH-077: bán khi mất mạng theo khuôn hộp thư đi / sổ nhận (outbox / inbox) của Core open-silk — khuyến mại có phiên bản, đơn đóng băng, máy chủ không từ chối đơn mất mạng mà đánh dấu chờ duyệt (đóng góp) -->
# NT-BH-077 · Bán khi mất mạng (khuôn outbox / inbox)

| | |
|---|---|
| Phân hệ | Bán hàng — module `pos`: máy bán React (chế độ dự phòng, khuyến mại, khách, số phiếu), máy chủ nhận đơn gửi bù, BH13 Đơn bán máy POS (thẻ **Đơn mất mạng chờ duyệt**) |
| Mục được giao | Checklist dòng 35 "Bán được khi mất mạng" — báo cáo thử thật `docs123/docs/module-pos/109-KET-QUA-THU-MAT-MANG.md` (lỗi L1–L7) | (đề xuất — tệp ở nhánh code)
| Ngày tạo | 01/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng chốt 01/12/2026 (mục "Hoàng chốt 01/12/2026" của báo cáo 109, §4 dưới đây); chỗ chọn tạm khi làm ở §6 |
| Căn cứ | Báo cáo 109; Core open-silk ADR-0003 (đồng bộ giao nhận: mã gói cố định, nội dung đóng băng, gửi lại cùng mã trả biên nhận cũ, khác nội dung thì cách ly, trạng thái đệm / chờ duyệt kèm lý do, biên nhận nghiệp vụ); luật tiền máy bán (sổ tay `00-DOC-TRUOC.md` §4: POS thu đủ, không nợ, không dư); NT-BH-021 / 025 / 064 / 067 (đơn mất mạng gửi bù được nhận, đánh dấu cho kế toán xem) |

## 1. Hiện trạng (báo cáo 109)

| Lỗi | Thấy | Gốc |
|---|---|---|
| L1 | Kế toán mất, thu ngân F5 → "Chưa tải xong thông tin ca bán", không bán được nữa | Thông tin ca bán (bootstrap) chỉ ở bộ nhớ |
| L2 | Thu 118.000 nhưng bill / sổ website / bản xem trước hoá đơn 128.000 | Đơn tạm dựng từ đơn đã gửi + **bảng tính hiện tại** (khuyến mại đã mất) |
| L3 | Giỏ hiện giảm 10.000 + dòng TẶNG; sang phút mới mà mất mạng thì thanh toán đòi 128.000, đơn không khuyến mại, không quà, không báo | Tính lại khuyến mại theo phút, lỗi mạng → không khuyến mại |
| L4 | Bill in "DP97CDDF73", gửi bù thành CN02BT10101, tra số trên bill → 404 | Máy không xin dải số thật |
| L5 | Dải "Đang bán chế độ dự phòng" bị lớp nền theme che | Dải là phần tử tĩnh |
| L6 | Đăng nhập hỏng lúc F5 → gửi bù 401 mãi, nút "Gửi lại ngay" báo "API kế toán vẫn chưa phản hồi" | Vé SSO chỉ đổi một lần lúc mở trang |
| L7 | Gõ SĐT khách thành viên lúc mất mạng → đơn thành Khách lẻ, không tích điểm | Không có đường ghi "khách theo SĐT" khi không tra được |
| Thấp | Đổi trả lúc dự phòng chỉ báo "Mất kết nối tới máy chủ"; bill dự phòng khách thành viên không in tên / SĐT | |

## 2. Cách làm

Khuôn của Core open-silk (ADR-0003) áp vào luồng máy bán ↔ module pos (làm trong module pos, **không chép / nâng Core**; sổ nhận thật `event_inbox` 0013–0015 chờ chủ repo nâng Core lên open-silk 0.7.x):

| Khuôn open-silk | Ở máy bán / module pos |
|---|---|
| Hộp thư đi (outbox), mã gói cố định | Hàng đợi đơn dự phòng (IndexedDB `fallbackQueue` + bản ở website). Mã gói = `id` đơn + `Idempotency-Key` cố định từ lúc bấm thanh toán |
| Nội dung đóng băng | Đơn (draft) không sửa sau khi vào hàng đợi; bill, sổ website, bản xem trước hoá đơn dựng **từ chính đơn đó** (L2) |
| Gửi lại cùng mã → biên nhận cũ | Đã có: cùng `id` + cùng nội dung → trả đơn đã ghi (không ghi thêm) |
| Cùng mã khác nội dung → cách ly, không ghi đè | Đã có: `POS_ORDER_ID_REUSED` (409), giữ nguyên |
| Trạng thái đệm / chờ duyệt kèm lý do (UPPER_SNAKE) | Đơn mất mạng lệch → **nhận + ghi sổ theo đúng số đã thu** + dòng `mod_pos.offline_reviews` trạng thái `pending_approval`, lý do chuẩn |
| Biên nhận nghiệp vụ | Đơn trả về `offlineReview = { outcome: 'posted' \| 'pending_approval', reasons[] }` (cùng giao dịch với đơn); máy bán báo "đơn gửi bù chờ quản lý duyệt" |
| Bản chiếu master data có phiên bản (ADR-0001) | Máy bán giữ **bản chiếu chính sách khuyến mại** (`GET /api/v1/policies` — `etag` + mã / bản / băm / hiệu lực) và kết quả tính gần nhất theo giỏ, lưu IndexedDB |

### 2.1. Máy bán (open-pos React)

1. **Khuyến mại khi mất mạng (L3).**
   - Có mạng: máy tải bản chiếu chính sách bán (`GET /api/v1/policies?domain=sale&branch=…`) khi mở màn bán và 10 phút một lần, lưu IndexedDB (`policySnapshot`: `etag`, ngày, các chương trình `key / version / hash / effectiveFrom / effectiveTo`). Mỗi lần Core tính khuyến mại cho giỏ (`POST /api/v1/policies/evaluate`) thành công, máy lưu kết quả theo **nội dung giỏ** (dòng, kênh, khách, mã giảm giá, chương trình được tick — không gồm giờ:phút), tối đa 200 giỏ gần nhất trong ngày.
   - Mất mạng (gọi Core lỗi mạng, hoặc đang chế độ dự phòng): máy dùng **kết quả gần nhất của đúng giỏ đó** nếu (a) cùng ngày bán, (b) tính cách đây không quá 60 phút, (c) mọi chương trình đã áp vẫn có trong bản chiếu với **cùng bản**. Giỏ hiện dòng "Khuyến mại theo kết quả tính lúc HH:MM (mất mạng)".
   - Không có kết quả dùng được (giỏ mới thêm hàng lúc mất mạng…): **không áp khuyến mại**, gỡ dòng quà, giỏ hiện rõ "Mất mạng: chưa tính được khuyến mại cho giỏ này — bán giá thường".
   - Engine khuyến mại pos-core của máy bán (thư mục react/packages/pos-core, repo tgs_pos) **không dùng** cho Core: nó chạy luật chép của plugin website (khuôn `/pos/promotions`), không phải Rule Contract của Core (`@1 / @2`, lô HSD, kênh, trần NĐ81) — tính ra có thể khác máy chủ (§6 S1).
   - Đơn ghi đủ: dòng quà / dòng giảm mang `policyRef {key, version}`, `promoDiscount`; đơn mang `policyRefs {key, version, hash}`, `clientTotal` (tổng đã thu), và **`offlinePromo`** = `{ source: 'core' | 'cache' | 'none', evaluatedAt, policiesEtag }`.
2. **Đơn đóng băng (L2).** Lúc bấm thanh toán, máy lưu kèm lần thử (`checkoutAttempt`) bảng tính của giỏ (`priced`). Bán dự phòng từ lần thử đó dựng đơn tạm từ **dòng của đơn đã gửi** (giá, số lượng, tiền giảm, dòng quà) + tên / thuế suất / Gửi lên thuế của bảng tính đã lưu — không dùng bảng tính hiện tại. Tổng đơn tạm = `clientTotal` của đơn đã gửi.
3. **Dải số thật (L4).** Có mạng + ca đang mở: máy giữ sẵn dải số phiếu thật (`POST /pos/sequences/reserve`, 50 số), lưu IndexedDB theo cửa hàng; còn dưới 20 số thì xin thêm cho đủ 50. Đơn (có mạng hay dự phòng) dùng số đầu dải; dùng xong bỏ khỏi dải. Đang dự phòng mà còn ≤ 10 số → dải dự phòng báo "Còn N số phiếu dự trữ". Hết số mới dùng mã `DP…` (đường cuối). Dải hết hạn (`expiresAt`) thì bỏ.
4. **Khách nhập SĐT lúc mất mạng (L7).** Ô khách không tra được (mất mạng / dự phòng): nút **"Ghi khách theo SĐT"** — nhập SĐT (10 số, bắt đầu 0) và tên (tuỳ chọn). Đơn gửi `customer: { phone, name }`; bill in tên / SĐT. Lúc dự phòng **không đổi điểm, không dùng voucher / mã giảm giá đổi điểm** — báo "Chế độ dự phòng: không đổi điểm / dùng voucher được (máy chủ phải kiểm) — bỏ ra rồi thanh toán".
5. **Lưu thông tin ca bán (L1).** Mỗi lần tải `GET /pos/bootstrap` thành công, máy lưu bản vào IndexedDB (`bootstrapSnapshot`: cửa hàng, ngày bán, lúc lưu, nội dung). Tải lỗi mạng (kế toán mất) → dùng bản **cùng cửa hàng, cùng ngày bán** và bật thẳng chế độ dự phòng (thu ngân bán tiếp được ngay). Không có bản cùng ngày → báo như cũ.
6. **Dải dự phòng nổi (L5).** Dải "Đang bán chế độ dự phòng" nằm trên lớp nền theme (`relative z-[60]`), kèm số đơn chờ gửi + số phiếu dự trữ còn lại.
7. **Hết phiên khi gửi bù (L6).** Gặp 401: máy xin vé SSO mới từ website (`GET /wp-json/tgs-pos/v1/ticket`, cookie + nonce) rồi đổi phiên Core, gửi lại một lần. Không được → dải báo "Phiên đăng nhập hết hạn — tải lại trang (F5) để gửi đơn dự phòng" (không còn câu "API kế toán vẫn chưa phản hồi").
8. **Thấp.** Đổi / hoàn hàng lúc dự phòng: "Chế độ dự phòng: đổi / hoàn hàng chờ kế toán kết nối lại". Bill dự phòng của khách thành viên in tên / SĐT khách (ghi vào đơn tạm từ ô khách).
9. **Biên nhận gửi bù.** Gửi bù xong: "Đã gửi N đơn dự phòng lên kế toán"; có đơn chờ duyệt thì thêm "M đơn chờ quản lý duyệt (lý do …)".

### 2.2. Máy chủ (module pos)

1. **Không từ chối đơn mất mạng vì lệch giá / khuyến mại.** Đơn có `offlineCreatedAt`:
   - Tổng máy gửi (`clientTotal` = tiền đã thu) khác tổng máy chủ tính từ dòng → **không** trả `POS_PRICE_CHANGED`: máy chủ ghi sổ theo **đúng số đã thu**. Thu ít hơn: phần chênh chia vào các dòng hàng (`allocate`, giảm trên dòng, `roundMoney`); thu nhiều hơn: bớt tiền giảm khuyến mại của dòng (không quá tiền giảm đang có). Lý do `TOTAL_MISMATCH` kèm tổng máy / tổng máy chủ.
   - Dòng quà / giảm thiếu căn cứ (không có `policyRefs` kèm băm, khác bản) → nhận, lý do `PROMO_REF_MISSING`.
   - **Tính lại khuyến mại:** đọc `core.policy.list` tại ngày bán — chương trình trên đơn không còn là bản hiệu lực (bản cũ hơn, khác băm, đã ngừng) → `PROMO_VERSION_STALE`. Gọi `core.policy.evaluate` với đúng giỏ, kênh, giờ bán (`offlineCreatedAt` theo giờ Việt Nam), chỉ các chương trình trên đơn → tiền giảm / quà theo từng chương trình khác đơn → `PROMO_MISMATCH` (kèm số đơn ghi / số tính lại). Core không trả lời → không kết luận (không thêm lý do).
   - Giữ các nhánh đã có, đổi thành lý do chuẩn: giá khác bảng giá / chưa có giá `PRICE_MISMATCH`; hết lượt `PROMO_QUOTA`; sai kênh `PROMO_CHANNEL`; thiếu tồn `STOCK_SHORT` (bản chụp đơn vẫn giữ `priceChangedOffline`, `promoQuotaOffline`, `promoChannelOffline`, `stockShortOffline` như cũ).
   - **Khớp hết → ghi sổ như thường**, biên nhận `outcome = 'posted'`. **Có lý do → vẫn ghi sổ** (tiền đã thu là thật) và thêm dòng `mod_pos.offline_reviews` trạng thái `pending_approval` cùng giao dịch với đơn; biên nhận `outcome = 'pending_approval'`, `reasons[] = {reason, message, items?}`.
2. **Khách theo SĐT (L7).** Đơn mất mạng `customer: { phone, name }`: máy chủ tìm khách theo SĐT (mã / di động / điện thoại, như tra khách của máy bán). Có → đơn ghi đúng khách đó (tích điểm theo khách khi module loyalty nhận `pos.order.recorded`). Không có → khách mới theo SĐT; tên trống thì tên = "Khách <SĐT>".
3. **Gửi lại.** Cùng `id` + cùng nội dung → trả đơn cũ (gồm biên nhận cũ), không thêm dòng chờ duyệt. Khác nội dung → `POS_ORDER_ID_REUSED` (giữ). Không thêm mã lỗi mới: lý do chờ duyệt chỉ nằm trong dữ liệu đơn / bảng module.
4. **Danh sách cho quản lý — BH13 Đơn bán máy POS, thẻ "Đơn mất mạng chờ duyệt"** (quyền xem `pos:report`): lọc trạng thái (Chờ duyệt / Đã duyệt / Tất cả), ngày bán, cửa hàng. Cột: mã đơn, cửa hàng, ngày bán, lúc bán (máy), lúc nhận, thu ngân, tổng đã thu, lý do (câu dễ hiểu), trạng thái. Nút **Duyệt** (ghi chú tuỳ chọn) cho quyền mới `pos:offline-approve` (owner, kế toán trưởng). Duyệt = xác nhận đã xem, chấp nhận số đã thu; điều chỉnh (nếu cần) lập bằng chứng từ khác (phiếu trả / phiếu kế toán), không sửa đơn. Duyệt lại đơn đã duyệt → trả kết quả cũ.
   - `GET /api/v1/m/pos/admin/offline-reviews?status&from&to&branches&page&pageSize` (`pos.offline-review.list`), `POST /api/v1/m/pos/admin/offline-reviews/:orderId/approve` (`pos.offline-review.approve`, khoá ghi Idempotency-Key). Ô BH13 trên cùng: "Đơn mất mạng chờ duyệt: N".
5. **Migration module** `0015_offline_reviews.sql` (bảng mới, RLS, COMMENT tiếng Việt). Module `pos` lên 0.7.0.
6. **Website (tgs_pos PHP):** `GET /wp-json/tgs-pos/v1/ticket` trả vé SSO mới của người đang đăng nhập (cookie + nonce, như `fallback-orders`).

## 3. Các bước nghiệm thu (thử trên máy local, kịch bản như báo cáo 109)

1. Mở máy bán CN02 (có mạng), giỏ Kun × 2 (giảm 10.000) + R1B × 2 (tặng R1Q): giỏ 118.000, dòng TẶNG R1Q.
2. Chặn kế toán, chờ sang phút mới, F9 → hộp thanh toán đòi **118.000**, giỏ có dòng "Khuyến mại theo kết quả tính lúc …"; thanh toán tiền mặt → bill 118.000, có dòng quà, số bill là **số thật CN02BT…** (không DP…).
3. Như bước 1, bấm "Gửi lại" hai lần rồi "Bán dự phòng" → bill / sổ website / bản xem trước hoá đơn **118.000** (= tiền thu).
4. Lúc mất mạng thêm hàng mới (Kun × 1) → giỏ báo "Mất mạng: chưa tính được khuyến mại cho giỏ này — bán giá thường", không dòng quà.
5. Lúc mất mạng: "Ghi khách theo SĐT" 0909071072 → bill in SĐT; gửi bù → đơn mang khách 0909071072, tích điểm.
6. F5 khi kế toán mất → màn bán mở, chế độ dự phòng bật ngay, bán được (không "Chưa tải xong thông tin ca bán").
7. Dải "Đang bán chế độ dự phòng" nhìn thấy trên màn bán có theme.
8. Kế toán sống lại sau khi đã F5 lúc mất → tự gửi bù (không 401 mãi).
9. BH13 thẻ "Đơn mất mạng chờ duyệt": đơn gửi bù mang khuyến mại bản cũ hiện "Chờ duyệt" kèm lý do; bấm Duyệt → "Đã duyệt".

## 4. Đã chốt (01/12/2026, Võ Hoàng — báo cáo 109)

| # | Câu hỏi | Chốt |
|---|---|---|
| 1 | Khuyến mại khi mất mạng | Giữ chính sách theo luồng outbox / inbox của open-silk, lưu đủ dữ liệu: máy giữ bản chiếu có phiên bản, tính tại máy, ghi đủ vào đơn (khuyến mại nào, bản nào, tiền giảm, quà, tổng đã thu), nội dung đóng băng, gửi bù cùng mã. Máy chủ không từ chối đơn mất mạng: khớp thì ghi sổ; lệch thì nhận đơn, đánh dấu "chờ duyệt" kèm lý do, quản lý xem và duyệt. Không trả `PRICE_CHANGED` cho đơn mất mạng |
| 2 | Số phiếu | Máy luôn xin sẵn dải số thật, cảnh báo khi sắp hết; DP… chỉ là đường cuối |
| 3 | Khách nhập SĐT lúc mất mạng | Ghi SĐT kèm đơn, gửi bù máy chủ khớp khách và tích điểm. Lúc mất mạng không đổi điểm / voucher |
| L1, L2, L5, L6 | | Sửa theo đề xuất của báo cáo 109 |

## 5. Số liệu mong đợi (test)

Cửa hàng CN01. SUA77 Hộp 100.000 (R08). Chương trình `KM77` (`sale.promo.price_lines@2`, giảm 10 % SUA77) bản 1 hiệu lực từ hôm qua; bản 2 (giảm 20 %) hiệu lực từ hôm nay.

| Ca | Mong đợi | Test |
|---|---|---|
| Đơn mất mạng SUA77 × 1, giảm 10.000 theo `KM77` bản 1 (băm bản 1), thu 90.000 | 201; `total = 90.000`; chứng từ `sale` ghi sổ (giảm 10.000 trên dòng); `offlineReview.outcome = pending_approval`, lý do `PROMO_VERSION_STALE` + `PROMO_MISMATCH` (tính lại 20.000); 1 dòng `offline_reviews` | `apps/api/test/nt-bh-077-ban-mat-mang.test.ts` | (đề xuất — tệp ở nhánh code)
| Cùng đơn, gửi lại cùng id + cùng nội dung | 201 `replayed`, cùng mã phiếu, vẫn 1 dòng đơn / 1 dòng chờ duyệt | như trên |
| Cùng id, nội dung khác | 409 `POS_ORDER_ID_REUSED` | như trên |
| Đơn mất mạng `KM77` bản 2 đúng (giảm 20.000, thu 80.000) | 201, `offlineReview.outcome = posted`, không dòng chờ duyệt | như trên |
| Đơn **có mạng** mang bản 1 / tổng lệch | như cũ (không đổi luồng có mạng): tổng lệch → `POS_PRICE_CHANGED` | như trên |
| Đơn mất mạng SUA77 × 2 không khuyến mại, máy ghi thu 190.000 (tổng máy chủ 200.000) | 201, `total = 190.000` (giảm 10.000 chia vào dòng), lý do `TOTAL_MISMATCH` `{clientTotal: 190.000, total: 200.000}`; không `POS_PRICE_CHANGED` | như trên |
| Đơn mất mạng dòng giảm 10.000 mà `policyRefs` không kèm băm | 201, lý do `PROMO_REF_MISSING` | như trên |
| Đơn mất mạng `customer: {phone: '0909077077', name: ''}`, danh mục có khách KH077 SĐT 0909077077 | 201, đơn ghi khách KH077; (có module loyalty) điểm tích cho KH077 | như trên |
| Đơn mất mạng `customer: {phone: '0909077078', name: ''}` chưa có khách | 201, khách "Khách 0909077078" | như trên |
| Danh sách chờ duyệt; duyệt; duyệt lại | `GET …/admin/offline-reviews?status=pending` có đơn ca 1 kèm lý do; duyệt → `approved`, người duyệt, ghi chú; duyệt lại → cùng kết quả | như trên |
| Hàm: lý do chờ duyệt, so bản chính sách, so kết quả tính lại theo chương trình, chia phần chênh tiền thu | | `modules/pos/test/ban-mat-mang.test.ts` | (đề xuất — tệp ở nhánh code)
| Máy bán: dựng đơn tạm từ đơn đã gửi (draft có giảm 10.000 + quà, bảng tính hiện tại không khuyến mại → đơn tạm 118.000); khoá giỏ khuyến mại không gồm giờ; dùng / bỏ kết quả lưu (quá 60 phút, khác ngày, bản khác bản chiếu); dải số (lấy số đầu, xin thêm khi < 20); bootstrap cùng ngày; 401 → xin vé mới | | `tgs_pos/react` vitest (`fallback.test.ts`, `offlinePromo.test.ts`, `codePool.test.ts` — gồm bootstrap lưu máy) |

## 6. Chọn tạm khi làm (chờ Hoàng xem)

| Mã | Chọn tạm | Phương án khác | Lý do |
|---|---|---|---|
| S1 | Mất mạng dùng **kết quả Core gần nhất của đúng giỏ** (≤ 60 phút, cùng ngày, chương trình còn cùng bản trong bản chiếu); không có thì không áp, báo rõ | (b) chạy engine `pos-core` tại máy | Engine pos-core là luật chép của plugin website, không phải Rule Contract của Core → có thể ra khác máy chủ; máy chủ tính lại và đánh dấu chờ duyệt nếu lệch |
| S2 | Chờ duyệt chỉ là **xác nhận đã xem** (không có "từ chối"): đơn đã bán, tiền đã thu; điều chỉnh bằng chứng từ khác | (b) thêm "Từ chối" kèm việc phải làm | Đơn mất mạng không huỷ được (khách đã cầm hàng) |
| S3 | Thu khác tổng máy chủ: ghi sổ theo tiền đã thu (chia phần chênh vào dòng), lý do `TOTAL_MISMATCH` | (b) ghi theo tổng máy chủ, phần chênh để kế toán xử lý | Chốt "tiền đã thu là thật"; két khớp sổ |
| S4 | Dải số 50, xin thêm khi < 20, cảnh báo khi ≤ 10 lúc dự phòng | Số khác | Đủ một ca đông; số đã cấp không dùng hiện ở báo cáo "Số bill bị thiếu" (lý do "máy xin chưa dùng") |
| S5 | Khách mới theo SĐT không tên → "Khách <SĐT>" | (b) để Khách lẻ, chỉ ghi SĐT ở ghi chú | Có khách thì mới tích điểm được |
| S6 | Quyền duyệt mới `pos:offline-approve` (owner, kế toán trưởng) | (b) dùng `pos:return-approve` | Việc khác nhau, phân quyền riêng ở màn phân quyền |

## 7. Tệp đụng của dòng giữ chỗ khác (Hoàng khai nhường)

- `modules/pos/api/order-service.ts`, `modules/pos/api/domain/order.ts`, `modules/pos/bizcity.module.json` (dòng NT-BH-061): sửa tối thiểu — nhánh đơn mất mạng gọi hàm mới ở `offline-review.ts`; `computeOrder` thêm cờ `offline` (bỏ chặn căn cứ khuyến mại / tổng lệch cho đơn mất mạng); manifest thêm bảng, hai action, quyền, bản 0.7.0.
- `modules/pos/api/index.ts` (dòng NT-BH-053): thêm hai action.

<!-- [2026-12-02 08:31 AM Võ Hoàng] NGHIEM-THU — NT-BH-077: Hoàng chốt 01/12 ba chỗ chọn tạm sau thử thật (báo cáo 112); ghi hướng dùng sổ nhận event_inbox của lõi open-silk 0.7.7 (đóng góp) -->
## 8. Hoàng chốt 01/12/2026 (sau thử thật, báo cáo 112)

| # | Câu hỏi | Chốt | Cách làm |
|---|---|---|---|
| S1 | Hạn dùng kết quả khuyến mại lưu trên máy khi mất mạng | Giữ **60 phút**, cùng ngày, chương trình còn cùng bản trong bản chiếu | Không đổi code |
| S2 | Chờ duyệt có "Từ chối" không | Chỉ **Duyệt** (đã xem, chấp nhận số đã thu); không thêm Từ chối — điều chỉnh bằng chứng từ khác | Không đổi code |
| S4 | Dải số phiếu giữ trên máy | Giữ **50 số**, còn dưới 20 thì xin thêm; cảnh báo khi ≤ 10 lúc dự phòng | Không đổi code |

## 9. Sổ nhận event_inbox của lõi open-silk 0.7.7 — hướng dùng sau

- Từ 01/12/2026 open-ketoan chạy trên lõi open-silk 0.7.7 (DOI-NGUON-0.7.7). Gói lõi đã có sổ nhận `event_inbox` (migration lõi `0013_platform_so_nhan`, `0015_platform_xu_ly_so_nhan`) và mã nhận / xử lý (`core/sync-inbound`, `core/sync-inbox`: `registerInboxHandler`, trạng thái `buffered` / `quarantined`, biên nhận nghiệp vụ `processed | pending_approval | posted | rejected` + lý do). Với CSDL kế toán hai migration này đang **hoãn** ("chờ open-ketoan lên lõi qua R-FLOW", bảng CORE_COVERED_BY_KETOAN của bộ migrate); module-sdk chưa mở hàm đăng ký sổ nhận cho module.
- Đợt này giữ cách làm trong module pos (mã gói = `id` đơn + Idempotency-Key, cùng nội dung → kết quả cũ, khác nội dung → `POS_ORDER_ID_REUSED`, chờ duyệt ở `mod_pos.offline_reviews`, biên nhận `order.offlineReview`). Khi chủ repo bật 0013 / 0015 cho kế toán và module-sdk mở đăng ký sổ nhận: chuyển nhận đơn gửi bù sang một handler `registerInboxHandler` (loại sự kiện đơn máy bán), trả `pending_approval` + cùng mã lý do (`PROMO_VERSION_STALE`, `PROMO_MISMATCH`, `TOTAL_MISMATCH`…) qua biên nhận nghiệp vụ của lõi; bảng `offline_reviews` giữ làm danh sách duyệt (hoặc đọc thẳng trạng thái sổ nhận). Không chuyển ở đợt này.
