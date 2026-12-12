# NT-BH-121 · Quà Z theo chương trình BH18 — máy bán tự tách bill Z
<!-- [2026-12-12 Võ Hoàng] NGHIEM-THU — NT-BH-121: chỉ quà của chương trình tách sang bill Z theo cột Mã Z ở BH18; thu ngân không thao tác (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — chương trình khuyến mại BH18 (khuôn `sale.promo.*` của Core), máy bán POS (tgs_pos), module `pos` |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt 12/12/2026 |
| Ngày tạo | 12/12/2026 |
| Trạng thái | **Phần 1 — chờ thử** (khuôn + Core + form BH18 + máy bán). **Phần 2 — chờ giữ chỗ** sau khi dòng TACHZ trả các tệp dùng chung của module pos |
| Liên quan | Tài liệu [54](../../nghiep-vu/54-ban-hang-bill-z.md) (bill Z ở bán hàng), [53](../../nghiep-vu/53-hoa-don-z-bang-ke.md) (cờ hoá đơn trên dòng sổ kho); NT-BH-019 (bill Z mã không gửi thuế); NT-BH-087 (quà tay) |
| Trụ cột / tiêu chí | Không migration, không quyền mới. Khuôn khuyến mại thêm một tham số tuỳ chọn, không đổi cách tính (vector cũ giữ nguyên). Sửa tệp khuôn có chữ ký kiến trúc: **Võ Hoàng đóng dấu giao quyền** (quyết định ghi ở mô tả PR) |

## 1. Chốt nghiệp vụ (Hoàng, 12/12/2026)

1. **Hàng bán luôn lên thuế**, kể cả hàng giảm giá / hàng dưới 24 tháng. Chỉ **hàng tặng** mới quyết định lên thuế hay không.
2. Mỗi chương trình BH18 có cột **Mã Z** trên **dòng quà**. Quà có mã tích Z → tự tách sang **bill Z** (mã đơn + "Z"), không lên hoá đơn điện tử. Hàng mua của chương trình không bao giờ sang Z.
3. **Thu ngân không thao tác**: không có ô Z / nút "Tặng quà Z", không hỏi "tách bill Z?", không bấm gửi thuế. Xác nhận thanh toán xong là in luôn bill chính + bill Z.
4. Cờ lưu **trong tham số chương trình** (khuôn khuyến mại) — đi theo phiên bản chương trình; nhật ký BH18 so phiên bản thấy ai đổi, lúc nào.
5. Sửa cột Mã Z của chương trình đang chạy: **sửa ngay, ghi nhật ký** (như sửa chương trình — áp cho đơn từ lúc lưu, đơn đã bán giữ nguyên).
6. **Công tắc BH17 "Tách quà Z theo chương trình", mặc định tắt** (TGS bật; Ớt Chuông để tắt vì hoá đơn ở máy bán là nháp, kế toán duyệt sau) — phần 2.
7. Đơn chỉ có quà Z, không có hàng mua: **máy bán chặn trước** ("Thêm hàng khách mua trước khi tặng quà Z"); máy chủ đã chặn `POS_BILLZ_NEED_MAIN`.
8. Cài đặt BH17 "Bill Z nhận: Cả dòng có tiền" (tài liệu 54 mục 8) không dùng cho quà Z theo chương trình — trái chốt 1.

## 2. Cách làm — phần 1

Ví dụ: chương trình "Mua 2 Biomil tặng 1 bình nước", bình nước tích Mã Z. Khách mua 2 Biomil.

1. **Khuôn** (`sale.promo.order_gift@1`, `buy_x_get_y@1`, `buy_x_get_y@2`, `order_gift@2`, và khối chung các khuôn @1 / @2): tham số tuỳ chọn `zGifts: string[]` (≤ 50 mã). Khuôn không đọc khi tính; sai kiểu → từ chối khi phát hành.
2. **Core** `POST /api/v1/policies/evaluate`: quà có mã trong `zGifts` của chương trình mang thêm `z: true`. Không khai → quà như cũ (không có trường `z`).
3. **Form BH18** (thẻ Khuyến mãi theo mặt hàng, loại Mua X tặng Y — mọi combo — và Quà theo giá trị đơn): cột **Mã Z** trên bảng quà. Lưu → `params.zGifts`; mở lại / nhân bản → tích lại đúng dòng.
4. **Máy bán** (tgs_pos): quà Core trả `z: true` → dòng quà gắn `zBill: true` khi gửi đơn; máy chủ trả `order.zBill` → in bill chính (2 Biomil) + bill Z (bình nước) cùng lượt in. Mất mạng: dùng kết quả Core đã lưu (cùng cờ), đơn dự phòng tách theo cờ. Đơn chỉ có quà Z → chặn trước khi thanh toán.

Kết quả ví dụ: bill `CN01BT10000` có 2 Biomil (lên hoá đơn); bill `CN01BT10000Z` có 1 bình nước 0đ (không lên hoá đơn); dòng sổ kho của bình nước mang cờ `khong_hoa_don` (0233).

## 3. Phần 2 (giữ chỗ sau)

- Công tắc BH17 "Tách quà Z theo chương trình" (mặc định tắt): tắt thì BH18 ẩn cột Mã Z, Core / máy bán không tách.
- Máy chủ POS tự gắn `zBill` cho quà Z khi nhận đơn (tra lại Core như kiểm quà NT-BH-100), không tin cờ của máy bán.
- NT-BH-120: module pos lưu chứng từ bán đã gửi sổ; "Chuyển sang bill Z" sau bán gửi phiên bản mới để dòng sổ kho mang cờ không hoá đơn.

## 4. Kiểm thử nghiệm thu — phần 1

| Ca | Nội dung | Test | Kết quả |
|---|---|---|---|
| T1 | Mua X tặng Y @2, quà tích Z → Core trả quà `z: true` | `apps/api/test/nt-bh-121-qua-z-chuong-trinh.test.ts` §1 | Qua |
| T2 | Cùng chương trình không khai `zGifts` → quà không có `z` | §2 | Qua |
| T3 | Quà theo tổng đơn @1 / @2, mua X tặng Y @1: chỉ quà có mã trong `zGifts` mang `z` | §3 | Qua |
| T4 | `zGifts` sai kiểu → từ chối khi phát hành | §4 | Qua |
| T5 | `zGifts` không đổi cách tính (cùng giỏ cùng số quà) | §5 | Qua |
| T6 | Form BH18: quà tích Z (mọi combo) → `zGifts` bỏ trùng; hàng mua không vào; mở lại tích đúng dòng | `modules/pos/test/nt-bh-121-qua-z-bh18.test.ts` | Qua |
| T7 | Quà theo giá trị đơn tích / không tích; loại không có quà không sinh `zGifts`; bản nháp nhận `zGifts` | như trên | Qua |
| T8 | Máy bán: quà `z` → dòng `zBill`; đơn chỉ quà Z bị chặn; đơn dự phòng tách theo cờ; in bill Z | tgs_pos (vitest) | Xem PR tgs_pos |

Chạy lại kèm: `rule-contracts` (mô tả tham số khớp khoá khuôn), `policy-api`, NT-BH-003 / 012 / 016 / 067, các test khuyến mại BH18 của `modules/pos`.

Thử trên máy local: BH18 → tạo "Mua 2 SUA tặng 1 BINH", tích Mã Z ở BINH → máy bán bán 2 SUA → thanh toán → in ra bill chính + bill Z; mở Đơn hàng thấy "+Z".
