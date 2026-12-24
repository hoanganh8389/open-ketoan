# NT-QUY-003 · Một lần thu chỉ ghi tiền một lần
<!-- [2026-12-20 11:47 PM Johnny Chu - Chu Hoàng Anh] BL-03 — tạo phiếu, Đã chốt (chủ dự án chốt Q1–Q3 ngày 20/12) -->

| | |
|---|---|
| Phân hệ | Quỹ |
| Màn hình | ACC14 (chứng từ chờ định khoản); Trạm kiểm tra đầu vào; sổ quỹ ACC55, ACC56 |
| Bộ phận yêu cầu | Chủ dự án (BL-03, đề xuất chốt 20/12) |
| Ngày tạo | 20/12/2026 |
| Trạng thái | Chờ nghiệm thu — đã chốt [đề xuất BL-03](../../dac-ta-nghiep-vu/van-hanh-chuoi/BL-03-DE-XUAT.md); chờ open-silk phát hành trường `collectionId` |
| Trụ cột / tiêu chí | không đổi mức trụ cột |

## 1. Mục đích quản trị
Khách trả 400.000 một lần thì quỹ tăng 400.000, dù máy bán gửi cả phiếu bán lẫn phiếu thu.

## 2. Khai báo trước
Hình thức TM gắn 111x (DM05). Bên nhận tiền cấp `collectionId` cho mỗi lần thu.

## 3. Số liệu đầu vào

Phiếu bán HD1 400.000, `payments` TM 400.000 mã T1. Phiếu thu PT1 400.000 TM mã T1, trả cho HD1.

## 4. Kết quả mong đợi

| Thứ tự gửi | Tiền mặt | Phải thu khách | Chứng từ đến sau |
|---|---|---|---|
| HD1 rồi PT1 | 400.000 | 0 | PT1 chờ, ghi rõ tiền đã ở HD1 |
| PT1 rồi HD1 | 400.000 | 0 | HD1 ghi doanh thu, không ghi tiền |
| Đồng thời | 400.000 | 0 | một bên theo một trong hai dòng trên |

**Sai số làm tròn chấp nhận:** 0đ.

## 5. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Gửi lại đúng HD1 | không đổi |
| 2 | Huỷ HD1 rồi gửi PT1 | PT1 ghi tiền |
| 3 | Hoàn 100.000 bằng phiếu chi có mã T2 | ghi chi 100.000; T1 vẫn thuộc HD1 |
| 4 | Cùng mã T1, số tiền 300.000; hoặc phiếu bán khác dùng T1 | chờ, không chọn bên |
| 5 | Không có mã, cùng bill, TM, 400.000 | vẫn ghi, nhắc cần xác minh; đơn vị bật nghiêm thì chờ |
| 6 | Hai lần trả thật, hai mã (hoặc không mã) | ghi đủ hai lần |

## 6. Chưa thuộc phiếu này

- Quét dữ liệu cũ đã ghi đôi (chỉ đọc, in danh sách cho kế toán; đề xuất §3).
- Kiểm "số hoàn không vượt số đã thu" theo mã lần thu.
- Bên gửi nào cấp mã trước (open-pos, máy bán, BH10).
