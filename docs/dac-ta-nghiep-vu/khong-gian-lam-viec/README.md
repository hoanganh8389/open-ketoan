# Không gian làm việc: mockup, hiện trạng và nghiệp vụ
<!-- [2026-12-20 04:37 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — bộ mockup, nghiệp vụ, hiện trạng không gian làm việc -->

Sáu màn về ghế đang ngồi, thẻ, phiếu làm dở, khung chứng từ, mẫu bàn theo vai và máy dùng chung. Nối tiếp [bộ 12 màn vận hành chuỗi](../van-hanh-chuoi/README.md). **Mọi số liệu và tên là giả lập. Prototype không phải chức năng đã triển khai.** Chủ dự án đã duyệt mockup ngày 20/12/2026; chưa nghiệm thu trên phần mềm thật.

## Mở ở đâu

| Bạn muốn | Mở |
|---|---|
| Bấm thử | [prototype/index.html](prototype/index.html). Tải **cả hai** thư mục `khong-gian-lam-viec` và `van-hanh-chuoi`, đặt cạnh nhau, rồi mở bằng trình duyệt |
| Đọc nghiệp vụ | [khong-gian-lam-viec.pdf](khong-gian-lam-viec.pdf) ([Markdown](khong-gian-lam-viec.md)) |
| Xem màn có khoanh đỏ và điều kiện nghiệm thu | [man-hinh-ban-ba.pdf](man-hinh-ban-ba.pdf), khổ A3 |
| Xem màn sạch | [man-hinh-ban-sach.pdf](man-hinh-ban-sach.pdf), khổ A3 |
| Biết phần mềm đang có gì, hai lỗi cần sửa trước | [HIEN-TRANG.md](HIEN-TRANG.md) |
| Nhận việc | [BACKLOG chung](../van-hanh-chuoi/BACKLOG.md), BL-20 tới BL-29; người làm ở [phân lane](../chia-viec/README.md) |
| Phiếu dở khi vắng, mất mạng, khung chứng từ (KT-01, KT-02, KT-09) | [bổ sung kiểm soát](../van-hanh-chuoi/BO-SUNG-KIEM-SOAT.md) <!-- [2026-12-21 12:08 AM Nguyễn Văn Thủy] BIZ-SPEC — trỏ sang bổ sung kiểm soát, trưởng thành ERP (đóng góp) --> |

## Đi thử một vòng, khoảng 7 phút

Góc trên có ô **Vai**, ô **Lúc** (ba thời điểm: 19/12 10:00, 19/12 18:00, 21/12 09:00) và **Bản BA** (bật tắt khoanh đỏ).

1. Vai **Hà**, 19/12 10:00, W01: có việc của hai ghế. Bấm "Đổi ghế và mở" ở CK2600142.
2. Đổi **Lúc** sang 18:00: phần mềm tự đưa Hà về ghế kế toán chi nhánh, phiếu không còn nút Duyệt.
3. Vai **Lan**, 19/12 10:00, W04, phiếu CK2600128: lưu dở 2 hộp, xem số chờ không đổi. Rồi ghi chính thức.
4. Vai **Bình**, 21/12 09:00, W03: thẻ kho 106 bị khoá. Sang W06, giao phiếu dở cho Dũng và kết phiên.
5. Vai **Dũng**, cùng máy: nhận phiếu, làm tiếp. Dũng không thấy gì khác của Bình.
6. Vai **Minh**, W05: bật "Số của phạm vi" cho thủ kho. Phần mềm từ chối và nêu quyền còn thiếu.

## Danh mục mockup

| Màn | Loại | Dùng lại từ | Việc đề xuất |
|---|---|---|---|
| W01 Bàn làm việc | Sửa | Tổng quan, HT08 | BL-23, BL-25 |
| W02 Đổi nơi làm việc | Sửa | Chi nhánh làm việc, HT04 | BL-23, BL-24 |
| W03 Thẻ và phiếu làm dở | Sửa | Vùng thẻ, thanh cửa sổ | BL-21, BL-22, BL-24, BL-26 |
| W04 Khung chứng từ | Bổ sung khung dùng chung | View Framework §8.2 | BL-27 |
| W05 Mẫu bàn theo vai | Bổ sung trong HT12 | HT12, Bộ lọc của tôi | BL-22, BL-25, BL-28 |
| W06 Máy dùng chung, bàn giao | Bổ sung | Đăng xuất, BH15 | BL-20, BL-24, BL-29 |

Sáu màn nằm chung một nhóm trong prototype để dễ bấm thử, không phải sáu mục menu mới.

## Đã thử và chưa thử

| Đã thử | Kết quả | Bằng chứng |
|---|---|---|
| Bấm thử sáu màn, quét 12 vai × 6 màn × 3 thời điểm | 55 / 55 đạt | [ket-qua-kiem.md](bang-chung/ket-qua-kiem.md) |
| Chữ tràn ở 1600 × 900 và 1366 × 768 | 24 trạng thái, 0 lỗi | [chup-man.mjs](bang-chung/chup-man.mjs) |
| Vùng thẻ và thanh phiếu dở thật của phần mềm | Lộ hai lỗi | [do-phieu-do.mjs](bang-chung/do-phieu-do.mjs) |

**Chưa dựng:** khung chứng từ W04 mới có phiếu chuyển kho, chưa có phiếu mua và phiếu thu chi.

**Chưa thử:** quyền và API thật; bản cài có máy chủ; dữ liệu thật; mất mạng khi đang nhập; nghiệm thu bởi người nghiệp vụ. `Open-Ketoan-Workspace.pdf` không tìm thấy nên chưa đối chiếu.

## Sửa và xuất lại

Ghi chú, yêu cầu và điều kiện nghiệm thu chỉ sửa ở [ghi-chu.js](prototype/js/ghi-chu.js). Dữ liệu và bộ tính dùng chung với bộ vận hành chuỗi. Chạy từ thư mục này, cần một `node_modules` có Playwright:

```bash
node bang-chung/kiem-hanh-trinh.mjs <node_modules>   # kiểm hành trình
node bang-chung/chup-man.mjs <node_modules>          # chụp lại ảnh, đo tràn chữ
node bang-chung/do-phieu-do.mjs <node_modules>       # đo hai lỗi trên mã thật
node bang-chung/tao-tai-lieu.mjs --pdf               # cập nhật Markdown và ba PDF
```
