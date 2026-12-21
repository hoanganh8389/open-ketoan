# Việc cần làm cho vận hành chuỗi
<!-- [2026-12-20 01:52 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — backlog triển khai, chưa giữ chỗ việc nào -->

Viết cho người nhận việc. Việc đã chia cho bốn người: [phân lane](../chia-viec/README.md), tiến độ ở [scoreboard](../chia-viec/SCOREBOARD.md). <!-- [2026-12-20 07:12 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — trỏ sang phân lane --> **Chưa việc nào được giữ chỗ.** Trước khi viết mã: kiểm [CLAIMS](../../phases/CLAIMS.md), thêm dòng giữ chỗ bằng PR tài liệu (R-FLOW). Việc đụng thứ dùng chung thì chốt thiết kế vào `main` trước. Mã BL chỉ dùng trong thư mục này; khi nhận việc thì gắn vào mã của phase sẵn có, không mở phase mới.

Cỡ: **nhỏ** là một chỗ, ít tệp; **vừa** là một API và một màn; **lớn** là có bảng mới hoặc chạm nhiều phân hệ.

## Đợt 1: đang gây hiểu sai hoặc ghi sai

| Mã | Việc | Nơi sửa | Xong khi | Cỡ | Chờ |
|---|---|---|---|---|---|
| BL-01 | Màn việc và bảng điều khiển phân biệt thiếu quyền, lỗi, hết việc | `apps/web/src/layout/rail/useViec.ts`, `ViecPanel.tsx` | UAT34. Nguồn trả 403 thì không hiện "Không có việc", không hiện số 0 | Nhỏ | Không |
| BL-02 | API chi tiết cặp nội bộ theo từng chiều, đọc đúng chính sách đang áp; nâng TC02 thẻ B | `apps/api/src/phan-he/ke-toan/reports/debt-reports.ts`, `KiemSoatNoiBoPage.tsx` | UAT50, UAT51. D5, D7, D8 đổi kết quả đúng. UAT52 (trả nợ, bù trừ) tách sang việc L3-01, chờ S048-20 | Vừa | Không, cho phần đọc |
| BL-03 | Nhận ra cùng một lần thanh toán đến từ phiếu bán và phiếu thu | Cửa nạp. **Chạm hợp đồng dùng chung**. Hai bước: (1) chữ chốt thiết kế, không chờ ai; (2) triển khai, chờ chữ chốt được duyệt <!-- [2026-12-20 11:59 PM Nguyễn Văn Thủy] BIZ-SPEC — đồng bộ backlog theo Prompt 02 §4 (đóng góp) --> | Phần bill trùng của UAT43. D10: lần hai bị từ chối hoặc giữ chờ, tiền ghi một lần | Vừa | Bước 2 chờ bước 1 |
| BL-04 | Người lập không tự duyệt phiếu chuyển kho (H4) | PHASE-028 · 82, P4 | H4 đổi từ `it.fails` sang đạt (ca L4-C01). UAT31 (uỷ quyền hết giờ) là ca của BL-16, không phải của việc này | Vừa | open-silk Δ2 |

## Đợt 2: nối liền vòng xử lý

| Mã | Việc | Nơi sửa | Xong khi | Cỡ | Chờ |
|---|---|---|---|---|---|
| BL-05 | Hồ sơ ngoại lệ: giao, nhận, giải trình, kiểm lại, đóng, mở lại | Trong `modules/tra-cuu`, dùng `entity_tasks` | UAT35, UAT36, UAT37 | Lớn | open-silk Δ4. Q-01 chỉ chặn chính sách chuyển cấp khi ghế trống, không chặn hồ sơ |
| BL-06 | Treo đầu kỳ, theo lô; tách nhận và mất trên HH01 | `apps/api/src/phan-he/kho/stock-transfers.ts` | UAT46, UAT48. D2, D4 đổi kết quả đúng | Vừa | Không |
| BL-13 | Mức quyền "thấy lượng, không thấy giá" | Báo cáo kho, HT18, tệp xuất | Phần che giá của UAT40. D3: thủ kho thấy lượng, API không trả giá | Vừa | Không (Q-07 đã chốt) |
| BL-17 | Việc đúng ghế, đúng phía; thêm nguồn chuyển kho, nộp tiền | `apps/api/src/modules/system/queue.routes.ts` | UAT30, UAT33. Số đếm bằng số dòng với mọi vai | Vừa | S028-32; bổ sung hạn sau Δ4 |
| BL-08 | Độ đủ dữ liệu từng cửa hàng | `modules/pos`, TC02 | UAT21 | Vừa | Không |
| BL-14 | Số theo cây đơn vị, bấm tới chứng từ | TC02 | UAT22, UAT23, UAT24; đo thời gian với 700 cửa hàng | Lớn | BL-02, BL-06, BL-08 |

## Đợt 3: tiền và khoá kỳ

| Mã | Việc | Nơi sửa | Xong khi | Cỡ | Chờ |
|---|---|---|---|---|---|
| BL-07 | Nối ca bán với phiếu nộp, ghi số thực nhận | `modules/pos`, Q2 | UAT41, UAT42 | Vừa | open-pos gửi mã ca |
| BL-18 | Sao kê, ghép và bỏ ghép bill QR. S048-23 (ghép bill với lần tiền về, không đọc sao kê) đã lên `main` ở #2229; phần còn lại là sao kê, ghép theo dòng báo có, bỏ ghép có lý do | Theo PHASE-048 · 26 §3 và 27 | UAT43, UAT44, UAT45 | Lớn | BL-03 và hợp đồng sao kê (L1-13). Lane 3 (Thuy2k) phụ trách |
| BL-10 | Mục đích chuyển tiền; bảng vốn, giá vốn, chi phí, nghĩa vụ | Q2, ACC11, TC02 | UAT53, UAT54, UAT55 | Vừa | S048-20 |
| BL-11 | Ma trận sẵn sàng khoá kỳ theo đơn vị | ACC2 | UAT56 | Vừa | BL-02, BL-08 |
| BL-12 | Loại trừ ngoài sổ, kiểm, duyệt, trả lại, số lần lập | ACC99 | UAT57 tới UAT62. Số dòng sổ cái không đổi trước và sau khi lập | Lớn | BL-02, BL-11; Q-10 cho E04 |
| BL-30 | Đóng ngày theo cửa hàng (Store Day): ba kết quả tách nhau (đủ nguồn, kết quả kiểm, quyết định đóng); giao dịch đến muộn thì kiểm lại, mở lại cần quyền, không mở kỳ. Khác khoá kỳ (BL-11) <!-- [2026-12-20 10:16 PM Johnny Chu - Chu Hoàng Anh] BL-30 — chủ đồng ý thêm mục --> | Theo [STORE-DAY](STORE-DAY.md), M12 | Chưa có ca UAT: viết trước khi làm | Lớn | BL-03, BL-08, BL-18 |

## Đợt 4: hoàn thiện

| Mã | Việc | Nơi sửa | Xong khi | Cỡ | Chờ |
|---|---|---|---|---|---|
| BL-15 | Hồ sơ đơn vị theo ngày, xem trước ảnh hưởng khi đổi cấp | DM16, TI16 | UAT25, UAT26, UAT27; thêm ca đổi đơn vị giữa ngày xuất và nhận | Vừa | Không |
| BL-16 | Giải thích quyền, hạn mức theo người, uỷ quyền theo giờ, bằng chứng lúc ký. Mở rộng mục "Xem như" đang có, không làm màn mới | HT12 (`modules/phan-quyen`), open-silk | UAT28, UAT29, UAT31, UAT32; thêm ca chia nhỏ phiếu | Lớn | Δ1, Δ2, Δ3; Q-09 |
| BL-09 | So bốn bên khi mua giao thẳng | MH21 | UAT38, UAT39, UAT40 | Vừa | Q-03 |
| BL-19 | Phân biệt "sinh ra nhau" và "cùng giao dịch"; thao tác ngay trên hành trình | HT18 | UAT47, UAT49 | Vừa | Không |

## Không gian làm việc
<!-- [2026-12-20 04:37 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — thêm đợt không gian làm việc BL-20 tới BL-29 -->

Nghiệp vụ và điều kiện nghiệm thu: [không gian làm việc](../khong-gian-lam-viec/khong-gian-lam-viec.md). Chủ dự án đã duyệt mockup và chốt Q-11, Q-12, Q-13 ngày 20/12/2026; BL-20 và BL-21 là sửa lỗi nên làm được ngay.

| Mã | Việc | Nơi sửa | Xong khi | Cỡ | Chờ |
|---|---|---|---|---|---|
| BL-20 | Thẻ và phiếu dở tách theo bộ sổ và người dùng; đăng xuất thì dọn khỏi máy. Phiếu dở cũ không rõ của ai thì không hiện cho ai | `apps/web/src/layout/WindowDock.tsx`, `TabWorkspace.tsx`, `apps/web/src/lib/auth.tsx` | UAT81. Phép đo người sau thấy phiếu người trước đổi thành không | Nhỏ | Không |
| BL-21 | Quá 20 thẻ thì hỏi, không tự đóng thẻ có phiếu dở | `apps/web/src/layout/TabWorkspace.tsx` | UAT72. Phép đo thẻ thứ 21 còn đủ phiếu dở | Nhỏ | Không |
| BL-22 | Chuyển thẻ, mục ghim, bộ lọc của tôi sang máy chủ bằng phần lõi đã có (`core.me.meta`) | `apps/api` gắn phần lõi; `BoLocCuaToi.tsx` | Đăng nhập máy khác vẫn thấy thẻ và bộ lọc của mình | Vừa | Chữ chốt, vì chạm nền dùng chung |
| BL-23 | Dải ghế đang ngồi, đổi ghế, xem trước ảnh hưởng | `ChiNhanhLamViec.tsx`, `AppLayout.tsx` | UAT63, UAT66, UAT67 | Vừa | Không (Q-11 đã chốt); riêng giờ hết uỷ quyền chờ Δ1 |
| BL-24 | Phiếu dở trên máy chủ, nhận ra chứng từ gốc đã đổi, bàn giao | Theo PHASE-047; bảng mới cần chữ chốt | UAT68, UAT70, UAT71, UAT82 | Lớn | BL-20; chữ chốt bảng mới |
| BL-25 | Bàn làm việc theo vai, mẫu bàn | `TongQuanPage.tsx`, HT12 | UAT64, UAT65, UAT77, UAT78, UAT79 | Lớn | BL-01, BL-14, BL-17, BL-23 |
| BL-26 | Thẻ xét lại quyền khi đổi ghế; khoá thì không tải nội dung | `TabWorkspace.tsx` | UAT69 | Vừa | BL-23 |
| BL-27 | Khung chứng từ chung: bước tiếp theo, ai làm được, trao đổi | Theo View Framework §8.2 (PHASE-047) | UAT73, UAT74, UAT75, UAT76 | Lớn | BL-19; người giữ PHASE-047 |
| BL-28 | Bộ lọc dùng chung theo vai | `BoLocCuaToi.tsx`, phần lõi bộ lọc chung | UAT80 | Vừa | BL-22 |
| BL-29 | Nhật ký ghế, máy, phiếu dở gốc | Nhật ký thao tác | UAT83 | Vừa | Δ3 |

## Bổ sung kiểm soát và độ trưởng thành
<!-- [2026-12-20 11:59 PM Nguyễn Văn Thủy] BIZ-SPEC — đồng bộ backlog theo Prompt 02 §4 (đóng góp) -->

Mười nhóm KT-01 tới KT-10 (phiếu dở khi vắng, mất mạng, đồng thời, nhiều phát hiện, độ đủ dữ liệu, tái cấu trúc, gian lận, khoá kỳ liên đơn vị, khung chứng từ, điều tra) gắn vào BL đã có, không mở BL mới: [bổ sung kiểm soát](BO-SUNG-KIEM-SOAT.md). Bảng trưởng thành ERP, điều kiện chặn sẵn sàng và sổ sự cố: [trưởng thành ERP](TRUONG-THANH-ERP.md). Ca `KTxx-Cn` là đề xuất; người giữ việc chuyển vào lane khi chủ dự án duyệt.

## Không làm trong đợt này

Bật chính sách đơn vị công nợ, đổi số cũ, viết luật định khoản mới, tạo ACC61D riêng, thêm 12 mục menu.

## Gợi ý thứ tự

Làm **BL-20 và BL-21 ngay**: hai lỗi nhỏ, đang lộ hoặc làm mất phiếu nhập dở. Rồi **BL-01 và phần đọc của BL-02**: không chờ ai, sửa đúng chỗ kế toán trưởng dễ kết luận sai nhất. Cùng lúc xin chữ chốt cho BL-03. Q-02, Q-04, Q-05, Q-06, Q-07 đã chốt ngày 20/12/2026; S048-23 thuộc lane 3 (Thuy2k).
