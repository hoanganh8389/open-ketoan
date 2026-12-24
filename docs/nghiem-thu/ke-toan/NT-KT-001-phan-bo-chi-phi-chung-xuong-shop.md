# NT-KT-001 · Phân bổ chi phí chung của HO và chi nhánh xuống shop theo hạng
<!-- [2026-12-16 11:00 AM kiennt] NT-KT-001 — người dùng yêu cầu 16/12: chủ sở hữu được tự duyệt; chi tiết lần chạy thêm thẻ Nguồn chi phí (chứng từ tạo nên số đem chia) (đóng góp) -->
<!-- [2026-12-16 02:30 PM kiennt] NT-KT-001 — người dùng yêu cầu 16/12: lần chạy đã ghi sổ có thẻ Hạch toán (mục 7 #15) (đóng góp) -->
<!-- [2026-12-16 10:30 AM kiennt] NT-KT-001 — sửa: nguồn chia chỉ lấy chứng từ đang ghi sổ, bỏ bút toán đảo (bút toán đảo cũ không mang khoản mục làm chi phí chung phồng gấp nhiều lần trên dev) (đóng góp) -->
<!-- [2026-12-15 02:30 PM kiennt] NT-KT-001 — tạo phiếu (nháp): bộ chạy phân bổ chi phí chung theo trọng số hạng shop (NT-DM-023) — chạy thử, duyệt, ghi sổ có mã lần chạy, đảo khi chạy lại; tỷ lệ ngày, làm tròn, chi nhánh không còn shop; bảng kê, P&L shop / chi nhánh, chi phí theo hạng (đóng góp) -->
<!-- [2026-12-15 06:30 PM kiennt] NT-KT-001 — chốt phiếu theo người dùng (chiều phân tích, dùng đề xuất mục 0), ghi thiết kế đã làm và kết quả chạy (đóng góp) -->
<!-- [2026-12-15 06:10 PM kiennt] NT-KT-001 — test thao tác thực tế: số nguồn đổi báo ở mọi trạng thái, chạy thử lại trong hộp giữ số ngày, mã shop hoa / thường, số ngày theo kỳ (đóng góp) -->
<!-- [2026-12-15 03:25 PM kiennt] NT-KT-001 — khớp tài liệu với bản đã làm: lời từ chối ACC31, tình huống D dùng chấp nhận thay ghi đè, nút Duyệt khoá với người chạy, mục 7 #11; ghi kết quả test giao diện và hai lỗi đã sửa (đóng góp) -->

| | |
|---|---|
| Phân hệ | Kế toán tổng hợp › Cuối kỳ; Kế toán › Báo cáo quản trị |
| Màn hình | **ACC11 "Phân bổ chi phí chung"** (Kế toán › Cuối kỳ) (danh sách lần chạy + chi tiết); 4 báo cáo quản trị (mục 2.5) |
| Bộ phận yêu cầu | Phòng kế toán (kế toán quản trị chạy, kế toán trưởng / giám đốc tài chính duyệt) |
| Ngày tạo | 15/12/2026 |
| Trạng thái | Đã chốt (15/12/2026) — đã làm, chờ nghiệm thu |
| Trụ cột / tiêu chí | không |

Nguồn yêu cầu: tài liệu nghiệp vụ "Phân bổ chi phí theo đơn vị và hạng shop", mục 1–8. Mục 9 (phân bổ theo số thùng, giờ công, ngành hàng, phí dịch vụ HO 136 / 336) **không** thuộc phiếu này.

Phụ thuộc: **NT-DM-023** (hạng shop, trọng số — đã vào dev), **NT-DM-029** (khoản mục trực tiếp / chung, chi phí theo đơn vị — làm cùng nhánh).

## 0. Cần chốt trước khi code

| # | Câu hỏi | Đề xuất | Chốt |
|---|---|---|---|
| 1 | **Cách ghi bút toán.** Tài liệu: Nợ 641 (đơn vị: shop) / Có 641 (đơn vị: chi nhánh) trong **một** bút toán. Lõi hiện gán **một đơn vị cho cả chứng từ** (mọi dòng cùng chi nhánh). | (a) **Đề xuất lõi**: cho dòng bút toán mang đơn vị riêng (bảng sổ cái đã có cột đơn vị trên dòng). Đúng tài liệu nhất, báo cáo theo chi nhánh tự đúng. Phải có ADR, chủ dự án duyệt. Phương án khác: (b) ghi đơn vị nhận vào chiều phân tích của dòng, chứng từ thuộc đơn vị nguồn — không đụng lõi nhưng sổ / báo cáo theo chi nhánh không thấy chi phí đã chuyển; (c) tách hai chứng từ qua tài khoản trung gian — trái "giữ nguyên tài khoản" | **(b)** — người dùng chốt 15/12. Chứng từ thuộc đơn vị nguồn; shop nhận ghi ở chiều phân tích `costUnit` của dòng Nợ, kèm `allocationRun`. Không đụng lõi |
| 2 | Hạng / trọng số **không có ngày hiệu lực** (NT-DM-023 đã chốt), tài liệu yêu cầu có | Lần chạy **chụp lại** shop, hạng, trọng số, đơn vị cha tại lúc chạy; xem lại lần chạy cũ thấy đúng số đã dùng. Không làm ngày hiệu lực | Như đề xuất |
| 3 | Ai được sửa hạng / trọng số: tài liệu là kế toán quản trị sửa, kế toán trưởng duyệt; NT-DM-023 chốt chỉ kế toán trưởng sửa, không duyệt | Giữ như NT-DM-023; phiếu này chỉ thêm bước **duyệt lần chạy** | Như đề xuất |
| 4 | Ngưỡng biến động phải giải trình (chi phí nhận phân bổ của shop so với kỳ trước) | 20%, khai được trong cài đặt; 0 = tắt | 20%, kế toán trưởng khai ở **Thêm ▾ › Ngưỡng biến động** (bảng `cost_allocation_settings`); lần chạy lưu ngưỡng đã dùng |
| 5 | HO phân bổ **thẳng** xuống shop hay **qua** chi nhánh | Thẳng xuống shop (tài liệu: hai cách cùng kết quả). Bảng kê vẫn hiện cột "qua chi nhánh" để đối chiếu | Như đề xuất |
| 6 | Chi phí chung của HO gồm những tài khoản nào | Mọi dòng Nợ 641 / 642 của đơn vị HO có khoản mục loại "Chi phí chung" (NT-DM-029), trừ bút toán phân bổ của chính phiếu này | Như đề xuất, mở rộng cho chi nhánh: nguồn chia = dòng 641 / 642 có khoản mục loại "Chi phí chung" ở mọi đơn vị không phải shop nhận phân bổ (HO, chi nhánh, kho tổng…) |
| 7 | Có cho chạy khi kỳ chưa xong phân bổ TK 242 (ACC31) hoặc còn chi phí chưa gắn đơn vị | Không: từ chối chạy, nêu đủ lý do (tài liệu: ràng buộc cứng) | Như đề xuất |

## 1. Mục đích quản trị
Mọi khoản chi phí trong kỳ đều về đến shop để có **lãi lỗ thực** của từng shop, từng chi nhánh và toàn chuỗi:
- chi phí chung của chi nhánh chia cho các shop thuộc chi nhánh đó;
- chi phí chung của HO chia cho toàn bộ shop trong chuỗi;
- mỗi shop nhận **chi phí chuẩn × trọng số hạng**, với chi phí chuẩn = tổng chi phí chung ÷ Σ trọng số các shop.

Phân bổ là **phân bổ quản trị**: giữ nguyên tài khoản, chỉ chuyển chi phí từ đơn vị cấp trên xuống shop; tổng 641 / 642 trên báo cáo tài chính không đổi. Sau phân bổ, chi phí chung của chi nhánh và HO về 0.

Kế toán quản trị chạy cuối tháng, sau phân bổ TK 242 và trước kết chuyển, khoá sổ. Ban giám đốc dùng P&L shop sau phân bổ để đánh giá shop.

## 2. Phạm vi

**Làm:**
1. **Lần chạy phân bổ** cho một kỳ (tháng). Mỗi lần chạy có **mã lần chạy** (vd `PB-2026-11-01`), trạng thái: `Chạy thử` → `Chờ duyệt` → `Đã duyệt` → `Đã ghi sổ` → (`Đã đảo`).
2. **Chạy thử** (không ghi gì vào sổ):
   - Đọc chi phí chung theo đơn vị × tài khoản × khoản mục (hàm của NT-DM-029).
   - Đọc shop, hạng, trọng số, đơn vị cha (hàm `shopVaTrongSo` của NT-DM-023), **chụp lại** vào lần chạy.
   - Tính cho từng đơn vị cấp trên (mọi cấp chi nhánh, rồi HO) và từng cặp tài khoản × khoản mục: chi phí chuẩn, số của từng shop, làm tròn.
   - Kiểm: tổng phân bổ = tổng chi phí chung của đơn vị nguồn, đến từng đồng.
3. **Duyệt**: kế toán trưởng / giám đốc tài chính duyệt hoặc trả lại có lý do. **Người chạy không tự duyệt** (trừ chủ sở hữu — người dùng chốt 16/12/2026). Shop có chi phí nhận phân bổ biến động vượt ngưỡng (chốt #4) so với kỳ trước phải có dòng giải trình trước khi gửi duyệt.
4. **Ghi sổ** lần chạy đã duyệt: bút toán phân bổ quản trị (mục 6), loại chứng từ riêng "Phân bổ chi phí chung", diễn giải mang mã lần chạy. **Chạy lại** trong kỳ chưa khoá: phải huỷ lần đang ghi sổ bằng **bút toán đảo** (nhập lý do), rồi chạy lần mới. Không sửa tay số phân bổ.
5. **Báo cáo** (đọc từ lần chạy đã ghi sổ của kỳ):
   - **Bảng kê chi tiết phân bổ**: đơn vị nguồn, shop nhận, hạng, trọng số (sau tỷ lệ ngày), tổng trọng số, chi phí chuẩn, số tiền theo tài khoản × khoản mục; xuất Excel.
   - **P&L shop trước / sau phân bổ**: doanh thu, giá vốn, lãi gộp, chi phí trực tiếp, lãi đóng góp, chi phí nhận từ chi nhánh, chi phí nhận từ HO, lãi thuần.
   - **P&L chi nhánh**: cộng P&L các shop thuộc chi nhánh.
   - **Chi phí phân bổ theo hạng shop**: tổng và bình quân một shop của từng hạng theo kỳ.
6. **Lưu vết**: mỗi lần chạy lưu người chạy, người duyệt, thời điểm, lý do đảo, ảnh chụp shop / hạng / trọng số đã dùng.

**Không làm trong phiếu này:**
- Ngày hiệu lực của hạng / trọng số, cây đơn vị theo thời gian (chốt #2).
- Mục 9 tài liệu: tiêu thức số thùng, giờ công, ngành hàng; phí dịch vụ nội bộ 136 / 336.
- Ngân sách – thực tế, chỉ số hiệu quả cửa hàng.

## 3. Khai báo trước
- Cơ cấu tổ chức, hạng và trọng số như NT-DM-023 mục 5 (bỏ BAC-08): Bắc 4 THUONG (BAC-01..04), 2 PLUS (BAC-05, 06), 1 PREMIUM (BAC-07); Nam 3 THUONG (NAM-01..03), 1 PLUS (NAM-04), 2 PREMIUM (NAM-05, 06). Trọng số THUONG 1, PLUS 1,5, PREMIUM 2. KHO-TONG và ONLINE không nhận phân bổ.
- Khoản mục như NT-DM-029 mục 5.
- Kỳ 11/2026 chưa khoá; ACC31 tháng 11 đã ghi sổ đủ; báo cáo "Chi phí chưa gắn đơn vị" tháng 11 không còn dòng.
- Hai người dùng: **KTQT** (kế toán quản trị, quyền chạy) và **KTT** (kế toán trưởng, quyền duyệt). Ngưỡng biến động 20%.

## 4. Các bước thao tác

**Tình huống A — chạy, duyệt, ghi sổ tháng 11 (số của tài liệu)**
1. KTQT mở **Phân bổ chi phí chung**, chọn kỳ 11/2026, bấm **Chạy thử**.
2. Xem bảng kê dự kiến, đối chiếu mục 6.1. Không có bút toán nào trong sổ.
3. Đây là kỳ đầu (không có kỳ trước) → không có dòng phải giải trình. Bấm **Gửi duyệt**.
4. KTQT không có nút **Duyệt** (không có quyền duyệt). Nếu KTT tự chạy thì nút Duyệt bị khoá, rê chuột thấy "Bạn là người chạy lần này — người khác có quyền duyệt mới duyệt được".
5. KTT mở lần chạy, bấm **Duyệt**, rồi **Ghi sổ**.
6. Kiểm bút toán mục 6.3 và báo cáo mục 6.4.

**Tình huống B — chạy lại**
1. Phát hiện thiếu một hoá đơn quảng cáo CN-NAM 2.000.000 (64183, KM-MKT), nhập bổ sung.
2. KTQT mở lần chạy `PB-2026-11-01`, bấm **Huỷ lần chạy**, nhập lý do "Bổ sung hoá đơn quảng cáo CN-NAM". Hệ thống ghi bút toán đảo, lần chạy chuyển **Đã đảo**.
3. Chạy thử lần mới `PB-2026-11-02`: CN-NAM 70.000.000 ÷ 8,5. Duyệt (KTT), ghi sổ.
4. Bảng kê và P&L dùng lần `PB-2026-11-02`; lần 01 vẫn xem được, có bút toán và bút toán đảo.

**Tình huống C — shop mở giữa tháng (dữ liệu riêng, cùng tháng 11)**
1. Như A nhưng BAC-06 (PLUS) **mở ngày 21/11**: ở hộp Chạy thử, mục "Shop mở / đóng giữa kỳ" nhập BAC-06 = 10 ngày → trọng số 1,5 × 10 / 30 = 0,5.
2. Chạy thử, đối chiếu mục 6.5.

**Tình huống D — từ chối chạy**
1. Bỏ ghi một kỳ phân bổ ACC31 tháng 11 → Chạy thử bị từ chối: "Kỳ 11/2026 chưa ghi sổ phân bổ chi phí trả trước / khấu hao (ACC31): <n> thẻ". Ghi lại ACC31.
2. Nhập một phiếu chi HO 64278 có khoản mục trực tiếp shop (chưa chấp nhận) → Chạy thử bị từ chối: "Kỳ 11/2026 còn 1 dòng chi phí chưa gắn đơn vị / sai khoản mục…", chỉ sang thẻ "Chi phí chưa gắn đơn vị". Kế toán trưởng chấp nhận dòng (NT-DM-029 chốt #3) hoặc sửa chứng từ thì chạy được.

## 5. Số liệu đầu vào

**Chi phí tháng 11/2026 (đồng):**

| Đơn vị | Tài khoản | Khoản mục | Loại | Số tiền |
|---|---|---|---|---|
| CN-BAC | 64183 | KM-MKT | Chung | 90.000.000 |
| CN-NAM | 64183 | KM-MKT | Chung | 68.000.000 |
| HO | 64211 | KM-LUONG-QL | Chung | 300.000.000 |
| HO | 64278 | KM-QL-KHAC | Chung | 50.000.000 |
| BAC-01 | 64172 | KM-THUE | Trực tiếp | 30.000.000 |

**Doanh thu, giá vốn tháng 11 của BAC-01** (lấy từ sổ, để kiểm P&L): doanh thu 511 = 500.000.000; giá vốn 632 = 380.000.000.

## 6. Kết quả mong đợi

### 6.1 Chi phí chuẩn (tình huống A)

| Đơn vị nguồn | Shop | Σ trọng số | Chi phí chung | Chi phí chuẩn |
|---|---|---|---|---|
| CN-BAC | BAC-01..07 | 4 + 3 + 2 = 9 | 90.000.000 | 10.000.000 |
| CN-NAM | NAM-01..06 | 3 + 1,5 + 4 = 8,5 | 68.000.000 | 8.000.000 |
| HO – 64211 | 13 shop | 17,5 | 300.000.000 | 17.142.857,14 |
| HO – 64278 | 13 shop | 17,5 | 50.000.000 | 2.857.142,86 |

### 6.2 Số nhận của từng shop (tình huống A)
Mỗi tài khoản × khoản mục làm tròn riêng đến đồng; chênh lệch làm tròn dồn vào shop trọng số lớn nhất, cùng trọng số thì mã nhỏ nhất (**BAC-07**).

| Shop | Hạng | Từ CN (64183) | Từ HO 64211 | Từ HO 64278 | Tổng từ HO | Tổng nhận |
|---|---|---|---|---|---|---|
| BAC-01..04 (mỗi shop) | THUONG | 10.000.000 | 17.142.857 | 2.857.143 | 20.000.000 | 30.000.000 |
| BAC-05, 06 (mỗi shop) | PLUS | 15.000.000 | 25.714.286 | 4.285.714 | 30.000.000 | 45.000.000 |
| BAC-07 | PREMIUM | 20.000.000 | 34.285.715 (+1) | 5.714.285 (−1) | 40.000.000 | 60.000.000 |
| NAM-01..03 (mỗi shop) | THUONG | 8.000.000 | 17.142.857 | 2.857.143 | 20.000.000 | 28.000.000 |
| NAM-04 | PLUS | 12.000.000 | 25.714.286 | 4.285.714 | 30.000.000 | 42.000.000 |
| NAM-05, 06 (mỗi shop) | PREMIUM | 16.000.000 | 34.285.714 | 5.714.286 | 40.000.000 | 56.000.000 |

**Đối chiếu tổng:** Bắc nhận 4×30 + 2×45 + 60 = 270.000.000; Nam nhận 3×28 + 42 + 2×56 = 238.000.000; cộng **508.000.000** = 90 + 68 + 300 + 50 triệu. 64211: 300.000.000 đúng đồng; 64278: 50.000.000 đúng đồng.

### 6.3 Bút toán (tình huống A, theo phương án chốt #1)
Một chứng từ "Phân bổ chi phí chung" cho mỗi đơn vị nguồn, diễn giải "PB-2026-11-01 — phân bổ chi phí chung <đơn vị> 11/2026":

| Chứng từ | Nợ | Đơn vị dòng Nợ | Có | Đơn vị dòng Có | Số tiền |
|---|---|---|---|---|---|
| CN-BAC | 64183 | BAC-01..04 (4 dòng) | | | 10.000.000 / dòng |
| | 64183 | BAC-05, 06 (2 dòng) | | | 15.000.000 / dòng |
| | 64183 | BAC-07 | | | 20.000.000 |
| | | | 64183 | CN-BAC | 90.000.000 |
| CN-NAM | 64183 | NAM-01..06 | 64183 | CN-NAM | 68.000.000 (8 / 8 / 8 / 12 / 16 / 16 triệu) |
| HO | 64211 | 13 shop (số ở 6.2) | 64211 | HO | 300.000.000 |
| | 64278 | 13 shop (số ở 6.2) | 64278 | HO | 50.000.000 |

Mọi dòng mang khoản mục của dòng nguồn và mã lần chạy. "Đơn vị dòng" ở bảng trên là chiều phân tích `costUnit` (chốt #1): tính theo đơn vị chịu chi phí, số dư 641 / 642 của CN-BAC, CN-NAM, HO trong kỳ về **0**, BAC-01 nhận 40.000.000. Sổ theo chi nhánh của lõi vẫn thấy cả bút toán ở đơn vị nguồn. Tổng 641 / 642 toàn công ty không đổi.

### 6.4 Báo cáo (tình huống A)

**P&L shop BAC-01, tháng 11/2026:**

| Chỉ tiêu | Trước phân bổ | Sau phân bổ |
|---|---|---|
| Doanh thu | 500.000.000 | 500.000.000 |
| Giá vốn | 380.000.000 | 380.000.000 |
| Lãi gộp | 120.000.000 | 120.000.000 |
| Chi phí trực tiếp | 30.000.000 | 30.000.000 |
| **Lãi đóng góp** | 90.000.000 | 90.000.000 |
| Chi phí nhận từ chi nhánh | — | 10.000.000 |
| Chi phí nhận từ HO | — | 20.000.000 |
| **Lãi thuần** | 90.000.000 | **60.000.000** |

**Chi phí phân bổ theo hạng, tháng 11/2026:**

| Hạng | Số shop | Tổng nhận | Bình quân 1 shop |
|---|---|---|---|
| THUONG | 7 | 4×30 + 3×28 = 204.000.000 | 29.142.857 |
| PLUS | 3 | 2×45 + 42 = 132.000.000 | 44.000.000 |
| PREMIUM | 3 | 60 + 2×56 = 172.000.000 | 57.333.333 |
| Cộng | 13 | 508.000.000 | |

**P&L chi nhánh Bắc:** cộng 7 shop BAC; dòng "Chi phí nhận từ chi nhánh" = 90.000.000, "Chi phí nhận từ HO" = 180.000.000 (= 350.000.000 × 9 / 17,5, khớp cột "qua chi nhánh" của bảng kê).

### 6.5 Tình huống C — BAC-06 mở 21/11
- Bắc: Σ trọng số = 4 + 1,5 + 0,5 + 2 = **8**; chi phí chuẩn 90.000.000 / 8 = 11.250.000 → THUONG 11.250.000, BAC-05 16.875.000, **BAC-06 5.625.000**, BAC-07 22.500.000.
- HO (gộp 350.000.000 để dễ đối chiếu): Σ = 16,5; chi phí chuẩn 21.212.121,21 → THUONG 21.212.121, PLUS 31.818.182, BAC-06 10.606.061, PREMIUM 42.424.242, **BAC-07 42.424.244** (nhận +2 làm tròn). Tổng đúng 350.000.000.

### 6.6 Tình huống B — chạy lại
- Bút toán đảo đủ các dòng của `PB-2026-11-01`, cùng kỳ, diễn giải có lý do.
- `PB-2026-11-02`: CN-NAM chi phí chuẩn 70.000.000 / 8,5 = 8.235.294,12 → THUONG 8.235.294, NAM-04 12.352.941, NAM-05 16.470.589 (+1), NAM-06 16.470.588; tổng 70.000.000.

**Sai số làm tròn chấp nhận:** 0đ ở tổng mỗi tài khoản × khoản mục × đơn vị nguồn; từng shop lệch tối đa theo quy tắc dồn làm tròn.

## 7. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Chi nhánh có chi phí chung nhưng không còn shop hoạt động trong kỳ (vd CN-TRUNG 5.000.000) | Cảnh báo trên bảng kê, không chia tại chi nhánh; chuyển 5.000.000 vào phần của HO, chia toàn chuỗi; dòng bút toán Có ghi ở CN-TRUNG |
| 2 | Chi nhánh nhiều cấp (chi nhánh cấp 1 → cấp 2 → shop) | Chi phí của mỗi cấp chia cho toàn bộ shop thuộc cấp đó, cùng công thức |
| 3 | Shop đổi hạng giữa tháng | Lấy hạng tại thời điểm chạy (đã chụp lại), như chốt #2 |
| 4 | Shop chuyển chi nhánh giữa tháng | Lấy chi nhánh tại thời điểm chạy |
| 5 | Shop đóng giữa tháng | Trọng số × số ngày hoạt động / số ngày trong tháng (giống tình huống C); số ngày nhập lúc chạy thử, từ 0 tới số ngày của kỳ (quá thì báo "Số ngày hoạt động của BAC-06 phải là số nguyên từ 0 tới 30 (kỳ 11/2026 có 30 ngày)"); mã shop gõ hoa hay thường đều nhận |
| 6 | Người chạy duyệt lần chạy của chính mình | Màn khoá nút Duyệt, có gợi ý; gọi API thì chặn: "Người chạy không tự duyệt lần chạy của mình (trừ chủ sở hữu)". Chủ sở hữu (vai trò owner) tự chạy thì tự duyệt được |
| 14 | Kế toán cần biết số đem chia của một đơn vị đến từ chứng từ nào | Chi tiết lần chạy có thẻ **Nguồn chi phí**: từng chứng từ đang ghi sổ (không gồm bút toán đảo) của các nguồn, số chứng từ, ngày, diễn giải, TK, khoản mục, số tiền, "Chia tại …" hoặc lý do không chia; bấm đúp mở bút toán |
| 15 | Lần chạy đã ghi sổ, kế toán cần xem bút toán đã sinh | Chi tiết lần chạy có thẻ **Hạch toán** (chỉ hiện khi đã có bút toán): mọi dòng bút toán của các chứng từ `PB-…/<đơn vị nguồn>` — ngày, số bút toán (bấm mở), số chứng từ, TK, đơn vị chi phí, khoản mục, Nợ, Có, trạng thái. Lần đã huỷ hiện cả bút toán gốc (Đã đảo) và bút toán đảo |
| 7 | Gửi duyệt khi còn shop biến động vượt ngưỡng chưa giải trình | Chặn, nêu tên shop, % biến động |
| 8 | Chạy thử khi kỳ đã có lần chạy đang ghi sổ | Chặn: "Kỳ 11/2026 đã có PB-2026-11-01 đang ghi sổ — huỷ lần đó trước" |
| 9 | Huỷ lần chạy khi kỳ đã khoá | Chặn bởi khoá kỳ (lời báo khoá kỳ sẵn có) |
| 10 | Sửa tay số phân bổ một shop | Không có ô sửa; muốn đổi phải sửa hạng / trọng số rồi chạy lại |
| 11 | Đơn vị nguồn không có chi phí chung trong kỳ | Bỏ qua đơn vị đó: không có dòng trên bảng kê, không lập chứng từ |
| 12 | Bỏ ghi sổ / nhập thêm chứng từ chi phí sau khi lần chạy đã ghi sổ | Cho bỏ ghi / nhập; lần chạy hiện cảnh báo "Số nguồn đã đổi sau khi ghi sổ — cần huỷ và chạy lại". Lần chạy chưa ghi sổ (chạy thử / chờ duyệt / đã duyệt) cũng hiện cảnh báo ngay khi mở, nút Gửi duyệt / Duyệt / Ghi sổ bị khoá; máy chủ từ chối cả ba: "Chi phí chung kỳ … đã đổi sau khi chạy … — …". Nút **Chạy thử lại** trong hộp tính lại, giữ kỳ và số ngày đã nhập, xoá lời trả lại cũ |
| 13 | Toàn chuỗi không có shop nào nhận phân bổ | Từ chối chạy, nêu lý do |

## 8. Thiết kế đã làm
- **Migration 0252** `db/migrations/0252_phan_bo_chi_phi_chung.sql` (0250, 0251 đã có trên dev). Gồm:
  - `allocation_runs`: mã, kỳ, trạng thái, ngưỡng đã dùng, ảnh chụp đơn vị, nguồn, cảnh báo, biến động, giải trình, số ngày hoạt động, người chạy / duyệt / ghi sổ / đảo, lý do. Mỗi kỳ một lần còn hiệu lực.
  - `allocation_run_lines`.
  - `cost_allocation_settings`: ngưỡng biến động.
  - `cost_allocation_exceptions` (NT-DM-029).
  - Cần dấu duyệt của chủ dự án (SC-SIG-1).
- **Tính toán**: hàm thuần `apps/api/src/phan-he/ke-toan/phan-bo-tinh.ts`, test bằng đúng các bảng mục 6. Phép chia dùng số nguyên nên không lệch đồng nào.
- **Lần chạy, ghi sổ, báo cáo**: `apps/api/src/phan-he/ke-toan/phan-bo-chi-phi.ts`.
  - Ghi sổ qua cửa ghi sổ sẵn có của lõi (`eventStore`, như khấu hao), loại chứng từ `cost_allocation`.
  - Mỗi đơn vị nguồn một chứng từ, khoá `cost_allocation:<mã lần chạy>:<đơn vị nguồn>`, số `<mã lần chạy>/<đơn vị nguồn>`, ngày cuối kỳ.
  - Huỷ lần chạy đã ghi sổ: đảo mọi bút toán, chứng từ chuyển trạng thái huỷ.
- **Ghi sổ** do người có quyền duyệt bấm (sau khi duyệt), như tình huống A bước 5.
- **Số ngày hoạt động** (tình huống C, mục 7 #5): cơ cấu tổ chức chưa có ngày mở / đóng cửa hàng, nên nhập ở hộp Chạy thử theo từng shop và lưu vào lần chạy.
- **API** (mọi lệnh ghi đi qua defineAction):
  - Xem: `GET /api/v1/ke-toan/phan-bo-chi-phi` (danh sách, tham số kỳ `ky`), `GET /api/v1/ke-toan/phan-bo-chi-phi/:id` (bảng kê), `GET /api/v1/ke-toan/phan-bo-chi-phi/bao-cao` (tham số `ky`, `run`).
  - Lệnh: `POST /api/v1/ke-toan/phan-bo-chi-phi/chay-thu`, `POST /api/v1/ke-toan/phan-bo-chi-phi/giai-trinh`, `POST /api/v1/ke-toan/phan-bo-chi-phi/gui-duyet`, `POST /api/v1/ke-toan/phan-bo-chi-phi/duyet`, `POST /api/v1/ke-toan/phan-bo-chi-phi/tra-lai`, `POST /api/v1/ke-toan/phan-bo-chi-phi/ghi-so`, `POST /api/v1/ke-toan/phan-bo-chi-phi/huy`, `POST /api/v1/ke-toan/phan-bo-chi-phi/cai-dat`.
  - Quyền `ke-toan:allocation-read` / `-chay` / `-duyet`.
- **Web**: `apps/web/src/phan-he/ke-toan/phan-bo-chi-phi/PhanBoChiPhiPage.tsx`, khuôn MH11, chữ qua `t()` (khoá `ketoan:cost_alloc.*`), bảng xuất Excel bằng nút Excel.
  - Thẻ: Lần chạy (chi tiết = bảng kê), Chi phí chưa gắn đơn vị, Chi phí theo đơn vị, Báo cáo (P&L shop, P&L chi nhánh, theo hạng).
- **Không đụng lõi.** Hai việc cần đề xuất lõi (A):
  1. Thêm `cost_allocation` vào danh sách loại chứng từ của lõi (`DOC_TYPES`) và vào nhóm chứng từ hệ thống tự lập, như `depreciation`: không huỷ qua đề xuất huỷ, không so số nguồn ở chẩn đoán. Hiện mã ép kiểu (cột `doc_type` của sổ không chặn). Chi tiết lần chạy cảnh báo khi chứng từ phân bổ bị huỷ ngoài màn ACC11.
  2. Bút toán đảo của lõi (`ledgerService.reverse`) **không chép chiều phân tích** (`dims`) của dòng gốc. Ảnh hưởng mọi báo cáo theo khoản mục / bộ phận / hợp đồng, không riêng phiếu này. Báo cáo ACC11 đọc số từ lần chạy nên không bị ảnh hưởng.
- **Silk**: chưa tra được (máy chưa có `../bizcity-platform` bản có Silk); ghi `NOT_FOUND` vào PR như đặc tả 14/12.

## 9. Kết quả chạy
| | |
|---|---|
| Ngày chạy | 15/12/2026 (local, DB test) |
| Bản code (commit) | nhánh `feat/nt-kt-001-phan-bo-chi-phi-chung` (chưa commit) |
| Test tự động | `apps/api/test/nt-kt-001-phan-bo-chi-phi-chung.test.ts`: 16 / 16 đạt (8 ca hàm thuần, 8 ca trên sổ) |
| Tiêu chí lên mức | không |

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| 6.1 chi phí chuẩn | 10.000.000 / 8.000.000 / 17.142.857,14 / 2.857.142,86 | như mong đợi | 0 | |
| 6.2 số từng shop, BAC-07 +1 / −1 | tổng 508.000.000 | 508.000.000; BAC-07 34.285.715 / 5.714.285 | 0 | |
| 6.3 bút toán | 3 chứng từ, nguồn về 0 | 3 chứng từ; CN-BAC, CN-NAM, HO về 0 theo `costUnit` | 0 | theo chốt #1 |
| 6.4 P&L BAC-01 | lãi thuần 60.000.000 | 60.000.000 | 0 | |
| 6.4 theo hạng | 204 / 132 / 172 triệu; bình quân 29.142.857 / 44.000.000 / 57.333.333 | như mong đợi | 0 | |
| 6.4 P&L chi nhánh Bắc | nhận CN 90.000.000, HO 180.000.000 | như mong đợi | 0 | |
| 6.5 tình huống C | BAC-06 5.625.000; BAC-07 42.424.244 (+2) | như mong đợi | 0 | |
| 6.6 tình huống B | đảo 3 bút toán; NAM-05 16.470.589 | như mong đợi | 0 | |
| D | từ chối khi còn chi phí chưa gắn đơn vị | "Kỳ 12/2026 còn 1 dòng chi phí chưa gắn đơn vị…" | 0 | |
| Mục 7 #1, #2, #6, #7, #8, #12, #13 | như bảng mục 7 | như mong đợi | 0 | |
| Test giao diện (local, 15/12) | đi đủ luồng: cơ cấu → hạng → khoản mục → phiếu chi → chưa gắn đơn vị → chạy thử → gửi duyệt → duyệt → ghi sổ → báo cáo → huỷ → chạy lại có số ngày | đúng số tính tay (77.000.000); bút toán 3 chứng từ ngày cuối kỳ; huỷ thì sổ về 0; BAC-02 15 / 30 ngày → trọng số 0,75 | 0 | Sửa trong lúc test: nút Duyệt khoá với người chạy (trước chỉ báo lỗi sau khi bấm); hộp lý do Huỷ / Trả lại không còn hiện lời báo cũ; báo cáo theo hạng xếp theo trọng số |
| Test thao tác thực tế (local, 15/12) | nhập thêm phiếu lương sau khi gửi duyệt; trả lại, chạy lại; kỳ 12 có biến động, giải trình rồi bấm Gửi duyệt ngay; mã shop viết thường; số ngày quá tháng; báo cáo kỳ chưa ghi sổ | KTT không còn duyệt nhầm lần chạy cũ; kỳ 12 NAM-01 10 / 31 ngày → trọng số 0,645, tổng 30.000.000, báo cáo khớp | 0 | Sửa: (1) số nguồn đổi chỉ bị phát hiện lúc Ghi sổ, KTT đã duyệt số cũ → nay cảnh báo và khoá nút ở mọi trạng thái; (2) chạy lại vẫn hiện "Đã bị trả lại…" → xoá khi chạy lại; (3) "bac-01" bị từ chối → nhận cả chữ thường; (4) số ngày 31 cho tháng 30 ngày lọt qua, quá 31 thì lời báo kỹ thuật → giới hạn theo kỳ, lời báo rõ; (5) bấm Gửi duyệt khi con trỏ còn ở ô giải trình thì lưu và gửi tranh nhau → Gửi duyệt lưu giải trình trước; (6) thêm nút Chạy thử lại trong hộp, giữ số ngày; (7) nút chạy thử trên danh sách theo khuôn MH11 (Thêm, ▾ Ngưỡng), chữ trùng dùng lại khoá chung, thêm cụm từ vào bảng PHASE-047 |

## 10. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 11. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 15/12/2026 | Tạo phiếu (nháp) từ tài liệu "Phân bổ chi phí theo đơn vị và hạng shop" mục 1–8 |
| 15/12/2026 | Chốt: chiều phân tích (#1), các mục khác theo đề xuất. Làm xong, ghi thiết kế đã làm (migration 0252, ACC11) và kết quả chạy |
| 15/12/2026 | Khớp tài liệu với bản đã làm (lời từ chối ACC31, tình huống D, mục 7 #6, #11); thêm kết quả test giao diện và các sửa trong lúc test |
| 15/12/2026 | Test thao tác thực tế: mục 7 #5, #12 bổ sung giới hạn số ngày, cảnh báo số nguồn đổi trước khi ghi sổ, nút Chạy thử lại |
| 16/12/2026 | Đổi số migration 0251 → 0252 và mã phiếu khoản mục NT-DM-028 → NT-DM-029 (trùng với phần giá bán tự động đã vào dev) |
| 16/12/2026 | Test dữ liệu lớn (38 shop, 967 chứng từ, 3 kỳ): đối chiếu độc lập khớp; sửa 3 lỗi nhỏ — thứ tự shop ở DM21, tên thẻ khi đổi tài khoản, lỗi hiện lặp trong hộp thoại |
| 16/12/2026 | Sửa lỗi gặp trên dev: chi phí theo đơn vị / nguồn chia cộng cả chứng từ đã đảo và bút toán đảo. Bút toán đảo lập trước PHASE-044 B5 (11/12) không mang khoản mục, nên mỗi lần ACC31 ghi lại tháng làm chi phí chung tăng thêm một lần số và "chưa phân loại" âm tương ứng. Nay chỉ lấy chứng từ đang ghi sổ, không phải bút toán đảo (như thẻ "Chi phí chưa gắn đơn vị"); thêm test |
| 16/12/2026 | Người dùng yêu cầu: chủ sở hữu được tự duyệt lần chạy (mục 2.3, mục 7 #6); chi tiết lần chạy thêm thẻ Nguồn chi phí (mục 7 #14). Thêm test |
| 16/12/2026 | Người dùng yêu cầu: lần chạy đã ghi sổ có thẻ Hạch toán (mục 7 #15). Thêm test. Màn nhớ kỳ và thẻ đang chọn trong phiên — F5 giữ nguyên kỳ (mặc định vẫn là tháng trước) |
