# NT-BH-093 · Xuất điều chỉnh kiểm tồn như màn bán (tính cả tồn trước khi có phân kho) + đề nghị điều chuyển không trả tồn shop gửi cho shop khác
<!-- [2026-12-04 05:14 PM Võ Hoàng] NGHIEM-THU — NT-BH-093: tạo phiếu, Đã chốt (Hoàng 04/12): sửa cách đọc tồn ở module, không sửa sổ kho Core (đóng góp) -->

| | |
|---|---|
| Phân hệ | Kho — xuất điều chỉnh (module `xuat-dieu-chinh`, NT-BH-054) + đề nghị điều chuyển (module `de-nghi-dieu-chuyen`, NT-BH-056) |
| Bộ phận yêu cầu | Bán hàng (Hoàng), từ lỗi báo trên máy bán 04/12 |
| Ngày tạo | 04/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng chốt 04/12/2026 (§2) |
| Liên quan | [NT-BH-054](NT-BH-054-xuat-dieu-chinh-quy-ket-chuyen-tien-o-pos.md), [NT-BH-056](NT-BH-056-de-nghi-dieu-chuyen.md), [NT-BH-028](NT-BH-028-qua-theo-kho-khuyen-mai.md) |
| Trụ cột / tiêu chí | không sửa sổ kho Core; chỉ sửa cách module đọc tồn và dữ liệu trả về |

## 1. Hiện trạng

- Chứng từ của chi nhánh ghi sổ **trước khi chi nhánh có phân kho** (vd CN02, 18–24/11 trên máy local) nằm ở sổ kho **không có mã kho**. Màn bán (module `pos`), MH25, đề nghị điều chuyển coi các dòng này là **kho bán** (kho mặc định). Ví dụ mã 100021001 ở CN02: kho CN02-K1 164 + không mã kho 6 = **170**.
- Module xuất điều chỉnh chỉ đếm dòng có đúng mã kho mặc định → **164**. Máy bán đã sửa để ô tìm hàng hiện 170 (open-pos), nhưng **lưu phiếu** vẫn kiểm theo 164 → xuất 165–170 bị báo vượt tồn.
- API đề nghị điều chuyển (`GET /phieu/:id`, `GET /phieu`) trả **tồn của shop gửi lúc tạo** (`lines[].stock`) cho cả **shop nhận**. Máy bán đã thôi hiện cột "Tồn lúc tạo", nhưng dữ liệu vẫn trả ra.

## 2. Cách làm (Hoàng chốt 04/12)

| # | Việc | Chốt |
|---|---|---|
| T1 | Tồn ở xuất điều chỉnh | Đọc tồn **như màn bán**: kho mặc định của chi nhánh **cộng dòng sổ không mã kho** (cả ô tìm hàng lẫn kiểm vượt tồn khi lưu). Kho khác (vd kho quà) vẫn chỉ đúng mã kho đó. Không sửa sổ kho Core |
| T2 | Chi nhánh chưa đặt kho mặc định | Không tự chọn kho đầu tiên (đang có thể ra kho quà); dùng cùng quy tắc chọn kho bán như module `pos` |
| T3 | Tồn shop gửi | API đề nghị điều chuyển **chỉ trả `lines[].stock` cho người thuộc chi nhánh gửi** (hoặc không bị giới hạn chi nhánh). Người của chi nhánh khác: bỏ trường tồn. Danh sách `side: both` cũng vậy |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| Chi nhánh có 164 ở kho bán + 6 dòng không mã kho; lập xuất điều chỉnh 170 | Lưu được; xuất 171 → báo vượt tồn |
| Ô tìm hàng xuất điều chỉnh | Tồn 170 (bằng màn bán / MH25) |
| Kho quà có 47; xuất điều chỉnh từ kho quà 48 | Báo vượt tồn (dòng không mã kho không cộng vào kho quà) |
| Người của chi nhánh nhận mở đề nghị | Không có tồn của chi nhánh gửi trong dữ liệu |
| Người của chi nhánh gửi / kế toán không giới hạn | Vẫn thấy tồn lúc tạo |

## 4. Ngoài phạm vi

- Gán mã kho cho các dòng sổ kho cũ (sửa sổ Core).
