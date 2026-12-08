# NT-BH-104 · Bấm phiếu ở mọi màn bán hàng mở chứng từ kế toán như BH01; BH18 gõ liền ở "Hàng & quà", bảng hạn mức gọn; nút / thẻ nổi rõ; lịch sử mua khách lẻ
<!-- [2026-12-08 01:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: tạo phiếu, đã chốt 08/12 (góp ý + thử máy local) (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng (BH10, BH11, BH13, trả hàng máy bán, sổ ca, BH06, BH18) + DM12 (thẻ Lịch sử mua) + ui-kit |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, góp ý và thử trên máy local 08/12 |
| Ngày tạo | 08/12/2026 |
<!-- [2026-12-08 02:32 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: đã lên main (#1087 vào dev, #1088 dev → main), trả chỗ; ChungTuTheoKhoa đặt trong DocumentDetail.tsx (trong phạm vi giữ chỗ) (đóng góp) -->
| Trạng thái | **Chờ nghiệm thu** — chốt 08/12/2026 (Hoàng: "đã test ổn" trên máy local); code + test xong 08/12/2026; **đã lên main** 08/12/2026: PR #1087 vào dev, #1088 dev → main; đã trả chỗ |
| Liên quan | [NT-BH-099](NT-BH-099-bh18-ba-the-tong-quan-ctkm-bao-cao.md) (BH18), [NT-BH-088](NT-BH-088-ngan-sach-han-muc-so-luong.md) (hạn mức), [NT-BH-034](NT-BH-034-hoa-don-tai-quay-bao-cao-khach.md) (lịch sử mua) |
| Trụ cột / tiêu chí | Không đổi sổ / chứng từ / luồng bán; không migration. API: danh sách phiếu trả máy bán thêm trường `docKey` (thêm, không đổi cũ); lịch sử mua coi mã khách trống = KHACH-LE. ui-kit thêm `ChungTuKeToan` (tuỳ chọn, khung chưa có thì báo chưa hỗ trợ) |

## 1. Hiện trạng

| # | Lỗi / thiếu |
|---|---|
| a | Kế toán chỉ xem được bút toán, nhật ký định khoản của một phiếu ở BH01 / sổ; bấm phiếu ở BH10, BH11, BH13, trả hàng, BH06 không có thẻ Bút toán |
| b | BH18 › form CTKM › mục 4 "Hàng & quà": gõ 1 ký tự là ô mất con trỏ (bảng nhiều dòng khai trong thân form → mỗi lần gõ dựng lại); ô Mã SKU không có danh sách tìm |
| c | Hạn mức SL / ngân sách của CTKM xếp lộn xộn, chữ "không giới hạn" bị cắt trong ô |
| d | Nút dẫn sang bước lớn ("Mở phiếu", "← Danh sách", nút quay lại form CTKM) và thẻ Tổng quan · CTKM · Báo cáo của BH18 mờ, khó nhận ra |
| e | DM12 › thẻ Lịch sử mua: bảng nhiều cột kéo hộp rộng ra ngoài màn |
| f | Hồ sơ KHACH-LE không có lịch sử mua: đơn máy bán / phiếu BH10 không chọn khách lưu mã khách trống, sổ kế toán ghi KHACH-LE |

## 2. Cách làm (đã chốt)

| # | Việc | Tệp |
|---|---|---|
| T1 | Modal chứng từ dùng chung theo mã nguồn (docKey) → đúng modal BH01 (Chứng từ · Bút toán · Nhật ký định khoản); `DocumentDetail` nhận thêm nút của màn gọi. Thành phần `ChungTuTheoKhoa` đặt cùng tệp `DocumentDetail.tsx` | `apps/web/src/features/documents/DocumentDetail.tsx` |
| T2 | ui-kit `ChungTuKeToan` cho màn module (khung cung cấp bản thật, nạp lười) | `packages/ui-kit/src/index.tsx`, `apps/web/src/lib/uiKitHost.ts` |
| T3 | BH10 / BH11: bấm đúp phiếu đã duyệt → modal chứng từ, nút xanh "Mở phiếu" sang form (in, bỏ duyệt); phiếu nháp mở form như cũ | `apps/web/src/components/phieu-hang/PhieuHangPage.tsx` |
| T4 | BH13, trả hàng máy bán, sổ ca (phiếu chênh lệch ca): bấm đúp → modal chứng từ; API phiếu trả thêm `docKey` | `modules/pos/web/screens/DonBanPage.tsx`, `modules/pos/web/screens/TraHangPage.tsx`, `modules/pos/web/screens/SoCaPage.tsx`, `modules/pos/api/admin.ts` |
| T5 | BH06: phiếu đã ghi sổ / đã huỷ (cả phiếu cũ cầu nối) → modal chứng từ + nút "Mở phiếu"; nháp mở form | `modules/xuat-dieu-chinh/web/screens/XuatDieuChinhPage.tsx` |
| T6 | BH18 "Hàng & quà": bảng nhiều dòng khai ngoài form (gõ liền); cột Mã SKU dùng ô chọn mặt hàng chung `ItemPicker` | `modules/pos/web/screens/khuyen-mai/PolicyForm.tsx` |
| T7 | Hạn mức dạng bảng: hàng = SL quà / SL hàng được giảm / ngân sách; cột Tổng · Mỗi cửa hàng · Riêng từng cửa hàng · Đã dùng; nút Lưu ở chân | `modules/pos/web/screens/khuyen-mai/HanMucForm.tsx` |
| T8 | Lớp CSS chung `btn-dieu-huong` (nút về danh sách / quay lại) và `tabs-chinh` (thẻ chính của trang); áp: chi tiết CTKM, khung FormPage (form CTKM, voucher, điểm), thẻ BH18 | `apps/web/src/styles/giao-dien-xanh.css`, `packages/ui-kit/src/form-page.tsx`, `modules/pos/web/screens/khuyen-mai/ChiTietCtkm.tsx`, `modules/pos/web/screens/KhuyenMaiPage.tsx` |
| T9 | DM12: thẻ của module chiếm cả hàng lưới, được co; bảng Lịch sử mua cuộn ngang trong hộp | `apps/web/src/features/catalog/PartnersPage.tsx`, `modules/pos/web/screens/lich-su-mua.tsx` |
| T10 | Lịch sử mua / báo cáo khách: mã khách trống và KHACH-LE coi là một (đơn máy bán, phiếu BH10) | `modules/pos/api/customer-report.ts` |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| 3.1 BH10 bấm đúp phiếu đã duyệt | Modal "Hoá đơn bán lẻ …" có thẻ Chứng từ · Bút toán · Nhật ký định khoản, nút xanh "Mở phiếu" mở form phiếu |
| 3.2 BH10 bấm đúp phiếu nháp | Mở form phiếu như cũ |
| 3.3 BH11, BH13, Trả hàng máy bán, Sổ ca (ca có phiếu chênh lệch), BH06 (phiếu đã ghi sổ) | Bấm đúp / bấm mở đúng modal chứng từ; phiếu chưa vào sổ → báo "chưa có chứng từ trong sổ", không lỗi |
| 3.4 BH18 thêm CTKM, mục 4 gõ mã, chiết khấu, số lượng nhiều ký tự liền | Không mất con trỏ; ô Mã SKU hiện danh sách tìm theo mã / tên |
| 3.5 BH18 hạn mức | Bảng thẳng cột, ô trống = không giới hạn, "Lưu hạn mức" ở chân |
| 3.6 BH18 thẻ Tổng quan · CTKM · Báo cáo; nút "← Danh sách" ở chi tiết CTKM và form CTKM | Thẻ dạng nút, thẻ đang mở nền xanh; nút về danh sách nền xanh nhạt, chữ xanh |
| 3.7 DM12 mở khách, thẻ Lịch sử mua | Hộp không kéo rộng; bảng cuộn ngang bên trong |
| 3.8 DM12 mở KHACH-LE, thẻ Lịch sử mua | Có đơn máy bán và phiếu BH10 không chọn khách trong kỳ |

## 4. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Người xem không có quyền xem loại chứng từ kế toán | Modal báo chưa có / không xem được, nút "Mở phiếu" vẫn dùng được |
| 2 | Phiếu BH10 lỡ chọn đúng khách KHACH-LE | Vẫn hiện ở lịch sử KHACH-LE cùng đơn mã trống |
| 3 | Khung giao diện cũ chưa có `ChungTuKeToan` | Màn module hiện hộp "chưa hỗ trợ", không lỗi |

## 5. Kết quả chạy

| | |
|---|---|
| Ngày chạy | 08/12/2026 (thử trên máy local) |
| Bản code | nhánh `feat/nt-bh-104-modal-chung-tu` |
| Kiểm | typecheck 0 lỗi; module 653/653; web 44/44; API NT-BH-034 / 071 + hợp đồng module 66/66; selfcheck đạt |
