# NT-DM-030 · Giá bán tự động theo đơn vị nhiều cấp (Miền / Vùng / Tỉnh / Chi nhánh) + ghi chú bảng tự động đúng công thức
<!-- [2026-12-23 10:46 AM Võ Hoàng] NGHIEM-THU — tạo phiếu theo góp ý 23/12, chốt cùng ngày (đóng góp) -->

| | |
|---|---|
| Phân hệ | Danh mục (bảng giá bán) · Bán hàng (máy bán đọc giá) |
| Màn hình | DM14 Bảng giá bán (Cài đặt chung · Phạm vi giá bán tự động; cột Ghi chú bảng tự động) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 23/12/2026 |
| Trạng thái | Chờ nghiệm thu (chốt 23/12/2026) |

## 1. Yêu cầu

1. Bảng `TU-DONG` ở máy local ghi chú *"Giá bán cố định — phần mềm tự ghi: giá vốn × (1 + % lãi) × (1 + thuế bán ra), làm tròn gần nhất 500 đ"*, còn trên UAT ghi *"Phần mềm tự ghi: giá vốn × (1 + % lãi) × (1 + thuế), làm tròn lên 1.000 đ"*.
   - **Nguyên nhân:** ghi chú chỉ được ghi **một lần lúc tạo bảng**.
   - Bảng trên UAT tạo ngày 12/12 theo công thức đầu tiên (làm tròn lên 1.000 đ).
   - Ngày 14/12 công thức đổi sang làm tròn gần nhất 500 đ, nhân thuế bán ra (NT-DM-025). Giá đã tính theo công thức mới nhưng ghi chú không đổi theo.
2. Phạm vi "Giá theo chi nhánh" (NT-DM-028) chỉ nhận đơn vị có tên cấp đúng chữ **"Chi nhánh"** — cứng quá. Miền, Vùng, Tỉnh… cũng cần có bảng giá riêng.

## 2. Chốt (23/12/2026)

| # | Câu hỏi | Chốt |
|---|---|---|
| 1 | Cấp nào có bảng giá riêng | **Tích nhiều cấp** theo tên cấp ở DM16 Sơ đồ tổ chức (vd Miền + Tỉnh). Mỗi đơn vị đang dùng ở cấp đã tích có một bảng `TU-DONG-<mã>` |
| 2 | Cấp lồng nhau | Shop dùng bảng của đơn vị **gần nhất phía trên**. Không thuộc đơn vị nào thì dùng bảng toàn quốc `TU-DONG` |
| 3 | Gốc giá của một đơn vị | Như NT-DM-028: giá nhập NCC của đơn vị và các đơn vị bên dưới → cấp trên → Công ty → giá vốn bình quân. **Không gộp nhánh con đã có bảng riêng** (vd bảng Miền Bắc không lấy giá nhập của Tỉnh Lào Cai khi Tỉnh được tích) |
| 4 | Dữ liệu cũ | Đang "Giá theo chi nhánh" thì tự thành "Giá theo đơn vị" với cấp **Chi nhánh** — không đổi giá |
| 5 | Ghi chú bảng tự động | Mỗi lần ghi lại giá: ghi chú là câu **phần mềm từng tự ghi** thì thay bằng câu của công thức đang chạy. Ghi chú kế toán tự gõ thì giữ nguyên |

Công thức không đổi: **làm tròn (giá làm gốc × hệ số quy đổi × (1 + % lãi) × (1 + thuế bán ra)) đến 500 đ gần nhất.**

## 3. Thay đổi

| # | Chỗ | Trước | Sau |
|---|---|---|---|
| 1 | DM14 · Phạm vi giá bán tự động | ○ Một giá toàn quốc ○ Giá theo chi nhánh. Bấm là đổi ngay | ○ Một giá toàn quốc ○ **Giá theo đơn vị** — ở các cấp: ☐ Miền ☐ Tỉnh ☐ Chi nhánh… (lấy từ tên cấp DM16 có đơn vị con, kèm số đơn vị). Nút **Áp dụng** có hỏi lại, nút **Huỷ thay đổi**. **ⓘ Ví dụ** (rê chuột) giải thích hai lựa chọn bằng số cụ thể |
| 2 | API `PUT /api/v1/catalog/price-lists/auto-scope` | `{ scope }` | `{ scope, levels? }`. Không gửi `levels` thì giữ cấp đang lưu. Cấp chưa có đơn vị đang dùng nào thì từ chối, ghi rõ tên cấp |
| 3 | Lưu cài đặt | `price_lists.auto_scope` | Thêm `price_lists.auto_levels text[]` (migration **0266**); nhật ký trước / sau có cả cấp |
| 4 | Danh sách bảng giá | `autoScope` | Thêm `autoLevels` trên bảng toàn quốc |
| 5 | Hộp kết quả / cảnh báo | "CN HN28 · …" | Ghi theo tên cấp: "Tỉnh LC30 · …", "Miền MB30: giá nhập NCC … chênh …" |
| 6 | Ghi chú bảng tự động | Ghi một lần lúc tạo | Toàn quốc: *"Giá bán cố định — phần mềm tự ghi: giá vốn × (1 + % lãi) × (1 + thuế bán ra), làm tròn gần nhất 500 đ"*. Bảng đơn vị: *"Giá bán cố định của Tỉnh LC30 — phần mềm tự ghi: giá nhập NCC của tỉnh (chưa có thì cấp trên, Công ty, giá vốn bình quân) × …"*. Migration 0266 sửa luôn ghi chú cũ của bảng toàn quốc |

Không đổi: công thức giá, thứ tự lấy giá ở máy bán (khung nhìn `branch_prices` 0251 vốn chọn bảng của đơn vị gần nhất ở mọi cấp), bảng giá công ty / chi nhánh khai tay, sổ cái.

## 4. Cách kiểm tra

Test tự động: `apps/api/test/nt-dm-030-gia-tu-dong-theo-cap.test.ts` (T1–T5), `nt-dm-028-gia-tu-dong-theo-chi-nhanh.test.ts` (cấp Chi nhánh như cũ), `apps/web/src/features/catalog/KetQuaGiaTuDong.test.tsx`.

Ví dụ: Sữa A, ĐVT Hộp, lãi 20%, thuế 8%. Cây:
- Công ty → Miền Bắc → Tỉnh Lào Cai → shop Lào Cai;
- Miền Bắc → shop Hà Nội (thẳng dưới Miền);
- Công ty → Miền Nam → shop TP.HCM;
- shop Online thẳng dưới Công ty.

MH38 Bảng giá mua: 100.000 khai cho Miền Bắc; 110.000 cho Tỉnh Lào Cai; 90.000 cấp Công ty.

| # | Bước | Kết quả mong đợi |
|---|---|---|
| 1 | DM14 rê chuột **ⓘ Ví dụ** | Giải thích một giá toàn quốc / giá theo đơn vị, có ví dụ 129.500 / 142.500 |
| 2 | Chọn **Giá theo đơn vị**, tích **Miền + Tỉnh**, Áp dụng | Có bảng `TU-DONG-<Miền Bắc>`, `TU-DONG-<Miền Nam>`, `TU-DONG-<Lào Cai>`. Shop Lào Cai **142.500** (bảng Tỉnh), shop Hà Nội **129.500** (bảng Miền Bắc), shop TP.HCM **116.500** (Miền Nam chưa khai → Công ty 90.000), shop Online **142.500** (toàn quốc, cao nhất mọi nơi) |
| 3 | Tích thêm một cấp DM16 chưa có đơn vị nào (vd Vùng) | Báo *Chưa có đơn vị đang dùng nào ở cấp "Vùng"…*, cài đặt giữ nguyên |
| 4 | Bỏ tích **Tỉnh**, Áp dụng | Bảng Lào Cai hết Đang dùng. Shop Lào Cai về bảng Miền Bắc. Bảng Miền giờ gộp cả giá nhập Lào Cai (cao nhất 110.000) → shop Lào Cai và Hà Nội **142.500**. Tích lại thì dùng lại bảng cũ |
| 5 | Xem cột Ghi chú các bảng tự động | Toàn quốc ghi đúng câu "làm tròn gần nhất 500 đ"; bảng đơn vị ghi "Giá bán cố định của Miền … / Tỉnh …" |
| 6 | Sửa ghi chú một bảng tự động thành chữ tự gõ, bấm Cập nhật giá tự động | Ghi chú tự gõ giữ nguyên; ghi chú kiểu cũ ("làm tròn lên 1.000 đ") đổi sang câu đúng |
| 7 | Đơn vị đang "Giá theo chi nhánh" trước bản này | Sau cập nhật hiện **Giá theo đơn vị — Chi nhánh**, giá không đổi |
