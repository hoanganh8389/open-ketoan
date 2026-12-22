# Đăng ký quyền
<!-- [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — hướng dẫn ngắn: tệp quyền là nơi khai duy nhất, route gắn mã quyền, cổng quét chặn khi đẩy (đóng góp) -->

> Phân quyền là trái tim của hệ thống. **Quyền khai ở MỘT nơi (JSON). Route và màn ghi thẳng mã quyền. Cổng quét chặn mọi chỗ lệch.**
> Làm tính năng mới: **khai quyền trước, code sau, chạy cổng trước khi đẩy.** Khai sai thì người khai sửa; git giữ vết, cả team cùng thấy.

## 1. Ba lớp, mỗi lớp một việc

| Lớp | Ở đâu | Việc |
|---|---|---|
| **Khai quyền** | `modules/phan-quyen/permissions/<module>.json` | Mã quyền, nhãn, rủi ro, vai trò có sẵn; vòng đời chứng từ. **Không** có màn, đường dẫn, menu |
| **Dùng quyền (API)** | Route của phân hệ / module | `requirePermission(perm('kho:transfer-approve'))`, action `permission: perm('kho:transfer-approve')` |
| **Dùng quyền (giao diện)** | `apps/web/src/screens/<nhóm menu>.ts` | Màn: đường dẫn, mã màn, chỗ menu, `actions` → mã quyền gác nút |

Quyền của từng người lấy từ **CSDL** (vai trò → luật Cho / Cấm, theo chi nhánh), trả ở `GET /api/v1/auth/me`.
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
| P7 | Quyền khai mà không route / màn / vòng đời nào dùng (quyền mồ côi) |
| P8 | Nhóm thêm / sửa thiếu `owner.technical`; đang bật ký duyệt mà thiếu `approval` |

Route không gác quyền: kiểm chuẩn SC-ACT (R-API-6) chặn. Cổng in **vết**: nhóm thêm / sửa / bỏ so với `origin/main`, kèm người phụ trách.

## 8. Ký duyệt (sau này)

Tạo `modules/phan-quyen/permissions/_config.json`: `{ "requireApproval": true }`. Khi đó nhóm thêm / sửa phải có `"approval": { "by": "...", "date": "YYYY-MM-DD" }`. Hiện tắt.

## 9. Lấy quyền ở đâu (JSON)

| API | Trả |
|---|---|
| `GET /api/v1/auth/me` | Người đang đăng nhập: mã quyền, quyền theo chi nhánh |
| `GET /api/v1/permissions` | Danh mục quyền: module → nhóm → quyền (+ vòng đời) |
| `GET /api/v1/permissions/workflows` | Vòng đời mọi loại chứng từ: trạng thái, bước, mã quyền từng bước |
| `GET /api/v1/workspace?branch=` | Bàn làm việc: việc cần làm, phiếu dở của tôi |

Đổi mã cũ (tiếng Việt) → mã mới: `modules/phan-quyen/permissions/_renames.json`, dữ liệu đổi bằng migration `0264`.
