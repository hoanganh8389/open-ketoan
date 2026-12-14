# Bản đồ năng lực — Open-Kế toán

<!-- [2026-12-13 02:51 AM Johnny Chu - Chu Hoàng Anh] BAS-12 — bản nền của bản đồ năng lực: rút từ import thật trong mã, chưa có run_id -->

> Mỗi dòng một năng lực: dùng của lõi Open Silk hay tự viết, vì sao. Khuôn `bizcity:skeleton@1` (bizcity-platform, APP-SKELETON §2b). Đây là bảng tài liệu, không phải registry lúc chạy. PR thêm hay đổi năng lực thì sửa đúng dòng đó.

**Phạm vi bản nền:** các năng lực app **đang dùng**, rút từ import khi retrofit. Chỗ app tự viết mà lõi đã có **chưa** được rà hết. `REUSE` chưa có `run_id` nghĩa là *có dùng trong mã, chưa có lượt nghiệm thu kèm bằng chứng*: bộ đo tính là chưa chứng minh.

Phần lõi có mà app chưa dùng đã được phân tích riêng ở [PHASE-045 §60](phases/PHASE-045-UAR-05B-TACH-RUNTIME/60-PHAN-TICH-NANG-LUC-LOI-CHUA-DUNG.md) (chụp 2026-12-07, lõi beta.7) và việc chuyển nằm ở PHASE-045 / PHASE-046; bản đồ này không mở lại quyết định ở đó.

**Quyết định:** `REUSE` (dùng thẳng API công khai) · `ADAPT` (lớp nối mỏng) · `A` (đề xuất lên lõi) · `B` (ứng viên lõi, `src/core-candidate/`) · `C` (nghiệp vụ riêng) · `NOT_APPLICABLE` (phải có lý do). `chưa quyết` = chờ chủ dự án.

| Năng lực | Yêu cầu (BUSINESS-SPEC §) | Câu tra VI / EN | Bản ghim | Chỉ mục | Tìm thấy (symbol / hợp đồng / đường dẫn) | Quyết định | Lý do | PR | Bằng chứng (run_id) |
|---|---|---|---|---|---|---|---|---|---|
| Khởi động app (app-runner) | — | "create server" | 0.8.0-beta.21 | OK | `createServer` · `@bizcity/server` (`apps/api/src/main-uar.ts`) | REUSE |  | | |
| Khai module, action (module-sdk) | — | "define module" | 0.8.0-beta.21 | OK | `defineModule`, `defineAction` · `@bizcity/module-sdk` | REUSE |  | | |
| Chạy action, khoá gửi lặp, lỗi chuẩn (action-runtime) | — | "run action" | 0.8.0-beta.21 | OK | `core/actions`, `core/errors`, `core/http` | REUSE |  | | |
| Tách dữ liệu theo đơn vị (tenant-isolation) | — | "tenant transaction" | 0.8.0-beta.21 | OK | `db/client`, `core/request-context` | REUSE |  | | |
| Quyền, vai, phạm vi (auth-permission) | — | "permission" | 0.8.0-beta.21 | OK | `core/auth`, `core/authz/*`, `core/role-actions`, `core/security/role-assignments` | REUSE |  | | |
| Đăng nhập, phiên, người dùng (sign-in) | — | "login" | 0.8.0-beta.21 | OK | `core/auth-actions`, `core/users-admin-actions`, `core/security/session-state` | REUSE | route cũ còn giữ làm lớp tương thích ([PHASE-045 §60](phases/PHASE-045-UAR-05B-TACH-RUNTIME/60-PHAN-TICH-NANG-LUC-LOI-CHUA-DUNG.md)) | | |
| Cài đặt (settings) | — | "settings" | 0.8.0-beta.21 | OK | `core/settings`, `core/settings-actions` | REUSE |  | | |
| Nhật ký và bằng chứng (audit-evidence) | — | "audit" | 0.8.0-beta.21 | OK | `core/audit`, `core/evidence-export`, `core/evidence-actions` | REUSE |  | | |
| Máy trạng thái chứng từ (document-workflow) | — | "workflow" | 0.8.0-beta.21 | OK | `core/workflow`, `core/documents`, `core/date-rules` | REUSE |  | | |
| Sự kiện và hàng chờ gửi (event-outbox) | — | "outbox" | 0.8.0-beta.21 | OK | `core/events`, `core/events-actions` | REUSE |  | | |
| Chạy migration (db-migrate) | — | "migrate" | 0.8.0-beta.21 | OK | `db/migrate`, `db/site-migrate` | REUSE |  | | |
| Nhiều site, sao lưu site (site-registry) | — | "site backup" | 0.8.0-beta.21 | OK | `db/site-registry`, `db/site-provisioner`, `db/site-backup`, `db/site-lifecycle` | REUSE |  | | |
| Chỉ số, vết, tự kiểm hệ thống (observability) | — | "metrics" / "diagnostics" | 0.8.0-beta.21 | OK | `core/metrics`, `core/tracing`, `system/diagnostics` | REUSE |  | | |
| Thông báo (notification) | — | "notify" | 0.8.0-beta.21 | OK | `core/notify`, `core/notify-rules`; `NotificationBell` · `@bizcity/web-shell/notify-bell` | REUSE |  | | |
| Cửa trợ lý AI (mcp-tools) | — | "mcp" | 0.8.0-beta.21 | OK | `core/mcp` | REUSE |  | | |
| Loại vật phẩm, sê-ri (item-types) | — | "item types" | 0.8.0-beta.21 | OK | `core/item-types`, `core/item-serials`, `core/item-events` | REUSE |  | | |
| Danh mục dùng chung (master-catalog) | — | "catalog module" | 0.8.0-beta.21 | OK | `@bizcity/catalog`; kế toán chỉ nối `core/masterdata-port` | NOT_APPLICABLE | kế toán đang là chủ danh mục, cố ý không cài (PHASE-045 §60, mục 5.3) | | |
| Sổ cái, định khoản, khoá kỳ (accounting-kernel) | §2–§6 |  |  | — | `packages/kernel`, `phan-he/ke-toan` | C | nghiệp vụ lõi của sản phẩm, bất biến tài chính không nằm ở lõi kỹ thuật | | |
| Bộ máy mua hàng (purchase-domain) | §2 |  |  | — | `@bizcity/mua-hang-domain` (`modules/mua-hang/domain`) | C | gói riêng của repo này | | |
| Ô chọn mặt hàng ở form khai báo (item-picker) — BH21 voucher, BH19 tích / đổi điểm <!-- [2026-12-14 09:40 AM khanhtd] NGHIEM-THU — BH21 / BH19 (đóng góp) --> | — | "chọn mặt hàng tìm theo mã tên" / "item picker" | 0.8.0-beta.21 | OK | lõi: `@bizcity/web-shell/picker-kit#CodePicker` (có chế độ chọn nhiều); app: `ItemPicker` · `@ketoan/ui-kit` (hợp đồng `PickerProps` chỉ một mã) — cùng ô của BH18 | REUSE (một mã) · ADAPT (nhiều mã: `modules/voucher/web/screens/ChonNhieuMaHang.tsx` — bảng theo khuôn `BangDong` của BH18, mỗi dòng một `ItemPicker`) | module chỉ được import `@ketoan/ui-kit`, không import module pos; ui-kit chưa có bảng mã hàng nhiều dòng / `PickerProps` chưa mở `multiple` ⇒ BH21 dựng lại khuôn BangDong: **nợ jscpd 32 dòng với `PolicyForm.tsx:53`** (người dùng chấp nhận 2026-12-14). Đề xuất A: đưa bảng vào ui-kit rồi xoá bản trùng — [obs-0002](learning/obs-0002.json), chưa làm | | LOCAL_ONLY — `20261214T022333312Z-db356866ea24630b` (PASS, commit fe74b438, tệp bằng chứng chưa commit) · test `modules/voucher/test/chon-ma-hang.test.ts` + thử qua trình duyệt trên bản docker local |

## Thêm bằng chứng

Chạy `npx bizcity-evidence run --kind acceptance -- <lệnh test>` trên cây sạch, commit tệp ở `evidence/runs/`, dán `run_id` vào dòng tương ứng. Đo: `node ../bizcity-platform/tools/capability-check.mjs --utilization --repo .`
