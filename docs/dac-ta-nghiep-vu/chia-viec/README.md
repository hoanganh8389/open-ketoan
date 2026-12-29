# Phân lane và theo dõi tiến độ
<!-- [2026-12-20 07:12 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — chia 29 việc thành bốn lane, scoreboard cho từng lane -->

Chia 29 việc của [backlog](../van-hanh-chuoi/BACKLOG.md), cùng việc nền và việc giao diện liên quan, cho bốn người. Chủ dự án giao ngày 20/12/2026, cùng ngày chuyển bớt sáu việc của lane 2 cho lane 3 và lane 4.

| Lane | Người | Phụ trách | Checklist |
|---|---|---|---|
| 1 | hoanganh8389 | Phân quyền nâng cao 5%, giao việc 3%, workflow ngoại lệ 2%, hợp đồng và migration 2%, Trust 1%, nâng cấp OpenSilk | [lane 1](lane-1-hoanganh8389.md) |
| 2 | H-Joyy (Võ Hoàng) | VFER, UIF/View; không gian làm việc phần khung thẻ, ghế, phiếu dở | [lane 2](lane-2-h-joyy.md) |
| 3 | Thuy2k (Nguyễn Văn Thủy) | Mua hàng, chuyển kho; công nợ, vốn, chi phí nội bộ; bán hàng, dòng tiền, QR; che giá (BL-13); không gian làm việc phần bàn làm việc (BL-25) và khung chứng từ (BL-27) | [lane 3](lane-3-thuy2k.md) |
| 4 | TrongKien125 (kiennt) | Kiểm soát, ngoại lệ; tổ chức, phân quyền, công việc; khoá kỳ, BCTC tổng hợp; độ đủ dữ liệu, trạng thái hàng việc, nhật ký ghế | [lane 4](lane-4-trongkien125.md) |

**Tiến độ và đánh giá của cả bốn lane: [SCOREBOARD.md](SCOREBOARD.md).** Hỏi tiến độ bằng ChatGPT hoặc Claude: [THEO-DOI.md](THEO-DOI.md). Điểm nghẽn và đường gỡ theo lane (ERP10K, 24/12): [GO-NGHEN-ERP10K.md](GO-NGHEN-ERP10K.md).

## Câu giao việc cho từng người

Mỗi người mở trợ lý AI trong thư mục open-ketoan rồi dán đúng một dòng của mình:

```text
Đọc và làm theo trang lane 1: https://github.com/hoanganh8389/open-ketoan/blob/main/docs/dac-ta-nghiep-vu/chia-viec/lane-1-hoanganh8389.md
Đọc và làm theo trang lane 2: https://github.com/hoanganh8389/open-ketoan/blob/main/docs/dac-ta-nghiep-vu/chia-viec/lane-2-h-joyy.md
Đọc và làm theo trang lane 3: https://github.com/hoanganh8389/open-ketoan/blob/main/docs/dac-ta-nghiep-vu/chia-viec/lane-3-thuy2k.md
Đọc và làm theo trang lane 4: https://github.com/hoanganh8389/open-ketoan/blob/main/docs/dac-ta-nghiep-vu/chia-viec/lane-4-trongkien125.md
```

Các bước chung, chỗ phải dừng hỏi: [cách làm một việc](CACH-LAM.md). Trang này hướng dẫn chứ không tự chặn được việc làm sai; chốt chặn là CLAIMS, bộ kiểm trước khi đẩy và người duyệt PR.

## Thứ tự làm

| Đợt | Lane 1 | Lane 2 | Lane 3 | Lane 4 |
|---|---|---|---|---|
| 1. Làm ngay, không chờ ai | L1-01, L1-06, L1-11, L1-12, L1-13, chốt BL-03 | BL-20, BL-21, rồi BL-23 | BL-02, BL-06, rồi BL-19 | BL-17, BL-08, rồi BL-01; BL-15 khi DM16 được trả chỗ |
| 2. Sau khi nền có | L1-02 tới L1-05, L1-07 tới L1-09, L1-16, L1-17 | BL-22, BL-24, L2-01 | BL-13, BL-09, S048-20, L3-01, BL-10, BL-07, BL-18 | BL-04, BL-14, BL-11, BL-05, BL-16 |
| 3. Ghép lại | L1-14, L1-15 | BL-26, BL-28 | BL-25, BL-27 | BL-12, BL-29 |

L1-15 (duyệt VFER) làm suốt cả ba đợt. Lane 3 và lane 4 giữ nhiều việc lớn hơn lane 2.

## Chỗ dễ đụng nhau

| Tệp hoặc vùng | Người giữ | Người khác làm gì |
|---|---|---|
| `packages/**`, cửa nạp, hợp đồng, `db/migrations/**` | Lane 1 duyệt | Cần bảng mới thì chốt thiết kế trước, lấy số bằng `node scripts/so-tiep-theo.mjs migration` |
| TC02 `KiemSoatNoiBoPage.tsx` | Lane 3 giữ thẻ công nợ | Lane 4 làm BL-14 sau khi BL-02 vào `main` |
| `apps/api/src/phan-he/kho/stock-transfers.ts` | Lane 3 | BL-04 của lane 4 vào sau BL-06 |
| `apps/web/src/layout/rail/**` | Lane 4 | Lane 2 không sửa vùng này |
| HT12 `modules/phan-quyen/**` | Lane 4 | Lane 3 thêm mẫu bàn (BL-25) sau BL-16, hoặc tách tệp riêng |
| `TongQuanPage.tsx` | Lane 3, đang có dòng TACHZ ở CLAIMS | Lane 2 không sửa tệp này |
| Khung chứng từ chung | Lane 2 làm S047-49 trước | Lane 3 làm BL-27 trên khung đó, không dựng khung thứ hai |
| `modules/pos/**` | Lane 3 nộp tiền ca bán, lane 4 độ đủ dữ liệu | Dòng TACHZ đang giữ `modules/pos/api/index.ts`: lane 4 báo Thuy2k trước khi làm BL-08 |
| `apps/api/src/modules/co-cau/**` | Dòng KHO13 + DM16 của Thuy2k | Lane 4 chờ trả chỗ rồi làm BL-15 |

## Cập nhật tiến độ

Bảng này chỉ giao việc, **chưa giữ chỗ**. Các dòng đang làm ở [CLAIMS](../../phases/CLAIMS.md) giữ nguyên. Ký hiệu: ☐ chưa làm · 🟡 đang làm · ✅ xong · ⛔ bị chặn · ⏸ tạm dừng. Dòng ghi "theo PHASE-…" thì đổi ở checklist của phase đó.

Hai PR cùng đổi `SCOREBOARD.md` thì gộp checklist và giữ đủ dòng của `scoreboard-lich-su.jsonl` từ cả hai bên, rồi chạy lại lệnh `--report` của PR mình.

## Đọc điểm thế nào

- Điểm = 40% việc đã làm + 60% ca nghiệm thu đã đạt, cùng cách chấm của R-FLOW-11. Ca chưa chạy tính 0.
- Viết xong mã mà chưa có ca đạt thì tối đa 40 điểm. Cột Đánh giá nêu tên việc ghi ✅ khi ca chưa đạt.
- Lane 1 cộng điểm theo tỷ trọng đã giao. Ba lane kia chưa có tỷ trọng nên cộng đều, vì vậy **chưa tính được phần trăm của cả dự án**.
- Không so điểm giữa các lane để đánh giá người: số việc, độ khó và phụ thuộc khác nhau. Nên xem xu hướng của từng lane và bảng "Việc đang chặn lane khác".
- Ca đạt ở đây là test chạy được. Nghiệm thu của người nghiệp vụ vẫn ghi ở mục 16 của từng tài liệu.

## Còn chờ chủ dự án

1. Lane thứ năm: danh sách giao việc dừng ở "Việc của", chưa có tên và nội dung. Cả 29 việc của backlog đã có người, nên lane này nhận bớt từ lane 3 hoặc lane 4.
2. Tỷ trọng của lane 2, 3, 4 và của phần nâng cấp OpenSilk.
