# Lane 3 · Thuy2k: mua hàng, chuyển kho, công nợ nội bộ, bán hàng và dòng tiền, bàn làm việc
<!-- [2026-12-20 07:12 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — chia 29 việc thành bốn lane, scoreboard cho từng lane -->
<!-- [2026-12-20 07:33 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — chuyển sáu việc của lane 2 sang lane 3, lane 4; sửa thứ tự chờ -->

## Bắt đầu

**Trợ lý AI nhận trang này:** đọc [cách làm một việc](CACH-LAM.md) trước, chạy `node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --lane 3` để lấy việc đầu tiên, rồi báo kế hoạch cho người dùng trước khi sửa mã.

**Đọc thêm:** [Nghiệp vụ M06, M09, M10, M11](../van-hanh-chuoi/van-hanh-chuoi.md), [hiện trạng đã đo](../van-hanh-chuoi/MA-TRAN-HIEN-TRANG.md), [mockup](../van-hanh-chuoi/man-hinh-ban-ba.pdf), [nghiệp vụ M07, M08](../van-hanh-chuoi/van-hanh-chuoi.md), [đối soát QR §3](../../phases/PHASE-048-DOCUMENT-FRAMEWORK-LEAN/26-THIET-KE-S048-21.md), [nghĩa vụ và ma trận nội bộ](../../phases/PHASE-048-DOCUMENT-FRAMEWORK-LEAN/22-P0-NGHIA-VU-VA-MA-TRAN.md), [thiết kế trả nợ nội bộ](../../phases/PHASE-048-DOCUMENT-FRAMEWORK-LEAN/24-THIET-KE-S048-19-20.md). Cho phần C: [nghiệp vụ không gian làm việc](../khong-gian-lam-viec/khong-gian-lam-viec.md), [hiện trạng](../khong-gian-lam-viec/HIEN-TRANG.md), [mockup W01 tới W06](../khong-gian-lam-viec/man-hinh-ban-ba.pdf).

**Phạm vi:** phân hệ kho, mua hàng, quỹ, tiền gửi; phần nộp tiền ca bán trong `modules/pos`; thẻ công nợ trong TC02; `TongQuanPage.tsx` và phần nội dung của khung chứng từ. Khung thẻ, cửa sổ, đổi ghế trong `apps/web/src/layout/**` thuộc lane 2. Đổi luật định khoản hoặc cửa nạp thì chuyển lane 1.

**Làm trước:** BL-02, rồi BL-06. Lane 4 chờ hai việc này cho trung tâm kiểm soát và khoá kỳ.

## A. Mua hàng và chuyển kho

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| BL-06 | Hàng treo đầu kỳ, theo lô; tách hàng nhận và hàng mất | — | UAT46, UAT48 | ✅ |
| BL-13 | Thấy số lượng mà không thấy giá: báo cáo kho, HT18, tệp xuất | L1-06 | L3-C02 | ✅ |
| BL-19 | Hành trình phân biệt "sinh ra nhau" và "cùng giao dịch"; nhận tiếp ngay trên phiếu | — | UAT47, UAT49 | ✅ <!-- [2026-12-27 08:11 PM Johnny Chu - Chu Hoàng Anh] BL-19 — xong (lane 1 làm thay theo lệnh chủ 27/12): thêm ca nhận đồng thời hai phiên KT03-C01 (apps/api/test/bl-19-nhan-dong-thoi.test.ts, 2 ca đạt 4 lượt liền); UAT47, UAT49 đạt --> |
| BL-09 | So đặt, nhận, hoá đơn, trả tiền khi mua giao thẳng. Cước chia theo thực nhận là đề xuất, Q-03 chưa chốt | BL-13 | UAT38, UAT39, UAT40 | ✅ |

## B. Công nợ, vốn, chi phí nội bộ

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| BL-02 | Công nợ nội bộ từng chiều, từng chứng từ (phần đọc) | — | UAT50, UAT51 | ✅ |
| L3-01 | Trả nợ, bù trừ nội bộ (phần ghi của BL-02) | S048-20 | UAT52 | ✅ |
| S048-20 | Trả nợ nội bộ ở phiếu chuyển tiền. Phần chạm luật định khoản cần lane 1 duyệt | L1-11 | L3-C01 | theo PHASE-048 |
| BL-10 | Mục đích chuyển tiền; bảng vốn, giá vốn, chi phí, nghĩa vụ | S048-20 | UAT53, UAT54, UAT55 | ✅ |

## C. Bán hàng, dòng tiền, QR

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| BL-07 | Nối ca bán với phiếu nộp, ghi số thực nhận | L1-13 | UAT41, UAT42 | ✅ |
| BL-18 | Sao kê, ghép và bỏ ghép bill QR. Chính là S048-23 | L1-13, BL-03 | UAT43, UAT44, UAT45 | theo PHASE-048 · S048-23 <!-- [2026-12-27 08:11 PM Johnny Chu - Chu Hoàng Anh] BL-18 — UAT43 hết lỗ (lane 1 làm thay 27/12): phí trên dòng báo có vào chi phí theo khoá bank_fee (chủ chốt 27/12, luật phí L1-13); bill trùng mã thanh toán nhận ra theo collectionId của BL-03, phiếu thu đến sau giữ chờ --> |

## D. Không gian làm việc: bàn làm việc và khung chứng từ

Hai việc này làm sau phần A tới C, vì còn chờ lane 2 và lane 4.

| Mã | Việc | Chờ | Ca nghiệm thu | Trạng thái |
|---|---|---|---|---|
| BL-25 | Bàn làm việc theo vai, mẫu bàn | BL-01, BL-14, BL-17, BL-23 | UAT64, UAT65, UAT77, UAT78, UAT79 | ✅ |
<!-- [2026-12-27 11:43 PM Johnny Chu - Chu Hoàng Anh] BL-27 — xong (lane 1 làm thay theo lệnh chủ 27/12): API #2919 #2928, màn #2923 #2926; UAT73–76 đạt qua API thật (UAT73 thêm test màn). Phần S047-49 BL-27 dùng (khung, lát 0–3) đã có; lát 4/5 của S047-49 (NT-BH-136, document-kit) theo PHASE-047, không thuộc BL-27 (thiết kế §6) -->
| BL-27 | Khung chứng từ chung: bước tiếp theo, ai làm được, trao đổi | S047-49, BL-19 | UAT73, UAT74, UAT75, UAT76 | ✅ |

## Bàn giao với lane 1 (26/12)

<!-- [2026-12-26 06:10 PM Johnny Chu - Chu Hoàng Anh] L2-H9-NOI — chủ 26/12: lane 1 lấy chỗ hai tệp khai báo POS của dòng HT12-CHUAN + KHUNG-ERP để nối mốc cắt ngày (BL-30 · L1-C18) -->

- **Lane 1 đã lấy tạm:** `modules/pos/settings.registry.json`, `modules/pos/bizcity.module.json` (theo lệnh chủ dự án 26/12; giữ chỗ #2829).
- **Lane 1 đã thêm:** hai khoá cuối danh sách: `bizcity.pos.day_cutoff`, `bizcity.pos.day_cutoff_by_shop` (không đổi khoá nào khác).
- **Đã trả:** hai tệp về lại dòng HT12-CHUAN + KHUNG-ERP khi PR mã merge.
- **Chị Thủy cần làm:** gộp `origin/main` vào `feat/danh-muc-quy-trinh`; nếu nhánh có thêm khoá ở hai tệp này thì giữ cả hai phía (chỉ thêm phần tử, không sửa phần tử cũ).
- **Ảnh hưởng nghiệp vụ lane 3:** không đổi định khoản, giá vốn hay kho; máy bán nhận thêm `businessDate` / `dayCutoff`; mặc định 00:00 giữ hành vi cũ.

<!-- [2026-12-26 10:00 PM Johnny Chu - Chu Hoàng Anh] DODU-HINH-THUC — chủ 26/12 "lấy và làm luôn": lane 1 lấy tạm màn độ đủ dữ liệu -->
- **Lần hai, lane 1 lấy tạm:** `modules/pos/web/screens/DoDuDuLieu.tsx` (giữ chỗ #2839), theo lệnh chủ dự án 26/12. Nhánh `feat/danh-muc-quy-trinh` chưa đổi tệp này.
- **Đã thêm:** cột "Theo hình thức" và "Từng ca" ở bảng cửa hàng; dòng tóm tắt kèm tiền theo hình thức. Số tiền lấy từ API độ đủ dữ liệu (#2836), màn không tự cộng lại. Không đổi gì khác trong tệp.
- **Đã trả:** tệp về lại dòng HT12-CHUAN + KHUNG-ERP khi PR mã merge. Chị Thủy gộp `origin/main` vào nhánh trước khi sửa tệp này.

## Ca nghiệm thu riêng của lane

| Ca | Kết quả mong đợi | Nguồn kết quả |
|---|---|---|
| L3-C01 | Nợ 100 triệu, trả 40 triệu: chiều đó còn 60 triệu, chiều ngược lại không đổi, sổ hai bên cân | test |
| L3-C02 | Thủ kho thấy số lượng ở báo cáo kho và HT18; API, dòng tổng, tệp xuất không có giá | test |
