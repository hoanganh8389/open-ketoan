# NT-BH-098 · Ngày trong mọi bảng hiện một kiểu dd/mm/yyyy (ngày giờ dd/mm/yyyy HH:mm), Excel giữ kiểu ngày
<!-- [2026-12-07 10:43 AM Võ Hoàng] NGHIEM-THU — NT-BH-098: tạo phiếu, Nháp — chờ chốt §6 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — các màn module `pos` (BH18 và các thẻ, đơn bán, trả hàng, sổ ca, kênh bán, khách hàng, cảnh báo) + tầng hiển thị dùng chung của giao diện (hàm định dạng ngày, bảng lưới `DataGrid`, xuất Excel) |
| Bộ phận yêu cầu | Bán hàng / kế toán — góp ý giao diện 07/12 |
| Ngày tạo | 07/12/2026 |
| Trạng thái | **Chờ nghiệm thu** — chốt 07/12/2026 C1–C5 (§6); code + test xong 07/12/2026 (§5): T1–T5, H1–H5. H6–H7 (KhuyenMaiPage, Drafts) làm trong G5 của NT-BH-097 |
| Liên quan | [NT-BH-097](NT-BH-097-bh18-giao-dien-thong-nhat-hai-cot.md) (đang giữ khung bảng của ui-kit, `lib.tsx` của module pos, các thẻ BH18), [NT-BH-096](NT-BH-096-bh18-mot-giao-dien-mo-ct-da-ngung.md) (đang giữ màn Khuyến mại, Nháp) |
| Trụ cột / tiêu chí | không đổi sổ / chứng từ / API; chỉ cách hiện và cách xuất Excel. Kiểu cột của bảng lưới thêm một giá trị (`datetime`), không đổi giá trị cũ |

## 1. Hiện trạng

Cùng một màn có ô hiện `2026-12-04`, ô bên cạnh hiện `04/12/2026`, ô ngày giờ lại hiện `14:30 04/12` (không năm) hoặc `14:30:00 4/12/2026`. Gốc lỗi:

**a) Tầng dùng chung — mỗi hàm một kiểu**

| Chỗ | Đang hiện | Lỗi |
|---|---|---|
| `apps/web/src/lib/format.ts` hàm `date` (dòng 47–53) | `04/12/2026` | Cắt 10 ký tự đầu: giá trị là thời điểm có múi giờ (vd `2026-12-03T18:00:00Z` = 01:00 sáng 04/12 giờ Việt Nam) thì hiện **03/12/2026** — lệch ngày |
| `apps/web/src/lib/format.ts` hàm `dateTime` (dòng 55–59), 24 màn dùng | `14:30:00 4/12/2026` | Giờ đứng trước, có giây, ngày / tháng không đủ 2 chữ số, theo giờ của máy |
| `apps/web/src/components/voucher/VoucherListPage.tsx` hàm `dateTimeShort` (dòng 176), 6 màn dùng | `14:30 04/12/2026` | Kiểu thứ ba, khác `dateTime` |
| `apps/web/src/components/DataGrid.tsx` kiểu cột (dòng 29) | — | Chỉ có `date`, **không có kiểu ngày giờ** → màn nào cần giờ thì tự viết `render` + `value`, mỗi màn một kiểu |
| `apps/web/src/components/DataGrid.tsx` xuất Excel (dòng 410) + `apps/web/src/lib/excelChuan.ts` (dòng 110) | ô chữ `04/12/2026` | Ô ngày ra Excel là **chữ**: Excel không sắp / lọc theo ngày được. Cột ngày giờ tự viết thì ra Excel chữ thô `2026-12-04T07:30:00.000Z` |
| `packages/ui-kit/src/grid.tsx` `GridColType` (dòng 11) | — | Hợp đồng bảng lưới cho module cũng thiếu kiểu ngày giờ → module pos không khai được cột ngày giờ đúng chuẩn |

**b) Màn bán hàng (module `pos`)**

| # | Chỗ | Đang hiện | Ghi chú |
|---|---|---|---|
| P1 | `modules/pos/web/lib.tsx` hàm `time` (dòng 75) — dùng ở Đơn bán (`DonBanPage.tsx` dòng 32), Trả hàng (`TraHangPage.tsx` dòng 22), Sổ ca (`SoCaPage.tsx` dòng 25–26), Đơn mất mạng chờ duyệt (`DonMatMangChoDuyet.tsx` dòng 32–33), Kênh bán (`KenhBanPage.tsx` dòng 32), Yêu cầu trả quá hạn (`YeuCauTraQuaHan.tsx` dòng 29, 53), Nháp (`Drafts.tsx` dòng 59, 170), Lịch sử mua (`lich-su-mua.tsx` dòng 105) | `14:30 04/12` | Không năm, giờ trước ngày; Excel ra chữ thô ISO |
| P2 | `DonMatMangChoDuyet.tsx` dòng 31 (Ngày bán), `YeuCauTraQuaHan.tsx` dòng 35 (Ngày bán), `lich-su-mua.tsx` dòng 23 (Ngày) | `2026-12-04` | Cột ngày không khai kiểu `date` |
| P3 | `modules/pos/web/screens/khuyen-mai/KiemSoatTab.tsx` dòng 69–70 | Từ ngày `01/12/2026`, Đến ngày `2026-12-31` | **Cùng một dòng hai kiểu**: cột Đến ngày tự `render` trả thẳng chuỗi gốc |
| P4 | `modules/pos/web/screens/KhuyenMaiPage.tsx` dòng 72–73 | `2026-12-01` / `2026-12-31` | Danh sách chương trình: Từ ngày / Đến ngày không khai kiểu |
| P5 | `modules/pos/web/screens/khuyen-mai/Drafts.tsx` dòng 218 (Ngày bán), dòng 28 (khoảng hiệu lực) | `2026-12-04` | |
| P6 | `modules/pos/web/screens/khuyen-mai/HanMucTab.tsx` dòng 15, 23 | `01/12/2026 → 31/12/2026` | Tự viết hàm đảo ngày, đặt chữ đã đổi làm giá trị sắp xếp → sắp theo chữ `dd/mm` (01/12 đứng trước 30/11) |
| P7 | `modules/pos/web/screens/khuyen-mai/NhanVienQuaTay.tsx` dòng 19 (Lúc chọn), dòng 72 (lần gần nhất) | `2026-12-04 07:30` | Cắt chuỗi giờ UTC: **chậm 7 tiếng** so với giờ Việt Nam |
| P8 | `modules/pos/web/screens/khuyen-mai/CanhBaoXuLy.tsx` dòng 46, 139, 149 (người / giờ xử lý, lịch sử) | `2026-12-04T07:30:00.000Z` | Chuỗi gốc |
| P9 | `modules/pos/web/screens/khuyen-mai/HanMucForm.tsx` dòng 76 (Hiệu lực), 227 (nhật ký hạn mức) | `2026-12-01 – 2026-12-31`, `14:30:00 4/12/2026` | |
| P10 | Tiêu đề tệp Excel / dòng kỳ: `CanhBaoPage.tsx` dòng 244, 251, 276, 282; `KenhBanPage.tsx` dòng 176; `KhachHangPage.tsx` dòng 212, 219; `lich-su-mua.tsx` dòng 73; `ChiPhiKmPage.tsx` dòng 215–238; `QuyetToanQuaPage.tsx` dòng 115, 119; `Drafts.tsx` dòng 254 | `… 2026-12-01 – 2026-12-07` | Kỳ trong tiêu đề hiện kiểu ISO |

Các cột đã khai `type: 'date'` (19 cột trong module pos: Cảnh báo, Chi phí KM, Quyết toán quà, Khách hàng, Kiểm soát…) **đã đúng** `dd/mm/yyyy` — phiếu này giữ nguyên.

**c) Ngoài bán hàng (không làm trong phiếu này — §6 C2)**

- Mua hàng tự viết hàm `dmy` và đặt chữ đã đổi làm giá trị cột (vd `apps/web/src/phan-he/mua-hang/chung-tu/ChungTuPage.tsx` dòng 301, 326; `apps/web/src/phan-he/mua-hang/hoa-don/HoaDonNccPage.tsx` dòng 146; `apps/web/src/phan-he/mua-hang/hop-dong/BaoCaoHopDong.tsx` dòng 339–340): hiện đúng nhưng **sắp xếp sai** (theo chữ `dd/mm/yyyy`). Ngày giờ tạo / sửa tự gọi `toLocaleString` (`HoaDonNccPage.tsx` dòng 183–185, `apps/web/src/phan-he/mua-hang/hop-dong/HopDongPage.tsx` dòng 123–125, `apps/web/src/features/catalog/ProductsPage.tsx` dòng 164–166).
- Điểm thưởng (`modules/loyalty/web/screens/diem/DieuChinhTab.tsx` dòng 10, `ThanhVienTab.tsx` dòng 42, 92): tự gọi `toLocaleString`.
- Cả kho mã có khoảng 94 chỗ tự gọi `toLocaleString` trên ngày; 24 + 6 màn dùng hai hàm chung ở mục a) sẽ **tự đúng** khi sửa hàm chung.

## 2. Cách làm (đề xuất — chờ chốt §6)

| # | Luật | Cụ thể |
|---|---|---|
| L1 | Ngày | Mọi ô ngày trong bảng hiện **dd/mm/yyyy** (`04/12/2026`), đủ 2 chữ số ngày / tháng, 4 chữ số năm |
| L2 | Ngày giờ | Ô thời điểm hiện **dd/mm/yyyy HH:mm** (`04/12/2026 14:30`), 24 giờ, không giây, **theo giờ Việt Nam** (không theo múi giờ máy, không cắt chuỗi UTC) |
| L3 | Thời điểm ở cột ngày | Giá trị là thời điểm có múi giờ mà cột chỉ hiện ngày → đổi về giờ Việt Nam rồi mới lấy ngày (`2026-12-03T18:00:00Z` → `04/12/2026`) |
| L4 | Sắp xếp / lọc | Sắp theo **giá trị gốc** (`2026-12-04`, thời điểm ISO), không theo chữ đã đổi. Ô lọc gõ `04/12`, `12/2026` hay `2026-12-04` đều tìm được |
| L5 | Ô trống | Không có ngày → ô trống; chương trình không hạn giữ chữ "không hạn" nhưng sắp như ô trống |
| L6 | Excel | Ô ngày ra Excel là **ngày thật** của Excel, định dạng `dd/mm/yyyy`; ô ngày giờ `dd/mm/yyyy hh:mm` → trong Excel sắp / lọc theo ngày được. Tệp xuất nhập lại được (ô nhập đọc ngày thật thành `yyyy-mm-dd` như hiện nay) |
| L7 | Tiêu đề / kỳ | Kỳ trong tiêu đề tệp Excel và dòng chú thích hiện `01/12/2026 – 07/12/2026` |

**Làm thế nào (một chỗ, các màn dùng lại):**

| # | Việc | Tệp |
|---|---|---|
| T1 | Hàm `date` đổi thời điểm về giờ Việt Nam trước khi lấy ngày (L3); hàm `dateTime` ra `dd/mm/yyyy HH:mm` giờ Việt Nam (L2) — giữ tên hàm để 24 màn đang dùng tự đúng | `apps/web/src/lib/format.ts` |
| T2 | `dateTimeShort` dùng lại `dateTime` của T1 (bỏ kiểu thứ ba) | `apps/web/src/components/voucher/VoucherListPage.tsx` |
| T3 | Bảng lưới thêm kiểu cột `datetime`: hiện theo L2, lọc theo L4, sắp theo giá trị gốc; xuất Excel ô `date` / `datetime` là ngày thật (L6) | `apps/web/src/components/DataGrid.tsx`, `apps/web/src/lib/excelChuan.ts` |
| T4 | Màn bán hàng chưa ai giữ: cột ngày khai `type: 'date'`, cột ngày giờ khai `type: 'datetime'` (bỏ `render: time(...)`), giá trị cột là chuỗi gốc; sửa P2, P7, P8, P9, P10 các tệp này | `DonBanPage.tsx`, `TraHangPage.tsx`, `SoCaPage.tsx`, `DonMatMangChoDuyet.tsx`, `KenhBanPage.tsx`, `YeuCauTraQuaHan.tsx`, `lich-su-mua.tsx`, `CanhBaoPage.tsx`, `KhachHangPage.tsx`, `khuyen-mai/CanhBaoXuLy.tsx`, `khuyen-mai/NhanVienQuaTay.tsx`, `khuyen-mai/HanMucForm.tsx` (thư mục `modules/pos/web/screens/`) |
| T5 | Test tự động khoá L1–L7 (hàm định dạng + rà mã các cột ngày của module pos) | đề xuất: apps/api/test/nt-bh-098-ngay-trong-bang.test.ts |

**Làm trong NT-BH-097 / sau khi NT-BH-096 trả chỗ** (tệp đang có người giữ — không nằm trong phạm vi giữ chỗ của 098; thêm bằng giữ chỗ bổ sung khi dòng kia trả chỗ, hoặc dòng kia làm luôn):

| # | Tệp | Việc | Đang giữ |
|---|---|---|---|
| H1 | `packages/ui-kit/src/grid.tsx`, `docs/contracts/BIZCITY-EXTENSION-v1.md`, `apps/web/src/lib/uiKitHost.ts` | `GridColType` thêm `datetime` (thêm, không đổi giá trị cũ) + dòng hợp đồng §3b — **cần có trước** thì T4 mới khai được cột `datetime` ở module pos | NT-BH-097 |
| H2 | `modules/pos/web/lib.tsx` | Hàm `time` ra `dd/mm/yyyy HH:mm` giờ Việt Nam (P1) cho chỗ không phải bảng (vd ô "Giờ" trong lịch sử mua) | NT-BH-097 |
| H3 | `modules/pos/web/screens/khuyen-mai/KiemSoatTab.tsx` | P3: cột Đến ngày giữ `type: 'date'`, bỏ `render` trả chuỗi gốc, trống hiện "không hạn" (L5) | NT-BH-097 |
| H4 | `modules/pos/web/screens/khuyen-mai/HanMucTab.tsx` | P6: tách hai cột Từ ngày / Đến ngày kiểu `date` (hoặc giữ một cột nhưng giá trị sắp là ngày gốc) | NT-BH-097 |
| H5 | `modules/pos/web/screens/ChiPhiKmPage.tsx`, `modules/pos/web/screens/QuyetToanQuaPage.tsx` | P10: kỳ trong tiêu đề Excel theo L7 | NT-BH-097 |
| H6 | `modules/pos/web/screens/KhuyenMaiPage.tsx` | P4: Từ ngày / Đến ngày kiểu `date` | NT-BH-096 (097 giữ chỗ bổ sung sau) |
| H7 | `modules/pos/web/screens/khuyen-mai/Drafts.tsx` | P1 (cột Sửa lúc, Lúc → `datetime`), P5, P10 | NT-BH-096 (097 giữ chỗ bổ sung sau) |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| 3.1 BH Đơn bán, kỳ 01/12–07/12 | Cột Ngày giờ hiện `04/12/2026 14:30` (không còn `14:30 04/12`); bấm tiêu đề cột sắp đúng thứ tự thời gian, đơn 30/11 đứng trước đơn 01/12 |
| 3.2 Trả hàng, Sổ ca (Mở ca / Chốt ca), Kênh bán (Lúc sửa), Yêu cầu trả quá hạn, Đơn mất mạng chờ duyệt | Mọi cột ngày giờ cùng kiểu 3.1; cột Ngày bán hiện `04/12/2026` |
| 3.3 Đơn bán lúc 00:30 sáng 04/12 (giờ Việt Nam) | Hiện `04/12/2026 00:30`; cột chỉ ngày hiện `04/12/2026` (không `03/12/2026`) |
| 3.4 Ô lọc cột Ngày giờ gõ `04/12` | Chỉ còn đơn ngày 04/12 |
| 3.5 Xuất Excel bảng Đơn bán | Ô Ngày giờ là ngày thật của Excel, hiện `04/12/2026 14:30`; lọc theo tháng trong Excel được; tiêu đề tệp ghi kỳ `01/12/2026 – 07/12/2026` |
| 3.6 Hồ sơ khách → Lịch sử mua | Cột Ngày `04/12/2026`; tiêu đề Excel kỳ dd/mm/yyyy |
| 3.7 BH18 → Kiểm soát → mục nhân viên được chọn quà tay | Lúc chọn hiện giờ Việt Nam (`04/12/2026 14:30`, không phải `2026-12-04 07:30`) |
| 3.8 BH18 → xử lý cảnh báo, xem lịch sử | Giờ xử lý / lịch sử hiện `dd/mm/yyyy HH:mm` |
| 3.9 Màn kế toán dùng hàm chung (vd Sổ chứng từ cột Cập nhật, Người dùng cột Đăng nhập gần nhất, Phiếu thu chi cột Ngày tạo) | Cùng kiểu `dd/mm/yyyy HH:mm` |
| 3.10 Nhập Excel lại một tệp vừa xuất có cột ngày | Đọc đúng ngày như trước khi sửa |

## 4. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Ô ngày trống / null | Ô trống, Excel ô trống (không `01/01/1970`, không `Invalid Date`) |
| 2 | Chương trình không có Đến ngày | Hiện "không hạn"; sắp xếp đứng cùng nhóm ô trống |
| 3 | Giá trị không phải ngày (chuỗi lạ) ở cột kiểu `date` | Hiện nguyên chuỗi, không vỡ bảng |
| 4 | Máy đặt múi giờ khác Việt Nam | Vẫn hiện giờ Việt Nam |
| 5 | Thời điểm 23:59 ngày 31/12 giờ Việt Nam (16:59 UTC) | Hiện `31/12/2026 23:59`, cột ngày `31/12/2026` |
| 6 | Sắp xếp cột ngày qua hai năm (30/12/2026, 02/01/2027) | 30/12/2026 đứng trước 02/01/2027 |

## 5. Kết quả chạy

| | |
|---|---|
| Ngày chạy | 07/12/2026 |
| Bản code (commit) | nhánh `fix/nt-bh-098-ngay-thang-nam-trong-bang` (gộp main 6d447c1f) |
| Test tự động | `apps/api/test/nt-bh-098-ngay-trong-bang.test.ts` — 13/13 đạt: hàm `date` / `dateTime` / `kyNgay` / `ngayExcel` theo L1–L3, L6, L7 và lệch chuẩn 1, 3, 5, 6; hàm `ngay` / `time` / `ky` của module pos cùng kết quả với hàm chung; rà mã: kiểu `datetime` ở bảng lưới Core + hợp đồng ui-kit, Excel ô ngày thật, 16 màn pos trong phạm vi không còn cắt chuỗi giờ UTC / `toLocaleString` trên ngày / kỳ ISO trong tiêu đề Excel |
| Tiêu chí lên mức | không đổi mức (chỉ hiển thị) |

<!-- [2026-12-07 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-098: kết quả chạy §5 (đóng góp) -->
| Kiểm | Nhánh (gộp main) | Bản gộp thử với dev (dev không có commit nào ngoài main lúc chạy — gộp ra đúng nhánh) |
|---|---|---|
| Test phiếu `nt-bh-098-ngay-trong-bang` | 13/13 đạt | 13/13 đạt |
| Test module pos | 43 tệp, 405/405 đạt | như nhánh |
| `npm run typecheck` | 0 lỗi | như nhánh |
| selfcheck | ĐẠT (71 đạt · 24 nợ cũ · 3 cảnh báo · 0 không đạt) | như nhánh |
| Dựng web (vite build) | được | — |

Ghi chú: lệch chuẩn 4 (máy đặt múi giờ khác) — hàm đổi bằng cộng 7 giờ trên giờ UTC, không đọc múi giờ máy. Màn kế toán dùng `dateTime` (24 màn) và `dateTimeShort` (6 màn) đổi theo, không sửa từng màn. Sắp xếp ở màn đặt chữ đã đổi làm giá trị cột (vd Người dùng → Đăng nhập gần nhất) vẫn sắp theo chữ — ngoài phạm vi (§1 c).

## 6. Câu cần chốt
<!-- [2026-12-07 10:51 AM Võ Hoàng] NGHIEM-THU — NT-BH-098: chốt 07/12 C1–C5 theo đề xuất (ngày giờ dd/mm/yyyy HH:mm; tầng chung + bán hàng; Excel ô ngày thật; code sau khi NT-BH-097 vào main; giữ chữ "không hạn") (đóng góp) -->

| # | Câu | Đề xuất (chọn trước) | Cách khác |
|---|---|---|---|
| C1 | Cột ngày giờ có hiện giờ không? | **Có: `dd/mm/yyyy HH:mm`** (24 giờ, không giây). Cột chỉ là ngày (ngày bán, ngày chứng từ, hạn dùng) hiện `dd/mm/yyyy` | Mọi cột chỉ hiện ngày (mất giờ mở / chốt ca); hoặc có cả giây |
| C2 | Phạm vi | **Tầng dùng chung (T1–T3) + màn bán hàng (T4, H1–H7)**: hàm chung đúng thì 30 màn kế toán / chứng từ dùng hàm chung tự đúng. Màn mua hàng và điểm thưởng tự viết hàm riêng → mỗi phân hệ một phiếu riêng cho người giữ phân hệ (nhiều tệp mua hàng đang có người giữ) | Làm hết toàn hệ thống trong một phiếu (~40 tệp, phải chờ nhiều dòng giữ chỗ trả) |
| C3 | Excel ô ngày | **Ngày thật của Excel, hiện `dd/mm/yyyy`** — sắp / lọc theo ngày trong Excel được, nhập lại được | Giữ chữ `04/12/2026` như hiện nay |
| C4 | Thứ tự với NT-BH-097 / 096 | **Code 098 sau khi 097 vào main**: khi 097 trả chỗ, 098 giữ chỗ bổ sung H1–H5 (và H6–H7 khi 096 trả) rồi làm một lượt | 097 làm luôn H1 (thêm `datetime` vào hợp đồng bảng lưới) để 098 không phải chờ |
| C5 | Chương trình không hạn | **Giữ chữ "không hạn"** ở ô Đến ngày | Để trống |

## 7. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 8. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 07/12/2026 | Tạo phiếu (nháp), rà hiện trạng, đề xuất L1–L7, T1–T5, H1–H7, câu chốt C1–C5 |
