# PHASE-045 · 60 — Phân tích: năng lực của lõi Open Silk mà open-ketoan chưa dùng
<!-- [2026-12-07 11:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — chủ dự án 2026-12-07: "lập tài liệu phân tích kỹ cho phase 0.45 vấn đề này … UIF rất quan trọng, user login, và khá nhiều năng lực open-ketoan không dùng của open-silk" -->

> **Người đọc:** chủ dự án, lane R, nhóm nghiệp vụ open-ketoan (Thủy, Hoàng).
> **Tài liệu này chỉ phân tích và đề xuất.** Không đổi mã, không đổi thứ tự cổng G0…G6. Mỗi việc đề xuất đi bằng claim riêng (R-FLOW).
> **Liên quan:** [PHASE-046 App mỏng](../PHASE-046-APP-MONG/README.md) (bảng đo N/L/C/T/G) · [bảng chuyển đăng nhập](../PHASE-046-APP-MONG/CHUYEN-DANG-NHAP.md) · open-silk [thiết kế 50 người dùng](https://github.com/hoanganh8389/open-silk/blob/main/docs/phases/PHASE-003-KHUNG-QUAN-TRI-CHUNG/50-NGUOI-DUNG-DANG-NHAP-VAI.md) (việc B14) · [`docs/uif/10`](../../uif/10-THIET-KE-KT-2-3-4.md).

## 1. Kết luận ngắn

1. **open-ketoan dùng lõi như một thư viện, chưa dùng lõi như một nền có sẵn tính năng.** Mã app import lõi rất nhiều (khung action, lỗi, CSDL, cổng quyền), nhưng trong **23 migration của lõi chỉ nhận 5; 18 cái đang hoãn** — tức phần lớn tính năng có bảng riêng của lõi chưa chạy trên CSDL kế toán (§3).
2. **Đăng nhập và người dùng là chỗ lệch nặng nhất về bảo mật.** open-ketoan còn đăng nhập riêng. So từng điểm với lõi thì thiếu: thu hồi phiên khi đăng xuất, tạm khoá lưu ở CSDL, mật khẩu tạm bắt đổi, lời mời, quên / đặt lại mật khẩu, chính sách mật khẩu mạnh (§4). Việc chuyển đã có tên ở lõi (B14) nhưng **chưa có dòng nào trong checklist PHASE-045**.
3. **UIF đã có khung ở cả hai phía nhưng chưa nối.** open-ketoan đã khai `bizcity.item-lifecycle.json` và sổ nợ; mã vẫn ghi thẳng trạng thái, chưa đi qua `recordItemSteps` của lõi. Điều kiện phiên bản lõi (≥ beta.4) **nay đã đủ** (dev đang beta.7) (§5).
4. **Danh mục (`@bizcity/catalog`) không phải là thiếu sót.** Gói ghi rõ "open-ketoan không cài gói này" theo ADR-0002: kế toán là nguồn sự thật. Không nên cài gói này vào kế toán chỉ để "mỏng app" — sẽ sinh bảng danh mục song song (§5.3).
5. **Đề xuất:** thêm một việc có tên vào PHASE-045 cho "đăng nhập về lõi" (làm sau S045-19, trước B6), và chốt từng năng lực đang hoãn là *nhận / không nhận / để sau* (§6, §7).

## 2. Nguồn số liệu và mức tin cậy

| Thứ đo | Ở đâu | Ngày |
|---|---|---|
| Mã open-ketoan | `origin/dev` `3376acc8` | 2026-12-07 |
| Tài liệu open-ketoan | `origin/main` `b10ec668` | 2026-12-07 |
| Lõi open-silk | `origin/main` sau #485, #486 (`ae03f2ce`); bản phát hành mới nhất `0.8.0-beta.11` | 2026-12-07 |
| Lõi open-ketoan đang cài | `0.8.0-beta.7` (tụt 4 bản) | `apps/api/package.json` |

- **Tự kiểm trong tài liệu này** (đọc tệp, đếm bằng `git grep` / `wc -l`): mọi số ở §3, §4, §5 trừ chỗ ghi "số của PHASE-046".
- **Số của PHASE-046** (2 664 dòng web "L?", 26 680 dòng C…): do agent đo ngày 06/12, PHASE-046 ghi "chưa kiểm tận nơi". Ở đây chỉ kiểm lại ba tệp: `NhapExcelWizard` 304, `KpiCards` 40, `ThongBao` 42 dòng — khớp.
- **Chưa kiểm:** xem §8.

## 3. Bức tranh chung

### 3.1 Dùng như thư viện: nhiều

Số lần import trong `apps`, `packages`, `modules` (không tính test):

| Từ lõi | Lần import | Dùng làm gì |
|---|---|---|
| `@bizcity/module-sdk` (+ `/web`) | 274 | khung module, màn của phân hệ |
| `@bizcity/platform/db/*` | 141 | kết nối CSDL, migration, site |
| `@bizcity/platform/core/actions` | 80 | khung action (định nghĩa, gắn route, bằng chứng) |
| `@bizcity/platform/core/errors` · `http` | 95 | phong bì lỗi, trả lời HTTP |
| `@bizcity/platform/core/auth` · `authz/*` · `security/*` | 86 | cổng quyền, băm mật khẩu, ký vé, trạng thái phiên |
| còn lại (settings, audit, policies, documents, events, notify, workflow…) | ~165 | hàm dùng lẻ |
| `@bizcity/web-shell` | **0** | — |
| `@bizcity/catalog`, `@bizcity/testing`, `@bizcity/cli` của lõi | **0** | — |

### 3.2 Dùng như nền có tính năng: ít

Lõi hiện có khoảng **117 action dựng sẵn trong 28 nhóm** (`core.auth.*` 12, `core.users.*` 13, `core.roles.*` 9, `core.sync.*` 14, `core.authority.*` 11, `core.settings.*`, `core.notify.*`, `core.imports.*`, `core.task.*`, `core.item.*`…). open-ketoan **không import bộ action dựng sẵn nào** (`auth-actions`, `users-admin-actions`, `role-actions`, `settings-actions`, `jobs-actions`… không có trong danh sách import); app tự định nghĩa action của mình trên khung của lõi.

Bằng chứng cứng nhất là `packages/ketoan-legacy/src/migrate-hooks.ts` (`CORE_COVERED_BY_KETOAN`):

| Migration lõi | Năng lực | Trạng thái ở open-ketoan |
|---|---|---|
| 0001–0004 | 26 bảng nền, vai theo app, `external_sub`, secrets | coi như đã có (app tự tạo bằng migration cũ) |
| 0012 | cột khoá / thuê của mã giao (peer-delivery) | **chạy** |
| 0005 | trục chứng từ | hoãn (chờ `0187_truc_chung_tu.sql` của app) |
| 0006 | bậc cài đặt mở | không chạy (ràng buộc cũ còn hợp lệ) |
| 0007, 0016 | cơ chế danh mục, chủ dữ liệu (`data_authority`, `entity_links`) | hoãn — kế toán là chủ danh mục |
| 0008 | giá trị trường mở rộng | hoãn |
| 0009 | hoạt động của thực thể | hoãn — app có nhật ký thao tác riêng |
| 0010 | việc có hạn | hoãn |
| 0011 | quy tắc thông báo, kênh ngoài | hoãn |
| 0013, 0014, 0015 | sổ nhận, sổ nhận đồng bộ | hoãn — app nhận qua cửa nạp riêng |
| 0017 | tuỳ chọn cá nhân | hoãn |
| 0018, 0019 | nhật ký thay đổi (feed `bizcity_sync@1`) | hoãn |
| 0020 | việc nhập từ tệp | hoãn |
| **0021, 0022, 0023** | **người dùng + phiên, mã một lần + bộ hãm, chỉ mục** | **hoãn — "kế toán còn đăng nhập riêng"** |

**Nhận 5 / 23. Hoãn 18 / 23.** Các dòng hoãn đều ghi cùng một lý do: "chờ open-ketoan lên lõi qua R-FLOW". Chưa có tài liệu nào xếp thứ tự 18 dòng này; đó là việc của §7.

### 3.3 Web

`apps/web` không phụ thuộc `@bizcity/web-shell`. Lõi hiện xuất các màn: `SignInScreen`, `ChangePasswordScreen`, `SignOutButton`, `ListScreen`, `DetailScreen`, `FormSheet`, `FilterSheet`, `ImportSheet`, `DashboardScreen`, `SettingsScreen` (+ sheet sửa, lịch sử), `NotificationBell`, `InspectorBar`, `DataAuthorityScreen`, `ItemJourneyScreen`, `TrustPanel`, `SyncMailboxScreen`, `LinkedAppsScreen`… Hướng đi đã chốt ở Q046-1 (gói UI mới nhận peer react-query / react-router); chưa có mã.

## 4. Đăng nhập và người dùng

### 4.1 Hiện trạng ở open-ketoan

| Phần | Tệp | Dòng |
|---|---|---|
| API đăng nhập | `apps/api/src/modules/auth/` (`auth.routes`, `auth.service`, `auth.repository`, `auth.schemas`) | 205 |
| SSO trang quản trị | `apps/api/src/modules/auth/wp-sso.ts` | 117 |
| API người dùng, đổi mật khẩu, đăng xuất máy khác, khoá API, vai | `apps/api/src/modules/access/` (10 tệp) | 1 471 |
| trong đó quyền theo chi nhánh + màn hình (nghiệp vụ / trộn) | `quyen-chi-nhanh.ts`, `man-hinh*.ts` | 558 |
| Web | `LoginPage` 92, `ChangePasswordModal` 45, `UsersPage` 85, `UserMenu` 60, `lib/auth.tsx` 129, `ApiKeysPage` 81 | 492 |

Phần đã lấy từ lõi: băm mật khẩu (`core/security/password`), ký vé (`core/security/tokens`), `session_version` (`core/security/session-state`), cổng quyền và bộ máy phân quyền (`core/auth`, `core/authz/*`). Phần còn tự viết: **luồng** đăng nhập và quản lý người dùng.

### 4.2 So từng điểm

| Điểm | open-ketoan (`dev`) | Lõi (`core.auth.*`, `core.users.*`) | Lệch |
|---|---|---|---|
| Đăng xuất | chỉ xoá vé ở trình duyệt; **không có** `/api/v1/auth/logout` | `core.auth.logout` thu hồi phiên ở máy chủ; `all` cho mọi thiết bị | ⚠ vé đã bị chép vẫn dùng được tới khi hết hạn |
| Phiên | vé ký sẵn + `session_version`; không có bảng phiên | bảng phiên, vé truy cập 30 phút + vé làm mới xoay vòng; dùng lại vé đã xoay ⇒ thu hồi cả họ | không xem / thu hồi được từng phiên |
| Chống dò mật khẩu | đếm trong **bộ nhớ tiến trình**: 10 lần / tài khoản / 15 phút, 50 / IP | lưu ở CSDL: tạm khoá sau 5 lần (đơn vị siết được 3–5), thời gian khoá tăng dần tới 24 giờ; bộ hãm theo IP | ⚠ khởi động lại API là mất bộ đếm; nhiều bản API thì mỗi bản đếm riêng |
| Câu báo sai | một câu cho mọi trường hợp | một câu + thời gian trả lời như nhau | tương đương (thời gian: chưa đo) |
| Độ dài mật khẩu | ≥ 8 | ≥ 10 (đơn vị siết được tới 128); cấm trùng email / tên đơn vị, cấm mật khẩu phổ biến | ⚠ yếu hơn |
| Tạo người dùng | quản trị **gõ mật khẩu** cho người khác | lời mời qua email (72 giờ, dùng một lần) hoặc mật khẩu tạm **bắt đổi** lần đầu | ⚠ quản trị biết mật khẩu của nhân viên |
| Quên mật khẩu | không có; nhờ quản trị đặt lại | `core.auth.password.forgot` / `reset` (30 phút, dùng một lần) | thiếu |
| Đổi mật khẩu | có; đá máy khác trong ~1 phút | có; thu hồi phiên khác ngay | gần tương đương |
| Khoá người dùng | cờ `isActive` | khoá / mở khoá có lý do, gỡ tạm khoá, thu hồi phiên, sự kiện `core.user.locked` | thiếu lý do và sự kiện |
| Không cấp quá quyền của mình | chưa kiểm | có (`AUTHZ_ROLE_EXCEEDS_GRANTOR`) | chưa kiểm |
| Bằng chứng thao tác | route đăng nhập ghi rõ "chưa có người làm để ghi bằng chứng" | ghi bằng chứng cho đăng nhập, mời, đặt lại, khoá… (không lưu mật khẩu, mã) | thiếu dấu vết |
| Màn hình | tự vẽ, chữ tiếng Việt cứng | màn lõi vi + en, mockup u1–u9 chủ đã duyệt | hai bản |
| SSO trang quản trị | có (`wp-sso.ts`) | lõi không có — **giữ ở app** | — |
| Quyền theo chi nhánh / kho | có (`quyen-chi-nhanh.ts`) | lõi có trục phạm vi (`core.authz.scope`) | cần đối chiếu, chưa làm |

### 4.3 Vì sao nên làm sớm

- Đây là **mã bảo mật chạy song song hai bản**. Lõi sửa một lỗ thì open-ketoan không được sửa theo, và ngược lại. PHASE-046 xếp việc này ở đợt 2 (sau B6) với nhận xét "đang chạy song song logic bảo mật".
- Lõi đã viết sẵn việc **B14**: "open-ketoan: mount bộ lõi, bí danh `core.user.*`, gỡ `modules/auth` (trừ wp-sso) + `modules/access`, control plane thu hồi phiên". Trạng thái ☐, và **PHASE-045 chưa có dòng `S045-*` nào trỏ tới B14**.
- Năm cổng nghiệm thu NT-UAR-1…5 không nhắc tới đăng nhập. Nếu không gắn vào đây, việc này dễ trôi sau cả đợt 3.

### 4.4 Điều phải xong trước

1. S045-19 (lên `0.8.0-beta.11`), rồi lên bản lõi có màn đăng nhập (open-silk #485, sau beta.11).
2. Nhận migration lõi 0021, 0022, 0023 trên bảng `users` **do app sở hữu** — phải diễn tập trên bản sao CSDL (cột mới: `password_set_at`, `must_change_password`, `failed_login_count`, `locked_until`, `signup_pending`, `invited_at`…). **Chưa kiểm** có va cột nào với 0183 / các migration vai của app không.
3. Đường route trùng (`/api/v1/auth/login`, `/api/v1/auth/me`, `/api/v1/users`): đổi **một lần**, không chạy song song (điểm chặn 2 của PHASE-046).
4. Vé SSO phải cấp ra **phiên của lõi** (có dòng trong bảng phiên), nếu không đăng xuất không thu hồi được phiên vào bằng SSO.
5. Web: theo [bảng chuyển](../PHASE-046-APP-MONG/CHUYEN-DANG-NHAP.md); lõi đang đưa nốt tính năng của `LoginPage` lên (nhớ mã đơn vị, nút SSO, chân trang — open-silk #487).

## 5. UIF và danh mục

### 5.1 Vì sao UIF quan trọng với kế toán

UIF (`bizcity_item_lifecycle@1`) là chuẩn loại vật phẩm và sáu vòng đời vàng (hàng hoá, dịch vụ, vật tư, nguyên vật liệu, CCDC, TSCĐ). Với kế toán, nó trả lời câu "một món hàng / tài sản đã đi qua những bước nào, chứng từ nào" — cùng một cách ở mọi app. Phân vai chủ đã chốt: open-ketoan viết nghiệp vụ kế toán; lõi giữ khung, không mang ngữ nghĩa kế toán.

### 5.2 Hiện trạng

| Phía | Đã có | Chưa có |
|---|---|---|
| Lõi | sổ loại (`core/item-types`), ghi bước (`recordItemSteps`, `item-step`, `item-record`, `item-events`), action `core.item.journey`, màn `ItemJourneyScreen`, cổng kiểm `kiem-uif-ung-dung` | — |
| open-ketoan | `bizcity.item-lifecycle.json` (bảy loại DM20 ánh xạ vào sáu hồ sơ vàng), `bizcity.uif-no.json` (sổ nợ, chỉ được giảm), thiết kế KT-2 / 3 / 4 đã chốt ([docs/uif/10](../../uif/10-THIET-KE-KT-2-3-4.md)), claim UIF-CANON đang mở | **mã chưa gọi `recordItemSteps`**; chưa có sáu test đường vàng (KT-2); migration KT-3 / KT-4 chưa viết; cổng UIF chưa nối vào CI |

- Sổ nợ hiện ghi **8 chỗ ở 4 tệp** (mục `AC-3`: `asset-plan.ts` 1, `asset.service.ts` 3, `catalog-trash.ts` 1, `mua-hang/ghep-ma.ts` 3). Dòng claim UIF-CANON lại ghi "18 chỗ ghi thẳng trạng thái". **Hai số lệch nhau — cần người giữ claim đối chiếu**; tài liệu này không đoán số nào đúng.
- `docs/uif/10` ghi KT-2 bị chặn vì "cần lõi ≥ 0.8.0-beta.4, dev đang beta.3". **Nay dev đã ở beta.7** ⇒ theo số phiên bản thì hết chặn. Chưa ai chạy thử.
- Vì 0009 (hoạt động của thực thể) đang hoãn: **chưa kiểm** `recordItemSteps` có cần bảng của migration nào trong 18 dòng hoãn không. Nếu cần, UIF phụ thuộc vào quyết định ở §7.

### 5.3 Danh mục: đừng gộp vội

- `@bizcity/catalog` (phân loại, mặt hàng, ĐVT, tổ chức, kho, đối tác; bảng tiền tố `cc_`) là danh mục **trung lập ngành cho app chạy độc lập** (Cake, Kiot…). README và `package.json` của gói ghi: **"Kế toán không cài gói này"**; khi nối kế toán thì kế toán là nguồn sự thật, app kia thành bản chiếu (ADR-0002).
- Màn `OrgUnitScreen`, `CategoryScreen` nằm **trong gói catalog**, gọi action ghi vào bảng `cc_*`. Vì vậy ba dòng "Cơ cấu tổ chức 991 → OrgUnitScreen", "Nhóm hàng 495 → CategoryScreen", "Đơn vị tính 176 → UOM" **không phải là thay thẳng**: thay màn là kéo theo bảng danh mục thứ hai.
- Muốn dùng chung giao diện mà vẫn một nguồn dữ liệu thì lõi phải tách màn khỏi kho (cùng màn, action do app cung cấp). Đây là việc thiết kế ở open-silk, chưa có.
- `KpiCard` ở lõi là một **kiểu thẻ của `DashboardScreen`**, không phải thành phần rời; thay `KpiCards` nghĩa là chuyển màn tổng quan sang `DashboardScreen`.

## 6. Thứ tự ưu tiên đề xuất

| # | Năng lực | Vì sao ở vị trí này | Chờ gì |
|---|---|---|---|
| 1 | UAR (B3–B6) | đã là đường chính của phase | S045-4, S045-11, S045-19 |
| 2 | **Đăng nhập, người dùng, vai (B14)** | lệch bảo mật thật (§4.2); lõi đã có đủ; càng để lâu càng nhiều mã bám vào bản riêng | S045-19 + bản lõi có màn; diễn tập migration 0021–0023 |
| 3 | **UIF: KT-2 rồi `recordItemSteps`** | chủ đánh giá rất quan trọng; phiên bản lõi đã đủ; nhóm nghiệp vụ làm | đối chiếu sổ nợ; kiểm phụ thuộc migration |
| 4 | Thông báo, cài đặt, tra mã, nhập Excel (đợt 2 của PHASE-046) | cùng kiểu với đăng nhập: đổi API sang action lõi rồi thay màn | S046-4 ở lõi |
| 5 | Gói UI (DataGrid, ReportPanel, khung app) | khối lớn nhất (13,5k dòng C ở web), giá trị dùng lại cao | Q046-1 thành mã ở open-silk |
| 6 | Trục chứng từ, sổ nhận, feed đồng bộ, việc có hạn, trường mở rộng | cần quyết từng cái (§7); đụng dữ liệu | đợt 4 (đảo chủ 26 bảng nền) |
| — | `@bizcity/catalog` | **không nhận** (§5.3) | — |

So với bảng ưu tiên chủ gửi (UAR & Auth → DataGrid → Form / Filter → Shell → Trust → CLI → Deployment → Catalog & UIF → MCP → DevTools): tài liệu này **đồng ý vị trí 1**, và đề nghị **tách UIF khỏi Catalog, đưa UIF lên vị trí 3** — UIF không cần gộp danh mục để chạy, còn Catalog thì không nên nhận.

## 7. Câu hỏi cần chủ dự án chốt

| # | Câu hỏi | Đề xuất | Trả lời |
|---|---|---|---|
| Q-60-1 | Thêm việc "đăng nhập về lõi" (B14) vào checklist PHASE-045, làm **sau S045-19, trước B6**? Hay để ở đợt 2 PHASE-046 (sau B6)? | thêm vào PHASE-045, trước B6: B6 chuyển runtime mặc định, không nên mang theo một bản đăng nhập riêng sang runtime mới | ✅ đồng ý ⇒ S045-20 |
| Q-60-2 | Trong lúc chờ, có vá riêng lỗi đăng xuất không thu hồi phiên ở open-ketoan không? | có nếu bước 2 còn xa hơn hai tuần: thêm route tăng `session_version` khi đăng xuất (cơ chế có sẵn ở `logout-others`; tác dụng như đăng xuất mọi thiết bị của người đó) | ✅ đồng ý ⇒ S045-21 (có điều kiện) |
| Q-60-3 | 18 migration đang hoãn: chốt từng cái *nhận / không nhận / để sau*? | nhận: 0021–0023 (đăng nhập), 0011 (thông báo), 0017 (tuỳ chọn cá nhân), 0020 (nhập từ tệp). Để sau (đợt 4): 0005, 0008, 0009, 0010, 0013–0015, 0018–0019. Không nhận: 0006, 0007, 0016 khi kế toán còn là chủ danh mục | ✅ đồng ý ⇒ bảng §7.1 |
| Q-60-4 | UIF: nhóm nghiệp vụ bắt đầu KT-2 ngay trên beta.7, hay chờ S045-19? | chờ S045-19 (đang làm) để không viết test trên bản lõi sắp đổi | ✅ đồng ý ⇒ S045-22 |
| Q-60-5 | Màn danh mục (tổ chức, nhóm hàng, ĐVT): yêu cầu lõi tách màn khỏi kho `cc_*` để kế toán dùng chung giao diện? | có, ghi yêu cầu sang LANES của open-silk; không làm trong PHASE-045 | ✅ đồng ý ⇒ yêu cầu ở LANES open-silk |

### 7.1 Quyết định cho 18 migration lõi đang hoãn (Q-60-3) <!-- [2026-12-07 11:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — chủ dự án chốt Q-60-1…5 theo đề xuất -->

| Quyết định | Migration | Đi cùng việc |
|---|---|---|
| nhận | 0021, 0022, 0023 (người dùng + phiên, mã một lần + bộ hãm, chỉ mục) | S045-20 |
| nhận | 0011 (quy tắc thông báo), 0017 (tuỳ chọn cá nhân), 0020 (việc nhập từ tệp) | đợt 2 PHASE-046 (thông báo, nhập Excel) |
| để sau (đợt 4, đảo chủ bảng nền) | 0005, 0008, 0009, 0010, 0013, 0014, 0015, 0018, 0019 | PHASE-046 đợt 4 |
| không nhận khi kế toán còn là chủ danh mục | 0006, 0007, 0016 | — |

Đổi quyết định nào thì sửa bảng này và `CORE_COVERED_BY_KETOAN` (`packages/ketoan-legacy/src/migrate-hooks.ts`) trong cùng PR.

## 8. Chưa kiểm

- Thời gian trả lời đăng nhập của open-ketoan khi email không tồn tại (lộ tài khoản qua thời gian).
- Hạn của vé đăng nhập open-ketoan.
- Va chạm cột giữa migration lõi 0021–0023 và bảng `users` hiện có của app.
- `recordItemSteps` cần bảng của migration lõi nào.
- Quyền theo chi nhánh của app so với `core.authz.scope` của lõi.
- Màn sửa vai (HT12) của open-ketoan nằm ở đâu và bao nhiêu dòng — tìm theo tên thư mục không thấy.
- Các số "C" và "T" của PHASE-046 (ngoài ba tệp đã nêu ở §2).
- Mọi kiểm ở đây là đọc mã và đếm dòng trên máy cá nhân; **không chạy test, không chạy CI**.
