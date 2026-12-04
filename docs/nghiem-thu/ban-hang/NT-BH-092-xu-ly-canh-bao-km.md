# NT-BH-092 · Xử lý cảnh báo khuyến mại ở BH18 thẻ Kiểm soát (đợt E kiểm soát CTKM) + tắt báo cáo / cảnh báo của plugin website
<!-- [2026-12-04 04:38 PM Võ Hoàng] NGHIEM-THU — NT-BH-092: tạo phiếu, Đã chốt (Hoàng 04/12): mọi cảnh báo có trạng thái Mới / Đã xem / Đã xử lý / Bỏ qua, không giao người, quyền mới; cảnh báo CT tự đóng khi hết điều kiện; tắt menu + cron + registry / REST đọc của tgs_selling_policy (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH18 thẻ Kiểm soát (module `pos`) + plugin website `tgs_selling_policy` (đẩy thẳng main plugin) |
| Mục được giao | Đợt E (cuối) của kế hoạch kiểm soát / cảnh báo CTKM (`docs123/ctkm-doi-chieu-yeu-cau.html` Q10). Đợt B: [NT-BH-085](NT-BH-085-bh18-the-kiem-soat.md); C: [NT-BH-087](NT-BH-087-qua-tay-giam-tay.md); D: [NT-BH-088](NT-BH-088-ngan-sach-han-muc-so-luong.md) |
| Bộ phận yêu cầu | Bán hàng (Hoàng) |
| Ngày tạo | 04/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng chốt 03/12 (Q10) và 04/12/2026 (§2) |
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
