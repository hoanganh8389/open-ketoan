# NT-BH-093 · Xuất điều chỉnh kiểm tồn như màn bán (tính cả tồn trước khi có phân kho) + đề nghị điều chuyển không trả tồn shop gửi cho shop khác
<!-- [2026-12-04 05:14 PM Võ Hoàng] NGHIEM-THU — NT-BH-093: tạo phiếu, Đã chốt (Hoàng 04/12): sửa cách đọc tồn ở module, không sửa sổ kho Core (đóng góp) -->

| | |
|---|---|
| Phân hệ | Kho — xuất điều chỉnh (module `xuat-dieu-chinh`, NT-BH-054) + đề nghị điều chuyển (module `de-nghi-dieu-chuyen`, NT-BH-056) |
| Bộ phận yêu cầu | Bán hàng (Hoàng), từ lỗi báo trên máy bán 04/12 |
| Ngày tạo | 04/12/2026 |
| Trạng thái | **Chờ nghiệm thu** — Võ Hoàng chốt 04/12/2026 (§2); code + test xong 04/12/2026 (§5) |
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

## 5. Kết quả chạy
<!-- [2026-12-04 05:29 PM Võ Hoàng] NGHIEM-THU — NT-BH-093: kết quả chạy, chuyển Chờ nghiệm thu (đóng góp) -->

Nhánh `fix/nt-bh-093-ton-kho-chua-phan-kho`, thử trên máy local (PostgreSQL test `ketoan_test`).

**Cách làm**

| # | Sửa | Tệp |
|---|---|---|
| T1 | `stockOf` của xuất điều chỉnh nhận cờ `withUnassigned`: kho bán đọc `coalesce(warehouse_code,'') IN (kho, '')` (như `saleWarehouseFilter` của `pos`), kho khác đúng mã kho. Dùng chung ô tìm hàng (`GET /hang`) và kiểm vượt tồn khi Lưu. Khoá chống lọt `xdc:<chi nhánh>:<kho>:<mã>` giữ nguyên: dòng không mã kho chỉ thuộc kho bán nên khoá theo kho bán đã phủ | `modules/xuat-dieu-chinh/api/{store,service}.ts`, `api/actions/hang-get.ts`, `api/domain/phieu.ts` (`includesUnassigned`) |
| T2 | `saleWarehouse` (thuần, chép quy tắc `saleWarehouseOf` của `pos`, không import chéo module): kho mặc định đang dùng → không có thì kho đang dùng duy nhất → còn lại không có kho bán (dòng không mã kho không cộng vào kho nào). Không tự lấy kho đầu tiên | `modules/xuat-dieu-chinh/api/domain/phieu.ts` |
| T3 | `stripSenderStock`: `GET /phieu/:id` và `GET /phieu` (mọi `side`) bỏ `lines[].stock` khi `ctx.branchScope` có giới hạn mà không gồm chi nhánh gửi (`branch_code` của đề nghị). Không giới hạn chi nhánh / có chi nhánh gửi → giữ | `modules/de-nghi-dieu-chuyen/api/domain/rules.ts`, `api/actions/phieu-{get,list}.ts` |

**Kiểm thử nghiệm thu (§3) ↔ phần mềm** — `apps/api/test/nt-bh-093-ton-kho-chua-phan-kho.test.ts`

| Bước | Mong đợi | Phần mềm |
|---|---|---|
| Dữ liệu | CN02: 6 không mã kho + 164 CN02-K1 + 47 CN02-KKM | 6 / 164 / 47 ✔ |
| Xuất điều chỉnh 170 / 171 | 170 lưu được; 171 báo vượt tồn | 170 `posted`; 171 `XDC_OVER_STOCK` "CN02-K1 chỉ còn 170 Hộp 100021001, phiếu cần 171" ✔; sau khi xuất 170 còn 0, xuất 1 báo vượt tồn ✔ |
| Ô tìm hàng | 170 | `GET /hang` CN02-K1 = 170 ✔ |
| Kho quà 47, xuất 48 | Báo vượt tồn | `XDC_OVER_STOCK` ✔; ô tìm hàng CN02-KKM = 47 ✔ |
| Chi nhánh nhận mở đề nghị | Không có tồn chi nhánh gửi | `GET /phieu/:id`, `GET /phieu?side=both`, `side=to`: dòng không có trường `stock` ✔ |
| Chi nhánh gửi / không giới hạn | Thấy tồn lúc tạo | 170 ở cả `GET /phieu/:id` và danh sách ✔ |
| T2 (thêm) | Nhiều kho không mặc định → không cộng; một kho → kho đó là kho bán | CN03-K1 = 5 (không cộng 6), CN03-AKM = 0; CN04-K1 = 4 + 6 = 10 ✔ |

**Lệnh đã chạy**

| Lệnh | Kết quả |
|---|---|
| `vitest` `modules/xuat-dieu-chinh/test/ton-kho.test.ts` + `modules/de-nghi-dieu-chuyen/test/rules.test.ts` | 2 tệp, 11 / 11 đạt (3 + 8) |
| `vitest` `apps/api` NT-BH-093, 044, 054, 056 (gồm NT-BH-080) | 4 tệp, 47 đạt, 1 todo (sẵn có ở 044) |
| `typecheck` hai module | 0 lỗi |
| `npx bizcity module check` hai module | ĐẠT |
| `bash scripts/kiem-chuan.sh` | ĐẠT |
| `selfcheck --strict` | 2 không đạt sẵn có trên `main`, không do việc này: SC-FLOW-1 (`CLAIMS.md`), SC-LOG-2 (`PhieuMuaForm.tsx`) |

**Chênh lệch / còn lại**

- Màn mở form `GET /danh-muc` (`api/actions/danh-muc-get.ts`, ngoài phạm vi giữ chỗ) vẫn gợi ý `defaultWarehouse` = kho mặc định, không có thì kho đầu danh sách. Kiểm tồn đã theo đúng quy tắc kho bán (chọn kho quà thì chỉ tính tồn kho quà), nhưng gợi ý ô kho ở chi nhánh chưa có kho mặc định cần một việc nhỏ sau: đổi thành `saleWarehouse(warehouses) || null`.
- Tồn lúc tạo vẫn trả trong phản hồi lập / sửa / duyệt / huỷ / từ chối đề nghị: các lệnh này khai `branchOf` là chi nhánh gửi (người gọi thuộc chi nhánh gửi) hoặc người duyệt; phiếu chỉ chốt hai lệnh đọc.
