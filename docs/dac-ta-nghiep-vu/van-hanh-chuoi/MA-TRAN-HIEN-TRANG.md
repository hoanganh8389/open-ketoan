# Ma trận hiện trạng
<!-- [2026-12-20 01:52 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — ma trận hiện trạng 12 tình huống -->

Viết cho BA và dev. Đọc mã ở `117f490b9`; chạy thử ở `1249699f3` trên cơ sở dữ liệu riêng, dữ liệu giả.

**Cách đọc.** Năm cột bằng chứng là năm mức khác nhau, mức trước không suy ra mức sau. "Một phần" nghĩa là có nhưng không đủ cho tình huống này. Chưa tình huống nào có biên bản nghiệm thu của người nghiệp vụ, nên cột cuối đều là "Chưa".

| Màn | Ảnh đặc tả | Giao diện thật | API | Đã chạy thử | Nghiệp vụ nghiệm thu | Quyết định |
|---|---|---|---|---|---|---|
| M01 | Có, ảnh 16 | Một phần: TC02, HH01 | Một phần | Có: D2, D7, D8 | Chưa | Sửa TC02 |
| M02 | Có, ảnh 01 | Có: DM16, TI16 | Có, trừ hồ sơ gộp | Có: ảnh màn, test s22 của repo | Chưa | Giữ DM16, TI16; bổ sung |
| M03 | Có, ảnh 02, 03, 12 | Một phần: HT12 | Một phần | Có: D3, D9, H4 | Chưa | Sửa HT12 |
| M04 | Không | Một phần: thanh việc | Một phần: 5 nguồn | Có: D9, ảnh tài khoản Lan | Chưa | Sửa thanh việc |
| M05 | Có, ảnh 06, 12, 16 | Không | Không | Không có gì để chạy | Chưa | Vẽ mới, đặt trong TC02 |
| M06 | Không | Có: MH11, MH21, MH31 | Có | Ảnh màn; chưa chạy ca 100/98/100 | Chưa | Giữ; bổ sung cột |
| M07 | Không | Có: BH15, Q2 | Một phần | Ảnh màn; test K08 của repo | Chưa | Sửa BH15 |
| M08 | Không | Một phần: QUY20 ghép bill với lần tiền về (S048-23, #2229) | Một phần: chưa có sao kê | Có: D10 | Chưa | Bổ sung sao kê vào QUY20 (BL-18) |
| M09 | Có, ảnh 04–15 | Có: KHO01, HT18, HH01, ACC3 | Một phần | Có: D1, D2, D4 | Chưa | Giữ; bổ sung |
| M10 | Có, ảnh 14, BCTC M01 | Một phần: TC02 thẻ B | Một phần | Có: D5, D6, D7, D8 | Chưa | Sửa thẻ B, không tạo ACC61D |
| M11 | Không | Có: Q2, ACC11, ACC33 | Một phần | Ảnh màn | Chưa | Sửa; gộp một màn |
| M12 | Có, BCTC M02–M05 | Có: ACC2, ACC99 | Một phần | Ảnh màn | Chưa | Sửa ACC2, ACC99 |

## Chi tiết

| Màn | Nguồn mã | Đang có | Còn thiếu |
|---|---|---|---|
| M01 | `modules/tra-cuu/web/screens/KiemSoatNoiBoPage.tsx`, `apps/api/src/phan-he/kho/stock-transfers.ts` | Hai thẻ: hàng chờ nhận, cặp đơn vị. Bấm được dòng thẻ A | Số theo cây đơn vị; đơn vị chưa gửi; giờ cập nhật; người phụ trách, hạn; thẻ B không bấm được |
| M02 | `apps/api/src/modules/co-cau/co-cau.ts`, `modules/thiet-lap/web/screens/DonViCongNoPage.tsx` | Cây tổ chức có phiên bản theo ngày; khai đơn vị công nợ có đề xuất | Hồ sơ gộp của một đơn vị; xem trước ảnh hưởng; nhóm giá vốn chưa có ô sửa và ngày hiệu lực |
| M03 | `modules/phan-quyen/web/screens/UsersTab.tsx`, `apps/api/src/modules/access/role-assignment.service.ts`, `apps/api/src/modules/access/quyen-chi-nhanh.ts`, `apps/api/test/kho01-pham-vi-theo-phia.test.ts` | Vai trò theo màn, thao tác, loại chứng từ; phạm vi chi nhánh (mặc định tắt); KHO01 theo phía; HT12 gán vai trò theo chi nhánh, kho, cây con, từ ngày đến ngày, có lịch sử gán và mục "Xem như" liệt kê quyền của một người | Nói rõ vì sao bị từ chối trên một chứng từ; hạn mức theo người; uỷ quyền; che trường; bằng chứng lúc ký; chặn tự duyệt (H4 còn `it.fails`) |
| M04 | `apps/web/src/layout/rail/useViec.ts`, `apps/api/src/modules/system/queue.routes.ts` | Danh sách việc từ năm nguồn | Nguồn chuyển kho, nộp tiền, kiểm kê, lệch két; lỗi bị nuốt nên thiếu quyền trông như hết việc |
| M05 | `apps/web/src/phan-he/kho/chuyen-kho/PhieuChuyenKhoForm.tsx` (Tiện ích › Lập phiếu chuyển bù, thay biên bản), `packages/ketoan-legacy/src/migrate-hooks.ts` | Biên bản thiếu hàng; thông báo; quy trình duyệt | Thực thể hồ sơ; bảng việc có hạn của open-silk chưa được nhận về |
| M06 | `apps/api/src/phan-he/mua-hang/posting.ts` | Đơn, nhập, hoá đơn, đối chiếu ba bên | Cột thanh toán; nơi chịu nợ khác nơi nhận; phần chờ chốt |
| M07 | `modules/pos/api/shifts.ts` | Kết ca, kiểm điều kiện đóng ca; phiếu nộp tiền | Khoá nối ca với phiếu nộp; số thực nhận; danh sách cửa hàng chưa gửi |
| M08 | `packages/kernel/src/modules/posting/company-receipt.ts` | Định khoản HO nhận hộ, chỉ khi bật đơn vị công nợ; xác nhận đã thu bằng tay ở ACC14 | Bảng, API, màn sao kê; chặn trùng mã thanh toán |
| M09 | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts`, `apps/web/src/phan-he/kho/reports/GoodsReportPages.tsx` | Hành trình, phiên bản, bút toán, nhận thiếu, trả | Treo đầu kỳ; cột lô; tách nhận và mất; quyền che giá; bảng lưới ẩn 0 và trống như nhau |
| M10 | `apps/api/src/phan-he/ke-toan/reports/debt-reports.ts`, `db/migrations/0260_don_vi_cong_no_noi_bo.sql` | Số thuần từng cặp. Hàm chi tiết và ngoại lệ đã có ở cơ sở dữ liệu | API cho hai hàm đó; tuổi nợ; màn đang tính cố định theo nhóm giá vốn, còn chẩn đoán sổ đọc theo chính sách |
| M11 | `apps/api/src/modules/assets/asset-plan.ts` | Phiếu chuyển tiền, phân bổ có duyệt, điều chuyển tài sản | Mục đích chuyển tiền; bảng gộp; xác nhận nhận tài sản |
| M12 | `apps/api/src/phan-he/ke-toan/reports/lap-bctc.ts` | Kiểm 10 mục trước khoá kỳ cho toàn công ty; lưu bản lập BCTC | Sẵn sàng theo đơn vị; loại trừ; duyệt, trả lại, số lần lập |

## Mười phép đo đã chạy

Tất cả ghi lại **hành vi hiện có**, không phải hành vi mong muốn. Mã: [do-hien-trang.test.ts](bang-chung/do-hien-trang.test.ts).

| Mã | Làm gì | Kết quả thật | Đánh giá |
|---|---|---|---|
| D1 | Xuất hàng chưa có giá | Giá trị xuất 0, giá trị chờ để trống | Cần sửa cách hiện |
| D2 | Phiếu tháng 10 còn treo, xem kỳ tháng 11 | Không hiện | Thiếu |
| D3 | Xem báo cáo kho bằng hai mức quyền | Một mức thấy cả giá vốn, một mức bị từ chối hẳn | Thiếu mức ở giữa |
| D4 | Nhận 98, biên bản mất 2 | HH01 báo nhận đủ 100 | Dễ hiểu nhầm |
| D5 | Cùng nhóm giá vốn, khác đơn vị công nợ, 10 triệu | TC02 rỗng | Sai khi bật theo đơn vị công nợ |
| D6 | Khác nhóm giá vốn, cùng đơn vị công nợ | Rỗng theo đơn vị công nợ | Đúng |
| D7 | Nợ nhau 100 triệu mỗi chiều | TC02 hiện 0 và 0 | Che nghĩa vụ |
| D8 | Hai chứng từ lệch +10 và −10 triệu | TC02 "khớp"; hàm ngoại lệ ra đủ 2 dòng | Che sai lệch |
| D9 | Phiếu chờ nhận; bật giới hạn chi nhánh | Không vào hàng việc; hàng việc trả 403 | Thiếu và báo sai |
| D10 | Cùng bill qua phiếu bán và phiếu thu | Cửa nạp ghi tiền hai lần | Rủi ro ghi trùng |

D5 tới D8 dùng các hàm đối soát trong cơ sở dữ liệu; chính sách đang chạy thật vẫn là nhóm giá vốn.

## Ảnh màn thật

Chụp trên bản chạy thử, đơn vị mẫu, không có dữ liệu khách.

| Ảnh | Cho thấy |
|---|---|
| [lan-viec.png](anh/hien-trang/lan-viec.png) | Tài khoản bị từ chối quyền nhưng màn ghi "Không có việc cần xử lý" |
| [tc02-a.png](anh/hien-trang/tc02-a.png), [tc02-b.png](anh/hien-trang/tc02-b.png) | Trung tâm kiểm soát nội bộ, hai thẻ |
| [dm16.png](anh/hien-trang/dm16.png), [ti16.png](anh/hien-trang/ti16.png), [ht12.png](anh/hien-trang/ht12.png) | Cơ cấu, đơn vị công nợ, vai trò |
| [kho01.png](anh/hien-trang/kho01.png), [ht18.png](anh/hien-trang/ht18.png), [hh01.png](anh/hien-trang/hh01.png) | Chuyển kho, sổ chứng từ, sổ chuyển kho |
| [mh21.png](anh/hien-trang/mh21.png), [bh15.png](anh/hien-trang/bh15.png), [q2.png](anh/hien-trang/q2.png), [acc11.png](anh/hien-trang/acc11.png) | Mua hàng, ca bán, chuyển tiền, phân bổ |
| [acc2.png](anh/hien-trang/acc2.png), [acc99.png](anh/hien-trang/acc99.png) | Kỳ kế toán, lập BCTC |

## Ai đang làm gì

Theo bảng giữ chỗ và bảng việc trên `main` ngày 20/12/2026.

- S048-21 (bút toán QR phía công ty): đã đóng, #2185, #2186.
- K08 (xác nhận tiền theo chi nhánh nhận): đã vào `main`, #2188.
- S028-32 (đăng ký chi nhánh của bản ghi cho lệnh theo mã): đã giữ chỗ, #2187.
- S048-23 (ghép bill với tiền về, không đọc sao kê) đã lên `main` ở #2229; phần sao kê còn ở BL-18, lane 3. Ai đang giữ chỗ xem [CLAIMS](../../phases/CLAIMS.md), không chép ở đây. <!-- [2026-12-21 12:02 AM Nguyễn Văn Thủy] BIZ-SPEC — đồng bộ S048-23 (đóng góp) -->
- S048-8, S048-20: chờ open-silk #843, #849.
- H4 (tự duyệt ở KHO01): còn mở, xếp ở P4 của PHASE-028 · 82.
