# Phát hành 0.2.0 — gỡ các điểm chặn
<!-- [2026-12-01 12:01 AM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.2.0 — rà soát cổng phát hành (RELEASE.md, R-REL-4) trên dev eace2f4 ngày 2026-11-30; phương án gỡ chặn; chủ dự án chốt cách xử lý #807 ("ok, lập tài liệu và xử lý") -->

> **Mục tiêu:** phát hành **0.2.0** của open-ketoan **trên nền riêng** (`packages/{platform, contracts, module-sdk}`), rồi mới đổi nguồn sang lõi open-silk. Hai việc không trộn: đổi nguồn làm trên một bản đã ổn định, và diễn tập so được "0.2.0 nền riêng" với "0.2.0 trên open-silk".
> **Số:** minor — từ `v0.1.0` có thêm tính năng ([VERSIONING](../standard/VERSIONING.md)). Nếu rà CHANGELOG thấy K3 không phải "thêm chặt" hoặc bước nâng cấp phải làm tay ⇒ xem lại.

## 1. Kết quả rà cổng phát hành (dev eace2f4, 2026-11-30)

| # | Cổng ([RELEASE.md §2](RELEASE.md)) | Kết quả | Issue |
|---|---|---|---|
| 1 | `selfcheck --self-test` | ✅ đạt | |
| 1 | `selfcheck --strict` | ❌ 23 kiểm không đạt (nợ tích luỹ — cùng 23 trên `main` 25149f9) | #807 |
| 1 | `npm run typecheck` | ❌ dừng ở `apps/api` (TS6059), chưa tới `apps/web` | #806, #803 |
| 1 | `npm test` (PostgreSQL) | ❌ 3228 qua / 22 hỏng (16 tệp) | #804 |
| 2 | Diagnostics | ⚠️ DG-DB-2 báo nhầm 11 trigger của bảng đã bị bỏ | #805 |
| 3 | Nâng cấp `v0.1.0` → dev | ✅ migrate + seed, không lỗi | |
| 4 | `npm audit --omit=dev --audit-level=high` | ❌ 9 mức cao | #809 |
| 5 | Hiệu năng | — chưa có bench | |
| 6 | Khoá migration | ✅ SC-DATA-2 đạt; khoá migration mới lúc phát hành | |
| 7 | CHANGELOG + số | ❌ `[Chưa phát hành]` 2091 dòng xếp theo tính năng; tag `v0.1.0` lệch mục `[0.1.0]` | #808 |
| 8–9 | Thay đổi định khoản (K2+), nâng cấp làm tay | ☐ rà 149 commit | #808 |

## 2. Phương án — ba đợt

### Đợt 1 — sửa máy móc (lane R open-silk nhận, ~½ ngày)

| Issue | Làm gì | Tệp |
|---|---|---|
| #809 | `fastify` **5.12.8** (cùng bản lõi open-silk 0.7.3 — hai bản fastify trong một app làm hỏng kiểu), `react-router-dom` **6.30.6**, `@fastify/swagger-ui` **5.2.6** (kéo `@fastify/static` đã vá). Cùng major. Chạy lại `npm audit`. | `apps/api/package.json`, `apps/web/package.json`, `packages/kernel/package.json`, `packages/platform/package.json`, `package-lock.json` |
| #806 | TS6059: `apps/api` đưa mã `modules/xuat-dieu-chinh` vào phạm vi biên dịch bằng `tsconfig` (không sửa test `nt-bh-054` — thuộc dòng NT-BH-052 / 054). TS18046 ở `nt-bh-057:85`: ép kiểu `v`. | `apps/api/tsconfig.json`, `apps/api/tsconfig.build.json`, `apps/api/test/nt-bh-057-qr-chua-nhan-tien.test.ts`, `apps/api/test/secrets.test.ts`, `apps/api/test/tra-mst.test.ts` (fastify 5.12.8 không còn kéo kiểu DOM toàn cục) |
| #803 | `GridColumn` thêm `title?: string`, `DataGrid` gắn làm gợi ý ở ô tiêu đề (giữ câu gợi ý của tra-cuu). | `packages/ui-kit/src/grid.tsx` |
| #805 | DG-DB-2 bỏ trigger / bảng bị `DROP` ở migration số lớn hơn (xét theo thứ tự số). | `tests/conformance/diagnostics/install.diag.mjs` |

**Đo sau khi nâng (bản chuẩn bị đợt 1, 2026-12-01):** `npm audit` mức cao **9 → 5**; typecheck mọi workspace **đạt** (lần đầu). `@fastify/swagger-ui` 5.2.6 **không** vá `@fastify/static` (cần 6.x — major). Còn lại của #809: `@fastify/swagger-ui` 6 (major — hoặc tắt Swagger UI ở bản chạy thật), `xlsx` (không có bản vá — việc riêng: thay thư viện hoặc chỉ đọc tệp tin cậy + giới hạn cỡ); `kysely` / `zod` (phá vỡ) đi cùng lõi open-silk 0.8.

### Đợt 2 — lỗi thật (người giữ mã nhận)

| Issue | Làm gì | Người |
|---|---|---|
| #804 — `site-backup`, `site-provisioning-lifecycle`, `site-lifecycle` (9 ca) | `pg_dump` lấy host / cổng / tài khoản từ `DATABASE_URL` của site, không mặc định cổng 5432 — **lỗi thật** (nhiều site / máy chủ CSDL riêng sẽ sao lưu nhầm chỗ) | người giữ PHASE-039 (site) |
| #804 — `phu-luc-hop-dong` | luật khoá điều khoản sau duyệt và test lệch nhau — chốt cái nào đúng | chủ dự án (dòng HD đã xong — #776) |
| #804 — `sinh-ma-hang` | mã biến thể chữ đầu (`Z110054057`) bị từ chối — sửa luật hoặc test | người giữ danh mục mặt hàng |
| #804 — 11 tệp còn lại (1 ca mỗi tệp) | xem từng ca | theo phân hệ |

### Đợt 3 — quyết định của chủ dự án

**#807 — 23 kiểm `--strict`** (chốt 2026-12-01):

| Nhóm | Kiểm | Cách |
|---|---|---|
| **Sửa trước phát hành** (an toàn / dữ liệu) | SC-SEC-2 (ghép chuỗi SQL), SC-SEC-5 (bí mật có giá trị mặc định), SC-ACT-1 (thao tác ghi không qua `defineAction`), SC-ACT-2 (action ghi sổ thiếu `PERIOD_LOCKED`), SC-API-3 (route không khai quyền), SC-LOG-2 (6 chỗ nuốt lỗi **mới**) | sửa mã; số phát hiện về 0 (SC-LOG-2: phần mới về 0) |
| **Nhận vào `baseline.json` có lý do + mốc** | SC-UI-1, SC-SIG-1, SC-SIG-2, SC-DOC-4/5/6/7, SC-FLOW-1, SC-API-2, SC-CON-7, SC-DEV-1, SC-ERR-2, SC-EVD-1, SC-EVT-1, SC-LAYER-2, SC-MOD-2, SC-STD-5 | mỗi kiểm một dòng lý do + mốc trả (0.3.0 hoặc trước); không nới luật |

**#808 — CHANGELOG:** chuyển `[Chưa phát hành]` thành `## [0.2.0] - YYYY-MM-DD` đủ 6 mục; mục **Thay đổi định khoản (K2+)** và **Nâng cấp cần làm** cần người hiểu kế toán rà 149 commit. Ghi chú bản `v0.1.0` trên GitHub nói rõ commit 062a80d; từ 0.2.0 dùng `git tag -s` (RELEASE.md §3).

## 3. Thứ tự

1. Tài liệu này + dòng giữ chỗ đợt 1 vào `main` (R-FLOW-1, R-FLOW-7).
2. Đợt 1 và đợt 2 song song — mỗi đợt một dòng CLAIMS, nhánh ngắn vào `dev`.
3. Đợt 3: sửa nhóm an toàn của #807; ghi baseline có lý do; chuyển CHANGELOG.
4. Gộp `dev` → `main`; nhánh `release/v0.2.0`; chạy lại **toàn bộ** cổng §1; diagnostics trên bản sao ẩn danh dữ liệu thật; tag ký `v0.2.0`.
5. Sau 0.2.0: đổi nguồn sang open-silk theo [open-silk PHASE-004 · 10 §7.1](https://github.com/hoanganh8389/open-silk/blob/main/docs/phases/PHASE-004-CORE-DOC-LAP/10-BAN-DO-TUONG-THICH-OPEN-KETOAN.md).

## 4. Theo dõi

| Đợt | Issue | Trạng thái |
|---|---|---|
| 1 | #809 (phần cùng major), #806, #803, #805 | chờ merge — #825 <!-- [2026-12-01 05:12 PM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.2.0 — đợt 1 mở PR vào dev --> |
| 2 | #804 | ☐ |
| 3 | #807, #808 | ☐ |
| Phát hành | chủ dự án chọn phát hành kèm lỗi đã biết (CHANGELOG `[0.2.0]` › Lỗi đã biết); tag `v0.2.0` | đang làm <!-- [2026-12-03 09:40 PM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.2.0 — PR phát hành --> |
