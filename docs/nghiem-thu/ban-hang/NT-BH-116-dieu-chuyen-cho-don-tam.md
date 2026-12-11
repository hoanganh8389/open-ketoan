# NT-BH-116 · Màn điều chuyển cho đơn tạm (BH28)
<!-- [2026-12-11 01:38 PM Võ Hoàng] NGHIEM-THU — NT-BH-116: phiếu theo chốt C3 rà soát bot 09/12 (docs123/ot-chuong/06-RA-SOAT-BOT-09-12.md §3) (đóng góp) -->
<!-- [2026-12-11 02:12 PM Võ Hoàng] NGHIEM-THU — NT-BH-116: Hoàng chốt 4 câu 11/12 — số ngày dự trữ thành cài đặt, kho tổng qua KHO01, đã giữ = 0 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — module `pos`, màn mới **BH28 Điều chuyển cho đơn tạm**; dùng KHO04 đề nghị điều chuyển, KHO01 phiếu chuyển kho |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt C3 ngày 09/12/2026 (làm màn ngay) |
| Ngày tạo | 11/12/2026 |
| Trạng thái | **Đang làm** (chưa đẩy, chờ gộp PR giữ chỗ) |
| Liên quan | [NT-BH-109](NT-BH-109-don-online.md), [NT-BH-114](NT-BH-114-hen-lai-don-online.md) (giờ hẹn), [NT-BH-080](NT-BH-080-chi-nhanh-nhan-theo-co-cau.md) (KHO04 chỉ đi lên cấp trên / cùng cấp) |
| Trụ cột / tiêu chí | Sau công tắc đơn online. Một action đọc `pos.transfer.suggest` (quyền `pos:report`). Một cài đặt mới `bizcity.pos.transfer_reserve_days` (0–30, mặc định 5; ô ở BH17). Không migration, không quyền mới. Màn chỉ gợi ý, lập phiếu vẫn qua KHO04 / KHO01 |

## 1. Hiện trạng

Đơn online tạm dồn vào cửa hàng thiếu hàng. Không có chỗ xem trong 3–10 giờ tới cửa hàng nào thiếu, lấy từ đâu.

## 2. Cách làm

1. `GET /api/v1/m/pos/transfer-suggest?hours=3|5|7|10&coverDays=0..30&branch=`. Bỏ trống `coverDays` → lấy cài đặt **"Số ngày dự trữ khi điều chuyển"** (BH17 khối ⑦, khoá `bizcity.pos.transfer_reserve_days`, mặc định 5). Ô trên màn BH28 chỉ đổi cho lần xem đó.
2. Mỗi dòng cửa hàng × mã: **đơn tạm** (đơn Mới / Đã xác nhận đến hạn trong khung, quy về ĐVT gốc theo tỉ lệ bảng giá), **bán 7 ngày**, **dự trữ** = ⌈bán 7 ngày ÷ 7 × số ngày dự trữ⌉, **cần** = đơn tạm + dự trữ, **đang có** (tồn kho bán), **thiếu**.
3. **Nguồn**: chi nhánh khác có dư = đang có − đơn tạm của nó − dự trữ của nó (> 0). Kho tổng trước, rồi dư nhiều trước; chia phần thiếu lần lượt; phần không bù được = "chưa đủ nguồn".
4. `byHorizon`: số đơn và số dòng thiếu cho từng khung 3/5/7/10 giờ (nút trên màn).
5. Màn BH28: chọn khung, lọc cửa hàng, số ngày dự trữ, "chỉ dòng thiếu". Bấm dòng → hộp nguồn sửa được số lượng:
   - nguồn cửa hàng → **Lập đề nghị điều chuyển** (POST KHO04, Chờ duyệt);
   - nguồn kho tổng → link **KHO01 phiếu chuyển kho** (KHO04 trả 400 `DNDC_TO_NOT_ALLOWED` khi kho tổng → cửa hàng con).

**Hoàng chốt 11/12:**
- **Đã giữ = 0 — đơn tạm là nhu cầu.** Máy bán **không giữ tồn** cho đơn online: đơn Mới / Đã xác nhận chưa trừ tồn (chỉ trừ lúc Hoàn tất). Vì vậy SL đơn tạm cộng thẳng vào "Cần"; "Tồn" là tồn kho bán thật lúc mở màn, không trừ phần nào "đã giữ".
- **Dự trữ** = bán bình quân 1 ngày (7 ngày gần nhất) × N ngày, N = cài đặt `bizcity.pos.transfer_reserve_days` (mặc định 5, 0 = không dự trữ), áp cho cả cửa hàng nhận và nơi xuất.
- **Kho tổng → cửa hàng con đi bằng KHO01** (phiếu chuyển kho); KHO04 giữ luật NT-BH-080 (chỉ lên cấp trên / sang cùng cấp), không sửa.
- Hạn của đơn = giờ hẹn (NT-BH-114), không có thì giờ tạo; đơn quá hạn luôn tính.

## 3. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Công tắc tắt → 403; khung giờ ngoài 3/5/7/10 → 400 | ✅ 11/12 |
| T2 | Không truyền `coverDays` → theo cài đặt (5); đặt cài đặt = 0 → dự trữ 0, cần 350, thiếu 327; BH17 đọc được hai ô số. CH02 đơn Vỉ 30 + Quả 50 (= 350 Quả), bán 7 ngày 7 → dự trữ 5, cần 355, có 23, thiếu 332; nguồn kho tổng CN01 (dư 500, lấy 332) rồi CH03 (dư 180); đơn hẹn +8 giờ chỉ vào khung 10 giờ (thiếu 1327, chưa đủ nguồn 647); `byHorizon` đúng | ✅ 11/12 |
| T3 | Lập đề nghị KHO04 CH03 → CH02 thành công; kho tổng → cửa hàng con qua KHO04 → 400 `DNDC_TO_NOT_ALLOWED` (màn dẫn sang KHO01) | ✅ 11/12 |

Test `apps/api/test/nt-bh-116-dieu-chuyen-cho-don-tam.test.ts` 3/3; `modules/pos/test/nt-bh-116-dieu-chuyen.test.ts` 4/4 (thử trên máy local).

## 4. Chờ chốt

- Đã chốt 11/12 (§2). Không còn câu chờ.
