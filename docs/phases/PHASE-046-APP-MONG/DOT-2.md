# PHASE-046 · Đợt 2 (S046-5): đối chiếu bản của app với lõi, chia việc
<!-- [2026-12-09 08:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5 đối chiếu đợt 2 -->

Thuộc [S046-5](40-MASTER-CHECKLIST.md). Đối chiếu ngày 2026-12-09: open-ketoan `dev` (96904ee1), lõi ghim `v0.8.0-beta.12` và open-silk `main` (721bfa5b). Chủ dự án chọn làm S046-5 sau khi xong lõi S046-15 (2026-12-09).

## 1. Kết quả đối chiếu

| Khối | Bản app (open-ketoan) | Bản lõi | Khác nhau | Kết luận |
|---|---|---|---|---|
| Khoá API | `GET /api/v1/api-keys` (route, `users:write`), `core.api-key.create`, `core.api-key.delete` (`modules/access/access.routes.ts`, `access.service.ts`) | `API_KEY_ACTIONS` (`core/api-key-actions.ts`, có trong beta.12) | Không khác: cùng mã, cùng đường, cùng quyền, cùng khuôn ra, cùng nhật ký `api_key.create` / `api_key.revoke`, cùng luật "khoá không vượt quyền người tạo". Phạm vi khoá lõi đọc từ `registerApiScopes`; app đã khai `catalog:write` ở `packages/ketoan-legacy/src/authz-ke-toan.ts`. Danh sách chuyển từ route sang action (có quyền, giao dịch, vết như action khác). | **5a: chuyển ngay** |
| Thông báo | `core.notification.list` (`GET /api/v1/notifications`), `core.notification.read` (`POST …/read`) — `modules/system/notify.actions.ts` | `core.notify.mine`, `core.notify.read` + `core.notify.prefs`, `core.notify.prefs-set` (`core/notify-rules.ts`) | (1) Mã đổi tên: cần bí danh mã action (open-silk #525) — **chưa có trong beta.12**. (2) Lõi mở MCP (`mcp: true`), app tắt. (3) Khoá API gọi: app trả hộp rỗng, lõi báo 403. (4) Số mã đánh dấu một lần: app ≤ 200, lõi ≤ 100. (5) Lõi thêm hai action tuỳ chọn kênh ngoài (bảng `notification_prefs`). | **5b: chờ** bản lõi có bí danh + Q046-11 |
| Giá trị cài đặt | `core.settings.set` + 3 route đọc + `GET …/:key/impact` (S030-40) — `modules/system/settings-values.routes.ts` | `SETTINGS_ACTIONS`: `values`, `get`, `history`, `set`, `overview` | (1) Lõi **thiếu** `…/:key/impact` (xem trước tác động, cần `settings:write`). (2) Tham số đọc: app có `accountingUnitId`, lõi đọc `scope.<bậc>`. (3) Lõi mở MCP / AI đọc cho bốn action đọc, app không mở. (4) Khuôn `values` của lõi là tập cha (thêm nhãn, nhóm, mặc định, căn cứ, nơi dùng, `canWrite`). | **5c: chờ** lõi thêm `impact` + tham số phạm vi của app |
| Tổng quan cài đặt | `GET /api/v1/settings/overview` — nhóm bốn nhóm của HT13 (`duyet`, `ketoan`, `nhaplieu`, `he-thong`) | `core.settings.overview` — nhóm = miền thô của khoá (`posting`, `payment`…) | Khuôn trường giống, khác `group`. | **5c**: lõi nhận móc nhóm do app khai (hoặc màn HT13 tự gom nhóm) |
| Đăng nhập, phiên | `/auth/login`, `/auth/me`, `/auth/change-password`, `/auth/logout-others`; vé JWT không có vé làm mới | `AUTH_ACTIONS` | Khuôn ra khác: lõi trả `accessToken` 30 phút + vé làm mới (cookie `bizcity_rt`), `user` không có `tenant`. Trùng đường dẫn ⇒ đổi một lần (đã ghi ở [CHUYEN-DANG-NHAP](CHUYEN-DANG-NHAP.md)). | **5d: chặn**, xem §2 |
| Người dùng, vai | `core.user.create/update`, `core.user.role-assign/revoke`, `core.role.create/update/rule-add/rule-remove`; `/roles/:id`, `/roles/matrix`, `/users/:id/roles` | `USER_ADMIN_ACTIONS` (`core.users.*`), `ROLE_ACTIONS` (`core.roles.*`, `/roles/:key`, gán theo phạm vi) | Mã, đường và mô hình vai khác (app: luật Cho / Cấm của vai đơn vị; lõi: vai theo khoá + gán có phạm vi). | **5d: chặn** |
| Phân quyền chi nhánh (HT12), danh sách màn | `quyen-chi-nhanh.ts`, `man-hinh.ts` | — | Nghiệp vụ của app (N). | Ở lại app |
| Web | `ThongBao`, `ConfigCenter`, `TraMa`, `NhapExcelWizard`, `KpiCards` | thành phần của `@bizcity/web-shell` | `apps/web` chưa dùng web-shell (điều kiện 4 của CHUYEN-DANG-NHAP, S046-9). | **5e: chờ** S046-9 |

## 2. Phát hiện: CSDL open-ketoan chưa có bảng người dùng của lõi

`runMigrations()` của open-ketoan (`apps/api/src/db/migrate.ts`) không khai nguồn migration của lõi (`registerMigrationSources`), nên chỉ chạy `db/migrations` của app. Migration lõi `0021_platform_nguoi_dung_phien.sql` và `0022_platform_ma_mot_lan_bo_ham.sql` (beta.12) chưa bao giờ chạy trên CSDL của open-ketoan. Tìm trong `db/migrations` của app không thấy `user_sessions`, `auth_throttle` hay `password_set_at`. Hệ quả: `AUTH_ACTIONS` và `USER_ADMIN_ACTIONS` cần các cột và bảng sau, CSDL app thiếu:

- trên `users`: `password_set_at`, `must_change_password`, `failed_login_count`, `locked_until`, `invited_at`, `invited_by`, `signup_pending`;
- các bảng `user_sessions` và `auth_throttle`.

Điều kiện 3 của [CHUYEN-DANG-NHAP](CHUYEN-DANG-NHAP.md) ("bảng `users` khớp chuẩn người dùng của lõi") vì vậy **không đạt**, không chỉ "chưa kiểm". Cách đưa vào là câu hỏi Q046-12.

## 3. Chia việc

| Việc | Nội dung | Điều kiện | Nhánh |
|---|---|---|---|
| 5a | Khoá API: gắn `API_KEY_ACTIONS` của lõi, gỡ route + hai action + hàm service / repository khoá API của app; test hợp đồng giữ nguyên đường dẫn | không — làm ngay trên beta.12 | `feat/s046-5a-khoa-api` → `dev` |
| 5b | Thông báo: gắn `core.notify.mine/read` (bí danh `core.notification.list/read`), gỡ `notify.actions.ts` | bản lõi có #525; Q046-11 | — |
| 5c | Cài đặt: gắn `SETTINGS_ACTIONS`, gỡ hai tệp route | open-silk thêm `core.settings.impact`, tham số `accountingUnitId`, móc nhóm tổng quan; ra bản | — |
| 5d | Đăng nhập, người dùng, vai | Q046-12; màn lõi của S046-9; đổi một lần cả web lẫn API | — |
| 5e | Năm màn web — đo lại 10/12 (§5e): chỉ Thông báo đổi được trong 5e; KpiCards chờ Q046-17; Tra mã sang S046-15; Nhập Excel sau đợt 4; ConfigCenter cùng 5c <!-- [2026-12-10 05:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5e kế hoạch --> | S046-9a xong (#1257); Q046-16, Q046-17 | — |


## 5d. Đăng nhập / người dùng / vai: chạy migration lõi (Q046-12 = a) <!-- [2026-12-09 10:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d chốt thiết kế -->

**Sửa §2:** app **đã** khai nguồn migration lõi (`registerMigrationDefaults` ở `packages/ketoan-legacy/src/index.ts`, nguồn `platform` + `app`, móc `ketoanMigrationHooks`). 0021–0023 không chạy vì `CORE_COVERED_BY_KETOAN` (`packages/ketoan-legacy/src/migrate-hooks.ts`) ghi "chờ …" (hoãn: không chạy, không ghi sổ). Chủ dự án đã chốt nhận 0021–0023 ở PHASE-045 · 60 §7.1 (Q-60-3).

**Đối chiếu trên CSDL test mới** (`dev` 186e6d94, lõi beta.12, `npm run db:migrate`, 225 migration):

| Migration lõi | Trên CSDL app | Kết luận |
|---|---|---|
| 0021 `nguoi_dung_phien` | `users` chưa có 7 cột mới (`password_set_at`, `must_change_password`, `invited_at`, `invited_by`, `signup_pending`, `failed_login_count`, `locked_until`); `user_sessions` chưa có; `bizcity_tenant_visible(bigint)` có (app 0041) | chạy được: chỉ thêm, mọi lệnh `IF NOT EXISTS`; cột `NOT NULL DEFAULT` không chép lại bảng (PG ≥ 11) |
| 0022 `ma_mot_lan_bo_ham` | `user_tokens`, `auth_throttle` chưa có | chạy được: bảng mới |
| 0023 `chi_muc_khoa_ngoai` | cần `event_inbox` (lõi 0013, để đợt 4) và `user_meta_values` (lõi 0017) — CSDL app chưa có | **chưa chạy được**: giữ "chờ", sửa lý do |

Quyền: bảng mới của lõi do cùng chủ lược đồ tạo, `ALTER DEFAULT PRIVILEGES` (app 0032) cấp cho vai chạy.

**Bước 5d-1** (nhánh `feat/s046-5d1-migration-loi` → `dev`):

1. `CORE_COVERED_BY_KETOAN`: 0021, 0022 đổi sang "chạy — …" ⇒ `runLast` (áp sau migration của app, nên CSDL mới đã có `users` / `tenants`); 0023 giữ "chờ", lý do mới: "chờ 0013 (`event_inbox`) + 0017 (`user_meta_values`)".
2. Test: `ketoan-legacy-ban-sao.test.ts`, `migration-hooks-nhan-nguon.test.ts` theo bảng mới; CSDL mới và CSDL đã có dữ liệu đều lên được; chạy lại bộ test đăng nhập / người dùng của app (mã đăng nhập của app chưa đổi, cột mới không ảnh hưởng).
3. Không đổi mã đăng nhập ở bước này. Bước 5d-2 (gắn `AUTH_ACTIONS` / người dùng / vai của lõi) đối chiếu riêng sau khi 5d-1 vào `dev`.

Rủi ro: bản cài đang chạy nhận 0021 + 0022 lúc nâng cấp — chỉ thêm cột / bảng, không đổi dữ liệu trừ `password_set_at = created_at` cho người dùng cũ. Lùi: cột / bảng thừa không ảnh hưởng mã cũ.


## 5d-2. Đối chiếu đăng nhập / người dùng / vai: app ↔ lõi beta.13 <!-- [2026-12-10 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2 đối chiếu -->

Đối chiếu ngày 2026-12-10 trên `dev` (sau #1171, #1172), lõi ghim `v0.8.0-beta.13`. Chỉ đọc mã; chưa đổi gì.

### Nền chung (thuận lợi)

- **Cùng bảng:** action của lõi đọc / ghi `users`, `tenant_roles`, `tenant_role_rules`, `user_role_assignments`, `audit_logs` — đúng các bảng app đang dùng (lõi rút từ open-ketoan). Sau 5d-1 CSDL app đã có `user_sessions`, `user_tokens`, `auth_throttle`.
- **Hai loại vé sống chung:** bộ kiểm vé của lõi (`core/auth.ts`) nhận vé cũ của app (không có `ssn`, hạn `JWT_TTL_HOURS`, kiểm `users.session_version`) và vé mới (`ssn` = `user_sessions.id`, sống 30 phút, phiên phải còn). Chuyển đăng nhập **không** bắt người đang dùng đăng nhập lại.
- **Vai trò:** "`:key`" của lõi là cột `tenant_roles.code` của app; phân công có `scope_type` / `scope_id` (quyền theo chi nhánh) ở cả hai.

### Bảng đối chiếu

| Việc | App (`modules/auth`, `modules/access`) | Lõi beta.13 | Khác biệt | Chuyển được? |
|---|---|---|---|---|
| Đăng nhập | route `POST /auth/login` → `{ token, user }`; bộ hãm trong bộ nhớ (theo IP + tài khoản) | `core.auth.login` → `{ accessToken, expiresAt, refreshToken?, refreshExpiresAt?, user, mustChangePassword }` (khuôn `strict`); vé làm mới ở cookie `bizcity_rt` (trình duyệt) hoặc thân JSON; bộ hãm ở bảng `auth_throttle` (đúng khi chạy nhiều tiến trình) | **khuôn ra đổi tên `token` → `accessToken`**, vé 30 phút cần làm mới. Người đọc `token`: `apps/web/src/lib/auth.tsx`, `lib/api.ts`, `ChangePasswordModal.tsx`; 86 tệp test (`helpers.setupTenant` dùng `data.token`); POS / app ngoài gọi đăng nhập | cần **Q046-13** |
| Làm mới / đăng xuất | không có làm mới; `POST /auth/logout-others` tăng `session_version`, trả vé mới | `core.auth.refresh`, `core.auth.logout { all? }` (thu hồi phiên; `all` = mọi thiết bị) | app chưa có đăng xuất thật (Q-60-2 đã nêu); `logout-others` ≈ `logout { all: true }` nhưng không trả vé mới | theo Q046-13 |
| Tôi là ai | `GET /auth/me` | `core.auth.me` | cùng đường; khuôn ra cần so từng trường khi làm | có |
| Đổi mật khẩu | `POST /auth/change-password` | `core.auth.change-password` | cùng đường; lõi thu hồi các phiên khác (`password_changed`) | có |
| Đăng nhập WordPress | `/auth/wp-sso` (GET / POST), vé cũ | không có | riêng của app — **giữ**; đổi sang cấp phiên lõi (`issueSession`) hay giữ vé cũ theo Q046-13 | giữ |
| Quên / đặt lại mật khẩu, mời, đăng ký | không có | `core.auth.password.*`, `core.auth.invite.*`, `core.auth.register`, `core.auth.signup.verify`, `core.users.invite` | năng lực mới; cần kênh gửi thư | thêm sau (5d-2 không bắt buộc) |
| Danh sách / xem người dùng | route `GET /users` | `core.users.list`, `core.users.get`, `core.users.effective-permissions` | cùng đường (`/users`, `/users/:id/effective-permissions`); lõi thêm `/users/:id` | có |
| Tạo người dùng | `core.user.create` `{ email, fullName, role, password }` — quản trị đặt mật khẩu | `core.users.create` `{ email, fullName, role, confirmPassword }` — **không nhận mật khẩu**; người quản trị xác nhận lại mật khẩu của mình (step-up), người mới nhận mã mời / mật khẩu tạm | **đổi hành vi tạo người dùng** | cần **Q046-14** |
| Sửa / khoá người dùng | `core.user.update` (gồm bật / tắt) | `core.users.update`, `lock` / `unlock`, `clear-lockout`, `reset-password`, `sessions.revoke` | lõi tách khoá thành action riêng; thêm mở khoá đăng nhập, thu hồi phiên | có (màn đổi theo) |
| Vai trò đơn vị | `GET /roles`, `/roles/:id`, `/roles/matrix`; `core.role.create` / `update`; `core.role.rule-add` / `rule-remove` (`/roles/:id/rules…`) | `core.roles.list` / `get` (`/roles/:key`) / `permissions` / `create` / `update` / `archive` / `history` | **trỏ bằng mã (`code`) thay vì số (`id`)**; lõi không có `matrix`, không có `rule-add` / `rule-remove` riêng (luật Cho / Cấm sửa trong `update`); lõi thêm lưu trữ, lịch sử | cần **Q046-15** |
| Gán / gỡ vai | `core.user.role-assign` / `role-revoke` (`/users/:id/roles…`) | `core.roles.assign` / `revoke` (cùng đường) | cùng đường, khác mã action (bí danh được) | có |
| Quyền theo chi nhánh, bản đồ màn | `/quyen-chi-nhanh/*`, `/man-hinh` | không có | riêng của app — **giữ** | giữ |

### Chia bước đề xuất

| Bước | Nội dung | Phụ thuộc |
|---|---|---|
| 5d-2a | Đăng nhập: `core.auth.login / refresh / logout / me / change-password`; gỡ route + bộ hãm trong bộ nhớ của app; `wp-sso` cấp phiên lõi | Q046-13; web (`lib/auth.tsx`, `lib/api.ts`) đổi cùng PR hoặc giữ chỗ riêng |
| 5d-2b | Người dùng: `core.users.*` (bí danh `core.user.create` / `update`) | Q046-14; màn Người dùng |
| 5d-2c | Vai trò: `core.roles.*` (bí danh `core.role.*`, `core.user.role-*`) | Q046-15; màn Vai trò (Role Editor) |

Mỗi bước: test hợp đồng hiện có giữ đường dẫn; đổi khuôn ra phải sửa web cùng lúc, nên mỗi bước chạm `apps/web` — giữ chỗ phải có cả tệp web.


### 5d-2a. Chốt thiết kế: đăng nhập theo lõi, giữ khuôn cũ một bản (Q046-13) <!-- [2026-12-10 12:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a chốt thiết kế -->

**Quy tắc phân luồng** (một quy tắc cho mọi đường trùng tên với lõi): thân yêu cầu có `refreshTransport` (`cookie` | `body`) ⇒ **luồng lõi** (route của app gọi `runAction(<action lõi>, body, { http })` — không chép logic lõi); không có ⇒ **khuôn cũ** như hôm nay, kèm header `Deprecation: true` (gỡ ở bản phát hành sau bản đầu tiên mang 5d-2a).

| Đường | Luồng lõi (có `refreshTransport`) | Khuôn cũ (không có) |
|---|---|---|
| `POST /api/v1/auth/login` | `core.auth.login` → `{ accessToken, expiresAt, refreshToken?, user, mustChangePassword }`; phiên ở `user_sessions`; bộ hãm `auth_throttle` | `{ token, user }`, vé cũ, bộ hãm trong bộ nhớ (như cũ) + `Deprecation` |
| `POST /api/v1/auth/change-password` | `core.auth.change-password` (chính sách mật khẩu của lõi, thu hồi phiên khác) | như cũ + `Deprecation` |
| `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout` | gắn thẳng action lõi (đường mới, không trùng) | — |
| `GET /api/v1/auth/me` | không có thân ⇒ **luôn** `core.auth.me`, trả khuôn lõi **cộng** ba trường phẳng cũ `id`, `email`, `fullName` (một bản; `role`, `tenant`, `permissions` cùng nghĩa ở hai khuôn) | — |

Giữ nguyên ở bước này: `/auth/wp-sso` (vé cũ), `/auth/logout-others` (tăng `session_version`, trả vé cũ — vé lõi của máy đó cũng hết hiệu lực vì cùng `session_version`; web nhận `token` như nay).

**Web** (`apps/web/src/lib/auth.tsx`, `lib/api.ts`, `features/access/ChangePasswordModal.tsx`):
- Ngữ cảnh an toàn (`window.isSecureContext`: `https` hoặc `localhost`): gửi `refreshTransport: 'cookie'`, đọc `accessToken`; gặp 401 thì gọi `/auth/refresh` **một lần** rồi thử lại; Đăng xuất gọi `/auth/logout`.
- Không an toàn (`http://` qua IP / tên miền LAN): **giữ khuôn cũ** — cookie `bizcity_rt` của lõi luôn có cờ `Secure`, trình duyệt bỏ ⇒ không làm mới được, người dùng bị đăng xuất mỗi 30 phút. Bản cài `http` cần HTTPS trước khi gỡ khuôn cũ (ghi vào hướng dẫn nâng cấp khi gỡ).

**Test** (`apps/api/test/dang-nhap-loi.test.ts` mới): luồng lõi đăng nhập / làm mới / đăng xuất (vé làm mới bị thu hồi), đổi mật khẩu theo lõi, `/auth/me` đủ trường cũ + mới, khuôn cũ còn chạy và có `Deprecation`. 86 tệp test dùng `helpers.setupTenant` (khuôn cũ) **không đổi** trong bước này.

### 5d-2b. Chốt thiết kế: người dùng theo lõi, giữ khuôn cũ một bản (Q046-14) <!-- [2026-12-10 03:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b chốt thiết kế -->

Cùng quy tắc phân luồng với 5d-2a: web ở ngữ cảnh an toàn (`https` / `localhost`) đi luồng lõi; `http://` qua LAN giữ khuôn cũ một bản phát hành, gắn `Deprecation: true`.

| Đường | Luồng lõi | Khuôn cũ (giữ một bản) |
|---|---|---|
| `POST /api/v1/users` | thân **không** có `password` ⇒ `core.users.create` `{ email, fullName, role, confirmPassword? }` → `{ user, temporaryPassword }`: lõi sinh mật khẩu tạm, trả **một lần**, `must_change_password = true`; đòi xác thực lại (`confirmPassword`, hoặc phiên lõi đã xác thực lại trong 10 phút) | thân có `password` ⇒ `core.user.create` của app như nay + `Deprecation` |
| `PATCH /api/v1/users/:id` | thân chỉ `fullName` / `role` ⇒ `core.users.update` | thân có `password` hoặc `isActive` ⇒ `core.user.update` như nay + `Deprecation` |
| `GET /api/v1/users/:id`, `POST …/:id/lock`, `/unlock`, `/clear-lockout`, `/reset-password`, `/sessions/revoke`, `/invite/resend`, `/invite/revoke` | gắn thẳng action lõi (đường mới, không trùng) | — |
| `GET /api/v1/users`, `GET /api/v1/users/:id/effective-permissions` | **giữ bản của app** ở bước này: `core.users.list` là bảng chuẩn có trang / lọc, đổi cùng màn bảng chuẩn (S046-9) | — |

**Danh sách route giữ (SC-AUTH-03).** `POST /api/v1/users`, `PATCH /api/v1/users/:id` trùng đường với action lõi nên là route phân luồng (như `/auth/login` ở 5d-2a): thêm hai dòng lớp `quyen` vào `tests/conformance/checks/authz/route-giu.json` — preHandler `users:write`, action được chọn chạy qua `runAction` (quyền, đầu vào, idempotency, bằng chứng của runtime). Gỡ hai dòng khi bỏ khuôn cũ. <!-- [2026-12-10 03:55 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b route giữ -->

**Phải đổi mật khẩu.** Cổng của lõi (`MUST_CHANGE_PASSWORD_ROUTES`) chỉ chặn vé lõi (có `ssn`). Vì vậy:
- `/auth/login` khuôn cũ gặp người `must_change_password = true` ⇒ **từ chối** (403, lý do `MUST_CHANGE_PASSWORD`, lời nhắn: đăng nhập qua `https` để đổi, hoặc nhờ quản trị đặt lại). Vé cũ không bao giờ cấp cho người còn mật khẩu tạm.
- Web luồng lõi: `mustChangePassword` (đăng nhập / `/auth/me`) ⇒ mở hộp Đổi mật khẩu, **không đóng được** tới khi đổi xong.

**Web** (`apps/web/src/features/access/UsersPage.tsx`):
- Ngữ cảnh an toàn: form Thêm bỏ ô mật khẩu; lõi đòi xác thực lại thì hỏi "Mật khẩu của bạn" rồi gửi lại; hiện mật khẩu tạm **một lần** (nút chép, cảnh báo không xem lại được). Khoá / Mở khoá đi `lock` / `unlock`; "Đặt lại mật khẩu" đi `reset-password` (`mode: 'temporary'`, hiện mật khẩu tạm một lần) — chưa cấu hình thư nên không dùng `mode: 'email'`.
- `http://`: như nay (quản trị đặt mật khẩu).

**Test** (`apps/api/test/nguoi-dung-loi.test.ts` mới): tạo theo lõi → mật khẩu tạm đăng nhập được (luồng lõi) với `mustChangePassword`, bị cổng lõi chặn tới khi đổi; khuôn cũ đăng nhập người đó bị từ chối; khoá / mở khoá / đặt lại mật khẩu; khuôn cũ `POST` / `PATCH` còn chạy và có `Deprecation`. Các tệp test dùng `POST /users` có `password` **không đổi** ở bước này.

### 5d-2c. Chốt thiết kế: vai trò theo lõi, giữ khuôn cũ một bản (Q046-15) <!-- [2026-12-10 05:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c chốt thiết kế -->

Đối chiếu lõi beta.13 (`role-actions`): `:key` ở đường dẫn nhận vai hệ thống, `r-<slug>` **và mã vai riêng cũ của app** (`^[a-z][a-z0-9_-]{1,59}$`) ⇒ vai đã có không phải đổi mã (giữ ECP-13). Chỉ vai **tạo mới** theo lõi phải có mã `r-<slug>` (`TENANT_ROLE_CODE_RE`). Luật Cho / Cấm sửa trong `core.roles.update` (`addRules`, `removeRules` có lý do).

Quy tắc phân luồng: đường trỏ vai bằng **số** (`tenant_roles.id`) hoặc thân khuôn cũ ⇒ bản của app + `Deprecation: true` (một bản phát hành); trỏ bằng **mã** / thân khuôn lõi ⇒ action lõi.

| Đường | Luồng lõi | Khuôn cũ (giữ một bản) |
|---|---|---|
| `GET /api/v1/roles/:x` | `x` không phải số ⇒ `core.roles.get` | `x` là số ⇒ chi tiết của app |
| `PATCH /api/v1/roles/:x` | `x` là mã ⇒ `core.roles.update` (`label`, `addRules`, `removeRules`, `version`) | `x` là số, hoặc thân có `isActive` ⇒ `core.role.update` của app |
| `POST /api/v1/roles` | mã `r-<slug>` ⇒ `core.roles.create` (nhận luôn `rules`) | mã khác ⇒ `core.role.create` của app |
| `POST /api/v1/roles/:id/rules`, `…/rules/:ruleId/remove` | — (web chuyển sang `PATCH` `addRules` / `removeRules`) | giữ + `Deprecation` |
| `POST /api/v1/users/:id/roles` | thân không có `tenantRoleId` / `scopeType` / `scopeId` ⇒ `core.roles.assign` (`role` = khoá vai, `scope: { type, id }`) | có ⇒ `core.user.role-assign` của app |
| `POST /api/v1/users/:id/roles/:assignmentId/revoke` | `core.roles.revoke` (cùng đường, cùng thân `reason`) | — |
| `GET /api/v1/roles/permissions`, `/roles/history`, `POST /roles/:key/archive` | gắn thẳng action lõi (đường mới) | — |
| `GET /api/v1/roles`, `GET /api/v1/roles/matrix`, `GET /users/:id/roles` | **giữ bản của app**: danh sách khác khuôn (`{ roles }`), ma trận lõi chưa có — đề nghị lõi thêm (Q046-15) | — |

Bật lại vai: lõi chỉ có `archive` (một chiều); app còn `isActive` bật / tắt ⇒ giữ ở khuôn cũ một bản, ghi đề nghị lõi (`restore`) cùng ma trận.

**Web** (`modules/phan-quyen/web/`, bước riêng **5d-2c-web**, giữ chỗ sau khi S046-17 trả các tệp màn phân quyền — tránh làm song song): trỏ vai bằng mã; thêm / gỡ luật đi `PATCH /roles/:key`; tạo vai tự thêm tiền tố `r-` vào mã người nhập. Gán vai theo khuôn lõi. Danh sách, ma trận đọc như nay.

**Test** (`apps/api/test/vai-tro-loi.test.ts` mới): đọc / sửa / thêm, gỡ luật theo mã (vai cũ mã không tiền tố vẫn trỏ được); tạo `r-…`; gán / thu hồi theo lõi; khuôn cũ còn chạy và có `Deprecation`. 23 tệp test dùng `/roles` theo số **không đổi** ở bước này.

### 5c. Chốt thiết kế: cài đặt theo lõi beta.21 <!-- [2026-12-12 10:17 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5c chốt thiết kế -->

Lõi đã có đủ ba thứ 5c chờ (open-silk #580, vào beta.18): `core.settings.impact`, `scope` + `scopeId` khi đọc, `registerSettingsGroups(fn)`. App ghim beta.21. <!-- [2026-12-12 03:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5c sửa số bản -->

| Việc | Cách làm |
|---|---|
| Gắn action | `mountActions(app, SETTINGS_ACTIONS)` (năm đọc / ghi + `impact`) thay `settingsValuesRoutes` + `settingsOverviewRoutes`; gỡ `settings-values.routes.ts` (mã `core.settings.set` của app trùng mã lõi — chỉ được một nơi khai) và `settings-overview.routes.ts` |
| Nhóm | `registerSettingsGroups` với bảng miền → nhóm của HT13 (`duyet` · `ketoan` · `nhaplieu` · `he-thong`) chuyển nguyên từ `settings-overview.routes.ts` sang `settings-groups.ts` (giữ `groupOf`, `isSecretKey` cho test `cau-hinh-tong-quan`) |
| Đơn vị hạch toán | bậc `accounting_unit` đã khai (`alias: 'accountingUnitId'`); web gọi `?scope=accounting_unit&scopeId=<id>`. Hiện web chưa gọi tham số này (đọc theo đơn vị), nên không có chỗ gọi cần đổi |
| Khuôn trả về | Khuôn lõi **không** phải tập cha của khuôn app: lịch sử của lõi trả `items`, app (và web) đọc `versions`. Bản sao ở app trả cả hai, kèm `key`; khoá lạ vẫn 404, khoá chưa đi đường chung vẫn 400 kèm lời chỉ đường. <!-- [2026-12-12 03:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5c sửa: không phải tập cha --> |

**Hai khác biệt chính sách** — nhận theo đề xuất dưới, chủ dự án xác nhận 2026-12-12 (Q046-25): <!-- [2026-12-12 03:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5c Q046-25 chốt -->

1. **Quyền đọc.** Bốn route đọc của app chỉ cần đăng nhập; action đọc của lõi gác `documents:read`. Vai `staff` (nhân viên theo chi nhánh) chỉ có `catalog:read` ⇒ mất đọc cài đặt như `bizcity.kho.negative_stock`, phần riêng người dùng. Đề xuất: app gắn bản sao bốn action đọc với `permission: 'catalog:read'` (mọi vai app đều có); ghi và `impact` giữ `settings:write` của lõi.
2. **MCP / trợ lý.** Bốn action đọc của lõi mở MCP và cho trợ lý đọc (`mcp: true`, `ai: 'read'`); app đang không mở. Đề xuất: giữ như cũ (`mcp: false`, `ai: 'deny'`) trên bản sao; mở lại là quyết định riêng của chủ.

Cả hai đổi nằm trong bản sao ở app, không sửa lõi. Nếu sau này lõi đổi quyền đọc cho khớp (đề xuất bậc 4) thì bỏ bản sao.

## 5e. Phân tích năm màn web: chỗ nào đổi được, chỗ nào không <!-- [2026-12-10 05:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5e kế hoạch: đo từng màn trước khi đổi (chủ dự án: "kế hoạch tài liệu trước, để phân tích rõ, tránh nhầm") -->

**Đo trên:** open-ketoan `origin/dev` sau #1257 (S046-9a, đã nạp CSS + token của web-shell); lõi `0.8.0-beta.15`.

Bảng phân loại web ([PHAN-LOAI-WEB.md](PHAN-LOAI-WEB.md), 06/12) xếp năm màn này vào "L?": lõi đã có, chỉ chờ đổi API phía máy chủ. **Đo tận nơi thì chỉ một màn đúng như vậy.** Bốn màn còn lại khác về khái niệm hoặc nguồn dữ liệu, không phải chỗ đổi một-một.

| Màn app | Dòng | Bản lõi | Máy chủ đã gắn action lõi chưa | Kết luận |
|---|---|---|---|---|
| `layout/ThongBao.tsx` (bảng ở thanh mép phải) | 42 | `notify-bell` · `NotificationBell` | ✅ `core.notify.mine` / `core.notify.read` (5b, #1172) | **Đổi được.** Cùng khuôn dữ liệu (`NotifyItem` = `Item` của app). Khác chỗ đặt, xem Q046-16 |
| `components/KpiCards.tsx` (hàng thẻ số đầu danh sách) | 40 | `dashboard` · `KpiCard` | — | **Không phải bản thay.** Thẻ lõi là *định nghĩa* thẻ gắn một action (`action`, `value(d)`), tự gọi máy chủ. Thẻ app là *thành phần vẽ*: nhận số sẵn, có màu theo mức, bấm mở màn / lọc, thu gọn nhớ theo máy. Xem Q046-17 |
| `phan-he/dev/tra-ma/TraMaPage.tsx` (DEV02) | 265 | `inspector-bar` · `InspectorBar` | ✅ `core.inspect.*` (Bàn soi) | **Không phải bản thay.** Tra mã đọc `core.devtools.trace` / `core.devtools.request` (Tempo + Loki, có lọc theo đơn vị, "Chép cho AI"). Bàn soi đọc vết trong tiến trình (`core.inspect.*`). App đã gắn cả hai: Bàn soi ở chân màn (#1189), `MaTraCuu` mở Bàn soi. ⇒ chuyển Tra mã cùng devtools ở **S046-15** (lõi D1 đã có `core.devtools.*`), không ở 5e |
| `components/NhapExcelWizard.tsx` + `lib/nhapExcel.ts` | 304 + 801 | `import-sheet` · `ImportSheet` | ❌ `core.imports.*`, `core.meta.screens` chưa gắn | **Không phải bản thay.** Trình của app đọc Excel ở trình duyệt, ghép cột, rồi gọi REST từng loại danh mục (`/warehouses`, `/branches`, `/item-classes/group`… 19 tệp dùng `NutNhapExcel`). `ImportSheet` của lõi là việc nhập ở máy chủ (`core.imports.*`), lấy khuôn cột từ `core.meta.screens`. Đổi = máy chủ nhận việc nhập theo thực thể cho từng danh mục ⇒ việc riêng, sau đợt 4 (danh mục theo lõi). `lib/nhapExcel.ts` đang trong giữ chỗ NT-DM-021 |
| `features/system/ConfigCenterPage.tsx` + `ConfigChangeForm.tsx` | 243 + 110 | `settings-screen` · `SettingsScreen` | ❌ chờ open-silk #580 (5c) | **Chờ 5c.** Đổi màn sau khi máy chủ gắn `core.settings.*` |

**Đã quyết (2026-12-10, chủ dự án "đồng ý đề xuất"):** Q046-16 = (a), Q046-17 = (b) — open-silk #597. <!-- [2026-12-10 06:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — Q046-16, Q046-17 đã quyết -->

### Việc 5e còn lại sau khi đo

**5e-1 xong (#1270 vào `dev`):** chuông lõi trên thanh trên cùng, bỏ mục Thông báo ở thanh mép phải; `ScreenStyles` nạp ở gốc (chỉ lớp `bz-*`). <!-- [2026-12-10 07:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5e-1 xong -->

1. **5e-1 — Thông báo theo lõi** (sau Q046-16):
   - Thay `ThongBaoPanel` / `useThongBao` bằng `NotificationBell` của lõi, qua bộ chuyển `call` như `banSoiCall.ts`: `core.notify.mine` → `GET /api/v1/notifications`, `core.notify.read` → `POST /api/v1/notifications/read`.
   - Mở đường dẫn bằng `onOpenLink` → `navigate(link)`.
   - Theo lõi: đọc lại mỗi 60 giây (app hiện 120 giây); mỗi lần đánh dấu tối đa 100 mã (Q046-11 đã nhận); máy chủ chưa gắn ⇒ không vẽ.
   - Tệp: `layout/ThongBao.tsx` (xoá hoặc còn bộ chuyển), `layout/rail/RightRail.tsx` (kiennt sửa 09/12) hoặc thanh trên cùng, tuỳ Q046-16; test vẽ bằng `react-dom/server` với `initial`.
2. **KpiCards** (sau Q046-17): (a) xếp lại là N/T, giữ ở app; hoặc (b) đề nghị lõi thêm thành phần vẽ (`KpiStrip`: nhãn, số, mức màu, bấm, thu gọn), rồi app đổi nguồn cung. `uiKitHost` (S046-17 giữ) đang cấp `KpiCards` cho module, nên đổi nguồn cung phải chờ S046-17.
3. **Tra mã** → ghi sang S046-15 (bước 5 ở app: gắn mount devtools của lõi). Không làm trong 5e.
4. **Nhập Excel** → việc mới sau đợt 4. Không làm trong 5e. Đề xuất ghi một dòng checklist khi đợt 4 có kế hoạch danh mục theo lõi.
5. **ConfigCenter** → làm cùng 5c (chờ #580).

Sửa bảng phân loại: `PHAN-LOAI-WEB.md` ghi KpiCards, TraMa, NhapExcelWizard là "L?" (chờ API). Đo lại: KpiCards là T (thành phần vẽ, lõi không có bản tương ứng), TraMa thuộc S046-15, NhapExcelWizard là C cần máy chủ đổi trước (đợt 4).

## 4. Câu hỏi

- **Q046-11** — Thông báo theo lõi có ba thay đổi hành vi: mở MCP (`mcp: true`), khoá API gọi `core.notify.mine` bị 403 thay vì hộp rỗng, tối đa 100 mã mỗi lần đánh dấu. Nhận theo lõi? Đề xuất: nhận cả ba (chuông là của người dùng, khoá API không có hộp thư; MCP chỉ đọc hộp của chính người gọi).
- **Q046-16** — Thông báo theo lõi (5e-1): `NotificationBell` của lõi là chuông + bảng thả xuống, lõi đặt ở đầu khung (`shell:header:trailing`); app đang để bảng thông báo ở thanh mép phải (số chưa đọc trên biểu tượng). Đặt ở đâu? (a) chuông lõi trên thanh trên cùng, bỏ mục Thông báo ở thanh mép phải; (b) giữ mục ở thanh mép phải, nhúng chuông lõi vào bảng; (c) đề nghị lõi tách phần danh sách (`NotifyList`) để app giữ thanh mép phải. Đề xuất: (a) — một chuẩn cho mọi app, ít mã keo nhất. <!-- [2026-12-10 05:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5e kế hoạch -->
- **Q046-25** — <!-- [2026-12-12 10:17 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5c Q046-25 --> Cài đặt theo lõi (5c) có hai khác biệt chính sách (§5c): (1) quyền đọc `documents:read` của lõi làm vai `staff` mất đọc cài đặt — đề xuất bản sao ở app đọc bằng `catalog:read`; (2) bốn action đọc mở MCP — đề xuất giữ đóng. Nhận theo đề xuất, đổi lại nếu chủ khác ý. *Đề xuất: nhận cả hai.* ✅ Chủ dự án xác nhận 2026-12-12: nhận cả hai. <!-- [2026-12-12 03:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5c Q046-25 chốt -->
- **Q046-17** — `KpiCards` (hàng thẻ số đầu danh sách, 14 tệp dùng, cả màn app và module qua `uiKitHost`) không có bản lõi tương ứng (`KpiCard` của lõi là thẻ gắn action). (a) giữ ở app, xếp lại T; (b) đề nghị lõi thêm thành phần vẽ `KpiStrip`, app đổi nguồn cung sau S046-17. Đề xuất: (b) — thẻ số đầu danh sách là thứ mọi app quản lý cần. <!-- [2026-12-10 05:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5e kế hoạch -->
- **Q046-12** — Đưa bảng người dùng của lõi vào CSDL open-ketoan bằng cách nào? (a) app khai nguồn migration lõi (`registerMigrationSources([{ name: 'platform', dir: PLATFORM_MIGRATIONS_DIR }, …])`): đúng hướng "lõi giữ bảng nền" nhưng chạm điểm chặn 1 (đảo chủ 26 bảng nền, đợt 4) vì mọi migration nền của lõi sẽ chạy trên CSDL app. (b) app viết một migration riêng sao phần `users` / `user_sessions` / `auth_throttle` của 0021 + 0022: nhanh, nhưng hai bên giữ hai bản. Đề xuất: (b) ngay cho 5d, ghi nợ trả ở đợt 4.

## Nhật ký

- 2026-12-12 — <!-- [2026-12-12 10:17 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5c giữ chỗ --> Lõi beta.21 đã có `core.settings.impact`, `scope` + `scopeId`, `registerSettingsGroups` (open-silk #580, #608). Chốt thiết kế 5c (§5c), giữ chỗ; hai khác biệt chính sách chờ Q046-25.
- 2026-12-12 — <!-- [2026-12-12 03:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5c xong --> 5c xong, vào `dev` (f0149835, đẩy thẳng theo lệnh chủ dự án vì hook so nhánh tính năng với `main`, nơi chưa có hai lỗi biểu đồ có sẵn trên `dev`). Test chạm cài đặt: 95 tệp đạt, 0 ca đỏ. Còn nợ trên `dev`: SC-MOD-1 `ban-hang/routes.tsx`, SC-UI-1 `BieuDoBanHangPage.tsx`.
- 2026-12-10 12:00 — 5d-2c-web xong (#1231 vào `dev`); trả chỗ. Khác thiết kế: (1) thu hồi vai chuyển `core.roles.revoke` — thu hồi lần hai trả 200 + `alreadyRevoked` thay vì 409; (2) đăng ký bộ kiểm phạm vi cho `core.roles.assign` (chi nhánh / kho / vùng phải thuộc đơn vị) — #1210 để hở; (3) lõi không hỏi lại mật khẩu khi thêm luật rủi ro cao, xác thực lại chuyển sang lúc gán vai; (4) bật / tắt vai giữ khuôn cũ tới open-silk #577. <!-- [2026-12-10 12:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c-web xong -->
- 2026-12-10 07:30 — 5d-2c phần API xong (#1210 vào `dev`); trả chỗ. Khác thiết kế: (1) gán vai chỉ đi lõi khi thân có `scope` hoặc `role` là mã `r-<slug>` — thân cũ chỉ có `role` hệ thống giống hệt thân lõi, đi lõi thì đổi hành vi (403 xác thực lại); (2) thu hồi **giữ bản app** — lõi trả 200 khi thu hồi lần hai, app 409, cùng đường cùng thân nên không phân luồng được; chuyển sang `core.roles.revoke` cùng 5d-2c-web. Đề nghị lõi: open-silk #577. Còn 5d-2c-web (chờ S046-17). <!-- [2026-12-10 07:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c API xong -->
- 2026-12-10 05:30 — Chốt thiết kế 5d-2c (§5d-2c), giữ chỗ; đề nghị lõi thêm ma trận quyền × vai và bật lại vai. <!-- [2026-12-10 05:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c -->
- 2026-12-10 05:00 — 5d-2b xong (#1203 vào `dev`); trả chỗ. Khác thiết kế: lý do từ chối khuôn cũ dùng mã có sẵn của lõi `AUTH_PASSWORD_CHANGE_REQUIRED` (không thêm `MUST_CHANGE_PASSWORD`); `PATCH` theo lõi trả thêm `sessionsRevoked` cho bản cũ. Còn 5d-2c (vai). <!-- [2026-12-10 05:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b xong -->
- 2026-12-10 03:00 — Chốt thiết kế 5d-2b (§5d-2b), giữ chỗ. <!-- [2026-12-10 03:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b -->
- 2026-12-10 02:30 — 5d-2a xong (#1195 vào `dev`); trả chỗ. Thêm so với thiết kế: đặt `password_set_at` ở mọi chỗ ghi mật khẩu; web gom các 401 cùng lúc vào một lần làm mới (vé làm mới xoay vòng — gửi lại vé cũ thì lõi thu hồi cả họ phiên). Còn 5d-2b, 5d-2c. <!-- [2026-12-10 02:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a xong -->
- 2026-12-09 20:25 — Đối chiếu xong; giữ chỗ 5a ở [CLAIMS](../CLAIMS.md).
- 2026-12-10 00:50 — Q046-13…15 quyết theo đề xuất; chốt thiết kế 5d-2a (§5d-2a), giữ chỗ. <!-- [2026-12-10 12:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a -->
- 2026-12-10 00:20 — Đối chiếu 5d-2 (§5d-2): chung bảng, vé cũ / mới sống chung; ba điểm cần quyết Q046-13…15. <!-- [2026-12-10 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2 đối chiếu -->
- 2026-12-09 23:50 — 5b xong (#1172), 5d-1 xong (#1171); trả chỗ. Còn 5c (chờ lõi), 5d-2 (gắn AUTH_ACTIONS, đối chiếu riêng), 5e (chờ S046-9). <!-- [2026-12-09 11:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5b, S046-5d-1 xong -->
- 2026-12-09 22:30 — Q046-12 quyết (a); chốt thiết kế 5d-1 (§5d), giữ chỗ. <!-- [2026-12-09 10:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d -->
- 2026-12-09 21:55 — Q046-11 quyết: nhận cả ba. Giữ chỗ 5b: `notify.actions.ts` xuất `core.notify.mine` / `core.notify.read` của lõi kèm bí danh `core.notification.list` / `core.notification.read`; không gắn `core.notify.prefs` / `prefs-set` (bảng `notification_prefs` là migration lõi 0011, CSDL app chưa có — cùng gốc Q046-12). Chờ S045-13 H (beta.13) vào `dev`. <!-- [2026-12-09 09:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5b -->
- 2026-12-09 21:40 — 5a xong (#1155 vào `dev`, 04d0fdcf); trả chỗ. <!-- [2026-12-09 09:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5a xong -->
