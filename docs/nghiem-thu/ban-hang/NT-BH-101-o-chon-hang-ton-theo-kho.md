# NT-BH-101 · Ô chọn "Mã hàng" trên phiếu: Tồn theo đúng chi nhánh + "Kho xuất hàng" đang chọn, thanh cuộn không che cột Tồn
<!-- [2026-12-07 05:21 PM Võ Hoàng] NGHIEM-THU — NT-BH-101: tạo phiếu, đã chốt 07/12 (góp ý thử máy local) (đóng góp) -->
<!-- [2026-12-07 07:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-101: đã lên main (#1048 vào dev, #1052 dev → main), trả chỗ (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng (BH10 / BH11) + ô chọn hàng dùng chung của giao diện (cùng dùng ở mua hàng, chuyển kho, kiểm kê) + API đọc tồn |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, góp ý khi thử trên máy local 07/12 |
| Ngày tạo | 07/12/2026 |
| Trạng thái | **Chờ nghiệm thu** — chốt 07/12/2026 (Hoàng: "cần lấy đúng theo Kho xuất hàng"); code + test xong (§5); **đã lên main** 07/12/2026: PR #1048 vào dev, #1052 dev → main (cùng nhánh NT-BH-099); đã trả chỗ |
| Liên quan | [NT-BH-099](NT-BH-099-bh18-ba-the-tong-quan-ctkm-bao-cao.md) (cùng nhánh) |
| Trụ cột / tiêu chí | không đổi sổ / chứng từ; API đọc tồn thêm một tham số **tuỳ chọn**, không truyền thì kết quả như cũ; không migration |

## 1. Hiện trạng

Phiếu bán hàng (mới), ô "Mã hàng" trên dòng hàng mở bảng chọn Mã · Tên · ĐVT · Tồn:

| # | Lỗi | Gốc |
|---|---|---|
| a | Thanh cuộn dọc của bảng chọn che số ở cột Tồn | Công thức bề rộng bảng chọn trong `apps/web/src/components/pickers.tsx` thiếu một khoảng cột + viền + thanh cuộn (đo: chữ số Tồn nằm dưới thanh cuộn 9px) |
| b | Tồn luôn là của chi nhánh lúc mở màn (vd CN01); đổi "Chi nhánh lập chứng từ" sang CN02 thì tiêu đề vẫn "Tồn (CN01)" và số của CN01 | Ô chọn hàng dùng chung luôn lấy tồn theo chi nhánh làm việc của phiên, không theo chi nhánh / kho của phiếu |
| c | Tồn là của cả chi nhánh, không theo "Kho xuất hàng" | `GET /api/v1/inventory/items` chỉ lọc `branchCode` |

## 2. Cách làm (đã chốt)

| # | Việc | Tệp |
|---|---|---|
| T1 | Bề rộng bảng chọn = các cột + khoảng cột + đệm dòng + viền + 18px thanh cuộn; `.picker-drop` thêm `scrollbar-gutter: stable` | `apps/web/src/components/pickers.tsx`, `apps/web/src/styles/theme.css`; hàm thuần đề xuất: apps/web/src/components/ton-chon-hang.ts |
| T2 | Ô chọn hàng nhận thêm chi nhánh + kho của phiếu (tuỳ chọn). Có kho → tồn đúng kho đó, tiêu đề "Tồn (CN02-K1)"; phiếu có ô kho mà chưa có kho → "–", tiêu đề "Tồn (chưa chọn kho)"; phiếu không có ô kho → tồn chi nhánh như trước; ngoài phiếu (bộ lọc, danh mục) không đổi. Đổi chi nhánh / kho thì tải lại | `apps/web/src/components/pickers.tsx` |
| T3 | Các phiếu truyền kho đang chọn: BH10 / BH11 (kho xuất / kho nhận), phiếu mua (kho nhận — loại có ô kho), chuyển kho (kho xuất), kiểm kê (kho đang kiểm) | `apps/web/src/components/phieu-hang/PhieuHangForm.tsx`, `apps/web/src/phan-he/mua-hang/chung-tu/PhieuMuaForm.tsx`, `apps/web/src/phan-he/kho/chuyen-kho/PhieuChuyenKhoForm.tsx`, `apps/web/src/phan-he/kho/kiem-ke/BienBanKiemKe.tsx` |
| T4 | `GET /api/v1/inventory/items` thêm tham số tuỳ chọn `warehouseCode`: lọc theo kho bằng đúng luật phạm vi kho của báo cáo tồn (biến động không ghi mã kho tính vào kho mặc định của chi nhánh). Không truyền → như cũ | `apps/api/src/modules/inventory/inventory-report.service.ts`, `apps/api/src/modules/inventory/inventory-report.routes.ts` |
| T5 | Test: hàm thuần (chọn nguồn tồn, nhãn cột, bề rộng) + API (có / không tham số kho) | đề xuất: apps/web/src/components/ton-chon-hang.test.ts, apps/api/test/ton-chon-hang-theo-kho.test.ts |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| 3.1 BH10 Thêm phiếu, chi nhánh CN02, kho CN02-K1, mở ô Mã hàng | Tiêu đề "Tồn (CN02-K1)", số đúng tồn kho K1; cột Tồn không bị thanh cuộn che |
| 3.2 Đổi kho sang CN02-K2 | Số tồn tải lại theo K2 |
| 3.3 Đổi chi nhánh sang CN01 | Kho đổi theo chi nhánh; tồn theo kho của CN01 |
| 3.4 Chi nhánh chưa thiết lập kho | Cột Tồn "–", tiêu đề "Tồn (chưa chọn kho)" — không hiện tồn chi nhánh khác |
| 3.5 BH11, phiếu mua (có ô kho), chuyển kho (kho xuất), kiểm kê | Cùng luật 3.1–3.4 |
| 3.6 Đơn mua hàng (không có ô kho) | Tồn theo chi nhánh như trước |
| 3.7 Gọi API không có `warehouseCode` | Kết quả như trước khi sửa |

## 4. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Biến động kho cũ không ghi mã kho | Tính vào kho mặc định của chi nhánh (như báo cáo tồn) |
| 2 | Mã kho không tồn tại | Tồn trống, không lỗi |
| 3 | Chi nhánh chỉ có một kho nhưng không đánh dấu mặc định | Số tồn như báo cáo tồn kho hiện (không cộng biến động không mã kho) |

## 5. Kết quả chạy
<!-- [2026-12-07 06:44 PM Võ Hoàng] NGHIEM-THU — NT-BH-101: kết quả kiểm lần cuối trước khi đẩy nhánh (đóng góp) -->

| | |
|---|---|
| Ngày chạy | 07/12/2026 (thử trên máy local) |
| Bản code | nhánh `feat/nt-bh-099-bh18-ba-the` |
| Test tự động | ô chọn hàng 12/12, API tồn theo kho 3/3, giá vốn cũ 22/22; module pos + web 431/431; typecheck 0 lỗi |
| Kiểm lần cuối trước khi đẩy | typecheck 0 lỗi; test module 69 tệp 638 / 638 đạt; test web 44 / 44 đạt (gồm rào ô gốc ngày / giờ); test tích hợp API 13 tệp 102 / 102 đạt (NT-BH-099 phạm vi khuyến mại, tồn chọn hàng theo kho, đơn kế toán trên POS, NT-BH-025 / 030 / 085 / 088, giá vốn, tồn kho); dựng web (vite build) được; selfcheck 70 đạt · 24 nợ cũ · 3 cảnh báo · 1 không đạt cũ (SC-FLOW-1 dòng lạc ở `docs/phases/CLAIMS.md`, có sẵn trên main); gộp thử với dev: 1 xung đột `apps/web/src/phan-he/kho/phieu/PhieuKhoPage.tsx` (giữ bản dev, đổi 2 ô ngày sang NgayInput), sau gộp typecheck 0 lỗi, module 638 / 638, web 44 / 44 |

## 6. Câu đã chốt
<!-- [2026-12-07 05:21 PM Võ Hoàng] NGHIEM-THU — NT-BH-101: chốt 07/12 — tồn theo "Kho xuất hàng" (không chỉ chi nhánh); chi nhánh chưa có kho hiện "–" (đóng góp) -->

| # | Câu | Chốt |
|---|---|---|
| C1 | Tồn theo chi nhánh hay theo kho? | **Theo "Kho xuất hàng" đang chọn** trên phiếu |
| C2 | Áp ở đâu? | Ô chọn hàng dùng chung → mọi phiếu có kho (bán, trả, mua, chuyển kho, kiểm kê) |

## 7. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 8. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 07/12/2026 | Tạo phiếu, chốt C1–C2, code + test trên máy local |
