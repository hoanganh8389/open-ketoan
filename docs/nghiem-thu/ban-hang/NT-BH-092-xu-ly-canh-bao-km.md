# NT-BH-092 · Xử lý cảnh báo khuyến mại ở BH18 thẻ Kiểm soát (đợt E kiểm soát CTKM) + tắt báo cáo / cảnh báo của plugin website
<!-- [2026-12-04 04:38 PM Võ Hoàng] NGHIEM-THU — NT-BH-092: tạo phiếu, Đã chốt (Hoàng 04/12): mọi cảnh báo có trạng thái Mới / Đã xem / Đã xử lý / Bỏ qua, không giao người, quyền mới; cảnh báo CT tự đóng khi hết điều kiện; tắt menu + cron + registry / REST đọc của tgs_selling_policy (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH18 thẻ Kiểm soát (module `pos`) + plugin website `tgs_selling_policy` (đẩy thẳng main plugin) |
| Mục được giao | Đợt E (cuối) của kế hoạch kiểm soát / cảnh báo CTKM (`docs123/ctkm-doi-chieu-yeu-cau.html` Q10). Đợt B: [NT-BH-085](NT-BH-085-bh18-the-kiem-soat.md); C: [NT-BH-087](NT-BH-087-qua-tay-giam-tay.md); D: [NT-BH-088](NT-BH-088-ngan-sach-han-muc-so-luong.md) |
| Bộ phận yêu cầu | Bán hàng (Hoàng) |
| Ngày tạo | 04/12/2026 |
| Trạng thái | **Chờ nghiệm thu** (phần open-ketoan E1–E7) — Võ Hoàng chốt 03/12 (Q10) và 04/12/2026 (§2); E8 (plugin website) làm riêng ở `tgs_selling_policy` |
| Liên quan | [NT-BH-085](NT-BH-085-bh18-the-kiem-soat.md), [NT-BH-087](NT-BH-087-qua-tay-giam-tay.md), [NT-BH-088](NT-BH-088-ngan-sach-han-muc-so-luong.md) |
| Trụ cột / tiêu chí | không đổi sổ / chứng từ; một bảng cảnh báo + lịch sử của module, một quyền; không cron, không gửi tin |

## 1. Hiện trạng

- Thẻ Kiểm soát (B, C, D) **chỉ hiện** cảnh báo, tính lại mỗi lần mở; không ai đánh dấu được "đã xem / đã xử lý", không có lịch sử xử lý.
- Plugin website `tgs_selling_policy` còn màn Dashboard, 2 màn Báo cáo, cron cảnh báo mỗi giờ, cron rà soát hằng ngày, cron "registry" mỗi giờ (chụp bảng chương trình cũ của website thành bản có số hiệu trong DB WordPress) và REST đọc chương trình / phiên bản. Máy bán React lấy chương trình từ open-ketoan, không dùng các phần này; màn khai trên website đã khoá chỉ xem (S-CD-13).

## 2. Cách làm (Hoàng chốt)

| # | Việc | Chốt |
|---|---|---|
| E1 | Cảnh báo nào | **Mọi dòng cảnh báo** thẻ Kiểm soát. Theo đơn: lệch phạm vi (cửa hàng / mã / ngày), chồng áp riêng, tặng thiếu quà, quà tay, giảm tay, vượt hạn mức khi mất mạng. Theo chương trình: sắp hết hạn, hạn mức lượt / số lượng sắp hết / đã hết, ngân sách ≥ 80 % / vượt |
| E2 | Trạng thái | **Mới → Đã xem → Đã xử lý**, thêm **Bỏ qua**. Mở chi tiết → Đã xem. Đã xử lý / Bỏ qua **bắt ghi chú** (vd "shop nhầm, đã nhắc"). Mỗi lần đổi ghi **lịch sử** (ai, giờ, cũ → mới, ghi chú) |
| E3 | Giao người | **Không giao**; ghi người xử lý |
| E4 | Quyền | Quyền mới **`pos:promo-alert-handle`** "Xử lý cảnh báo khuyến mại" — mặc định owner, kế toán trưởng, kế toán. Chỉ có `pos:promo-control` thì chỉ xem trạng thái / lịch sử. Người bị giới hạn cửa hàng chỉ thấy / xử lý cảnh báo của cửa hàng mình |
| E5 | Tự đóng | Cảnh báo theo **chương trình** tự chuyển Đã xử lý, ghi chú "Hết điều kiện", khi điều kiện hết (vd nâng hạn mức từ 1.000 lên 2.000 → 43 %). Lại vượt ngưỡng → **cảnh báo mới**. Cảnh báo theo **đơn** không tự đóng |
| E6 | Sinh lúc nào | Theo đơn: khi máy chủ **nhận đơn** máy bán / **duyệt BH10** (đơn cũ trước ngày chạy được nạp một lần khi mở thẻ). Theo chương trình: **tính lại khi mở thẻ**. Không cron, không Zalo / email |
| E7 | Thẻ Kiểm soát | Mỗi bảng cảnh báo thêm cột Trạng thái, người / giờ xử lý, ghi chú; lọc theo trạng thái (mặc định "Chưa xử lý" = Mới + Đã xem); ô số đếm cảnh báo chưa xử lý; nút Đã xử lý / Bỏ qua (cả chọn nhiều dòng); xem lịch sử |
| E8 | Plugin website | **Gỡ menu** Dashboard / Báo cáo của `tgs_selling_policy`; trang cũ gõ thẳng → chuyển sang BH18 thẻ Kiểm soát (open-ketoan) hoặc báo "đã chuyển". **Huỷ cron** cảnh báo, rà soát và registry (kể cả lịch đã có trên site). **Tắt REST đọc** chương trình / phiên bản (trả 410), sau khi kiểm không còn nơi gọi. **Giữ file code**. Đẩy thẳng main plugin (ff-only) |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| Máy bán gửi đơn bán mã ngoài phạm vi CT | Thẻ Kiểm soát có cảnh báo "Mới" cho đơn đó |
| Mở chi tiết | Trạng thái "Đã xem", lịch sử ghi người xem |
| Bấm Đã xử lý không ghi chú | Không cho; ghi "shop nhầm, đã nhắc" → "Đã xử lý" |
| Người chỉ có `pos:promo-control` | Thấy trạng thái, không có nút xử lý; gọi API đổi → 403 |
| Hạn mức 85 % → nâng hạn mức còn 43 % | Cảnh báo tự "Đã xử lý" ghi "Hết điều kiện"; bán tới ≥ 80 % lại → cảnh báo mới |
| Lọc "Chưa xử lý" | Chỉ Mới + Đã xem |
| Website: mở trang Dashboard / Báo cáo cũ của plugin | Không còn menu; gõ thẳng → chuyển / báo đã chuyển |
| Website: danh sách cron | Không còn 3 lịch của plugin |
| Website: gọi REST đọc chương trình | 410 |

## 4. Ngoài phạm vi

- Giao cảnh báo cho người, thông báo / email / Zalo.
- Xoá code plugin (giữ lại, chỉ tắt).

## 5. Kết quả chạy
<!-- [2026-12-04 04:57 PM Võ Hoàng] NGHIEM-THU — NT-BH-092: kết quả chạy phần open-ketoan E1–E7 (đóng góp) -->

Chạy trên máy local 04/12/2026 (nhánh `feat/nt-bh-092-xu-ly-canh-bao`, từ `origin/main`). E8 (plugin website `tgs_selling_policy`) làm và kiểm ở plugin, không nằm trong nhánh này.

| Bước §3 | Phần mềm |
|---|---|
| Máy bán gửi đơn bán mã ngoài phạm vi CT | Cảnh báo `sku` trạng thái **Mới** ghi ngay lúc máy chủ nhận đơn (có trong `mod_pos.promo_alerts` trước khi mở thẻ); thẻ Kiểm soát: dòng lệch phạm vi có Trạng thái Mới, ô **Cảnh báo chưa xử lý** = 1; mở thẻ lại không sinh trùng |
| Mở chi tiết | Người có quyền xử lý mở → **Đã xem**; lịch sử: Phát sinh (Mới) → Mới → Đã xem, có tên người xem; mở lại không ghi thêm |
| Bấm Đã xử lý không ghi chú | 400 `VALIDATION_ERROR` `field: note` (ghi chú chỉ dấu cách cũng vậy); ghi "shop nhầm, đã nhắc" → **Đã xử lý**, người / giờ xử lý, lịch sử 3 dòng; đã đóng thì không đổi nữa |
| Người chỉ có `pos:promo-control` | Thấy trạng thái / ghi chú / lịch sử, `canHandle` = false (không có ô chọn, không có nút); gọi API đổi (Đã xem / Đã xử lý) → 403; phản hồi vẫn không có giá vốn |
| Hạn mức 85 % → nâng hạn mức còn 43 % | KM92-L tối đa 20 quà, tặng 17 (85 %) → cảnh báo Mới; nâng 40 (17 / 40 = 43 %) → tự **Đã xử lý**, ghi chú "Hết điều kiện", người "Phần mềm (tự đóng)" (`meta.alertsAutoClosed` = 1), xem lại ở lọc Đã xử lý / Tất cả; tặng thêm 15 (32 / 40 = 80 %) → **cảnh báo mới** (số khác). Bỏ qua đợt mới mà điều kiện còn → mở thẻ không sinh lại |
| Lọc "Chưa xử lý" | Mặc định; chỉ Mới + Đã xem (ô số chưa xử lý: Đã xem vẫn đếm, Đã xử lý không đếm) |
| (thêm) Chọn nhiều dòng | Hai dòng giảm tay: Bỏ qua cả lô thiếu ghi chú → 400; lô lẫn một cảnh báo đã đóng → 400, không dòng nào đổi; có ghi chú → 2 dòng Bỏ qua |
| (thêm) Duyệt phiếu bán BH10 áp CT chỉ cho CN01 ở CN02 | Cảnh báo `branch` theo phiếu (nguồn BH10) trạng thái Mới; sự kiện giao lại không sinh trùng |
| Website (3 dòng) | E8 — kiểm ở plugin `tgs_selling_policy` |

| Bộ test | Kết quả |
|---|---|
| `modules/pos/test/promo-alerts.test.ts` (khoá ổn định, phiếu BH10, không đọc được sổ chính sách, đợt / tự đóng / quay lại / lên mức, loại không tính thì không đóng, chuyển trạng thái + bắt ghi chú, phạm vi cửa hàng) | 15 / 15 đạt |
| Toàn bộ `modules/pos` | 40 tệp, 371 / 371 đạt |
| Toàn bộ `modules/phieu-ban` | 5 tệp, 39 / 39 đạt |
| `apps/api/test/nt-bh-092-xu-ly-canh-bao.test.ts` (máy chủ thật, theo §3) | 8 / 8 đạt |
| Test máy chủ liên quan NT-BH-025, 030, 068, 077, 085, 087, 088 | đạt hết |
| `npx bizcity module check pos` | đạt trừ lỗi kiểu `PolicyForm.tsx` có sẵn trên main; test hợp đồng module (C-4) đạt |
| `selfcheck --strict` | chỉ SC-FLOW-1, SC-LOG-2 (`PhieuMuaForm.tsx`) có sẵn trên main; `kiem-chuan.sh` đạt |

Cách làm đã chọn (trong khung §2):
- **Khoá / đợt**: cảnh báo theo đơn duy nhất theo (loại, đơn / phiếu, chương trình, mã hàng hoặc dòng). Cảnh báo theo chương trình có mức trong khoá (sắp hết → đã hết / vượt là cảnh báo mới, mức cũ tự đóng); duy nhất trong các đợt chưa kết thúc. Đã bấm Đã xử lý / Bỏ qua mà điều kiện còn thì không sinh lại; điều kiện hết thì đợt kết thúc, quay lại mới sinh dòng mới.
- **Đã xem**: chỉ khi người có quyền xử lý (và xử lý được cảnh báo đó) mở chi tiết; người chỉ xem mở không đổi trạng thái.
- **Tự đóng**: tính lại trên cả chuỗi mỗi lần mở thẻ (không theo bộ lọc / cửa hàng của người mở). Cảnh báo ngân sách chỉ sinh / tự đóng khi người mở được xem giá vốn (`pos:report`), và chỉ người đó thấy.
- **Giới hạn cửa hàng**: thấy cảnh báo có cửa hàng mình (và cảnh báo chương trình áp cho mọi cửa hàng); chỉ xử lý cảnh báo nằm trọn trong cửa hàng mình — cảnh báo cả chuỗi (ngân sách, hạn mức tổng, sắp hết hạn của chương trình nhiều cửa hàng) do người không giới hạn xử lý (403).
- **Nạp đơn cũ**: mở thẻ ở kỳ nào thì ghi bù cảnh báo theo đơn máy bán còn thiếu của kỳ đó (không trùng). Phiếu BH10 duyệt trước ngày chạy không nạp bù (module pos không đọc phiếu của phieu-ban); từ nay module phieu-ban gửi kèm sự kiện duyệt các bản chương trình của phiếu để module pos hậu kiểm.
- **Lỗi khi nhận đơn**: không đọc được sổ chính sách thì chỉ ghi phần không cần chính sách (giảm tay, quà tay, vượt khi mất mạng), không chặn bán; mở thẻ nạp bù phần còn lại.
- Thêm bảng / ô số **Vượt hạn mức khi mất mạng** (trước chỉ có ở Báo cáo khuyến mại) để cảnh báo loại này có chỗ xử lý.

Chênh lệch / lưu ý:
- Cảnh báo theo đơn không tự đóng khi huỷ / trả đơn (đúng E5).
- Thẻ Kiểm soát là thao tác đọc nhưng ghi bảng cảnh báo khi mở (nạp bù, tự đóng) — không lên sổ, không đụng chứng từ.

