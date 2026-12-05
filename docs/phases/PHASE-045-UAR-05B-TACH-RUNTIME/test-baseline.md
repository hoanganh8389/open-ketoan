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

13 phép thử đỏ ở `dev` đỏ **y hệt** ở `main` với lõi 0.7.8 (cùng 11 tệp, cùng số phép thử đỏ từng tệp). Nâng lõi không thêm và không bớt phép thử đỏ nào. Chưa điều tra nguyên nhân từng ca.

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

## Điều chưa biết (đừng kết luận dư)

- **Nguyên nhân** của 13 ca đỏ. Ba ca đụng bảo mật / chẩn đoán (`authz-manifest`, `diagnostics` health/ready, `conformance-engine`) cần người của open-ketoan đọc trước khi gọi là "không nghiêm trọng". Có thể do môi trường đo (Windows, Node 24, vai CSDL) hoặc do lỗi thật trên `main`; B0 chưa phân biệt được.
- Đặc tả §4 B0 yêu cầu lỗi nghiêm trọng về sổ / bảo mật **chặn dù là lỗi cũ**. Ai quyết 13 ca này có nghiêm trọng không: Q045-7 ở checklist.
- Chưa chạy trên Node 22 và chưa có CI độc lập.
