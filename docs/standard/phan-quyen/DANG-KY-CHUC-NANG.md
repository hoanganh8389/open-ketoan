# Quyền — trái tim của hệ thống (đọc trước khi làm bất cứ việc gì)
<!-- [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — hướng dẫn ngắn: tệp quyền là nơi khai duy nhất, route gắn mã quyền, cổng quét chặn khi đẩy (đóng góp) -->
<!-- [2026-12-23 12:30 AM Nguyễn Văn Thủy] BL-25 — thành tệp đọc trước của cả team: mô hình người × vai × nơi, API lấy quyền (POS dùng được), bàn làm việc của lõi, bản đồ tệp (đóng góp) -->

> **Quyền khai ở MỘT nơi (JSON). Route, màn, bàn làm việc ghi thẳng mã quyền. Ai có quyền gì, ở shop nào: hỏi API mục 9. Cổng quét chặn mọi chỗ lệch.**
> Làm tính năng mới (kế toán, kho, POS, nhân sự…): **khai quyền trước, code sau, chạy cổng trước khi đẩy.** Khai sai thì người khai sửa; git giữ vết, cả team cùng thấy.

**Đọc tệp này là biết hết:** khai quyền (mục 1–4) · gắn vào route và màn (5–6) · cổng chặn gì (7) · **người có quyền gì, ở đâu (10)** · **API lấy quyền (9)** · phân hệ khác / POS dùng thế nào (11) · bàn làm việc (12) · tệp nào làm gì (13).

## 1. Ba lớp, mỗi lớp một việc

| Lớp | Ở đâu | Việc |
|---|---|---|
| **Khai quyền** | `modules/phan-quyen/permissions/<module>.json` | Mã quyền, nhãn, rủi ro, vai trò có sẵn; vòng đời chứng từ. **Không** có màn, đường dẫn, menu |
| **Dùng quyền (API)** | Route của phân hệ / module | `requirePermission(perm('kho:transfer-approve'))`, action `permission: perm('kho:transfer-approve')` |
| **Dùng quyền (giao diện)** | `apps/web/src/screens/<nhóm menu>.ts` | Màn: đường dẫn, mã màn, chỗ menu, `actions` → mã quyền gác nút |

Quyền của từng người lấy từ **CSDL** (vai trò → luật Cho / Cấm, gán theo nơi), trả ở API mục 9 — **không** đọc tệp JSON để quyết ai được gì.
`permissions[]` trong `bizcity.module.json` là **bản sinh** — không sửa tay (`npm run sinh:quyen`).

## 2. Quy tắc đặt mã (bắt buộc tiếng Anh)

- Mã: `<module>:<resource>-<action>` — chữ thường, gạch nối, **tiếng Anh**. Ví dụ `kho:transfer-approve`, `ke-toan:report-general-ledger-export`.
  `<module>` là khoá module (giữ nguyên như `kho`, `mua-hang`).
- Hành động thường dùng: `read` · `create` · `update` · `delete` · `cancel` · `approve` · `unapprove` · `submit` · `reject` · `post` · `print` · `export` · `import`.
- Nhãn (`label`) **tiếng Việt**, đủ nghĩa khi đứng một mình ở HT12 ("Duyệt xuất phiếu chuyển kho").
- Chú thích khối trong code viết tiếng Việt được.

## 3. Một tệp quyền

```json
{
  "module": "kho",
  "label": "Kho",
  "groups": [
    {
      "key": "transfer",                       // nhóm = một đối tượng nghiệp vụ (tiếng Anh)
      "label": "Chuyển kho",
      "scope": "branch",                       // branch: dữ liệu theo chi nhánh trên cây tổ chức | tenant: toàn đơn vị
      "owner": { "business": "Tên kế toán", "technical": "Tên lập trình viên" },
      "doc": "docs/nghiep-vu/xx.md",
      "permissions": [
        { "key": "kho:transfer-read",    "action": "read",    "label": "Xem phiếu chuyển kho", "risk": "low",
          "roles": ["owner", "chief_accountant", "accountant", "staff"], "impliedBy": "documents:read" },
        { "key": "kho:transfer-approve", "action": "approve", "label": "Duyệt phiếu chuyển kho", "risk": "high",
          "roles": ["owner", "chief_accountant"] }
      ],
      "workflow": { ... }                      // chứng từ có vòng đời: mục 4
    }
  ]
}
```

| Trường | Nghĩa |
|---|---|
| `roles` | Vai trò hệ thống có sẵn quyền. Không khai = chỉ chủ đơn vị |
| `risk` | `low` / `medium` / `high`. Xoá, duyệt, huỷ, chi tiền: `high` |
| `impliedBy` | Quyền lõi kéo theo (`documents:read` / `documents:write` / `reports:read`) để người đang có quyền lõi không mất quyền. **Cấm** với quyền `high` |
| `requires` | Quyền lõi rủi ro cao lệnh vẫn đòi kèm (HT12 nhắc "cần kèm") |
| `reservedFor` | Khai TRƯỚC cho việc đang làm (mã việc, vd `BA-G3-1`): cổng chỉ cảnh báo khi chưa route nào dùng. Dùng rồi thì bỏ trường |

## 4. Chứng từ có vòng đời (Nháp → Duyệt → Điều chỉnh → Huỷ…)

Khai `workflow` ở nhóm, theo khuôn workflow của lõi. Mỗi loại chứng từ tự chọn bước của mình.

```json
"workflow": {
  "type": "kho.transfer", "label": "Phiếu chuyển kho",
  "states": {                                   // group: draft | pending | approved | in_progress | done | cancelled
    "draft":   { "group": "draft",     "label": "Nháp" },
    "pending": { "group": "pending",   "label": "Chờ duyệt" },
    "posted":  { "group": "approved",  "label": "Ghi sổ" },
    "void":    { "group": "cancelled", "label": "Đã huỷ" }
  },
  "transitions": {                              // permission = mã quyền đã khai ở trên
    "submit":  { "title": "Gửi duyệt", "from": ["draft"],   "to": "pending", "permission": "kho:transfer-create" },
    "approve": { "title": "Duyệt",     "from": ["pending"], "to": "posted",  "permission": "kho:transfer-approve", "ledger": true, "sod": true },
    "return":  { "title": "Trả lại",   "from": ["pending"], "to": "draft",   "permission": "kho:transfer-approve", "requires": ["reason"] },
    "cancel":  { "title": "Huỷ",       "from": ["posted"],  "to": "void",    "permission": "kho:transfer-cancel", "ledger": true, "requires": ["reason"] }
  }
}
```

Tuỳ chọn bước: `requires: ["reason"]` bắt lý do · `ledger: true` chạm sổ · `sod: true | "warn"` người lập không tự duyệt · `levels: [...]` duyệt nhiều cấp · `blocked` câu báo khi sai trạng thái.
Luật đã chốt: **sửa sau ghi sổ = lập điều chỉnh**, **huỷ = đảo bút toán**, không xoá phiếu đã ghi sổ.
Máy chủ: `workflowOf('kho.transfer').plan(verb, phieu, nguoi)`; giao diện hỏi `.allowed(...)` để chỉ hiện nút bấm được.

## 5. Gắn quyền vào route

**API** — route ghi thẳng mã:
```ts
const read = requirePermission(perm('kho:transfer-read'));
defineAction({ id: 'kho.transfer.approve', get permission() { return perm('kho:transfer-approve'); }, ... });
```
Lệnh dùng chung của lõi (`POST /api/v1/documents`, `PUT /api/v1/tenant`…) không sửa được tại chỗ → thêm dòng vào `apps/api/src/modules/access/route-guards.ts`.

**Giao diện** — khai màn ở `apps/web/src/screens/<nhóm menu>.ts`:
```ts
{ id: 'kho.chuyen-kho', code: 'KHO01', name: 'Chuyển kho', kind: 'document', area: 'kho', section: '', order: 104, module: 'kho',
  path: '/kho/chuyen-kho', status: 'active',
  actions: {
    read:    { permission: 'kho:transfer-read',    label: 'Xem',   kind: 'read' },
    approve: { permission: 'kho:transfer-approve', label: 'Duyệt', kind: 'write' },
  } },
```
Trang: `const can = useScreenActions('kho.chuyen-kho'); {can.approve && <button>Duyệt</button>}`. Không viết cứng mã quyền trong trang.

## 6. Bốn bước khi làm tính năng

1. **Tài liệu** nghiệp vụ ở `docs/nghiep-vu/`.
2. **Khai quyền** vào `modules/phan-quyen/permissions/<module>.json` (+ `workflow` nếu là chứng từ) → `npm run sinh:quyen`.
3. **Code**: route API gắn `perm('<mã>')`; màn giao diện khai `actions` ở `src/screens`.
4. **Chạy cổng**: `npm run kiem:quyen` (hook trước khi đẩy cũng chạy, đỏ là chặn).

## 7. Cổng quyền chặn gì (`scripts/cong-quyen.mjs`)

| Luật | Đỏ khi |
|---|---|
| P1 | Sai khuôn; mã / nhóm / hành động không phải tiếng Anh; thiếu nhãn; quyền `high` có `impliedBy` |
| P2 | Một mã khai hai nơi; nhóm hoặc vòng đời trùng |
| P3 | Vòng đời sai khuôn; bước gác bằng mã chưa khai; còn tệp `*.workflow.yaml` |
| P4 | `permissions[]` của manifest bị sửa tay (lệch bản sinh) |
| P5 | Route API dùng mã quyền chưa khai |
| P6 | Màn giao diện / menu module dùng mã chưa khai |
| P7 | Quyền khai mà không route / màn / vòng đời nào dùng (quyền mồ côi). Có `reservedFor` thì chỉ cảnh báo, kèm mã việc |
| P8 | Nhóm thêm / sửa thiếu `owner.technical`; đang bật ký duyệt mà thiếu `approval` |

Route không gác quyền: kiểm chuẩn SC-ACT (R-API-6) chặn. Cổng in **vết**: nhóm thêm / sửa / bỏ so với `origin/main`, kèm người phụ trách.

**Gác cổng chạy ở đâu:** hook trước khi đẩy (`node scripts/moi-truong-dev.mjs --sua` cài một lần) chạy cổng này mỗi lần `git push` — đỏ là **không đẩy được**, vàng là cảnh báo cho cả team thấy. Tự chạy bất cứ lúc nào: `npm run kiem:quyen`. Không dùng `--no-verify` để lách.

## 8. Ký duyệt (sau này)

Tạo `modules/phan-quyen/permissions/_config.json` (đề xuất, tạo khi bật): `{ "requireApproval": true }`. Khi đó nhóm thêm / sửa phải có `"approval": { "by": "...", "date": "YYYY-MM-DD" }`. Hiện tắt.

## 9. API lấy quyền (JSON)

**Danh mục — quyền nào tồn tại:**

| API | Ai gọi | Trả |
|---|---|---|
| `GET /api/v1/permissions` | mọi người dùng (`catalog:read`) | Module → nhóm → quyền: mã, nhãn tiếng Việt, rủi ro, vai trò mặc định, quyền lõi kéo theo, vòng đời |
| `GET /api/v1/permissions/workflows` | mọi người dùng | Vòng đời mọi loại chứng từ: trạng thái, bước, mã quyền gác từng bước |

**Người — ai được gì, ở shop nào:**

| API | Ai gọi | Trả |
|---|---|---|
| `GET /api/v1/permissions/access` | chính người đăng nhập | Bản đầy đủ của **tôi** (khuôn dưới) |
| `GET /api/v1/permissions/access/:userId` | quản trị (`users:write`) | Như trên cho một nhân viên |
| `GET /api/v1/auth/me` | chính người đăng nhập | Bản gọn lúc đăng nhập: thông tin người + mã quyền |
| `GET /api/v1/users/:id/effective-permissions` | quản trị | "Xem như": quyền hiệu lực và nguồn (vai trò, Cho, Cấm) |

```jsonc
// GET /api/v1/permissions/access/2783 — nhân viên có vai Kế toán, Chi nhánh làm việc: CN01
{
  "userId": "2783", "primaryRole": "viewer", "roles": ["viewer"],
  "permissions": ["kho:transfer-read", "..."],     // dùng được ở MỌI nơi làm việc (vai trò chính + vai trò tích Toàn đơn vị)
  "wholeTenant": false,                            // true = tích Toàn đơn vị (hoặc chủ đơn vị)
  "branches": [                                    // Chi nhánh làm việc, đã khai triển theo cây (tích nút cha = mọi chi nhánh con)
    { "code": "CN01", "name": "Chi nhánh 01", "roles": ["accountant"],
      "extra": ["kho:transfer-approve-issue", "..."],  // quyền CỘNG THÊM tại chi nhánh này
      "denied": [] }                                   // quyền bị Cấm tại chi nhánh này
  ],
  "assignments": [ ... ]                           // lần gán gốc đúng như HT12 lưu (vai trò × nơi × từ ngày – đến ngày)
}
```

**Bàn làm việc (của lõi, mục 12):** `GET /api/v1/workspace` (ghế + bàn theo vai) · `GET /api/v1/workspace/blocks/:block?seat=` (số của một khối) · `GET /api/v1/workspace/labels` · `/api/v1/workspace/duties/*` (nghĩa vụ: kiểm, ký, mở lại).
**Phiếu dở của tôi:** `GET /api/v1/documents/my-drafts?branch=`.
<!-- [2026-12-24 02:00 AM Nguyễn Văn Thủy] BL-25 — API bàn làm việc theo vai của app (đóng góp) -->
**Bàn làm việc theo vai (app, BL-25):** `GET /api/v1/ban-lam-viec` (bàn của tôi theo mẫu vai, đã bỏ khối tôi ẩn) · `GET /api/v1/ban-lam-viec/viec` (việc của **mọi ghế** gom theo ghế; tổng = `/api/v1/queue/mine`; việc ở ghế khác có `switchTo` → gọi `/api/v1/workspace/switch` rồi mở) · `GET /api/v1/ban-lam-viec/pham-vi` (bốn số của ghế = M01 lọc chi nhánh của ghế, kèm độ đủ: còn bao nhiêu cửa hàng chưa gửi) · `GET|PUT /api/v1/ban-lam-viec/mau` (mẫu bàn theo vai, `settings:write`; lưu lên phiên bản) · `PUT /api/v1/ban-lam-viec/an` (tôi ẩn / hiện khối).

**Người tham gia chứng từ:** `GET /api/v1/documents/people?docRef=` — ai lập / sửa / ký / duyệt / huỷ / nối, lúc nào (đầu phiếu, phiên bản, chữ ký, liên kết, nhật ký thao tác), và `waiting`: bước đang chờ + những người có quyền làm bước đó tại chi nhánh của chứng từ. Bước "đang chờ" lấy từ luật việc ở `desks.ts`, nên khai một luật việc là vừa có việc trên bàn vừa có "đang chờ ai" ở HT18. Chi tiết: [docs/nghiep-vu/69](../../nghiep-vu/69-vet-nhan-su-tren-chung-tu.md).
**Riêng HT12 (giao diện phân quyền dùng, không gọi từ phân hệ khác):** `/api/v1/quyen-chi-nhanh*`, `/api/v1/roles*`, `/api/v1/users/:id/roles`.

Đổi mã cũ (tiếng Việt) → mã mới: `modules/phan-quyen/permissions/_renames.json`, dữ liệu đổi bằng migration `0264`.

## 10. Người có quyền gì, ở đâu (đúng như HT12)

Màn **HT12 › Tài khoản** của mỗi người có ba phần:

| Phần | Nghĩa |
|---|---|
| **Vai trò** (tích) | Toàn quyền, vai trò của đơn vị, vai trò mặc định — mỗi vai một bộ mã quyền (luật Cho / Cấm) |
| **Chi nhánh làm việc** | **Toàn đơn vị**, hoặc chọn trên cây đơn vị. **Tích một nút cha = làm việc ở mọi chi nhánh con** của nút đó |
| **Quyền riêng** | Ngoại lệ ngoài vai trò, gán cùng nơi làm việc của tài khoản |

Quyền thực tế ở chi nhánh X = quyền của các vai trò được tích, tại các chi nhánh làm việc chứa X (gồm nút cha của X) + quyền riêng − luật Cấm tại X.
Lưu trong CSDL: `user_role_assignments` (vai trò × nơi: tenant / org_unit / branch / warehouse × từ ngày – đến ngày), `tenant_role_rules` (luật Cho / Cấm, chỉ thêm).
**HT12 › Cài đặt phân quyền:** Quyền nhạy cảm (tích các quyền này sẽ hỏi xác nhận) · Bắt nhập mật khẩu.

- Ai đổi quyền: chỉ HT12. Code không tự cấp quyền; tệp JSON chỉ khai quyền và vai trò mặc định.
- Bàn làm việc của lõi đi theo **ghế** = vai trò × chi nhánh làm việc: ghế CN01 chỉ thấy số của CN01. Người chưa có chi nhánh làm việc thì thấy "chưa được giao nơi làm việc", không thấy số sai.

## 11. Phân hệ khác (POS, nhân sự…) dùng quyền thế nào

1. **Khai** mã của mình trong `modules/phan-quyen/permissions/<module>.json` (POS: `pos.json`, vd `pos:close-day`, `pos:report`). Không tự đặt mã ngoài tệp — cổng đỏ.
2. **Máy chủ quyết, không tin máy khách:** route POS gác `requirePermission(perm('pos:...'))`; việc gắn với một shop thì kiểm cả nơi (`workspaceWhere` / `ctx.seat.require` của lõi, hoặc phạm vi chi nhánh của app) — lấy nơi từ bản ghi đã lưu, không lấy từ yêu cầu.
3. **Màn hình hỏi để ẩn / hiện:** lúc đăng nhập gọi `GET /api/v1/permissions/access` → biết nhân viên làm ở shop nào (`wholeTenant`, `branches[]`) và được làm gì ở từng shop (`permissions` + `branches[].extra` − `branches[].denied`). Chỉ để giao diện gọn; quyết định cuối vẫn ở máy chủ.
4. **Quản lý xem nhân viên:** `GET /api/v1/permissions/access/:userId` (cần `users:write`).

## 12. Bàn làm việc theo vai (Workspace Framework của lõi)

- Lõi bật bằng `createServer({ workspace: true })`; lõi lo ghế, phạm vi, kiểm quyền từng khối, ký / mở lại nghĩa vụ. **Không viết máy đếm việc riêng.**
- Việc cần làm khai ở `apps/api/src/modules/access/desks.ts`: mỗi việc một dòng `TASKS` (loại chứng từ × trạng thái × **một mã quyền** đã khai) → thành nguồn `defineWorkspaceSource` (lọc `c.where(...)` trước khi đếm) và khối của bàn `defineDesk` theo vai (khối = việc có mã quyền mà vai đó được cấp mặc định trong `roles`).
- Việc phân hệ tự tính: khai nguồn ở phân hệ (vd `mua-hang.purchase-todo` ở `phan-he/mua-hang/routes.ts`) + một dòng `EXTRA_TASKS`.
- Nghĩa vụ ký chốt (đóng ngày cửa hàng `pos.close-day`): `defineDuty` ở module của nghiệp vụ, `permission` / `signPermission` / `reopenPermission` là mã đã khai.
- Cổng (P5) và test `permissions.test.ts` chặn bàn / khối / nghĩa vụ dùng mã chưa khai.
<!-- [2026-12-24 02:00 AM Nguyễn Văn Thủy] BL-25 — mẫu bàn, ẩn khối, khối bắt buộc (đóng góp) -->
- **Mẫu bàn theo vai** (`apps/api/src/modules/access/ban-lam-viec.ts`): kế toán trưởng chọn khối và thứ tự cho từng vai; lưu ở cài đặt đơn vị `bizcity.desk.role_layouts`, mỗi lần lưu lên phiên bản, ghi người sửa và giờ. **Mẫu không cấp quyền:** bật một khối mà vai thiếu mã quyền của khối thì bị từ chối 403, `details.missing = [{ block, permission }]` (kể cả gọi thẳng API).
- **Cá nhân ẩn khối** (user-meta `ketoan.desk.hidden`), trừ hai khối bắt buộc: **Việc của tôi** và **Phiếu đang làm dở** (ẩn hay lưu mẫu thiếu hai khối này → 400).
- Giao diện: `apps/web/src/features/ban-lam-viec/useBanLamViec.ts` (đọc ghế, khối) — dùng ở Bàn làm việc và bảng chức năng phân hệ.

## 12a. Thấy lượng, không thấy giá (che trường ở máy chủ)
<!-- [2026-12-24 02:00 AM Nguyễn Văn Thủy] BL-13 — khuôn che giá dùng chung (đóng góp) -->

- Che bằng `maskFields` của lõi **ở máy chủ**, trước khi trả: trường bị che thành `null`, API trả thêm `masked[]` liệt kê trường đã che. Không tự viết hàm che riêng; dòng tổng của cột bị che cũng phải khai trong luật che.
- Giá trị hàng tồn kho (giá, thành tiền, giá vốn) gác bằng `kho:stock-value-read` (nhóm `kho/stock-value`; vai mặc định: chủ đơn vị, kế toán trưởng, kế toán, chỉ xem, kiểm toán — **không** có nhân viên / thủ kho; `impliedBy: reports:read`). Đang dùng ở ACC83, ACC83N, ACC82 (`/api/v1/inventory/*`), HT18 (`/api/v1/business-documents*`), MH21 So bốn bên (`/api/v1/purchase/order-four-way`).
- Giao diện: có `masked` thì **bỏ hẳn** cột tiền (không hiện 0); tệp xuất Excel lấy từ dữ liệu đã che nên cũng không có giá.
- Màn mới có cột giá: dùng lại đúng khuôn này. Muốn chặn riêng một người đang có `reports:read`: đặt luật Cấm `kho:stock-value-read` ở HT12.

## 13. Tệp nào làm gì

| Tệp | Việc |
|---|---|
| `modules/phan-quyen/permissions/<module>.json` | **Khai quyền** + vòng đời (nơi duy nhất) |
| `modules/phan-quyen/permissions/_renames.json` | Mã cũ → mã mới |
| `apps/api/src/modules/access/permissions.ts` | Nạp tệp quyền lúc chạy, `perm()` |
| `apps/api/src/modules/access/route-guards.ts` | Gác lệnh dùng chung của lõi theo mã quyền |
| `apps/api/src/modules/access/workflows.ts` | Vòng đời chứng từ từ tệp quyền (`workflowOf`) |
| `apps/api/src/modules/access/permission-routes.ts` | API mục 9 (danh mục, quyền của người, phiếu dở) |
| `apps/api/src/modules/access/quyen-chi-nhanh.ts` | Chi nhánh làm việc, quyền thêm / cấm theo chi nhánh, API riêng của HT12 |
| `apps/api/src/modules/access/desks.ts` | Bàn làm việc theo vai trên lõi |
| `apps/api/src/modules/access/ban-lam-viec.ts` | Mẫu bàn theo vai (phiên bản), ẩn khối cá nhân, việc gom theo ghế, số của phạm vi + độ đủ |
| `apps/web/src/screens/<nhóm>.ts` | Màn, menu, nút → mã quyền |
| `apps/web/src/lib/screenActions.ts` | `useScreenActions` cho trang |
| `modules/phan-quyen/web` | Màn HT12 Phân quyền |
| `scripts/sinh-quyen.mjs`, `scripts/cong-quyen.mjs` | Sinh `permissions[]` của manifest; cổng quyền P1–P8 |
