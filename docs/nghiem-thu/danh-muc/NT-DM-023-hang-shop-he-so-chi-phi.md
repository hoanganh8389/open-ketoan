# NT-DM-023 · Hạng shop và trọng số phân bổ chi phí
<!-- [2026-12-11 08:00 AM kiennt] NT-DM-023 — tạo phiếu: hạng shop tự khai + trọng số phân bổ; chọn hạng khi khai shop ở Cơ cấu tổ chức, không chọn = trọng số 1; chỉ kế toán trưởng; không duyệt, không ngày hiệu lực — dữ liệu gốc cho phân bổ chi phí chung (đóng góp) -->

| | |
|---|---|
| Phân hệ | Danh mục › Tổ chức |
| Màn hình | **DM21 Hạng shop** (mới); Cơ cấu tổ chức (chọn hạng khi khai đơn vị loại Cửa hàng) |
| Bộ phận yêu cầu | Kế toán trưởng |
| Ngày tạo | 11/12/2026 |
| Trạng thái | Đã làm, chờ nghiệm thu |
| Trụ cột / tiêu chí | không |

## 0. Đã chốt

| # | Nội dung | Chốt |
|---|---|---|
| 1 | Số hạng | Tự do khai, không cố định số cấp. **Không tạo sẵn hạng nào.** |
| 2 | Trọng số | Mỗi hạng có một **trọng số phân bổ** do người dùng tự khai, phải lớn hơn 0. |
| 3 | Gán hạng | Chọn hạng ngay khi khai shop ở **Cơ cấu tổ chức**. |
| 4 | Không chọn hạng | Shop **mặc định trọng số = 1**. Dùng cho công ty không chia hạng: mọi shop chia đều. |
| 5 | Người được dùng | Chỉ **kế toán trưởng** vào được DM21 và đổi được hạng của shop. Người khác vẫn mở được Cơ cấu tổ chức, chỉ xem được hạng, không sửa. |
| 6 | Duyệt | **Không cần duyệt.** |
| 7 | Ngày hiệu lực | **Không có.** Hạng và trọng số là giá trị hiện hành. Mỗi lần đổi vẫn ghi nhật ký: ai đổi, lúc nào, từ giá trị nào sang giá trị nào. Khi chạy phân bổ (phiếu sau), lần chạy sẽ chụp lại hạng và trọng số đã dùng, nên đổi về sau không làm sai số kỳ đã chạy. |
| 8 | Shop nào nhận phân bổ | Đơn vị đang dùng có **Tên gọi cấp "Cửa hàng"** (cũng nhận "Shop", "Điểm bán"). Có ô **"Không nhận phân bổ chi phí chung"** cho bộ phận online đang khai là Cửa hàng. Kho tổng, chi nhánh, HO tự loại vì khác loại. |
| 9 | Dòng "Không hạng" ở thẻ Hạng và trọng số | Dòng cuối bảng, **không lưu CSDL**, chỉ đếm cửa hàng đang hoạt động chưa khai hạng (trọng số 1). Không hiện mã hạng, không tính vào Tổng số. Cột Chức năng có nút **Khai hạng**: mở thẻ Hạng của shop lọc sẵn "Không hạng" để chọn shop rồi Đổi hạng. |

## 1. Mục đích quản trị
Trọng số của shop là **dữ liệu gốc** để chia chi phí chung của HO và chi nhánh xuống shop:
- Chi phí chuẩn = Tổng chi phí chung ÷ Σ(trọng số các shop).
- Mỗi shop nhận chi phí chuẩn × trọng số của mình.

Công ty có chia hạng thì tự khai hạng và trọng số, ví dụ Thường 1 / Plus 1,5 / Premium 2. Công ty không chia hạng thì không cần khai gì: mọi shop có trọng số 1, nghĩa là chia đều.

Phiếu này chỉ làm phần dữ liệu gốc và báo cáo đếm shop, trọng số. **Bộ chạy phân bổ, bút toán và P&L shop làm ở phiếu sau.**

## 2. Phạm vi

**Làm:**
1. **DM21 Hạng shop** (mã DM20 đã dùng cho màn Loại hàng đã bỏ nên lấy DM21): thêm, sửa, ngừng dùng, xoá hạng. Mỗi hạng có mã, tên, trọng số, thứ tự, ghi chú, đang dùng. Cột **Số shop** cho biết hiện có bao nhiêu shop mang hạng đó.
2. **Cơ cấu tổ chức, đơn vị loại Cửa hàng:**
   - Ô **Hạng shop**: chọn trong các hạng đang dùng; để trống là không hạng, trọng số 1.
   - Ô **Không nhận phân bổ chi phí chung**.
   - Bảng cây thêm cột **Hạng** và **Trọng số**.
3. **Thẻ "Hạng của shop"** (DM21): danh sách mọi cửa hàng kèm hạng, trọng số; lọc theo hạng; tích chọn nhiều cửa hàng rồi **Đổi hạng** cùng lúc.
4. **Báo cáo "Shop theo hạng"** (DM21, thẻ thứ ba):
   - Mỗi đơn vị cấp trên (HO, chi nhánh, mọi cấp) có: số shop từng hạng, số shop không hạng, tổng trọng số.
   - Mở được danh sách shop chi tiết.
5. **Nhật ký đổi:** đổi trọng số hoặc đổi hạng của shop đều ghi nhật ký (người, thời điểm, cũ → mới). Xem được ở DM21 và ở thẻ Lịch sử của đơn vị.
6. **Hàm dùng chung "shop và trọng số":** trả về shop, hạng, trọng số, đơn vị cha. Bộ chạy phân bổ ở phiếu sau gọi lại hàm này.

**Không làm trong phiếu này:**
- Chạy phân bổ, bút toán Nợ 641 shop / Có 641 chi nhánh.
- Tỷ lệ ngày hoạt động khi shop mở hoặc đóng giữa tháng.
- Cây đơn vị theo thời gian.

## 3. Khai báo trước
- Cơ cấu tổ chức có HO → chi nhánh → shop. Shop khai **loại "Cửa hàng"**.
- Người thao tác có vai trò **kế toán trưởng**.

## 4. Các bước thao tác

**A. Công ty không chia hạng**
1. Không khai gì ở DM21.
2. Báo cáo "Shop theo hạng" cho ra:
   - Chi nhánh Bắc: 7 shop không hạng, tổng trọng số 7.
   - Chi nhánh Nam: 6 shop, tổng trọng số 6.
   - HO: 13 shop, tổng trọng số 13.

**B. Công ty có chia hạng**
1. DM21: thêm 3 hạng THUONG 1, PLUS 1,5, PREMIUM 2.
2. Cơ cấu tổ chức: mở BAC-05, chọn Hạng = PLUS, lưu. Cột Hạng hiện PLUS, cột Trọng số hiện 1,5.
3. DM21, thẻ **Hạng của shop**: tích BAC-01..04, bấm **Đổi hạng** → THUONG. Làm tiếp các shop còn lại theo mục 5.
4. Thêm cửa hàng mới BAC-08, để trống Hạng. Shop có trọng số 1 và nằm ở cột "Không hạng".
5. Mở báo cáo, đối chiếu số liệu với mục 6.
6. DM21: sửa trọng số PLUS thành 1,6.
   - Báo cáo: Bắc 4 + 2×1,6 + 2 + 1 = 10,2.
   - Nhật ký có dòng "PLUS: 1,5 → 1,6".
7. Đăng nhập người **không phải kế toán trưởng**:
   - Menu không có DM21.
   - Cơ cấu tổ chức vẫn thấy cột Hạng, nhưng ô Hạng shop chỉ xem, không sửa được.

## 5. Số liệu đầu vào (theo ví dụ trong tài liệu nghiệp vụ)

| Chi nhánh | THUONG | PLUS | PREMIUM | Không hạng |
|---|---|---|---|---|
| Bắc | BAC-01..04 | BAC-05, BAC-06 | BAC-07 | BAC-08 |
| Nam | NAM-01..03 | NAM-04 | NAM-05, NAM-06 | — |

Thêm hai đơn vị không bao giờ có trong báo cáo:
- KHO-TONG (loại Kho tổng);
- ONLINE (loại Cửa hàng, đã tích "Không nhận phân bổ chi phí chung").

## 6. Kết quả mong đợi

**Báo cáo "Shop theo hạng"** (sau bước B4, trước bước B6):

| Đơn vị | THUONG (1) | PLUS (1,5) | PREMIUM (2) | Không hạng (1) | Tổng trọng số |
|---|---|---|---|---|---|
| Chi nhánh Bắc | 4 | 2 | 1 | 1 | 10 |
| Chi nhánh Nam | 3 | 1 | 2 | 0 | 8,5 |
| HO (toàn chuỗi) | 7 | 3 | 3 | 1 | 18,5 |

Không tính BAC-08 thì ra đúng ví dụ trong tài liệu: Bắc 9, Nam 8,5, HO 17,5.

**Bút toán:** không có (dữ liệu gốc).

**Làm tròn:** trọng số lưu 3 chữ số thập phân; khi hiển thị bỏ số 0 thừa.

## 7. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Trọng số bằng 0, âm hoặc để trống | Chặn: "Trọng số phải lớn hơn 0" |
| 2 | Mã hạng trùng | Chặn: "Mã hạng đã có" |
| 3 | Chọn hạng cho đơn vị không phải loại Cửa hàng | Không hiện ô Hạng; nếu gọi API thì chặn và nêu tên đơn vị |
| 4 | Ngừng dùng hạng đang có shop mang | Chặn, nêu số shop đang mang hạng đó |
| 5 | Xoá hạng đang có shop mang | Chặn, nêu số shop; bỏ hạng ở các shop đó trước rồi mới xoá |
| 6 | Người không phải kế toán trưởng gọi API sửa hạng hoặc trọng số | Chặn: không đủ quyền |
| 7 | Bỏ hạng của shop (chọn lại để trống) | Cho phép, ghi nhật ký; shop về trọng số 1 |
| 8 | Đơn vị loại Cửa hàng đổi sang loại khác | Hạng giữ trong dữ liệu nhưng không còn tính vào báo cáo |

## 8. Thiết kế dự kiến
- **Migration mới** (chỉ thêm cột, không đụng bảng chứng từ):
  - Bảng `shop_tiers`: mã, tên, trọng số numeric(8,3) > 0, thứ tự, đang dùng, ghi chú, người tạo / người sửa.
  - Bảng `branches` thêm 2 cột: `shop_tier_id` (null là không hạng) và `no_cost_allocation`.
- **API:**
  - `/api/v1/hang-shop`: danh mục hạng, báo cáo, nhật ký.
  - Đổi hạng (một hay nhiều cửa hàng) và cờ không nhận phân bổ: `POST /api/v1/hang-shop/gan`, chỉ kế toán trưởng. Hộp sửa đơn vị ở Cơ cấu tổ chức lưu đơn vị rồi gọi lệnh này. `GET /api/v1/co-cau` trả thêm hạng, trọng số cho mọi người xem.
  - Ghi vào bảng đơn vị nằm ở `modules/co-cau/hang-shop-don-vi.ts` (phân hệ không ghi thẳng bảng lõi).
  - Hàm dùng chung `shopVaTrongSo(tenant)`.
  - Nhật ký dùng nhật ký kiểm toán sẵn có.
- **Web:**
  - Màn DM21 trong nhóm Danh mục › Tổ chức, chỉ hiện cho kế toán trưởng.
  - Cơ cấu tổ chức thêm các ô và cột như mục 2.2.
  - Hướng dẫn màn: `docs/huong-dan/hang-shop.md`.
- **Không đụng lõi** (`packages/*`, Kernel, migration cũ).

## 9. Kết quả chạy
| | |
|---|---|
| Ngày chạy | 11/12/2026 |
| Bản code (commit) | nhánh feat/nt-dm-023-hang-shop (chưa commit), nền dev b6085db0c |
| Test tự động | `apps/api/test/nt-dm-023-hang-shop.test.ts` |
| Tiêu chí lên mức | không |

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| A. Không hạng: Bắc / Nam / HO | 8 / 6 / 14 (kèm BAC-08) | 8 / 6 / 14 | 0 | Online (không nhận phân bổ), kho tổng không tính |
| B. Tổng trọng số Bắc / Nam / HO | 10 / 8,5 / 18,5 | 10 / 8,5 / 18,5 | 0 | |
| Sửa PLUS 1,5 → 1,6 | Bắc 10,2; nhật ký "Trọng số: 1.5 → 1.6" | Đúng | 0 | |
| Lệch chuẩn 1–8 | Chặn / báo đúng lời | Đúng | 0 | test "trường hợp lệch chuẩn" |
| Kế toán thường | 403 ở DM21 và đổi hạng; vẫn thấy hạng ở Cơ cấu tổ chức | Đúng | 0 | |
| Bộ test API đầy đủ | — | 3737 đạt / 14 hỏng | — | 9 tệp lỗi môi trường đã biết; 3 tệp (don-nhieu-chi-nhanh, s045-4, nt-bh-005) lệch do phần cờ hoá đơn / bill Z / webhook trên dev, không đụng phần này |
| selfcheck --strict | Đạt | Còn SC-SIG-1 | — | Migration 0248 (đổi từ 0235 vì dev đã dùng số này) chờ chủ dự án đóng dấu duyệt |

**Lần chạy 21/12/2026 — dòng "Không hạng" (mục 0.9)**, nhánh `feat/nt-dm-023-dong-khong-hang`, nền main `a3836c3fa`. Chỉ sửa `apps/web/src/features/catalog/hang-shop/HangShopPage.tsx` (LOCAL_ONLY).

| Lệnh | Kết quả | So với main |
|---|---|---|
| `node tests/conformance/selfcheck.mjs` | KHÔNG ĐẠT: SC-DOC-4, SC-SEC-1, SC-SIG-1, SC-UI-5 | main không đạt đúng 4 mục này. SC-UI-5: tệp HangShopPage chưa có trong sổ nợ `tools/i18n/no.json` từ trước; phần này thêm 2 chữ ("Khai hạng", "Không hạng" ở dòng ảo) cùng kiểu chữ có sẵn của tệp |
| `bash scripts/kiem-chuan.sh` | ĐẠT | |
| `npm run typecheck` | 24 lỗi | giống hệt main (24 lỗi, không lỗi mới) |
| `npm test` | 4517 đạt / 27 hỏng (18 tệp) | toàn tệp API có sẵn trên main (authz-manifest, voucher, closing, site-backup…); `nt-dm-023-hang-shop`, `nt-kt-001`, `nt-dm-029` đạt |

## 10. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 11. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 11/12/2026 | Tạo phiếu (nháp) |
| 11/12/2026 | Theo kiennt: hạng tự do khai, trọng số tự khai; chọn hạng khi khai shop ở Cơ cấu tổ chức; không chọn = trọng số 1; không tạo sẵn hạng |
| 11/12/2026 | Theo kiennt: chỉ kế toán trưởng; không duyệt; bỏ ngày hiệu lực (giữ nhật ký đổi) |
| 11/12/2026 | Đã làm: mã màn DM21; đổi hạng nhiều cửa hàng ở thẻ Hạng của shop (DM21) |
| 21/12/2026 | Theo kiennt: thêm dòng "Không hạng" (thống kê, không lưu) và nút Khai hạng ở thẻ Hạng và trọng số |
