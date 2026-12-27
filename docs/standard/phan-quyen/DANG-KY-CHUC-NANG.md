# Phân quyền — đọc trước khi làm bất cứ việc gì
<!-- [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — hướng dẫn ngắn: tệp quyền là nơi khai duy nhất, route gắn mã quyền, cổng quét chặn khi đẩy (đóng góp) -->
<!-- [2026-12-23 12:30 AM Nguyễn Văn Thủy] BL-25 — thành tệp đọc trước của cả team: mô hình người × vai × nơi, API lấy quyền (POS dùng được), bàn làm việc của lõi, bản đồ tệp (đóng góp) -->
<!-- [2026-12-26 02:20 PM Nguyễn Văn Thủy] HT12-CHUAN — viết lại theo mô hình mới: hai tệp nguồn (tệp quyền + vai trò nền), bỏ vai trò hệ thống đời đầu, đúng bốn phần của HT12 (đóng góp) -->

> **Hai tệp nguồn, mỗi tệp một việc:**
> 1. `modules/phan-quyen/permissions/<module>.json` — **quyền nào tồn tại** (mã, nhãn, rủi ro, vòng đời chứng từ).
> 2. `modules/phan-quyen/vai-tro-nen.json` — **vị trí nào có quyền nào** (vai trò nền).
>
> Ai được gì, ở chi nhánh nào: do quản trị giao ở **HT12**, lưu CSDL, hỏi qua **API mục 8**. Code không tự cấp quyền. Cổng quét chặn mọi chỗ lệch.

Làm tính năng mới: **khai quyền → thêm mã vào vị trí cần có → code → chạy cổng**. Khai sai thì người khai sửa; git giữ vết, cả team cùng thấy.

## 1. Mô hình — đúng như màn HT12

Mỗi tài khoản ở **HT12 › Danh sách tài khoản › Sửa** có bốn phần:

| Phần | Nghĩa |
|---|---|
| **Vai trò** (tích nhiều) | **Toàn quyền** (Chủ đơn vị) · **Vai trò nền** (vị trí khai sẵn) · **Vai trò biến thể** (đơn vị tự nhân bản từ vai trò nền rồi sửa) |
| **Chi nhánh làm việc** | **Toàn đơn vị**, hoặc chọn trên cây đơn vị. Tích nút cha = làm việc ở mọi chi nhánh con. Có hiệu lực ngay khi Ghi — **không có công tắc** bật / tắt giới hạn chi nhánh |
| **Quyền riêng** | Ngoại lệ ngoài vai trò của đúng một người (cho thêm / cấm), gán cùng nơi làm việc. Chỉ dùng khi thật cần |
| **Cài đặt** (nút ở đầu HT12) | **Quyền nhạy cảm** (tích sẽ hỏi xác nhận) · **Bắt nhập mật khẩu** khi tích quyền nhạy cảm / giao vai trò có quyền đó |

**Quyền thực tế của một người tại chi nhánh X** = quyền các vai trò được tích, tại các chi nhánh làm việc chứa X (gồm nút cha) + Quyền riêng − luật Cấm tại X.

**Phạm vi chi nhánh** (máy chủ, `quyenTheoChiNhanh` ở `apps/api/src/modules/access/quyen-chi-nhanh.ts`):

- Chủ đơn vị, hoặc có **một vị trí gán Toàn đơn vị** ⇒ làm việc ở mọi chi nhánh (kể cả khi gán thêm vị trí tại một chi nhánh).
- Chuyển người về làm riêng một chi nhánh = gán vị trí tại chi nhánh mới **và thu hồi** lần gán Toàn đơn vị (lịch sử giữ nguyên). Chỉ gán thêm tại chi nhánh thì người đó vẫn làm mọi nơi.
- Chỉ có vị trí gán tại chi nhánh / vùng ⇒ chỉ thấy và ghi ở đúng các chi nhánh đó; chi nhánh khác trả 403.
- "Toàn đơn vị" ở HT12 không phải danh sách cài đặt riêng: tích Toàn đơn vị = gán vai trò với phạm vi cả đơn vị.

### Vai trò — chỉ có ba loại

| Loại | Nguồn | Sửa được? |
|---|---|---|
| **Chủ đơn vị** (`owner`) | Lõi | Có **mọi** quyền, tự động, kể cả quyền mới khai. Không cần khai ở đâu |
| **Vai trò nền** (`vitri_…`) | `vai-tro-nen.json` | Không sửa ở HT12 (khoá). Muốn khác → **Nhân bản** thành biến thể |
| **Vai trò biến thể** | Đơn vị tạo ở HT12 | Tự do: thêm / bớt quyền, đặt tên |

**Không còn** vai trò chung kiểu Kế toán / Kế toán trưởng / Người xem / Kiểm soát / Nhà phát triển / Nhân viên. Ai làm vị trí nào thì giao đúng vị trí đó.
`staff` chỉ là **tư cách thành viên** của mọi tài khoản không phải chủ (chỉ xem danh mục) — không phải vai trò, không hiện ở HT12. Tài khoản chưa giao vai trò nào hiện "Chưa giao vai trò".

Một người giữ nhiều vị trí thì quyền **cộng lại**. Một người làm nhiều khâu của cùng chứng từ: được, nếu có quyền khâu đó (vòng đời có `sod` thì mới chặn tự duyệt).
**Không gian làm việc** (nút ở thanh trên): người giữ nhiều vai trò bỏ tích tạm một số vai để chỉ thấy việc của vai đang làm — **chỉ thu hẹp**, không bao giờ cấp thêm (header `x-ketoan-khong-gian`).

### Lưu ở đâu

`user_role_assignments` (người × vai trò × nơi: tenant / org_unit / branch / warehouse × từ ngày – đến ngày) · `tenant_roles` (vai trò nền + biến thể + quyền riêng) · `tenant_role_rules` (luật Cho / Cấm, chỉ thêm, có lý do).

## 2. Khai quyền — `modules/phan-quyen/permissions/<module>.json`

```json
{
  "module": "kho",
  "label": "Kho",
  "groups": [
    {
      "key": "transfer",                       // nhóm = một đối tượng nghiệp vụ (tiếng Anh)
      "label": "Chuyển kho",
      "scope": "branch",                       // branch: dữ liệu theo chi nhánh | tenant: toàn đơn vị
      "owner": { "business": "Kế toán trưởng", "technical": "Tên lập trình viên" },
      "permissions": [
        { "key": "kho:transfer-read",    "action": "read",    "label": "Xem phiếu chuyển kho", "risk": "low", "impliedBy": "documents:read" },
        { "key": "kho:transfer-approve", "action": "approve", "label": "Duyệt phiếu chuyển kho", "risk": "high" }
      ],
      "workflow": { ... }                      // chứng từ có vòng đời: mục 4
    }
  ]
}
```

| Trường | Nghĩa |
|---|---|
| `key` | `<module>:<resource>-<action>` — chữ thường, gạch nối, **tiếng Anh**. Vd `kho:transfer-approve` |
| `action` | `read` · `create` · `update` · `delete` · `cancel` · `approve` · `unapprove` · `submit` · `reject` · `post` · `print` · `export` · `import` |
| `label` | **Tiếng Việt**, đủ nghĩa khi đứng một mình ở HT12 ("Duyệt phiếu chuyển kho") |
| `risk` | `low` / `medium` / `high`. Xoá, duyệt, huỷ, chi tiền: `high` |
| `impliedBy` | Quyền lõi kéo theo (`documents:read` / `documents:write` / `reports:read`). **Cấm** với quyền `high` |
| `requires` | Quyền lõi rủi ro cao lệnh vẫn đòi kèm (HT12 nhắc "cần kèm") |
| `reservedFor` | Khai TRƯỚC cho việc đang làm (mã việc, vd `VONG-DOI-MUA`): cổng chỉ cảnh báo khi chưa route nào dùng. Dùng rồi thì bỏ |
| `screenOnly` | Chỉ cho quyền **xem** (`action: read`): màn đọc dữ liệu dùng chung (danh mục tra cứu, màn tĩnh, kho dữ liệu chung của phân hệ) nên máy chủ không gác riêng được. Ghi lý do ≥ 20 ký tự. Cổng P11 bỏ qua; nếu sau này route đã dùng mã thì cổng nhắc bỏ trường |

**Không khai `roles`** (cổng P1 báo đỏ). Chủ đơn vị tự có mọi quyền; vị trí nào có quyền thì khai ở tệp vai trò nền (mục 3).
`permissions[]` trong `bizcity.module.json` là **bản sinh** — không sửa tay (`npm run sinh:quyen`).
Đổi mã cũ → mã mới: `permissions/_renames.json` (dữ liệu đổi bằng migration).

## 3. Vai trò nền — `modules/phan-quyen/vai-tro-nen.json`

Một tệp, mọi vị trí. Mỗi mục:

```json
{
  "code": "vitri_ke_toan_truong",             // mã cố định: vitri_<tên_không_dấu> — chỉ chữ thường, số, gạch dưới, ≤ 40 ký tự (chuẩn mã vai của lõi; không dùng gạch ngang)
  "label": "Kế toán trưởng",
  "group": "Kế toán",                          // nhóm hiện ở HT12
  "scope": "Toàn chi nhánh",                   // phạm vi thường giao
  "grantedBy": "Giám đốc chi nhánh đề nghị → Quản trị hệ thống cấp",
  "editWindow": "…",                           // được sửa / mở lại đến khi nào
  "modules": ["Kế toán", "Mua hàng", "…"],
  "permissions": ["ke-toan:…", "periods:lock", "…"]   // BỘ MÃ QUYỀN của vị trí (quyền module + quyền lõi)
}
```

Vị trí hiện có (17): Thu ngân / NV bán hàng · Quản lý shop / vùng · Bộ phận mua hàng · Quản lý kho / Thủ kho · Kế toán hàng hoá · Kế toán quỹ · Kế toán công nợ · Kế toán thuế · Kế toán tài sản · Kế toán lương · Kế toán tổng hợp · Kế toán trưởng · Marketing · Giám đốc kinh doanh · Kiểm soát nội bộ · Giám đốc chi nhánh · Quản trị hệ thống.

Quyền lõi hay dùng (khai thẳng vào `permissions` của vị trí): `catalog:write` sửa danh mục · `documents:read|write` chứng từ chung · `documents:edit-all` sửa phiếu người khác · `documents:bypass-date-lock` vượt khoá ngày · `ledger:read` sổ cái · `reports:read` báo cáo · `periods:lock` khoá / mở kỳ · `settings:write` cấu hình đơn vị · `users:write` quản trị người dùng · `payments:approve` / `payments:approve-final` duyệt chi cấp 1 / 2 · `review:read`, `conformance:*` kiểm soát.

**Thêm / bớt quyền cho một vị trí:** sửa tệp → `npm run kiem:quyen` → đẩy lên. **Máy chủ tự đồng bộ**: băm `vai-tro-nen.json`, đơn vị nào có băm khác (`tenants.settings.vaiTroNen`) thì đưa vai trò nền về đúng tệp — chạy nền lúc khởi động, và chắc chắn xong ở **lần gọi API đầu tiên của đơn vị đó** (`damBaoVaiTroNen`, nên đơn vị vừa tạo bằng seed khi API đang chạy cũng có ngay vị trí để giao). Nút **HT12 › Danh sách vai trò › Đồng bộ vai trò nền** (`POST /api/v1/roles/vai-tro-nen/dong-bo`, cần `users:write`) vẫn còn để đồng bộ tay. Đồng bộ chỉ đụng vai trò nền; biến thể giữ nguyên.

**Mọi quyền khai phải có vị trí nắm** (cổng P10). Màn tra cứu chỉ gác bằng quyền nền (`catalog:read` — ai cũng có để chọn trong form) thì **ai cũng thấy màn**; màn chỉ hợp với một số vị trí (Hệ thống tài khoản, Tài khoản ngân hàng, cài đặt HT09 / HT15 / HT19…) phải dùng **khoá xem riêng** (vd `he-thong:account-read`) gán cho vị trí cần, và có dòng route guard cho API của màn. Quyền chỉ máy gọi (kết quả HĐĐT từ nhà cung cấp…) khai `"apiOnly": true`; quyền để dành khai `reservedFor`.

**Quy trách nhiệm theo vị trí:** chỗ nào cần "ai xử lý" (việc trên bàn làm việc, cảnh báo, người duyệt) thì trỏ **mã quyền**, không trỏ tên vai trò. Ai có quyền khâu đó tại chi nhánh đó là người phải làm.

```ts
// Nguồn việc của phân hệ: mỗi loại việc → mã quyền của người xử lý; ghế không giữ mã đó thì không thấy việc.
const NGUOI_XU_LY: Record<string, string> = { pending: 'mua-hang:document-approve', drafts: 'mua-hang:document-update', overdue: 'ke-toan:debt-matching-create' };
const quyen = await quyenCuaVaiTro(ctx.tx, ctx.tenantId, ctx.seat.role); // 'all' (chủ đơn vị) hoặc Set mã quyền của vai trò
items.filter((i) => quyen === 'all' || quyen.has(NGUOI_XU_LY[i.key]));
```
Mẫu thật: `apps/api/src/phan-he/mua-hang/routes.ts` (nguồn "Việc mua hàng").

## 4. Chứng từ có vòng đời (Nháp → Duyệt → Điều chỉnh → Huỷ…)

Khai `workflow` ở nhóm, theo khuôn workflow của lõi:

```json
"workflow": {
  "type": "kho.transfer", "label": "Phiếu chuyển kho",
  "states": {
    "draft":   { "group": "draft",     "label": "Nháp" },
    "pending": { "group": "pending",   "label": "Chờ duyệt" },
    "posted":  { "group": "approved",  "label": "Ghi sổ" },
    "void":    { "group": "cancelled", "label": "Đã huỷ" }
  },
  "transitions": {
    "submit":  { "title": "Gửi duyệt", "from": ["draft"],   "to": "pending", "permission": "kho:transfer-create" },
    "approve": { "title": "Duyệt",     "from": ["pending"], "to": "posted",  "permission": "kho:transfer-approve", "ledger": true, "sod": true },
    "return":  { "title": "Trả lại",   "from": ["pending"], "to": "draft",   "permission": "kho:transfer-approve", "requires": ["reason"] },
    "cancel":  { "title": "Huỷ",       "from": ["posted"],  "to": "void",    "permission": "kho:transfer-cancel", "ledger": true, "requires": ["reason"] }
  }
}
```

Tuỳ chọn bước: `requires: ["reason"]` · `ledger: true` chạm sổ · `sod: true | "warn"` người lập không tự duyệt · `levels: [...]` nhiều cấp · `blocked` câu báo khi sai trạng thái.
Luật đã chốt: **sửa sau ghi sổ = lập điều chỉnh**, **huỷ = đảo bút toán**, không xoá phiếu đã ghi sổ.
Máy chủ: `workflowOf('kho.transfer').plan(verb, phieu, nguoi)`; giao diện hỏi `.allowed(...)` để chỉ hiện nút bấm được.
**Trình duyệt chứng từ** (HT12, thẻ riêng): bật / tắt các khâu duyệt thêm theo QT.KS.02 cho từng loại chứng từ (vd mua hàng: `PUT /api/v1/purchase/settings/approval`). Mỗi khâu gác bằng một mã quyền; chứng từ hiện "đang chờ khâu nào", mỗi khâu ghi nhật ký người làm.

## 5. Gắn quyền vào code

**API** — route ghi thẳng mã:
```ts
const read = requirePermission(perm('kho:transfer-read'));
defineAction({ id: 'kho.transfer.approve', get permission() { return perm('kho:transfer-approve'); }, seat: 'optional', ... });
```
Việc gắn với một chi nhánh: kiểm cả nơi bằng `workspaceWhere(ctx, perm, { branch: 'branch_id' })` / `ctx.seat.require` — lấy nơi từ bản ghi đã lưu, không lấy từ yêu cầu.
Lệnh dùng chung của lõi (`POST /api/v1/documents`…) không sửa được tại chỗ → thêm dòng vào `apps/api/src/modules/access/route-guards.ts`. **Chỉ** lệnh của lõi / kernel mới thêm ở đây; route của chính phân hệ thì gác ngay tại route (`requirePermission` / `coMotTrong`).

API của module mà **nhiều màn cùng gọi** (route-guards chỉ cho mượn quyền gốc, không thay được quyền riêng) → gác bằng `coMotTrong(perm('mua-hang:document-read'), perm('kho:report-pending-stock-move-read'))` (`quyen-chi-nhanh.ts`): có một trong các khoá xem của các màn đó là được. Một route phục vụ hai màn theo tham số (phiếu nhập / phiếu xuất) thì chọn quyền theo tham số, vd `kho/phieu?huong=nhap` → `kho:receipt-read`.

**Báo cáo / màn xem dùng chung một lệnh** (sổ chi tiết tài khoản phục vụ sổ quỹ 111, tiền gửi 112, tiền vay 341…): mỗi màn một dòng gác, phân biệt bằng `query` (tham số query hoặc tham số đường dẫn như `:kind`; `''` = không gửi):
```ts
{ method: 'GET', path: '/api/v1/reports/account-ledger', permission: 'quy:report-cash-book-read', kind: 'export', query: { account: ['111'] } },
{ method: 'GET', path: '/api/v1/dimensions/:kind', permission: 'he-thong:catalog-cost-item-read', kind: 'read', query: { kind: ['cost_item'] } },
```
Có mã của màn → được mượn quyền gốc rủi ro thấp (`reports:read`, `documents:read`…) **trong đúng yêu cầu đó**; bị Cấm mã → 403. Vì vậy vị trí chỉ cần giữ mã của màn, không cần `reports:read` (Kế toán quỹ mở sổ quỹ nhưng không mở được Bảng cân đối). `reports:read` = "xem mọi báo cáo", chỉ giao vị trí cần thấy hết (Kế toán trưởng, tổng hợp, kiểm soát, giám đốc). Thêm dòng gác thì test `apps/api/test/phan-quyen-gac-bao-cao-man.test.ts` kiểm lệnh có thật + mã đã khai.

**In / Xuất Excel** chạy ở trình duyệt: khai nút `print` / `export` của màn ở `src/screens` là đủ — nút In (`PrintButton`, thanh báo cáo, thanh danh mục) và nút Xuất Excel (`NutBang`) tự ẩn theo mã của màn đang mở (`useInXuatMan` ở `lib/auth.tsx`). Không tự viết điều kiện trong trang.

**Giao diện** — khai màn ở `apps/web/src/screens/<nhóm menu>.ts`:
```ts
{ id: 'kho.chuyen-kho', code: 'KHO01', name: 'Chuyển kho', module: 'kho', path: '/kho/chuyen-kho',
  actions: {
    read:    { permission: 'kho:transfer-read',    label: 'Xem',   kind: 'read' },
    approve: { permission: 'kho:transfer-approve', label: 'Duyệt', kind: 'write' },
  } },
```
Trang: `const can = useScreenActions('kho.chuyen-kho'); {can.approve && <button>Duyệt</button>}`. **Không** viết cứng mã quyền hay tên vai trò trong trang; **không** kiểm `role === '…'` ở máy chủ (trừ `owner`).

## 6. Bốn bước khi làm tính năng

1. **Tài liệu** nghiệp vụ ở `docs/nghiep-vu/`.
2. **Khai quyền** (`permissions/<module>.json`, + `workflow` nếu là chứng từ) → **thêm mã vào vị trí** cần có ở `vai-tro-nen.json` → `npm run sinh:quyen`.
3. **Code**: route gắn `perm('<mã>')`; màn khai `actions`.
4. **Chạy cổng**: `npm run kiem:quyen` (hook trước khi đẩy cũng chạy, đỏ là chặn).

### Test theo vị trí

Không tạo người dùng với vai trò hệ thống cũ (`accountant`, `chief_accountant`, `viewer`… đã bỏ). Dùng helper ở `apps/api/test/helpers.ts`:
```ts
const quy = await nguoiViTri(ctx, VI_TRI.keToanQuy);                       // tạo + giao vị trí toàn đơn vị + đăng nhập
const tk  = await nguoiViTri(ctx, VI_TRI.thuKho, undefined, { type: 'branch', id: cnId }); // giao tại một chi nhánh
await ganViTri(ctx, userId, VI_TRI.keToanTruong);                            // giao thêm cho người đã có
```

## 7. Cổng quyền chặn gì (`scripts/cong-quyen.mjs`)

| Luật | Đỏ khi |
|---|---|
| P1 | Sai khuôn; mã / nhóm / hành động không phải tiếng Anh; thiếu nhãn; quyền `high` có `impliedBy`; **còn khai `roles`** |
| P2 | Một mã khai hai nơi; nhóm hoặc vòng đời trùng |
| P3 | Vòng đời sai khuôn; bước gác bằng mã chưa khai |
| P4 | `permissions[]` của manifest bị sửa tay (lệch bản sinh) |
| P5 | Route API dùng mã chưa khai |
| P6 | Màn giao diện / menu module dùng mã chưa khai |
| P7 | Quyền khai mà không route / màn / vòng đời nào dùng. Có `reservedFor` thì chỉ cảnh báo |
| P8 | Nhóm thêm / sửa thiếu `owner.technical` |
| P9 | `vai-tro-nen.json`: mã không dạng `vitri_…` / trùng; thiếu tên, nhóm; mã quyền chưa khai |
| P10 | Quyền khai mà **không vị trí nền nào nắm** (trực tiếp hoặc qua `impliedBy`), trừ `apiOnly` / `reservedFor` |
| P11 | Quyền chỉ gác ở giao diện, máy chủ chưa chặn. **Quyền mới khai (chưa có trên main) → CHẶN**; quyền cũ còn sót → cảnh báo, trả dần. Sửa: gắn `perm('<mã>')` vào route của màn (`requirePermission`, `coMotTrong` khi nhiều màn dùng chung một API) hoặc thêm dòng ở `route-guards.ts`. `node scripts/cong-quyen.mjs --chi-web` liệt kê. In / Xuất khai ở màn không tính; quyền khai `screenOnly` (mục 2) không tính |

**Phân quyền là gác cổng, không tuỳ ý.** Mọi tính năng đẩy lên đều phải qua cổng quyền ở **hai chỗ**:

1. **Máy mình** — hook trước khi đẩy (`node scripts/moi-truong-dev.mjs --sua` cài một lần) chạy cổng mỗi lần `git push`. Không dùng `--no-verify`.
2. **CI của PR** (job *Kiểm chuẩn* ở `.github/workflows/ci.yml`) — chạy `node scripts/cong-quyen.mjs --base origin/main` và `node scripts/sinh-quyen.mjs --kiem`; đỏ thì PR không được gộp, bỏ qua hook ở máy cũng không lọt.

Route không gác quyền: kiểm chuẩn SC-API-3 chặn (bộ kiểm nhận `requirePermission`, `requireAuthenticated` ở `preHandler` — route gác bằng `coMotTrong` / hàm tự viết thì đặt `[requireAuthenticated(), <hàm gác>]`).

**Trước khi mở PR có đụng quyền:** `npm run kiem:quyen` (= cổng quyền) · `node scripts/sinh-quyen.mjs --kiem` · test theo vị trí (mục 6) · kiểm lại vị trí nào có quyền mới ở `vai-tro-nen.json` (P10).

## 8. API lấy quyền (JSON)

**Danh mục — quyền nào, vị trí nào tồn tại:**

| API | Ai gọi | Trả |
|---|---|---|
| `GET /api/v1/permissions` | mọi người dùng | Module → nhóm → quyền: mã, nhãn, rủi ro, quyền lõi kéo theo, vòng đời; `viTri` = tên các vị trí nền nắm quyền (trực tiếp hoặc qua `impliedBy`) |
| `GET /api/v1/permissions/workflows` | mọi người dùng | Vòng đời mọi loại chứng từ: trạng thái, bước, mã quyền gác từng bước |
| `GET /api/v1/roles/vai-tro-nen` | mọi người dùng | Vai trò nền: mã, tên, nhóm, phạm vi, ai cấp, thời hạn sửa (không kèm quyền) |
| `GET /api/v1/roles` · `/roles/matrix` | quản trị | Vai trò của đơn vị; ma trận quyền × vai trò (nguồn từng ô) |

**Người — ai được gì, ở đâu:**

| API | Ai gọi | Trả |
|---|---|---|
| `GET /api/v1/auth/me` | chính người đăng nhập | Thông tin người + mã quyền (đã thu hẹp theo không gian làm việc nếu có) |
| `GET /api/v1/permissions/access` | chính người đăng nhập | Bản đầy đủ của **tôi** (khuôn dưới) |
| `GET /api/v1/permissions/access/:userId` | quản trị (`users:write`) | Như trên cho một nhân viên |
| `GET /api/v1/users/:id/effective-permissions` | quản trị | "Xem như": quyền hiệu lực và nguồn (vai trò, Cho, Cấm) |
| `GET /api/v1/quyen-chi-nhanh/khong-gian` | chính người đăng nhập | Vai trò chọn được ở Không gian làm việc |

```jsonc
// GET /api/v1/permissions/access/2783 — Kế toán công nợ, làm việc ở NA
{
  "userId": "2783", "primaryRole": "staff",
  "permissions": ["catalog:read", "..."],           // dùng được ở MỌI nơi làm việc
  "wholeTenant": false,                             // true = Toàn đơn vị (hoặc chủ đơn vị)
  "branches": [                                     // đã khai triển theo cây (tích nút cha = mọi chi nhánh con)
    { "code": "14000", "name": "NA#CN Nghệ An", "roles": ["vitri_ke_toan_cong_no"],
      "extra": ["mua-hang:order-check", "..."],     // quyền CỘNG THÊM tại chi nhánh này
      "denied": [] }                                // quyền bị Cấm tại chi nhánh này
  ],
  "assignments": [ ... ]                            // lần gán gốc đúng như HT12 lưu
}
```

**Bàn làm việc:** `GET /api/v1/ban-lam-viec` (bàn của tôi) · `GET /api/v1/ban-lam-viec/viec` (việc của mọi ghế, gom theo ghế — việc theo khâu duyệt của chứng từ hiện ở đây) · `GET /api/v1/ban-lam-viec/pham-vi` · `/so-pham-vi` (số của phạm vi) · lõi: `GET /api/v1/workspace*`.
**Người tham gia chứng từ:** `GET /api/v1/documents/people?docRef=` — ai lập / sửa / duyệt / huỷ, lúc nào, và `waiting`: khâu đang chờ + những người có quyền làm khâu đó tại chi nhánh của chứng từ.
**Riêng HT12** (không gọi từ phân hệ khác): `/api/v1/quyen-chi-nhanh*`, `/api/v1/roles*`, `/api/v1/users/:id/roles`.

## 9. Phân hệ khác (POS, nhân sự…) dùng quyền thế nào

1. **Khai** mã của mình trong `permissions/<module>.json`, **thêm** vào vị trí cần có ở `vai-tro-nen.json`.
2. **Máy chủ quyết:** route gác `requirePermission(perm('pos:...'))` + kiểm nơi (mục 5).
3. **Màn hình hỏi để ẩn / hiện:** `GET /api/v1/permissions/access` → biết làm ở shop nào (`wholeTenant`, `branches[]`) và được gì ở từng shop (`permissions` + `branches[].extra` − `branches[].denied`). Chỉ để giao diện gọn; quyết định cuối ở máy chủ.

## 10. Bàn làm việc theo vị trí

- Bàn làm việc = **ghế** (vai trò × chi nhánh làm việc). Khối và việc hiện theo **mã quyền** của ghế: đổi vai trò / không gian làm việc là đổi bàn.
- Việc cần làm khai ở `apps/api/src/modules/access/desks.ts` (`TASKS`: loại chứng từ × trạng thái × **một mã quyền**). Phân hệ tự tính việc thì đăng ký nguồn bằng `dangKyNguonViec` (`queue.routes.ts`) — vd việc theo khâu duyệt mua hàng ở `phan-he/mua-hang/routes.ts`.
- Mẫu bàn theo vai (`ban-lam-viec.ts`) **không cấp quyền**: bật khối mà vai thiếu mã → 403. Hai khối bắt buộc: **Việc của tôi**, **Phiếu đang làm dở**.
- **Phân hệ của tôi** (cột phải) và **menu trái** chỉ lấy màn thuộc phần việc của vị trí (`laManCuaToi` ở `apps/web/src/screens/index.ts`): màn có khoá xem riêng, hoặc người đó làm được thao tác ghi trên màn. Màn ẩn (`hidden`) và màn chỉ tra cứu bằng quyền nền (`XEM_NEN` = `catalog:read`) không tính; nhóm menu chỉ còn màn tra cứu chung thì ẩn (trừ nhóm Danh mục). Muốn màn mới hiện đúng vị trí: khai khoá `read` riêng ở `src/screens` và gán cho vị trí.
- Ai xử lý việc (người duyệt, người nhận cảnh báo) tính theo **mã quyền tại chi nhánh** trong không gian làm việc đang chọn (`quyenCuaVaiTro`), không theo tên vai trò.

## 11. Thấy lượng, không thấy giá (che trường ở máy chủ)

Che bằng `maskFields` của lõi **ở máy chủ**: trường bị che thành `null`, API trả `masked[]`. Giá trị tồn kho gác bằng `kho:stock-value-read`. Giao diện có `masked` thì **bỏ hẳn** cột tiền; Excel xuất cũng không có giá. Muốn chặn riêng một người: luật Cấm ở HT12.

## 12. Tệp nào làm gì

| Tệp | Việc |
|---|---|
| `modules/phan-quyen/permissions/<module>.json` | **Khai quyền** + vòng đời |
| `modules/phan-quyen/vai-tro-nen.json` | **Vị trí → bộ mã quyền** (vai trò nền) |
| `modules/phan-quyen/permissions/_renames.json` | Mã cũ → mã mới |
| `apps/api/src/modules/access/permissions.ts` | Nạp tệp quyền, `perm()` |
| `apps/api/src/modules/access/tenant-role.service.ts` | Vai trò của đơn vị, đồng bộ vai trò nền |
| `apps/api/src/modules/access/quyen-chi-nhanh.ts` | Chi nhánh làm việc, quyền theo chi nhánh, không gian làm việc |
| `apps/api/src/modules/access/route-guards.ts` | Gác lệnh dùng chung của lõi |
| `apps/api/src/modules/access/workflows.ts` | Vòng đời chứng từ (`workflowOf`) |
| `apps/api/src/modules/access/permission-routes.ts` | API mục 8 |
| `apps/api/src/modules/access/desks.ts`, `ban-lam-viec.ts` | Bàn làm việc, việc theo ghế |
| `apps/web/src/screens/<nhóm>.ts`, `lib/screenActions.ts` | Màn, menu, nút → mã quyền |
| `modules/phan-quyen/web` | Màn HT12 |
| `scripts/sinh-quyen.mjs`, `scripts/cong-quyen.mjs` | Sinh manifest; cổng quyền P1–P9 |
