# Vận hành chuỗi cửa hàng: mockup, hiện trạng và việc cần làm
<!-- [2026-12-20 01:52 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — README bộ mockup vận hành chuỗi -->

Mười hai màn cho chuỗi khoảng 700 cửa hàng, từ phát hiện sai lệch tới khoá kỳ và báo cáo tổng hợp. **Mọi số liệu và tên là giả lập. Prototype không phải chức năng đã triển khai.** Chủ dự án đã duyệt mockup ngày 20/12/2026; chưa nghiệm thu trên phần mềm thật.

Phần bao quanh các màn này (ghế đang ngồi, thẻ, phiếu làm dở, bàn giao): [không gian làm việc](../khong-gian-lam-viec/README.md).

## Mở ở đâu

| Bạn muốn | Mở |
|---|---|
| Bấm thử | [prototype/index.html](prototype/index.html): tải cả thư mục về máy rồi mở bằng trình duyệt, không cần cài gì |
| Đọc nghiệp vụ | [van-hanh-chuoi.pdf](van-hanh-chuoi.pdf) ([Markdown](van-hanh-chuoi.md)) |
| Xem màn có khoanh đỏ và điều kiện nghiệm thu | [man-hinh-ban-ba.pdf](man-hinh-ban-ba.pdf), khổ A3 |
| Xem màn sạch để đánh giá trải nghiệm | [man-hinh-ban-sach.pdf](man-hinh-ban-sach.pdf), khổ A3 |
| Biết phần mềm đang có gì, thiếu gì | [MA-TRAN-HIEN-TRANG.md](MA-TRAN-HIEN-TRANG.md) |
| Xem điểm phần mềm hiện tại | [SCOREBOARD.md](SCOREBOARD.md) |
| Nhận việc | [BACKLOG.md](BACKLOG.md), [phân lane](../chia-viec/README.md) |
| Ca kiểm soát bổ sung KT-01 tới KT-10 | [BO-SUNG-KIEM-SOAT.md](BO-SUNG-KIEM-SOAT.md) |
| Trưởng thành ERP, điều kiện sẵn sàng, sổ sự cố | [TRUONG-THANH-ERP.md](TRUONG-THANH-ERP.md) <!-- [2026-12-21 12:08 AM Nguyễn Văn Thủy] BIZ-SPEC — trỏ sang bổ sung kiểm soát, trưởng thành ERP (đóng góp) --> |

## Đi thử một vòng, khoảng 10 phút

Góc trên có ô **Vai** (12 người), **Lúc** (ngày giờ giả lập), **Bản BA** (bật tắt khoanh đỏ) và **Đặt lại**. Đổi vai không mất việc đã làm.

1. Vai **Minh** (kế toán trưởng), màn M01: bấm "Hàng đi đường", mở CK2600128, mở hồ sơ EXC-0412, giao cho cửa hàng trưởng Sơn Dương.
2. Vai **Cường**: màn M04 có việc mới. Nhận việc, thử đóng ngay (bị từ chối), rồi giải trình kèm bằng chứng.
3. Vai **Nga** (kế toán nội bộ): kiểm lại, chưa đạt vì còn 2 hộp.
4. Vai **Lan** (kho nhận): mở phiếu ở M09, nhận tiếp 2 hộp. Lan không thấy cột tiền.
5. Vai **Nga** kiểm lại, đạt. Vai **Minh** đóng hồ sơ. Về M01: hàng đi đường giảm 200.000.
6. Vai **Nga**, màn M10: cặp Nghệ An và Phú Thọ thuần 0 nhưng vẫn "Khớp, còn mở".

Vòng thứ hai: M02 đổi cấp quản lý của một cửa hàng → M03 thêm thủ kho 109 cho Dũng → đổi sang vai Dũng ở M04, việc của kho 109 hiện ra.

## Danh mục mockup

| Màn | Loại | Dùng lại từ | Mã việc hiện có | Việc đề xuất |
|---|---|---|---|---|
| M01 Trung tâm kiểm soát chuỗi | Sửa | TC02, HH01, Bảng điều khiển | S048-14 (xong) | BL-08, BL-14 |
| M02 Cơ cấu tổ chức | Sửa | DM16, TI16 giữ nguyên | S048-22 (xong) | BL-15 |
| M03 Phân quyền | Sửa | HT12 | S028-19, PHASE-028 · 82 | BL-04, BL-16 |
| M04 Việc của tôi | Sửa | Thanh "Nghiệp vụ cần xử lý" | PHASE-028 · 82 §2 (Δ4) | BL-01, BL-17 |
| M05 Hồ sơ ngoại lệ | Bổ sung trong TC02 | Biên bản thiếu của KHO01 | Chưa có | BL-05 |
| M06 Mua giao thẳng | Sửa | MH21, MH11, MH31 | Chưa có | BL-09 |
| M07 Ca bán, nộp tiền | Sửa | BH15, Q2 | K08 (#2188, xong) | BL-07, BL-08 |
| M08 Ghép QR với sao kê | Mới, trong Tiền gửi | Định khoản S048-21 | S048-23, lane 3 (Thuy2k) | BL-03, BL-18 |
| M09 Truy vết chuyển kho | Sửa | KHO01, HT18, HH01, ACC3 | S048-14 (xong), S048-17 | BL-06, BL-13, BL-19 |
| M10 Công nợ nội bộ | Sửa | TC02 thẻ B | S048-10, S048-19 (xong) | BL-02 |
| M11 Vốn, chi phí nội bộ | Sửa | Q2, ACC11, ACC33 | S048-20, chờ open-silk #849 | BL-10 |
| M12 Khoá kỳ, BCTC tổng hợp | Sửa | ACC2, ACC99 | Đặc tả BCTC tổng hợp | BL-11, BL-12 |

## Đã thử và chưa thử

| Đã thử | Kết quả | Bằng chứng |
|---|---|---|
| Bấm hai hành trình, quét 12 vai × 12 màn, tính lại số độc lập | 115 / 115 đạt | [ket-qua-kiem.md](bang-chung/ket-qua-kiem.md) |
| Chữ tràn, khung đè số ở 1600 × 900 và 1366 × 768 | 41 trạng thái, 0 lỗi | [chup-man.mjs](bang-chung/chup-man.mjs) |
| Hành vi thật của phần mềm hiện tại | 10 phép đo; 9 phép lộ chỗ sai, thiếu hoặc dễ hiểu nhầm, 1 phép đúng | [do-hien-trang.test.ts](bang-chung/do-hien-trang.test.ts), [ảnh màn thật](anh/hien-trang) |

**Chưa thử:** quyền từng vai trên API thật (mới thử một tài khoản kế toán chi nhánh); dữ liệu và tài khoản thật; sao kê thật; tải 700 cửa hàng; nghiệm thu bởi người nghiệp vụ. `Open-Ketoan-Workspace.pdf` không tìm thấy nên chưa đối chiếu.

## Sửa và xuất lại

Ghi chú, yêu cầu và điều kiện nghiệm thu chỉ sửa ở [ghi-chu.js](prototype/js/ghi-chu.js); số liệu ở [du-lieu.js](prototype/js/du-lieu.js). Chạy từ thư mục này, cần một thư mục `node_modules` có Playwright:

```bash
node bang-chung/kiem-so-va-hanh-trinh.mjs <node_modules>   # kiểm số và hành trình
node bang-chung/chup-man.mjs <node_modules>                # chụp lại ảnh, đo tràn chữ
node bang-chung/tao-tai-lieu.mjs --pdf                     # cập nhật Markdown và ba PDF
```

`do-hien-trang.test.ts` để ở đây làm bằng chứng, không nằm trong bộ test của repo. Muốn chạy lại thì chép tạm vào `apps/api/test/` và dùng một cơ sở dữ liệu thử riêng.
