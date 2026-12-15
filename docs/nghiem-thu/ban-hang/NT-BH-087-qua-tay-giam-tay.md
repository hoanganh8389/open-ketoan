# NT-BH-087 · Quà tay / giảm tay trên máy bán (đợt C kiểm soát CTKM): chỉ nhân viên được chọn, bắt lý do, kế toán hậu kiểm ở BH18 thẻ Kiểm soát; hạ quà bắt lý do
<!-- [2026-12-04 12:37 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: tạo phiếu, Đã chốt (Hoàng 04/12): quà tay / giảm tay theo danh sách nhân viên khai ở BH18, không trần, lý do gõ tự do, hạ quà bắt lý do, hạch toán như quà KM (chung TK giá vốn quà), kho KKM, mất mạng được, trả hàng quà tay trả kèm (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH18 Chương trình khuyến mại (module `pos`) + máy bán POS React (`tgs_pos`, PR riêng vì sửa luồng bán) |
| Mục được giao | Đợt C của kế hoạch kiểm soát / cảnh báo CTKM (`docs123/ctkm-doi-chieu-yeu-cau.html` Q5). Đợt A: [NT-BH-084](NT-BH-084-bh18-gom-man-chinh-sach.md); đợt B: [NT-BH-085](NT-BH-085-bh18-the-kiem-soat.md). Đợt D (ngân sách + hạn mức số lượng), E (xử lý cảnh báo + tắt plugin WP) làm sau |
| Bộ phận yêu cầu | Bán hàng (Hoàng) |
| Ngày tạo | 04/12/2026 |
| Trạng thái | **Chờ nghiệm thu** — Võ Hoàng chốt 04/12/2026 (§2); máy chủ + BH18 xong 04/12/2026 (§5), máy bán POS React ở PR riêng `tgs_pos` |
| Liên quan | [NT-BH-022](NT-BH-022-may-ban-ban-dung-gia.md) (H3: thu ngân không giảm tay), [NT-BH-028](NT-BH-028-qua-theo-kho-khuyen-mai.md), [NT-BH-055](NT-BH-055-pham-vi-shop-tai-khoan-pos.md), [NT-BH-077](NT-BH-077-ban-khi-mat-mang.md), [NT-BH-085](NT-BH-085-bh18-the-kiem-soat.md) |
| Trụ cột / tiêu chí | không đổi khuôn sổ / chứng từ Core; một bảng module (danh sách nhân viên), một quyền, máy bán gửi thêm lý do trên dòng; không mã lỗi mới |

## 1. Hiện trạng

- Máy chủ **từ chối** mọi dòng giảm tay (`POS_MANUAL_DISCOUNT`, chốt H3 17/11) và mọi dòng quà không theo chương trình (`POS_GIFT_WITHOUT_POLICY`). Shop khai trương / chương trình chưa kịp tạo thì phải nhờ kế toán sửa từng đơn.
- Máy bán React: nút "Thêm quà ghi log kế toán" chỉ hiện thông báo; cột CK(%) / CK(VNĐ) chỉ đọc. Thu ngân hạ được số quà chương trình (không cần lý do); đơn gửi `giftEntitlements` (NT-BH-085).
- Nhân viên máy bán **không** có quyền vào open-ketoan; kế toán **không** dùng máy bán. Phiên máy bán chỉ mang quyền trong vé website, role ở open-ketoan không áp cho phiên máy bán.
- Sổ kho Core chỉ có **một lý do cho cả phiếu bán**; giá vốn mọi dòng quà vào một tài khoản "giá vốn quà" (ACC41).

## 2. Cách làm (Hoàng chốt 04/12)

| # | Việc | Chốt |
|---|---|---|
| C1 | Ai được làm | **Danh sách nhân viên máy bán** được tặng quà / giảm ngoài CTKM, khai ở BH18 thẻ Kiểm soát: chọn từ các tài khoản đã từng đăng nhập máy bán (tên, email). Nhân viên không phải vào open-ketoan. Ví dụ: chọn chị Lan (quản lý shop Phú Thọ), không chọn thu ngân Minh → chỉ chị Lan thấy nút / ô giảm tay |
| C2 | Ai sửa danh sách | Quyền mới **`pos:manual-promo-grant`** "Chọn nhân viên máy bán được tặng quà / giảm ngoài CTKM" — mặc định owner, kế toán trưởng; gán thêm ở màn phân quyền. Người chỉ có `pos:promo-control` xem được danh sách, không sửa |
| C3 | Máy bán biết | `GET /bootstrap` trả `manualPromo: true/false` theo người đang đăng nhập; máy bán nhớ cùng vé để dùng lúc mất mạng. Máy chủ kiểm lại khi nhận đơn |
| C4 | Mức | **Không trần** — người được chọn tự quyết; kế toán hậu kiểm |
| C5 | Lý do | Mỗi dòng giảm tay / quà tay **bắt buộc ô gõ tự do** (`manualReason`, 1–200 ký tự). Thiếu → lỗi kiểm dữ liệu (không mã lỗi mới) |
| C6 | Hạ quà chương trình | Thu ngân hạ quà dưới mức chương trình (kể cả về 0) → **bắt lý do gõ tự do**, **không cần quyền**. Lý do đi theo `giftEntitlements[].reason`. Đơn online thiếu lý do → lỗi kiểm dữ liệu; đơn mất mạng gửi bù vẫn nhận |
| C7 | Giảm tay — ghi sổ | **Trừ thẳng vào giá dòng như tiền giảm khuyến mại** (doanh thu sau giảm, hoá đơn ghi giảm trên dòng). Không 5211. Dòng giảm tay không áp thêm khuyến mại (như máy bán hiện tại) |
| C8 | Quà tay — ghi sổ | Như quà khuyến mại: dòng 0đ lên hoá đơn (quà mã Z không lên thuế), giá vốn vào **tài khoản giá vốn quà chung** (Core chưa cho lý do theo dòng). Dòng mang cờ quà tay + lý do để báo cáo tách được. Đề nghị chủ repo: lý do theo từng dòng để kế toán đặt tài khoản riêng (ghi ở `115-DE-NGHI-CHU-REPO`) |
| C9 | Kho quà tay | **Kho quà KKM** như quà khuyến mại (NT-BH-028). Muốn tặng hàng đang bán thì chuyển sang kho quà trước |
| C10 | Mất mạng | **Được**, theo quyền đã nhớ lúc còn mạng; vẫn bắt lý do. Gửi bù: máy chủ nhận (hàng đã giao); người gửi không còn trong danh sách → vẫn nhận nhưng vào **chờ duyệt BH13** (lý do mới trong danh sách lý do mất mạng, như NT-BH-077) |
| C11 | Trả hàng | Như khuyến mại: hoàn **giá đã trả** (sau giảm tay); **quà tay phải trả kèm** khi trả hết hàng mua của đơn (máy chủ và máy bán cùng luật) |
| C12 | Thẻ Kiểm soát | Thêm: bảng **Quà tay** (đơn, cửa hàng, người tặng, mã, SL, **giá bán** — và **giá vốn** cho người có quyền xem giá vốn, lý do, giờ); bảng **Chiết khấu tay** thêm người giảm + lý do; **Tặng thiếu quà** thêm lý do; ô số "Quà tay"; khối **Nhân viên được tặng quà / giảm tay** (xem / sửa theo C2). Chi tiết đơn hiện lý do từng dòng. Chi phí KM (BH24) tách nhóm "Quà ngoài chương trình" |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| Người có `pos:manual-promo-grant` chọn chị Lan ở BH18 thẻ Kiểm soát | Danh sách lưu; người chỉ có `pos:promo-control` thấy, không sửa được |
| Chị Lan đăng nhập máy bán | Thấy nút "Thêm quà ngoài CTKM", ô CK(%) / CK(VNĐ) nhập được; thu ngân Minh thì nút / ô xám |
| Chị Lan giảm tay 50.000đ hộp sữa 500.000đ, lý do "khách VIP" | Đơn lên sổ: doanh thu 450.000đ; thẻ Kiểm soát dòng chiết khấu tay có người giảm + lý do |
| Chị Lan thêm quà tay 1 bình giữ nhiệt, lý do "khai trương" | Dòng quà 0đ xuất kho KKM; thẻ Kiểm soát bảng Quà tay có giá bán (giá vốn nếu có quyền) |
| Bỏ trống lý do | Máy bán không cho lưu; gửi thẳng API → lỗi kiểm dữ liệu |
| Thu ngân Minh gửi thẳng API đơn có giảm tay | Bị từ chối `POS_MANUAL_DISCOUNT` |
| Hạ quà chương trình từ 3 xuống 1 | Máy bán bắt gõ lý do; thẻ Kiểm soát "tặng thiếu" có lý do |
| Mất mạng, chị Lan tặng quà tay, có mạng gửi bù | Nhận; nếu chị Lan đã bị bỏ khỏi danh sách → đơn vào chờ duyệt BH13 |
| Trả hết hộp sữa của đơn có quà tay | Bắt trả kèm quà tay; hoàn 450.000đ |

## 4. Ngoài phạm vi

- Tài khoản riêng cho giá vốn quà tay (cần Core — đề nghị chủ repo).
- Đánh dấu "đã xem / đã xử lý" cảnh báo — đợt E.
- Ngân sách, hạn mức số lượng — đợt D.

## 5. Kết quả chạy
<!-- [2026-12-04 02:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: kết quả chạy phần máy chủ + BH18 (đóng góp) -->

Chạy trên máy local 04/12/2026 (nhánh `feat/nt-bh-087-qua-tay-giam-tay`, đã gộp `origin/main`).

| Bộ test | Kết quả |
|---|---|
| `modules/pos/test/manual-promo.test.ts` (luật thuần: nhận dạng, lý do, tiền / chứng từ, mất mạng, trả hàng, danh sách nhân viên, không kiểm giá quà tay) | 18 / 18 đạt |
| `modules/pos/test/promo-control.test.ts` (thẻ Kiểm soát, thêm C12) | 16 / 16 đạt |
| Toàn bộ `modules/pos` | 38 tệp, 343 / 343 đạt |
| `apps/api/test/nt-bh-087-qua-tay-giam-tay.test.ts` (máy chủ thật, theo §3: chọn nhân viên, bootstrap, thiếu lý do, đơn chị Lan 450.000đ, Minh bị từ chối, hạ quà có lý do, thẻ Kiểm soát, BH24, mất mạng → BH13, trả hàng + giftKey, hạ quà chương trình Core 2 → 1 / 0) | 11 / 11 đạt |
| Test máy chủ liên quan (NT-BH-004, 020 đổi điểm, 022, 024, 028, 030, 038, 055, 068, 069, 070, 077, 085) | đạt hết |
| `authz-manifest.test.ts` | 2 lỗi có sẵn ở `main` (quyền AI mua hàng chưa vào `bizcity.authz.json`), không liên quan quyền `pos:*` |
| `bizcity module check pos` | đạt luật module, kế toán, kiểu máy chủ, test hợp đồng; kiểu giao diện lỗi có sẵn ở `PolicyForm.tsx` (không sửa ở phiếu này) |

Lệch so với §2 / ghi chú cho người duyệt:

- Quyền `pos:manual-promo-grant` khai rủi ro `high` (khuôn module chỉ có `low` / `high`).
- Bảng `manual_promo_staff` giữ thêm tên người được chọn / người chọn (bản chụp để hiện, không đọc bảng người dùng Core).
- Người chọn được = tài khoản đã bán / trả hàng / mở ca ở máy bán; chưa có email (module không đọc được người dùng Core — đề nghị Core mở khung nhìn người dùng).
- Xem bảng Quà tay / báo cáo kiểm soát cần thêm quyền xem danh mục (`catalog:read`) như trước nay.

