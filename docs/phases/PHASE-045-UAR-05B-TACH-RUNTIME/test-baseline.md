# PHASE-045 · test-baseline — kết quả build / typecheck / test trên `dev` (B0, S045-2)
<!-- [2026-12-05 10:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B0: số đo build, typecheck, test trên dev db6b5218, đối chiếu với main 43c4103e (lõi 0.7.8); test đầy đủ đã xong -->

Môi trường: Windows 11, Node v24.15.0, npm 11.12.1, PostgreSQL 16 (container riêng, tmpfs, cổng 55446). Mọi lệnh sau `npm ci` (exit 0, 494 gói). **LOCAL / NOT CI** (GitHub Actions đang khoá). Chưa chạy trên Node 22 (`engines` khai `>=22.12`).

## Kết quả

| Lệnh | `dev` `db6b5218` (lõi 0.8.0-beta.2) | `main` `43c4103e` (lõi 0.7.8) |
|---|---|---|
| `npm run build` | exit 0 (web: vite 46 s) | exit 0 |
| `npm run typecheck` | exit 2, **1 lỗi** | exit 2, **1 lỗi, cùng lỗi** |
| `npm test` (CSDL `ketoan_test`) | **11 tệp đỏ / 433 xanh / 3 bỏ qua (451)**; **13 phép thử đỏ / 3.386 xanh / 24 bỏ qua / 1 todo (3.445)**; 6.160 s | chạy riêng 11 tệp đỏ của `dev`: **13 đỏ / 103 xanh (116)**, cùng 11 tệp |

Lỗi typecheck chung: `apps/api/test/nt-bh-093-ton-kho-chua-phan-kho.test.ts(106,24)` TS2345, `"PUT"` không gán được cho `"GET" | "POST"` (tệp của NT-BH-093).

## Phân loại: lỗi CÓ SẴN trên `main`, không do nâng lõi 0.8 / zod 4 (#915)

13 phép thử đỏ ở `dev` đỏ **y hệt** ở `main` với lõi 0.7.8 (cùng 11 tệp, cùng số phép thử đỏ từng tệp). Nâng lõi không thêm và không bớt phép thử đỏ nào. Nguyên nhân 3 ca chặn ở mục dưới; 10 ca còn lại chưa đọc.

| Tệp | Đỏ | Phép thử |
|---|---|---|
| `authz-manifest.test.ts` | 2 | `bizcity.authz.json` (R-USER-13): khoá API không mang quyền rủi ro cao, vai chỉ trỏ quyền có thật; khớp sổ đăng ký đang chạy |
| `conformance-engine.test.ts` | 1 | chưa khai hồ sơ: lớp Cấu hình REVIEW_REQUIRED "chưa khai" |
| `costing.test.ts` | 1 | Báo cáo kho: gom theo phân loại hàng |
| `db-rules.test.ts` | 1 | Tên bảng chuẩn hoá (migration 0010): API cấu trúc dữ liệu |
| `diagnostics.test.ts` | 1 | Tự chẩn đoán: health/ready (L1) |
| `enterprise-layer.test.ts` | 1 | lớp Doanh nghiệp: tồn âm ⇒ ca tồn kho FAIL |
| `module-manifests.test.ts` | 1 | manifest nói thật về action |
| `nt-bh-035-don-viec-treo.test.ts` | 1 | BH20: đơn có dòng dịch vụ (phí ship) |
| `phu-luc-hop-dong.test.ts` | 1 | sửa thẳng hiệu lực / hạn thanh toán bị chặn |
| `san-pham-con.test.ts` | 2 | NT-MH-002: NCC đổi tên, dùng lại mã (hai phép) |
| `sinh-ma-hang.test.ts` | 1 | mã biến thể |

Không phép thử nào đỏ vì bất biến sổ (kiểm `assertLedgerInvariants` chạy sau mỗi tệp ở `test/setup.ts`; log đầy đủ không có dòng nào về lệch sổ).

## Nguyên nhân của 3 ca bảo mật / chẩn đoán (đọc ngày 2026-12-05, trên `main`)

Đã đọc mã và truy vấn trực tiếp. **Hai trong ba là lỗi thật của open-ketoan, không phải lỗi môi trường đo.**

| # | Phát hiện | Bằng chứng | Hệ quả |
|---|---|---|---|
| 1 | Bảng `supplier_items` có cột `tenant_id` nhưng **không bật RLS, không FORCE, không có policy** | truy vấn `pg_class` / `pg_policy` trên CSDL migrate từ `main`: đúng 1 bảng vi phạm (`supplier_items`, cả ba cờ `f`); bảng tạo ở migration 0204 (`db/migrations/0204_hang_ncc_chua_ghep.sql`, 2026-12-04) | phép kiểm `TENANT_ISOLATION` (L1, PC-016) đỏ ⇒ **`health/ready` trả `NOT_READY`** (ca `diagnostics`); ca `db-rules` (`['supplier_items']` ≠ `[]`); nhiều khả năng ca `conformance-engine` (FAIL thay vì REVIEW_REQUIRED), chưa tách riêng |
| 2 | Phạm vi khoá API `documents:write` mang **225 quyền, trong đó có `mua-hang:ai-cau-hinh`** (risk `high`: "Sửa cấu hình AI, đặt khoá API, mẫu học") | tính bằng `scopePermissions(['documents:write'])` sau `buildApp()`; `catalog:write` (2 quyền) và `reports:read` (6) không có quyền high | vi phạm điều test "khoá API không mang quyền rủi ro cao" (R-USER-13): một khoá tích hợp có thể sửa cấu hình AI / đặt khoá API của đơn vị. Nguồn kéo theo: `withImplied` của lõi mở rộng phạm vi; chưa tìm ra quy tắc kéo cụ thể |
| 3 | `bizcity.authz.json` đã lỗi thời so với sổ quyền đang chạy | test "khớp sổ đăng ký đang chạy": tệp thiếu nhiều quyền (`catalog:*`, `de-nghi-dieu-chuyen:*`, `mua-hang:ai-*`…) | lệch tệp khai báo, không phải lỗ hổng. Sửa bằng `UPDATE_AUTHZ=1` **sau khi** quyết #2, nếu không tệp sẽ ghi luôn quyền high vào khoá API |

Điểm 1 và 2 ngoài phạm vi UAR-05B nên không sửa ở đây: sửa #1 là một migration mới (R-DCL, cần giữ chỗ và số migration), sửa #2 là đổi quyền kéo theo. Cả hai chặn G0 theo Q045-7; cần chữ chốt của người giữ phân hệ mua-hang (@Thuy2k) và người giữ phân quyền trước khi B4 dùng `main` làm mốc.

**10 phép thử đỏ ghi nợ** (không chặn G0 theo Q045-7): costing, enterprise-layer, module-manifests, nt-bh-035, phu-luc-hop-dong, san-pham-con (2), sinh-ma-hang; chưa đọc nguyên nhân từng ca.

## Điều chưa biết

- Nguyên nhân chính xác của 10 ca ghi nợ, và việc `conformance-engine` / `enterprise-layer` có cùng gốc với #1 hay không.
- Quy tắc kéo theo cụ thể đưa `mua-hang:ai-cau-hinh` vào `documents:write`.
- Chưa chạy trên Node 22 và chưa có CI độc lập.
