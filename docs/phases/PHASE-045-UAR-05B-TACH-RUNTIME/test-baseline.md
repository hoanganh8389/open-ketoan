# PHASE-045 · test-baseline — kết quả build / typecheck / test trên `dev` (B0, S045-2)
<!-- [2026-12-05 09:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B0: số đo build, typecheck, test trên dev db6b5218; test đầy đủ còn chạy khi ghi (PARTIAL) -->

**Trạng thái: PARTIAL.** Build và typecheck đã chạy xong. Bộ test API (451 tệp) mất nhiều giờ trên máy đo (fileParallelism tắt, mỗi tệp tạo đơn vị và kiểm bất biến sổ), nên mục "test" dưới đây là số liệu giữa chừng. Số đầy đủ ghi vào tệp này ở PR kế tiếp; cho tới lúc đó **S045-2 chưa ✅ và cổng G0 chưa đạt**.

Môi trường: Windows 11, Node v24.15.0, npm 11.12.1, PostgreSQL 16 (container riêng, tmpfs, cổng 55446). Mọi lệnh chạy ở `dev` `db6b5218`, sau `npm ci` (exit 0, 494 gói). **LOCAL / NOT CI** (GitHub Actions đang khoá).

| Lệnh | Kết quả | Ghi chú |
|---|---|---|
| `npm ci` | exit 0 | lõi `@bizcity/platform` / `module-sdk` 0.8.0-beta.2 |
| `npm run build` | **exit 0** | web: vite built in 46 s |
| `npm run typecheck` (mọi workspace) | **exit 2, 1 lỗi** | `apps/api/test/nt-bh-093-ton-kho-chua-phan-kho.test.ts(106,24)` TS2345: `"PUT"` không gán được cho `"GET" \| "POST"`. Tệp của NT-BH-093. Chưa xác định có sẵn trên `main` hay do #915 |
| `DATABASE_URL=…/ketoan_test npm test` | **đang chạy** | bắt đầu 20:27; lúc 21:03: 105 tệp xanh, 4 tệp đỏ, trên tổng 451 (khoảng 3 tệp mỗi phút) |

## Test: tệp đỏ tới lúc ghi (5 phép thử, 4 tệp)

| Tệp | Phép thử | Lỗi |
|---|---|---|
| `nt-bh-035-don-viec-treo.test.ts` | BH20: đơn có dòng dịch vụ (phí ship) | `{ L1: 2, S1: 0, G1: 1 }` ≠ `{ L1: 2, S1: 0 }` |
| `costing.test.ts` | Báo cáo kho: gom theo phân loại hàng | kết quả có 24 khoá, kỳ vọng `ObjectContaining` |
| `db-rules.test.ts` | Tên bảng chuẩn hoá (migration 0010): API cấu trúc dữ liệu | `['supplier_items']` ≠ `[]` |
| `san-pham-con.test.ts` | NT-MH-002 (hai phép) | `sku: null` thay vì `M1` |

**Chưa phân loại** là "có sẵn trên `main`" hay "do nâng lõi 0.8 / zod 4 (#915)". Cách phân loại (làm khi test xong): chạy riêng 4 tệp này trên `main` (lõi 0.7.8) cùng DB rồi so. Theo đặc tả §4 B0, lỗi nghiêm trọng về sổ / bảo mật chặn dù là lỗi cũ; ở đây chưa phép thử nào là lỗi bất biến sổ (kiểm bất biến chạy sau mỗi tệp ở `test/setup.ts`, chưa tệp nào đỏ vì bất biến).

## Việc còn lại để đóng S045-2

1. Chờ test xong; ghi số tệp / phép thử / đỏ / bỏ qua.
2. Chạy lại các tệp đỏ trên `main` để phân loại cũ / mới.
3. Chạy lại `npm run typecheck` trên `main` để biết lỗi `PUT` có sẵn hay không.
