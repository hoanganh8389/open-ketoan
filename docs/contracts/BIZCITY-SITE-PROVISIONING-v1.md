# `bizcity_site_provisioning@1` — Provisioning API: tạo và vận hành site kế toán
<!-- [2026-11-28 03:44 PM Johnny Chu - Chu Hoàng Anh] FLOW — NC-004 D1 / D2 (chủ chốt Q-PIL-10 ngày 2026-11-28): bản chủ đã dời sang open-platform; tệp này là bản chép giữ cho bộ kiểm của repo (SC-CON-4 / SC-CON-5 / SC-DOC-4) tới khi bộ kiểm đọc bản chủ (C6). -->
> **Bản chủ:** [open-platform — BIZCITY-SITE-PROVISIONING-v1.md](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/standard/BIZCITY-SITE-PROVISIONING-v1.md) (từ 2026-11-28). **Sửa văn bản này ⇒ PR vào bizcity-platform trước** (luật đổi chuẩn của bizcity-platform), rồi chép lại đây cùng nội dung; không sửa riêng ở đây.
<!-- [2026-11-22 03:26 PM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B5c: chuyển hợp đồng từ docs/phases/PHASE-039-NHIEU-CSDL-SITE-REGISTRY/30-HOP-DONG-PROVISIONING.md (bản nháp W0, chỉnh theo mã B5a / B5b / B5c); thêm phân trang con trỏ §4.4 -->

> **Phiên bản:** 1.0.0 · 2026-11-22 · **Trạng thái:** Ổn định
> **Nguồn sự thật:** `apps/api/src/modules/sites/` (route, dịch vụ) · lõi `packages/platform/src/db/site-*.ts` · kiểm `apps/api/test/site-provisioning-*.test.ts`
> **Chủ hợp đồng:** Open Kế Toán. **Phía gọi:** plugin WordPress (dự kiến — chủ dự án 2026-11-22), Site Manager (`bizcity_site_manager`), script vận hành. Sổ vận hành: [../ops/NHIEU-SITE.md](../ops/NHIEU-SITE.md) · kiến trúc: [ADR-0036](../adr/ADR-0036-mot-ban-ma-moi-site-mot-database.md), luật [R-SITE](../rules/RULE-SITE.md).
> **Chưa có mã:** khoá bản quyền `biz-…` (§8).
>
> **Khuôn phản hồi:** thân thành công là đối tượng của hợp đồng, **không** bọc `{ ok, data }` như `/api/v1`. Lỗi theo khuôn chung `{ ok: false, error: { code, message, requestId } }`. Tên miền khác `SITE_ADMIN_HOST` hoặc `SITE_MODE=single` → 404 như đường không tồn tại.

## 1. Nguyên tắc

1. **Open Kế Toán là chủ Site Registry.** Phía gọi giữ bản điều hành; lệch thì tin registry.
2. **Phía gọi không chạm PostgreSQL.** Không nhận và không trả chuỗi kết nối, tên database, mật khẩu database.
3. **Lệnh ghi là việc bất đồng bộ.** Trả `202` kèm `jobId`; phía gọi hỏi trạng thái việc.
4. **Chống trùng.** Mọi lệnh ghi bắt buộc header `Idempotency-Key` (8–128 ký tự `A-Z a-z 0-9 . _ : -`; nên dùng ULID / UUID). Cùng khoá gọi + cùng `Idempotency-Key` → trả đúng việc cũ, không tạo việc mới.
5. **Lỗi có mã.** Mỗi lỗi có `code` cố định và `message` tiếng Việt dễ hiểu.

## 2. Cửa và xác thực

| Điểm | Giá trị |
|---|---|
| Tiền tố | `/_sites/v1` |
| Tên miền | chỉ trả lời trên `SITE_ADMIN_HOST`; ở tên miền site thì trả 404 |
| Xác thực | `Authorization: Bearer prov_<…>`; khoá lưu dạng băm ở `provision_keys`; có danh sách IP cho phép |
| Chế độ | chỉ có khi `SITE_MODE=multi` |
| Dấu vết | mỗi lệnh ghi một dòng `site_jobs` với khoá gọi, IP, thời điểm |

## 3. Lệnh

| Phương thức | Đường dẫn | Việc | Trả |
|---|---|---|---|
| `POST` | `/sites` | Tạo site | `202 { jobId, siteId }` |
| `GET` | `/sites` | Danh sách (lọc `status`; `attention=1` = chỉ site cần chú ý; `updatedAfter`, phân trang con trỏ: chưa có) | `200 { items, next }` |
| `GET` | `/sites/{siteId}` | Một site, kèm thử kết nối database (`database`) | `200 Site` |
| `POST` | `/sites/{siteId}/suspend` | Khoá (chỉ đọc) | `202 { jobId }` |
| `POST` | `/sites/{siteId}/resume` | Mở lại | `202 { jobId }` |
| `POST` | `/sites/{siteId}/domains` | Thêm tên miền — thân `{ "domain": "…", "primary": false }`; `primary: true` đổi tên miền chính | `200 Site` |
| `DELETE` | `/sites/{siteId}/domains/{domain}` | Bỏ tên miền (không bỏ được tên miền chính) | `200 Site` |
| `POST` | `/sites/{siteId}/backups` | Sao lưu ngay | `202 { jobId }` |
| `GET` | `/sites/{siteId}/backups` | Danh sách bản sao lưu | `200 { items }` |
| `POST` | `/sites/{siteId}/restore` | Khôi phục từ một bản — thân `{ "backupId": "…", "discardNewer": false }`; database cũ giữ 7 ngày. Site đã đổi sau bản sao lưu ⇒ việc `failed` mã `SITE_RESTORE_FAILED`; người vận hành đồng ý bỏ phần mới thì gửi lệnh mới kèm `"discardNewer": true` (bản chủ 1.2.0) <!-- [2026-12-13 09:12 PM Johnny Chu - Chu Hoàng Anh] REL-0.6.0-API --> | `202 { jobId }` |
| `DELETE` | `/sites/{siteId}` | Xoá mềm (cần đang khoá + bản sao lưu ≤ 24 giờ đã kiểm) | `202 { jobId }` |
| `POST` | `/sites/{siteId}/owner/reset-password` <!-- [2026-11-22 08:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B8 (S039-21/22): thêm, không đổi cái cũ --> | Mật khẩu ban đầu **mới** cho email chủ site, ở mọi đơn vị của site; thu mọi phiên đang mở. Site phải `active`. Mật khẩu trả một lần như lúc tạo (§4.3) | `202 { jobId }` |
| `GET` | `/jobs/{jobId}` | Trạng thái việc | `200 Job` |
| `GET` | `/health` | `{ contract, appVersion, requiredSchema, sites: {trạng thái: số}, attention: {dấu: số} }` | `200` |

**Mọi lệnh ghi** (kể cả tên miền) cần header `Idempotency-Key`. Lệnh `202` là việc chạy nền: hỏi `GET /jobs/{jobId}` tới `done` / `failed`. Một site chỉ chạy một việc vòng đời (khoá / mở / sao lưu / khôi phục / xoá) cùng lúc — việc thứ hai trả `409 SITE_BUSY`. Việc không cập nhật quá 2 giờ (máy chủ khởi động lại giữa chừng) thành `failed` mã `JOB_INTERRUPTED`.

## 4. Khuôn dữ liệu

### 4.1 Tạo site — thân lệnh

```json
{
  "slug": "anphat",
  "domain": "anphat.<tên miền gốc>",
  "displayName": "Công ty An Phát",
  "owner": { "email": "chu@anphat.vn", "name": "Nguyễn Văn A", "phone": "0900000000" },
  "sample": false,
  "externalRef": "wp:12345"
}
```

| Trường | Luật |
|---|---|
| `slug` | `^[a-z][a-z0-9-]{2,29}$`, không kết thúc bằng `-`, không trong danh sách cấm; duy nhất |
| `domain` | chữ thường; chưa thuộc site nào |
| `owner.email` | thành tài khoản quản trị đầu tiên của site; mật khẩu đặt qua liên kết một lần gửi tới email này |
| `sample` | `true` thì trong site mới có thêm **Công ty mẫu** (PHASE-036, đơn vị `mau`, `is_sample`) nạp gói `BIZCITY_SAMPLE` của bản cài, không đặt thì `thuong-mai-ban-le`; cùng email + mật khẩu ban đầu với chủ site. Nạp mẫu hỏng thì site **vẫn tạo xong**, bước `load_sample` = `failed` <!-- [2026-11-22 08:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B8 (S039-21/22): thêm, không đổi cái cũ --> |
| `externalRef` | chuỗi tự do của phía gọi (≤ 120 ký tự), lưu vào site, trả lại nguyên văn ở `Site.externalRef` <!-- [2026-11-22 08:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B8 (S039-21/22): thêm, không đổi cái cũ --> |

### 4.2 `Site`

```json
{
  "siteId": "01JD…",
  "slug": "anphat",
  "displayName": "Công ty An Phát",
  "status": "active",
  "domains": [{ "domain": "anphat.<tên miền gốc>", "primary": true }],
  "schemaVersion": "0177_…",
  "appVersion": "0.39.0",
  "dbSizeBytes": 48234496,
  "lastBackupAt": "2026-11-21T01:30:00+07:00",
  "createdAt": "2026-11-21T19:10:00+07:00",
  "externalRef": "wp:12345"
}
```

<!-- [2026-11-22 01:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B5b: trường sức khoẻ của Site -->
**Trường sức khoẻ (B5b)** — phía gọi tô đỏ theo `attention`, không phải tự suy:

| Trường | Ý nghĩa |
|---|---|
| `schemaCurrent` | `true` khi `schemaVersion` đúng bản ứng dụng đang chạy cần; `false` = site đang bị chặn `SITE_UPGRADING`; `null` = chưa ghi |
| `dbSizeBytes` | cỡ database (`null` khi đã xoá / không đọc được) |
| `lastBackupAt`, `backupAgeHours` | bản sao lưu đã kiểm gần nhất |
| `suspendedAt`, `suspendReason` | khi đang khoá |
| `deletedAt`, `purgeAfter`, `purgedAt` | xoá mềm: lấy lại được tới `purgeAfter` |
| `migratedAt`, `migrationError`, `restoredAt` | lần nâng lược đồ / khôi phục gần nhất |
| `database` | chỉ ở `GET /sites/{siteId}`: `{ "reachable": true, "latencyMs": 4 }` — thử kết nối thật, chờ tối đa 3 giây |
| `attention` | mảng dấu: `suspended` · `deleted` · `migration_failed` · `upgrading` · `schema_behind` · `backup_missing` · `backup_stale` (> 26 giờ) · `unreachable`; rỗng = ổn |

Bản sao lưu (`GET /sites/{siteId}/backups`): `{ "items": [{ "backupId", "createdAt", "bytes", "tables", "schemaVersion", "reason" }] }` — không trả đường dẫn tệp trên máy chủ.

`status`: `provisioning` · `active` · `suspended` · `upgrading` · `migration_failed` · `deleted`.

### 4.3 `Job`

```json
{
  "jobId": "01JD…",
  "siteId": "01JD…",
  "kind": "provision",
  "status": "running",
  "steps": [
    { "key": "validate", "status": "done" },
    { "key": "create_database", "status": "done" },
    { "key": "seed_owner", "status": "running" },
    { "key": "activate", "status": "pending" }
  ],
  "error": null
}
```

`status` của việc: `queued` · `running` · `done` · `failed`. Khi `failed`: `error = { "code": "…", "message": "…" }`.

<!-- [2026-11-22 08:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B8 (S039-21/22): thêm, không đổi cái cũ -->
**Bước:** việc `provision` báo bước **thật** khi chạy (`validate` → `create_database` → `seed_owner` → [`load_sample` khi `sample: true`] → `activate`), hỏi `GET /jobs` là thấy bước đang chạy — phía gọi hiện được tiến trình. Việc `reset_owner_password` có một bước `reset_password`. Việc khác: cả danh sách chạy rồi xong cùng lúc. Phía gọi phải chịu được tên bước lạ (hiện nguyên tên).

**Mật khẩu ban đầu của chủ site (B5a):** việc `provision` — và `reset_owner_password` (B8) — xong thì lần đọc `GET /jobs/{jobId}` **đầu tiên** có thêm `"owner": { "email": "…", "initialPassword": "…" }`; mật khẩu lưu mã hoá trong `site_jobs.result_enc` và bị xoá ngay sau lần đọc đó. Phía gọi (Site Manager) gửi cho khách rồi bỏ; khách đổi sau khi đăng nhập. Liên kết đặt mật khẩu một lần thay cho cách này khi Open Kế Toán có gửi email.

### 4.4 Phân trang và đồng bộ theo thay đổi

`GET /sites` sắp theo `(updatedAt, siteId)`, trả `{ "items": [Site…], "next": "<con trỏ>" | null }`.

| Tham số | Luật |
|---|---|
| `limit` | 1–500, mặc định 100 |
| `cursor` | đúng giá trị `next` của trang trước (chuỗi mờ, không tự dựng); sai → `400 CURSOR_INVALID` |
| `updatedAfter` | ISO 8601 có múi giờ; chỉ site có `updatedAt` **sau** mốc này |
| `status` | lọc một trạng thái |
| `attention=1` | chỉ site có dấu cần chú ý — trả cả danh sách, **không** phân trang (`next` luôn `null`) |

`updatedAt` của site đổi khi: tạo, khoá / mở, xoá mềm / lấy lại, thêm / bỏ tên miền, nâng lược đồ, khôi phục, **có bản sao lưu mới**. Đồng bộ phía gọi:

```text
mốc = lần đồng bộ trước (lần đầu: bỏ trống)
lặp: GET /sites?updatedAfter=<mốc>&limit=200[&cursor=<next>]  → ghi đè từng Site theo siteId; next = null thì dừng
mốc mới = updatedAt lớn nhất vừa nhận
```

Trường tính lúc đọc (`backupAgeHours`, `attention` có `backup_stale`, `dbSizeBytes`) đổi theo thời gian mà không đổi `updatedAt` — muốn số mới thì đọc `GET /sites/{siteId}` hoặc `GET /sites?attention=1`.

## 5. Mã lỗi

| HTTP | `code` | Khi nào |
|---|---|---|
| 400 | `SITE_SLUG_INVALID` | `slug` sai khuôn hoặc trong danh sách cấm |
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | lệnh ghi thiếu header |
| 400 | `CURSOR_INVALID` | `cursor` không phải `next` của một trang |
| 401 | `PROVISION_KEY_INVALID` | thiếu / sai / đã thu hồi khoá, hoặc IP không được phép |
| 404 | `SITE_NOT_FOUND` | không có site |
| 409 | `SITE_SLUG_TAKEN` · `SITE_DOMAIN_TAKEN` | trùng |
| 400 | `SITE_DOMAIN_INVALID` · `VALIDATION_FAILED` | tên miền sai khuôn · thiếu trường (vd `backupId`) |
| 404 | `SITE_DOMAIN_UNKNOWN` · `JOB_NOT_FOUND` | site không có tên miền này · không có việc |
| 409 | `SITE_BUSY` | site đang có việc khác chạy |
| 409 | `SITE_DOMAIN_PRIMARY` | bỏ tên miền chính (đặt tên miền chính khác trước) |
| 409 | `SITE_NOT_SUSPENDED` | xoá khi site chưa khoá |
| 409 | `SITE_BACKUP_REQUIRED` | xoá / khôi phục khi chưa có bản sao lưu mới đã kiểm |
| 409 | `SITE_STATE_INVALID` · `SITE_OWNER_NOT_FOUND` <!-- [2026-11-22 08:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B8 (S039-21/22): thêm, không đổi cái cũ --> | đặt lại mật khẩu khi site không `active` · site không ghi email chủ site (việc thất bại cùng mã khi không thấy tài khoản của email đó) |
| 422 | `IDEMPOTENCY_KEY_REUSED` | cùng khoá nhưng thân lệnh khác |
| 503 | `SITE_LIMIT_REACHED` | chạm trần số site của cụm |

Mã phía cửa nghiệp vụ (không thuộc Provisioning API, phía gọi cần biết): `SITE_NOT_FOUND` (404), `SITE_UPGRADING` (503), `SITE_MIGRATION_FAILED` (503), `SITE_SUSPENDED` (**423** cho lệnh ghi khi site đang khoá — B6b; đăng nhập / xem / in / xuất vẫn được).

Mã của việc thất bại (`error.code` ở `GET /jobs/{jobId}`): mã của lõi (`SITE_SLUG_TAKEN`, `SITE_STATE_INVALID`, `SITE_BACKUP_FAILED`, `SITE_BACKUP_NOT_FOUND`, `SITE_RESTORE_FAILED`, `SITE_BACKUP_UNAVAILABLE`…), `JOB_INTERRUPTED`, hoặc `SITE_JOB_FAILED` / `SITE_PROVISION_FAILED` cho lỗi lạ (chi tiết chỉ ở nhật ký máy chủ).

## 6. Ví dụ một lượt

```text
POST /_sites/v1/sites            Idempotency-Key: 01JD8…   →  202 { jobId: J1, siteId: S1 }
GET  /_sites/v1/jobs/J1                                    →  200 { status: "running", … }
GET  /_sites/v1/jobs/J1                                    →  200 { status: "done" }
GET  /_sites/v1/sites/S1                                   →  200 { status: "active", … }
POST /_sites/v1/sites            Idempotency-Key: 01JD8…   →  202 { jobId: J1, siteId: S1 }   (gửi lại: việc cũ)
```

## 7. Chưa có ở `@1`

Cấp khoá `biz-…` (thuộc `bizcity-llm-router`), webhook báo việc xong (v1 hỏi trạng thái), chuyển site sang máy chủ khác, đổi `slug`, hạn mức theo gói. Thêm trường không bắt buộc không tăng `@N`; đổi nghĩa hoặc bỏ trường thì tăng.

## 8. Khoá bản quyền `biz-…` (cảnh báo, không chặn) — **chưa có mã** (PHASE-039 S039-14)
<!-- [2026-11-21 07:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-039 — §8 viết lại theo D039-17: khoá biz-… là khoá mềm để cảnh báo hết hạn -->

Chủ dự án chốt 2026-11-21: `bizcity-llm-router` cấp và quản lý khoá `biz-…`. Trong Open Kế Toán, khoá này **không phải** cửa xác thực. Nó là khoá bản quyền của site, dùng để **cảnh báo hết hạn**.

| Lệnh | Việc |
|---|---|
| `PUT /sites/{siteId}/license` thân `{ "key": "biz-…" }` | Gắn hoặc đổi khoá cho site. Open Kế Toán lưu dạng băm + tiền tố |
| `GET /sites/{siteId}` | Thêm trường `license`: `{ "status": "ok" \| "expiring" \| "expired" \| "missing" \| "unknown", "expiresAt": …, "checkedAt": … }` |

Luật:

1. Open Kế Toán hỏi `bizcity-llm-router` trạng thái khoá, nhớ kết quả 1 giờ.
2. `expired` / `missing` (thu hồi, sai, chưa gắn) → site **vẫn dùng đầy đủ**; mọi màn có **dải đỏ**: "Bản quyền đã hết hạn. Gia hạn tại …". Dải đỏ không tắt được.
3. `expiring` (còn ≤ 14 ngày) → dải vàng, tắt được trong ngày.
4. Không hỏi được `bizcity-llm-router` → giữ trạng thái đã biết lần cuối và ghi `unknown` vào nhật ký vận hành; **không** chặn, **không** hiện đỏ khi lần cuối là `ok`.
5. Trạng thái khoá **không** ảnh hưởng ghi sổ, báo cáo, API, sao lưu.

Tên miền gốc không nằm trong hợp đồng: `domain` ở §4.1 là tên miền đầy đủ, do phía gọi chọn trong các tên miền gốc đã cấu hình (D039-18).
