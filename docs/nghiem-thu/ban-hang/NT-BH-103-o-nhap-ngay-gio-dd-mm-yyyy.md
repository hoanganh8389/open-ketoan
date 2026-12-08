# NT-BH-103 · Ô nhập ngày / giờ hiện dd/mm/yyyy, 24 giờ trên toàn app (không theo ngôn ngữ trình duyệt)
<!-- [2026-12-07 05:21 PM Võ Hoàng] NGHIEM-THU — NT-BH-103: tạo phiếu, đã chốt 07/12 — thay toàn app (nối tiếp NT-BH-098) (đóng góp) -->
<!-- [2026-12-07 07:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-103: đã lên main (#1048 vào dev, #1052 dev → main), trả chỗ (đóng góp) -->

| | |
|---|---|
| Phân hệ | Giao diện dùng chung — mọi ô nhập ngày / giờ ở `apps/web/src` và module (`modules/*/web`), gồm thanh lọc chung, cột trái báo cáo |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, góp ý khi thử trên máy local 07/12 |
| Ngày tạo | 07/12/2026 |
| Trạng thái | **Chờ nghiệm thu** — chốt 07/12/2026 (§6); code + test xong (§5); **đã lên main** 07/12/2026: PR #1048 vào dev (+ sửa ô ngày PhieuKhoPage sau khi gộp dev), #1052 dev → main (cùng nhánh NT-BH-099); đã trả chỗ |
| Liên quan | [NT-BH-098](NT-BH-098-ngay-thang-nam-trong-bang.md) (ngày trong bảng đã chuẩn dd/mm/yyyy), [NT-BH-099](NT-BH-099-bh18-ba-the-tong-quan-ctkm-bao-cao.md) (cùng nhánh) |
| Trụ cột / tiêu chí | không đổi sổ / chứng từ / API: giá trị gửi máy chủ giữ nguyên `yyyy-mm-dd`, `HH:mm`, `yyyy-mm-ddTHH:mm`. Hợp đồng ui-kit thêm thành phần (thêm, không đổi cái cũ) |

## 1. Hiện trạng

Ô gốc của trình duyệt (`type="date"`, `type="time"`, `type="datetime-local"`) hiện theo ngôn ngữ máy: trình duyệt tiếng Anh ra **mm/dd/yyyy** và giờ **AM/PM** — vd bộ lọc BH11 "12/01/2026 – 12/31/2026", form CTKM "Từ giờ --:-- --". Mã không ép được định dạng ô gốc. Lệch với bảng đã chuẩn dd/mm/yyyy (NT-BH-098). Toàn app có 175 ô như vậy ở 81 tệp. Ô chọn kỳ ("Đầu tháng đến nay") ở thanh lọc bị cắt chữ.

## 2. Cách làm (đã chốt)

| # | Việc | Tệp |
|---|---|---|
| T1 | Thành phần chung NgayInput / GioInput / NgayGioInput: hiện + gõ dd/mm/yyyy (tự chèn "/"; nhận `01122026`, `1/12/2026`, `1-12-2026`; thiếu năm = năm nay; năm 2 số), giờ 24h HH:mm (`1730` → 17:30, `8` → 08:00); lịch bật lên T2…CN, tuần bắt đầu thứ Hai, hôm nay tô viền, phím mũi tên / PageUp / PageDown / Enter / Esc, nút "Hôm nay" / "Xoá"; sai ngày hoặc ngoài min/max → viền đỏ, không nhận; một ô `<input type="text">`, cùng lớp `.input` → không xô bố cục; ẩn lịch khi in | đề xuất: apps/web/src/components/NgayInput.tsx, apps/web/src/lib/ngayNhap.ts |
| T2 | Đưa qua `@bizcity/ui-kit` cho module (hợp đồng BIZCITY-EXTENSION lên 1.6.0-draft, mục §3d) | `packages/ui-kit/src/index.tsx`, `apps/web/src/lib/uiKitHost.ts`, `docs/contracts/BIZCITY-EXTENSION-v1.md`; đề xuất: packages/ui-kit/src/o-ngay.tsx |
| T3 | Thay máy móc 175 ô / 81 tệp (không đổi logic): kế toán, mua hàng, kho, quỹ, tài sản, thuế, danh mục, chứng từ, hệ thống, BH10 / BH11, BH18 + form CTKM, POS, thư viện, xuất điều chỉnh, tra cứu, thanh lọc chung, cột trái báo cáo | các tệp trong phạm vi giữ chỗ NT-BH-099 |
| T4 | Ô chọn kỳ tự rộng theo nhãn dài nhất ở thanh lọc (không tràn khung); ở cột trái báo cáo rộng hết cột | `apps/web/src/components/ThanhLocChuan.tsx`, `apps/web/src/components/filters.tsx`, `apps/web/src/components/ReportPanel.tsx`, `apps/web/src/styles/theme.css` |
| T5 | Test: đổi dd/mm/yyyy ⇄ ISO, kiểu gõ, năm nhuận, ngày sai, min/max, giờ 24h; **test rào** chặn ô gốc mới trong `apps/web/src` và `modules/*/web` (chỉ thành phần T1 được dùng) | đề xuất: apps/web/src/lib/ngayNhap.test.ts, apps/web/src/components/o-ngay-goc.test.ts |

**Màn của Khánh (voucher / điểm) — thay máy móc, báo Khánh:** `modules/voucher/web/screens/VoucherPage.tsx` (4 ô), `modules/loyalty/web/screens/diem/ChuongTrinhModal.tsx` (2 ô).

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| 3.1 Trình duyệt tiếng Anh, BH11 và form CTKM | Ô ngày dd/mm/yyyy, ô giờ HH:mm |
| 3.2 Gõ `01122026` / `1/12/2026` / `1/12` rồi rời ô / `1/12/26` | 01/12/2026 / 01/12/2026 / 01/12 năm nay / 01/12/2026 |
| 3.3 `29/02/2024` | Nhận |
| 3.4 `29/02/2026`, `31/04/2026`, `15/13/2026` | Viền đỏ, không lọc / không lưu |
| 3.5 "Đến ngày" nhỏ hơn "Từ ngày" (min) | Viền đỏ "Không trước …" |
| 3.6 Lịch | T2…CN, tuần bắt đầu thứ Hai, hôm nay tô viền; ↓ mở; phím mũi tên / PageUp / PageDown / Enter / Esc; Tab đi tiếp |
| 3.7 Giờ | `1730` → 17:30; `8` rời ô → 08:00; `24:00` đỏ; ↑ / ↓ tăng giảm |
| 3.8 Xoá trắng ô | Giá trị `''` như cũ; ô chỉ xem / khoá không có biểu tượng lịch |
| 3.9 In màn | Không hiện biểu tượng lịch |
| 3.10 Lưu phiếu (mua, kho, quỹ, tài sản, hợp đồng) và CTKM | Ngày gửi API đúng `yyyy-mm-dd` như trước |
| 3.11 Gõ nhanh rồi Tab ở bộ lọc kỳ | Không mất ngày vừa gõ |
| 3.12 Ô chọn kỳ "Đầu tháng đến nay" ở BH11 (cửa sổ 1500px và 900px) | Hiện đủ chữ, không tràn |

## 4. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Giá trị ngoài min / max | Không nhận (ô gốc cũ vẫn nhận, chỉ đánh dấu) — khác cũ, có chủ đích |
| 2 | Màn cập nhật `value` chậm (bộ lọc kỳ) | Không ghi đè ngày người dùng vừa gõ |
| 3 | Thêm ô gốc `type="date"` ở màn mới | Test rào báo đỏ |

## 5. Kết quả chạy
<!-- [2026-12-07 06:44 PM Võ Hoàng] NGHIEM-THU — NT-BH-103: kết quả kiểm lần cuối trước khi đẩy nhánh (đóng góp) -->

| | |
|---|---|
| Ngày chạy | 07/12/2026 (thử trên máy local, trình duyệt tiếng Anh) |
| Test tự động | ngayNhap 30 test; test rào; web 44/44; modules 638/638; typecheck 0 lỗi; dựng web được |
| Kiểm lần cuối trước khi đẩy | typecheck 0 lỗi; test module 69 tệp 638 / 638 đạt; test web 44 / 44 đạt (gồm rào ô gốc ngày / giờ); test tích hợp API 13 tệp 102 / 102 đạt (NT-BH-099 phạm vi khuyến mại, tồn chọn hàng theo kho, đơn kế toán trên POS, NT-BH-025 / 030 / 085 / 088, giá vốn, tồn kho); dựng web (vite build) được; selfcheck 70 đạt · 24 nợ cũ · 3 cảnh báo · 1 không đạt cũ (SC-FLOW-1 dòng lạc ở `docs/phases/CLAIMS.md`, có sẵn trên main); gộp thử với dev: 1 xung đột `apps/web/src/phan-he/kho/phieu/PhieuKhoPage.tsx` (giữ bản dev, đổi 2 ô ngày sang NgayInput), sau gộp typecheck 0 lỗi, module 638 / 638, web 44 / 44 |

## 6. Câu đã chốt
<!-- [2026-12-07 05:21 PM Võ Hoàng] NGHIEM-THU — NT-BH-103: chốt 07/12 — thay toàn app, kể cả voucher / điểm (báo Khánh) (đóng góp) -->

| # | Câu | Chốt |
|---|---|---|
| C1 | Thay ở đâu? | **Toàn bộ app** (175 ô / 81 tệp); voucher / điểm cũng thay và báo Khánh |
| C2 | Giá trị gửi máy chủ | Giữ nguyên như ô gốc — không đổi API |

## 7. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 8. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 07/12/2026 | Tạo phiếu, chốt C1–C2, code + test trên máy local |
