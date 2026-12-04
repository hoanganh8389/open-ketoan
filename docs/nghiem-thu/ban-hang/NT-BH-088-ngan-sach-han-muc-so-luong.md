# NT-BH-088 · Ngân sách chương trình khuyến mại + hạn mức số lượng quà / hàng được giảm (đợt D kiểm soát CTKM)
<!-- [2026-12-04 02:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: tạo phiếu, Đã chốt (Hoàng 04/12): ngân sách tổng CT = BH24 tổng chi phí chỉ cảnh báo; hạn mức SL quà / SL hàng được giảm tổng + từng shop, hết thì chặn, đơn vượt tặng / giảm tới phần còn lại; sửa ngay ghi nhật ký; mất mạng nhận và đánh dấu (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH18 Chương trình khuyến mại (module `pos`) + máy bán POS React (`tgs_pos`, PR riêng: main + ot-chuong) |
| Mục được giao | Đợt D của kế hoạch kiểm soát / cảnh báo CTKM (`docs123/ctkm-doi-chieu-yeu-cau.html` Q1–Q4). Đợt B: [NT-BH-085](NT-BH-085-bh18-the-kiem-soat.md); đợt C: [NT-BH-087](NT-BH-087-qua-tay-giam-tay.md). Đợt E (xử lý cảnh báo + tắt plugin WP) làm sau |
| Bộ phận yêu cầu | Bán hàng (Hoàng) |
| Ngày tạo | 04/12/2026 |
| Trạng thái | **Chờ nghiệm thu** — Võ Hoàng chốt 03/12 (Q1–Q4) và 04/12/2026 (§2); phần máy chủ + BH18 xong 04/12/2026 (§5) |
| Liên quan | [NT-BH-025](NT-BH-025-ctkm-duyet-han-muc-bao-cao.md), [NT-BH-068](NT-BH-068-chi-phi-khuyen-mai-theo-chuong-trinh.md), [NT-BH-077](NT-BH-077-ban-khi-mat-mang.md), [NT-BH-085](NT-BH-085-bh18-the-kiem-soat.md) |
| Trụ cột / tiêu chí | không đổi khuôn sổ / chứng từ Core; hạn mức ở bảng của module (như hạn mức lượt); không mã lỗi mới nếu dùng được mã hạn mức sẵn có |

## 1. Hiện trạng

- Hạn mức chỉ có **lượt đơn** theo cửa hàng (`mod_pos.promo_quotas`, NT-BH-025); hết lượt máy bán không áp, máy chủ chặn `POS_PROMO_QUOTA`; đơn mất mạng vượt lượt ghi "vượt khi mất mạng".
- Không có **ngân sách tiền** cho chương trình; không giới hạn **số lượng quà** hay **số lượng hàng được giảm**.
- BH24 (Chi phí KM, NT-BH-068) đã tính tổng chi phí từng chương trình (tiền giảm + giá vốn quà).
- Chọn phạm vi cửa hàng: tick từng shop / "Tất cả cửa hàng"; chưa có chọn cả chi nhánh (MH15).

## 2. Cách làm (Hoàng chốt)

| # | Việc | Chốt |
|---|---|---|
| D1 | Ngân sách | Một ô **Ngân sách** (tiền) cho **cả chương trình**, không chia shop. Trống = không đặt |
| D2 | Đã dùng ngân sách | = **BH24 Tổng chi phí** của chương trình (tiền giảm + giá vốn quà) |
| D3 | Hết ngân sách | **Chỉ cảnh báo**, vẫn bán: **Sắp hết** khi đã dùng ≥ 80 %, **Vượt** khi > 100 %. Hiện ở **thẻ Kiểm soát** (ô số + bảng, kèm đã dùng theo từng shop) và cột **% ngân sách** có màu ở danh sách BH18. Máy bán không báo (không giá vốn) |
| D4 | Hạn mức số lượng | Hai ô tuỳ chọn: **Tối đa SL quà tặng** và **Tối đa SL hàng được giảm**, mỗi ô có **mức tổng** và **mức từng shop**. Trống = không giới hạn. Hạn mức lượt giữ nguyên |
| D5 | Hết hạn mức số lượng | **Chặn**: hết mức nào trước thì chặn mức đó — tổng hết thì mọi shop dừng; shop hết thì riêng shop đó dừng. Ví dụ tổng 1.000 bình đã hết, shop Phú Thọ (mức 50) mới tặng 30 → Phú Thọ cũng dừng |
| D6 | Đơn vượt phần còn lại | **Tặng / giảm tới phần còn lại**. Ví dụ shop còn 2 bình, khách được 3 → tặng 2; máy bán báo "hết hạn mức, còn tặng 2" và tự ghi lý do hạ quà "Hết hạn mức chương trình" (NT-BH-087). Hàng được giảm: chỉ phần còn lại được giảm, phần thừa giá thường. Đơn sau chương trình không áp |
| D7 | Khai / sửa | Như hạn mức lượt: form chương trình bước **Hạn mức** + thẻ **Có hạn mức**. Người có quyền sửa khuyến mại **sửa ngay khi chương trình đang chạy, không duyệt lại**; ghi **nhật ký** (ai, giờ, cũ → mới) |
| D8 | Mất mạng | Đơn gửi bù vượt hạn mức số lượng: **nhận**, đếm vào đã dùng, đánh dấu **"vượt khi mất mạng"** (như lượt, NT-BH-077) |
| D9 | Chọn cả chi nhánh (Q4 03/12) | Form có nút **"Chọn cả chi nhánh"** (nhóm shop theo cơ cấu MH15 / DM16) tick các shop đang có; **lưu danh sách shop** (shop mở sau không tự vào). Báo cáo hạn mức / Kiểm soát có cột / lọc chi nhánh |
| D10 | Đếm | SL quà = số quà thực tặng của chương trình (lượt dùng `promo_uses`); SL hàng được giảm = số lượng (theo đơn vị gốc) các dòng được giảm theo chương trình. Trả hàng trả lại vào hạn mức như lượt hiện nay |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| Khai CT ngân sách 1.000.000đ; bán tới tổng chi phí 820.000đ | Thẻ Kiểm soát: "Sắp hết ngân sách" 82 %; danh sách BH18 cột % vàng; vẫn bán |
| Bán tiếp vượt 1.000.000đ | "Vượt ngân sách", vẫn bán |
| CT tối đa 3 quà tổng; đã tặng 2; đơn được 2 quà | Máy bán tặng 1, báo hết hạn mức, lý do hạ quà tự ghi; đơn sau không áp CT |
| Gửi thẳng API đơn tặng vượt phần còn lại | Bị chặn bằng mã hạn mức (online) |
| Shop A mức 1 quà, tổng 10; shop A đã tặng 1 | Shop A dừng, shop B vẫn áp |
| Sửa tối đa quà từ 3 lên 5 khi CT đang chạy | Áp ngay; nhật ký có người sửa, 3 → 5 |
| Mất mạng tặng vượt, gửi bù | Nhận; Báo cáo hạn mức cột "Vượt khi mất mạng" |
| Nút "Chọn cả chi nhánh" Phú Thọ | Tick mọi shop Phú Thọ đang có; lưu danh sách shop |

## 4. Ngoài phạm vi

- Đánh dấu đã xử lý cảnh báo, giao người — đợt E.
- Ngân sách theo từng shop.

## 5. Kết quả chạy
<!-- [2026-12-04 03:14 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: kết quả chạy phần máy chủ + BH18 (đóng góp) -->

Chạy trên máy local 04/12/2026 (nhánh `feat/nt-bh-088-ngan-sach-han-muc`, đã gộp `origin/main`). Máy bán (tgs_pos) làm ở PR riêng.

| Bước §3 | Phần mềm |
|---|---|
| Ngân sách 1.000.000đ, tổng chi phí 820.000đ | Kiểm soát: ngân sách 1.000.000, đã dùng 820.000, 82 %, "Sắp hết" (`budgetNear` 1); cột % ngân sách BH18 = 82 % vàng; đơn vẫn nhận |
| Bán tiếp vượt | đã dùng 1.020.000, 102 %, "Vượt"; đơn vẫn nhận |
| Tối đa 3 quà tổng, đã tặng 2, đơn 2 quà | `GET /promo/limits` còn 1; đơn 2 quà bị chặn; đơn 1 quà + lý do "Hết hạn mức chương trình" nhận; đơn sau bị chặn (còn 0) |
| Gửi thẳng API vượt phần còn lại | 400 `POS_PROMO_QUOTA`, `details = { policyKey: KM88-Q, kind: gift, remaining: 1 }`; câu "KM88-Q — SL quà tặng còn 1, đơn 2" |
| Shop A mức 1, tổng 10 | CN01 đơn thứ hai bị chặn (còn 0); CN02 còn 9, nhận |
| Sửa 3 → 5 khi đang chạy | áp ngay (còn 2, đơn 2 quà nhận); nhật ký "Tối đa SL quà tặng — tổng: 3 → 5", người sửa, "Sửa ngay" |
| Mất mạng tặng vượt, gửi bù | nhận, `promoLimitOffline`, lý do chờ duyệt `PROMO_QUOTA`; báo cáo khuyến mại "Vượt khi mất mạng" = 1; trả cả đơn trả lại 1 quà |
| Chọn cả chi nhánh Phú Thọ | nhóm PT = CN01, CN02 (theo cơ cấu DM16); báo cáo / Kiểm soát có cột và lọc chi nhánh |

| Bộ test | Kết quả |
|---|---|
| `modules/pos/test/promo-limits.test.ts` (mức ↔ bảng, còn lại, đếm ĐVT nhỏ nhất / promoQty, chặn, mất mạng, ngân sách 80 % / 100 %, nhật ký, nhóm chi nhánh) | 9 / 9 đạt |
| `modules/pos/test/han-muc.test.ts`, `promo.test.ts` (thêm ô hạn mức SL / ngân sách, chọn cả chi nhánh, lượt dùng có SL quy đổi) | đạt |
| Toàn bộ `modules/pos` | 39 tệp, 356 / 356 đạt |
| `apps/api/test/nt-bh-088-ngan-sach-han-muc.test.ts` (máy chủ thật, theo §3 + quyền, ngân sách ẩn với người không có `pos:report`, hàng được giảm / promoQty, nháp mang hạn mức đặt lúc duyệt) | 10 / 10 đạt |
| Test máy chủ liên quan (NT-BH-003, 004, 005, 019, 025, 026, 030, 038, 067, 068, 069, 077, 081, 085, 087, pos-installation) | đạt hết (NT-BH-026 một lần lỗi khi chạy chung, chạy lại riêng 10 / 10 đạt) |

Bổ sung cùng ngày (giữ chỗ bổ sung `docs/giu-cho-nt-bh-088-bo-sung`):
- Phiếu bán BH10 vượt hạn mức số lượng → duyệt bị chặn `PHIEU_BAN_PROMO_QUOTA` `{ policyKey: KM88-PB, kind: gift, remaining: 2 }` (đã tặng 1 / tổng 3, phiếu 3 quà); phiếu 2 quà duyệt được, đếm chung → máy bán còn 0 (`nt-bh-088-ngan-sach-han-muc.test.ts`, 11 / 11; `modules/phieu-ban/test/han-muc-so-luong.test.ts` 2 / 2).
- Form chính BH18 (`PolicyForm`) có khung Hạn mức số lượng / ngân sách và nút "Chọn cả chi nhánh" (như `KmForm`).

Chênh lệch / lưu ý:
- Ngân sách: đã dùng tính từ đơn đầu tiên áp chương trình tới hôm nay, mọi cửa hàng; người không có quyền xem giá vốn không thấy, sửa hạn mức không xoá ngân sách.
