# NT-BH-080 · Đề nghị điều chuyển — "Gửi tới chi nhánh" theo cơ cấu tổ chức (DM16)
<!-- [2026-12-02 05:18 PM Võ Hoàng] NGHIEM-THU — NT-BH-080: tạo phiếu, Đã chốt (Hoàng 02/12): chi nhánh nhận của KHO04 lấy cấp trên theo cơ cấu tổ chức DM16 (unit_parent_id), khung nhìn bizcity_read.branches thêm cột unit_parent_code (đóng góp) -->

| | |
|---|---|
| Phân hệ | Kho — module `de-nghi-dieu-chuyen` (KHO04 Đề nghị điều chuyển, máy bán "Tạo phiếu đề nghị điều chuyển") |
| Mục được giao | Sửa lỗi của [NT-BH-056](NT-BH-056-de-nghi-dieu-chuyen.md): ô **Gửi tới chi nhánh** thiếu cửa hàng cùng cấp |
| Bộ phận yêu cầu | Bán hàng / Kho (Hoàng) |
| Ngày tạo | 02/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng chốt 02/12/2026 hướng sửa ở §3 |
| Căn cứ | NT-BH-056 §1 (chuyển về chi nhánh cha hoặc cửa hàng cùng cha); cơ cấu tổ chức một bảng `branches` (migration 0173 / 0174, màn DM16): cha = `branches.unit_parent_id`; [BIZCITY-DATA §8](../../contracts/BIZCITY-DATA-v1.md) (mở cột khung nhìn đọc, chỉ thêm cột cuối) |
| Trụ cột / tiêu chí | không đổi mức trụ cột |

## 1. Hiện trạng (đã xác minh trên máy local)

- DM16 đặt CN02 và CN03 cùng dưới CN01 (`unit_parent_id` = CN01).
- Cột cũ `branches.parent_id` (phân cấp kho tổng mua hàng / tồn max của MH17, tự tính) chỉ CN02 có cha CN01; CN03 không có.
- Module đọc `bizcity_read.branches.parent_code` — khung nhìn 0044 lấy theo `parent_id` → máy bán CN02 mở "Gửi tới chi nhánh" chỉ thấy **CN01 (cấp trên)**, thiếu **CN03**.
- Màn chi nhánh / API `/api/v1/branches` (`orgUnitCode`) đã theo `unit_parent_id` — hai nơi lệch nhau.

## 2. Luật (giữ như NT-BH-056)

Chi nhánh nhận của đề nghị lập ở chi nhánh X:
1. X có cấp trên P → P (đứng đầu, nhãn "cấp trên") + các đơn vị **cùng cấp trên P**, đang dùng, trừ X.
2. X không có cấp trên (gốc) → các đơn vị gốc khác đang dùng.

Chỉ đổi **nguồn của "cấp trên"**: từ `parent_id` (kho tổng mua hàng) sang `unit_parent_id` (cơ cấu tổ chức DM16).

## 3. Cách làm (Hoàng chốt 02/12)

| # | Việc | Chốt |
|---|---|---|
| C1 | Core: khung nhìn `bizcity_read.branches` | **Thêm một cột cuối** `unit_parent_code` = mã đơn vị cha theo `unit_parent_id` (migration mới, `CREATE OR REPLACE VIEW` giữ nguyên thứ tự cột cũ). **Không** đổi / bỏ `parent_code` — các chỗ Core đang dùng phân cấp kho tổng giữ nguyên |
| C2 | Module `de-nghi-dieu-chuyen` | `branches()` đọc `unit_parent_code` làm cấp trên. Luật `receiveCandidates` giữ nguyên (§2) |
| C3 | Test | Ca đúng lỗi: CN02, CN03 cùng `unit_parent_id` CN01 nhưng `parent_id` lệch (chỉ CN02 có) → CN02 thấy CN01 (cấp trên) + CN03 |

Tệp Core (migration, khung nhìn `bizcity_read`) không thuộc nhóm POS: máy bán cần; chỉ **thêm cột** (minor, VER-1), không đổi bảng, không chạm sổ, không đổi định khoản. Chữ chốt ở BIZCITY-DATA §8 (bổ sung 2026-12-02); mức K2 (mở cột khung nhìn đọc) — cần một người nhóm Lõi duyệt PR code.

## 4. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| DM16: CN02, CN03 cùng cha CN01; `parent_id` chỉ CN02 có | — |
| Máy bán CN02 → Tạo phiếu đề nghị điều chuyển → ô Gửi tới chi nhánh | **CN01 (cấp trên)**, **CN03** |
| Lập đề nghị CN02 → CN03 | Lưu được, Chờ duyệt (không báo `DNDC_TO_NOT_ALLOWED`) |
| Lập đề nghị CN02 → đơn vị ngoài nhánh CN01 | Báo `DNDC_TO_NOT_ALLOWED` như cũ |
| Đơn vị gốc (không cấp trên) | Thấy các đơn vị gốc khác |
| `SELECT * FROM bizcity_read.branches` | Cột cũ giữ nguyên (`parent_code` vẫn theo `parent_id`); thêm `unit_parent_code` ở cuối |

Test tự động: `apps/api/test/nt-bh-056-de-nghi-dieu-chuyen.test.ts` (ca 1, ca 2 dựng `parent_id` lệch cơ cấu), `apps/api/test/read-views.test.ts` (cột `unit_parent_code`, `parent_code` không đổi), `modules/de-nghi-dieu-chuyen/test/rules.test.ts`.
