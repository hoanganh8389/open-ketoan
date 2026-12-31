# Phân quyền — đọc trước khi làm bất cứ việc gì
<!-- [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — hướng dẫn ngắn: tệp quyền là nơi khai duy nhất, route gắn mã quyền, cổng quét chặn khi đẩy (đóng góp) -->
<!-- [2026-12-23 12:30 AM Nguyễn Văn Thủy] BL-25 — thành tệp đọc trước của cả team: mô hình người × vai × nơi, API lấy quyền (POS dùng được), bàn làm việc của lõi, bản đồ tệp (đóng góp) -->
<!-- [2026-12-26 02:20 PM Nguyễn Văn Thủy] HT12-CHUAN — viết lại theo mô hình mới: hai tệp nguồn (tệp quyền + vai trò nền), bỏ vai trò hệ thống đời đầu, đúng bốn phần của HT12 (đóng góp) -->
<!-- [2026-12-30 10:37 AM Nguyễn Văn Thủy] VFER-D1 — cập nhật sau đợt 29–30/12: thẻ HT12, nút không giấu (useQuyenMan), In / Xuất mã riêng từng màn, phạm vi đọc theo chi nhánh (thamSoChiNhanh, đọc cấu hình chung), trình duyệt chứng từ một khung (capDuyet / cổng APPROVAL), API mới (đóng góp) -->

<!-- [2026-12-30 03:41 PM Nguyễn Văn Thủy] HT12 — hạn mức cấp sửa ở CSDL + bắt lý do, không Huỷ, Mua một nhóm Phiếu nhập mua, tài khoản mới không tích sẵn Toàn đơn vị, bỏ nút đồng bộ vai trò nền, vai trò chỉ thêm (đóng góp) -->
<!-- [2026-12-30 03:04 PM Nguyễn Văn Thủy] APPROVAL-FLOW — cập nhật: cấp duyệt khai ở tệp quyền (approvalFlows), HT12 chỉ bật / tắt; 7 cột action; Ghi sổ rồi là chốt — không Bỏ ghi sổ, không Lập điều chỉnh, không Trả lại (đóng góp) -->

> **Đọc cho cả người và AI:** mọi phiên code (Claude, Codex…) trên repo này phải đọc hết tệp này trước khi đụng route, màn, nút hay chứng từ. Quyền sai là lỗi chặn đẩy, không phải lỗi giao diện.

> **Hai tệp nguồn, mỗi tệp một việc:**
> 1. `modules/phan-quyen/permissions/<module>.json` — **quyền nào tồn tại** (mã, nhãn, rủi ro, vòng đời chứng từ).
> 2. `modules/phan-quyen/vai-tro-nen.json` — **vị trí nào có quyền nào** (vai trò nền).
>
> Ai được gì, ở chi nhánh nào: do quản trị giao ở **HT12**, lưu CSDL, hỏi qua **API mục 8**. Code không tự cấp quyền. Cổng quét chặn mọi chỗ lệch.

Làm tính năng mới: **khai quyền → thêm mã vào vị trí cần có → code → chạy cổng**. Khai sai thì người khai sửa; git giữ vết, cả team cùng thấy.

## 1. Mô hình — đúng như màn HT12

HT12 (Quản lý người dùng) có năm thẻ:

| Thẻ | Làm gì |
|---|---|
| **Danh sách tài khoản** | Mỗi người: Vai trò · Chi nhánh làm việc · Quyền riêng (bảng dưới) |
| **Danh sách vai trò** | Dòng **Chủ đơn vị** · nhóm **Vai trò nền** (khoá, chỉ Nhân bản) · nhóm **Vai trò biến thể** (chỉ hiện vai đang dùng; vai đã Vô hiệu ẩn — sổ vai trò chỉ thêm, không xoá). Bảng phẳng: mỗi chức năng một dòng, 7 cột **Xem · Thêm · Sửa · Xoá · Duyệt · In · Xuất**; chức năng phụ (Nhập Excel, Duyệt cấp 1…) là dòng con. **Xuất Excel** (vai trò nền trước rồi biến thể) để gửi kế toán xem; góp ý thì dev sửa lõi `vai-tro-nen.json`. **Nhập Excel chỉ ở trang Thêm / Sửa vai trò biến thể**: đọc một cột của tệp (cột có mã vai đó, không có thì cột đầu) ra tick, bấm Lưu mới ghi. **Không có nút đồng bộ vai trò nền** — máy chủ tự đồng bộ (mục 3) |
| **Quy trình duyệt** | Mỗi loại chứng từ một dòng: bật / tắt cả quy trình, từng cấp, **sửa hạn mức tiền** của cấp. Mọi thay đổi hỏi **lý do** (bắt buộc). Nút **Người dùng liên quan** ở từng bước (mục 4) |
| **Danh mục quyền** | Mọi mã quyền đã khai, vị trí nào nắm |
| **Nhật ký** | Ai giao / thu hồi / đổi quyền, lúc nào, lý do |

Mỗi tài khoản ở **HT12 › Danh sách tài khoản › Sửa** có bốn phần:

| Phần | Nghĩa |
|---|---|
| **Vai trò** (tích nhiều) | **Toàn quyền** (Chủ đơn vị) · **Vai trò nền** (vị trí khai sẵn) · **Vai trò biến thể** (đơn vị tự nhân bản từ vai trò nền rồi sửa) |
| **Chi nhánh làm việc** | **Toàn đơn vị**, hoặc chọn trên cây đơn vị. Tích nút cha = làm việc ở mọi chi nhánh con. Có hiệu lực ngay khi Ghi — **không có công tắc** bật / tắt giới hạn chi nhánh. Tài khoản **mới chưa tích sẵn** gì (kể cả Toàn đơn vị): người giao phải chọn |
| **Quyền riêng** | Ngoại lệ ngoài vai trò của đúng một người (cho thêm / cấm), gán cùng nơi làm việc. Chỉ dùng khi thật cần |
| **Cài đặt** (nút ở đầu HT12) | **Quyền nhạy cảm** (tích sẽ hỏi xác nhận) · **Bắt nhập mật khẩu** khi tích quyền nhạy cảm / giao vai trò có quyền đó |

**Quyền thực tế của một người tại chi nhánh X** = quyền các vai trò được tích, tại các chi nhánh làm việc chứa X (gồm nút cha) + Quyền riêng − luật Cấm tại X.

**Phạm vi chi nhánh** (máy chủ, `quyenTheoChiNhanh` ở `apps/api/src/modules/access/quyen-chi-nhanh.ts`):

- Chủ đơn vị, hoặc có **một vị trí gán Toàn đơn vị** ⇒ làm việc ở mọi chi nhánh (kể cả khi gán thêm vị trí tại một chi nhánh).
- Chuyển người về làm riêng một chi nhánh = gán vị trí tại chi nhánh mới **và thu hồi** lần gán Toàn đơn vị (lịch sử giữ nguyên). Chỉ gán thêm tại chi nhánh thì người đó vẫn làm mọi nơi.
- Chỉ có vị trí gán tại chi nhánh / vùng ⇒ chỉ thấy và ghi ở đúng các chi nhánh đó; chi nhánh khác trả 403.
- "Toàn đơn vị" ở HT12 không phải danh sách cài đặt riêng: tích Toàn đơn vị = gán vai trò với phạm vi cả đơn vị.
- **Không có ô "Ký duyệt"** ở tài khoản: người duyệt một khâu = người có quyền của khâu đó tại chi nhánh của chứng từ (mục 4).

**Lệnh đọc (GET) của người bị giới hạn chi nhánh** — máy chủ tự xử, phân hệ chỉ cần khai đúng tham số:

| Lệnh | Máy chủ làm |
|---|---|
| Có tham số lọc chi nhánh (`branchCodes` / `branches` / `branchCode`) | Tự điền = phạm vi người xem khi không chọn; chọn ngoài phạm vi → 403 `BRANCH_OUT_OF_SCOPE` |
| Đọc theo mã bản ghi | Chi nhánh của bản ghi phải trong phạm vi |
| Không lọc được theo chi nhánh | Tước quyền đọc số liệu (`ledger:read`, `reports:read`, `documents:read`) cho riêng yêu cầu đó — đóng mặc định |
| Cấu hình / danh mục chung toàn đơn vị (cài đặt, danh mục nhân sự, chính sách…) | Danh sách `DOC_CHUNG` ở `quyen-chi-nhanh.ts`: đọc bằng quyền tại chi nhánh đang làm, không tước. Chỉ thêm lệnh **không** trả số liệu chứng từ / sổ theo chi nhánh |

Lệnh danh sách / báo cáo mới của phân hệ: khai trong schema `branchCodes: thamSoChiNhanh` (`quyen-chi-nhanh.ts`) là đủ — nhận `'A,B'` hoặc mảng, tầng quyền tự điền / ép phạm vi. Đặt đúng tên tham số, đừng tự đặt tên khác.
Action dùng được cho **mọi người đã đăng nhập** (dữ liệu khởi tạo màn, phiếu dở của tôi…, không chứa số liệu nghiệp vụ): `permission: 'core:signed-in'` — không mượn quyền xem của một màn.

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
| `action` | **Chỉ 7 giá trị**: `read` · `create` · `update` · `delete` · `approve` · `print` · `export` — là cột của quyền ở HT12. Chức năng thêm (Nhập Excel, Trình duyệt, Duyệt cấp 1…) vẫn có mã riêng, chọn cột gần nghĩa nhất (nhập → `create`, trình → `update`, duyệt cấp → `approve`). Cổng P1 chặn giá trị khác |
| | Máy chủ gác theo **mã** (`kho:transfer-approve`), không theo cột. Tích một ô ở HT12 = gắn đúng mã đó vào vai trò |
| `label` | **Tiếng Việt ngắn** (≤ 60 ký tự, nên ≤ 30), đủ nghĩa khi đứng ở HT12 ("Duyệt phiếu chuyển kho"). Không giải thích dài trong nhãn |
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

**Thêm / bớt quyền cho một vị trí:** sửa tệp → `npm run kiem:quyen` → đẩy lên. **Đơn vị mới** (chưa có vai trò nền nào) tự có đủ vai trò lúc máy chủ khởi động hoặc ở lần gọi API đầu tiên (`damBaoVaiTroNen`). **Đơn vị đang dùng không tự đổi quyền:** băm bộ vai trò khác bản đã áp (`tenants.settings.vaiTroNen`) thì HT12 › Danh sách vai trò báo có bản cập nhật; người có `users:write` toàn đơn vị và tự có mọi quyền sẽ thêm bấm **Xem và áp dụng**, ghi lý do (`GET /api/v1/roles/vai-tro-nen/xem-truoc`, `POST /api/v1/roles/vai-tro-nen/dong-bo` kèm `dau` + `reason`). Nhật ký `role.base_sync` ghi quyền thêm / gỡ của từng vai. Thêm quyền mới vào vị trí thì nhớ báo các đơn vị vào áp dụng. <!-- [2026-12-31 10:02 PM Johnny Chu - Chu Hoàng Anh] VAI-TRO-NEN-DUYET — #3016, mã ở dev --> Đồng bộ chỉ đụng vai trò nền; biến thể giữ nguyên.

**Bỏ vai trò:** `tenant_roles`, `tenant_role_rules`, `user_role_assignments` đều **chỉ thêm** (ADR-0027, CSDL chặn DELETE). Bỏ một biến thể = thu hồi người giữ (`revoked_at`) + **Vô hiệu**; HT12 ẩn vai đã Vô hiệu.

**Mọi quyền khai phải có vị trí nắm** (cổng P10). Màn tra cứu chỉ gác bằng quyền nền (`catalog:read` — ai cũng có để chọn trong form) thì **ai cũng thấy màn**; màn chỉ hợp với một số vị trí (Hệ thống tài khoản, Tài khoản ngân hàng, cài đặt HT09 / HT15 / HT19…) phải dùng **khoá xem riêng** (vd `he-thong:account-read`) gán cho vị trí cần, và có dòng route guard cho API của màn. Quyền chỉ máy gọi (kết quả HĐĐT từ nhà cung cấp…) khai `"apiOnly": true`; quyền để dành khai `reservedFor`.

**Quy trách nhiệm theo vị trí:** chỗ nào cần "ai xử lý" (việc trên bàn làm việc, cảnh báo, người duyệt) thì trỏ **mã quyền**, không trỏ tên vai trò. Ai có quyền khâu đó tại chi nhánh đó là người phải làm.

```ts
// Nguồn việc của phân hệ: mỗi loại việc → mã quyền của người xử lý; ghế không giữ mã đó thì không thấy việc.
const NGUOI_XU_LY: Record<string, string> = { pending: 'mua-hang:document-approve', drafts: 'mua-hang:document-update', overdue: 'ke-toan:debt-matching-create' };
const quyen = await quyenCuaVaiTro(ctx.tx, ctx.tenantId, ctx.seat.role); // 'all' (chủ đơn vị) hoặc Set mã quyền của vai trò
items.filter((i) => quyen === 'all' || quyen.has(NGUOI_XU_LY[i.key]));
```
Mẫu thật: `apps/api/src/phan-he/mua-hang/routes.ts` (nguồn "Việc mua hàng").

## 4. Chứng từ: Ghi nháp → Trình duyệt → các cấp → Duyệt cuối

**Luật đã chốt — mọi chứng từ:**

| Lúc | Nút trên phiếu |
|---|---|
| Phiếu mới | **Ghi** · Ghi và đóng (chỉ lưu nháp) |
| Nháp đã ghi | Sửa · **Trình duyệt** · Xoá |
| Đang trình | Sửa · **Trình duyệt · x/y** (mở hộp, làm cấp đang chờ) · Xoá |
| Sửa phiếu đang trình | Ghi xong phiếu về Nháp, các cấp đã duyệt bỏ → **Gửi lại trình duyệt** |
| Đã Duyệt cuối / ghi sổ | **Chốt — chỉ xem.** Không sửa, không xoá |

- **Không có Huỷ, Bỏ duyệt, Bỏ ghi sổ, Lập điều chỉnh, Trả lại.** Cấp sau thấy sai thì không duyệt; người lập sửa thì chạy lại từ đầu. Quyền `delete` đặt nhãn **"Xoá …"**, không dùng chữ "Huỷ".
- Bán đã duyệt cuối mà sai: lập **phiếu trả lại hàng** (chứng từ riêng, có vòng đời riêng), không sửa phiếu cũ.
- Xoá chỉ khi chưa Duyệt cuối, xoá mềm (sổ chứng từ giữ người xoá, lúc xoá).
- Chứng từ có hạch toán: Duyệt cuối **đồng thời ghi sổ**. Không có Ghi sổ thẳng từ nháp khi quy trình đang bật.
- Ai duyệt cấp nào = **thuần phân quyền**: vai trò có mã quyền của cấp, tại chi nhánh của phiếu. Quy trình không chọn phòng ban, người hay vai trò.

### Khai quy trình — `approvalFlows` trong tệp quyền (lõi, chỉ dev sửa)

```json
"permissions": [
  { "key": "phieu-ban:doc-approve-level-1", "action": "approve", "label": "Duyệt cấp 1", "risk": "high" },
  { "key": "phieu-ban:doc-approve",         "action": "approve", "label": "Duyệt cuối, ghi sổ", "risk": "high" }
],
"approvalFlows": [{
  "type": "phieu-ban.doc", "label": "Phiếu bán / trả hàng nhập tay", "defaultOn": true,
  "submit": "phieu-ban:write",
  "levels": [ { "key": "level-1", "permission": "phieu-ban:doc-approve-level-1" } ],
  "final":  { "permission": "phieu-ban:doc-approve", "posts": true }
}]
```

| Trường | Nghĩa |
|---|---|
| `type` | `<module>.<loại>` |
| `defaultOn` | Bật sẵn khi đơn vị chưa chỉnh (Mua, Bán, Chuyển kho: `true`) |
| `submit` | Mã quyền được Trình duyệt |
| `levels[]` | Các cấp theo thứ tự: `key` (tiếng Anh, cố định), `permission` (một **dòng quyền riêng**, `action: approve` — tích ở cột Duyệt), `label` (mặc định = nhãn quyền), `minAmount` (hạn mức **ban đầu**: chỉ áp khi phiếu từ số tiền này) |
| `final` | Duyệt cuối: `permission`, `posts` (có ghi sổ), `label` |

Tệp quyền chỉ là **giá trị khởi tạo**. Đơn vị sửa hạn mức từng cấp ở HT12 (lưu CSDL, `amounts`); CSDL có thì dùng CSDL. Cổng P1 chặn cấp gác bằng mã chưa khai hoặc không phải `approve`.

**Một đối tượng nghiệp vụ = một nhóm quyền.** Không tách hai nhóm cùng nghĩa (vd Mua hàng chỉ một nhóm **Phiếu nhập mua** `mua-hang.document` — các cấp duyệt đơn đặt / phiếu nhập là dòng con của nhóm đó).

### Đơn vị bật / tắt — CSDL

- **HT12 › Quy trình duyệt**: bật / tắt cả quy trình, bật / tắt từng cấp, sửa hạn mức tiền của cấp. Mỗi lần đổi mở hộp nhỏ: (số tiền nếu sửa hạn mức) + **lý do bắt buộc** → Ghi. Không ngày hiệu lực, không bản theo chi nhánh.
- Lưu bằng chính sách `approval.lifecycle@1` (tham số `{ on, levels, amounts? }`), mã `APPROVAL_FLOW.<TYPE>`, lý do ghi vào lần phát hành chính sách (nhật ký). `amounts` chỉ giữ cấp khác giá trị tệp quyền; `0` = mọi phiếu.
- API: `GET /api/v1/approval-flows` · `PUT /api/v1/approval-flows/:type` thân `{ type, on, levels: { <key>: boolean }, amounts: { <key>: số tiền }, reason }` (`settings:write`; thiếu `reason` → 400 "Ghi lý do thay đổi") · `GET /api/v1/approval-flows/people?permission=<mã>` (`users:write`) — người đang có mã đó, kèm vai trò · nơi.
- Màn không liệt kê vai trò. Mỗi bước có nút **Người dùng liên quan**: bấm mới tải người đang có quyền của bước (tên · vai trò họ giữ · nơi). Hộp Trình duyệt trên phiếu cũng vậy (chỉ người có quyền tại chi nhánh của phiếu).
- Tắt quy trình hoặc không còn cấp nào áp ⇒ Duyệt cuối thẳng. Phiếu đang trình giữ các cấp đã chụp lúc trình.

### Kiến trúc — ba lớp

```
Tệp quyền (code, dev sửa)          CSDL (đơn vị bật / tắt)                 Phân quyền (HT12)
approvalFlows: các cấp,       +    APPROVAL_FLOW.<TYPE>:                 +  ai có mã quyền của cấp
mã quyền, hạn mức ban đầu          { on, levels, amounts } + lý do          tại chi nhánh của phiếu
                     \                    |                                  /
                      └──────── approval-flow.ts · flowState(type, { amount, trail }) ────────┘
                                         |
                  App: resolveFlow / applicableLevels      Module SDK: ctx.port(APPROVAL).flow
```


- App (`apps/api`): `resolveFlow` · `applicableLevels(f, amount)` · `pendingLevel` · `flowState` ở `apps/api/src/modules/access/approval-flow.ts`. Mẫu: Mua hàng `phan-he/mua-hang/duyet-nhieu-cap.ts`.
- Module SDK: `ctx.port(APPROVAL).flow(type, { amount, trail })` → `{ submitted, levels, pending, final, submit }`. Mẫu: `modules/phieu-ban/api/approval.ts`.
- Vết: `trail` là danh sách `{ step: 'submit' | 'edit' | <key cấp>, by, at }` lưu trên phiếu. Trình duyệt ghi `submit`, sửa phiếu ghi `edit` (chạy lại), duyệt cấp ghi key cấp.
- Hộp Trình duyệt: các bước (xong · đang · chờ) + lịch sử; mẫu `chung-tu/KhauDuyet.tsx`.

`workflow` (trạng thái + bước của chứng từ, `workflowOf(type).plan(...)`) vẫn khai ở nhóm như cũ; **không** khai bước `return` / bỏ ghi sổ / điều chỉnh (cổng P12 chặn khi nhóm có sửa vòng đời).

**Cấp duyệt theo số tiền** (mẫu: Yêu cầu thanh toán CN05 — `phan-he/quy/payment-requests`):
1. Tệp quyền: `group.workflow` có bước gửi duyệt + bước duyệt có `levels`.
2. Lúc Gửi duyệt hỏi số cấp:
   ```ts
   // phân hệ trong app (apps/api)
   const cap = await capDuyet(trx, tenantId, 'quy.payment-request', { amount, branchCode });
   // module SDK (modules/*): không đọc bảng chính sách, hỏi qua cổng
   import { APPROVAL } from '@ketoan/ledger-port/approval';
   const cap = await ctx.port(APPROVAL).levels('nhan-su.bang-luong', { amount, branchCode });
   const levelsRequired = cap?.count ?? 1;   // null = chưa phát hành chính sách → mặc định của phân hệ
   ```
   Module chỉ hỏi được loại chứng từ của chính mình (tiền tố `<module>.`).
3. Bước duyệt gọi `workflowOf('<type>').plan(...)`. Xong: loại tự hiện ở HT12 · Trình duyệt chứng từ.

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

**In / Xuất / Nhập** chạy ở trình duyệt: **mỗi màn một mã riêng** `<module>:<resource>-print` / `-export` / `-import` (vd `mua-hang:document-print`), khai trong tệp quyền và ở `actions` của màn (`kind: 'export'`). Thanh nút chung (`ThanhDanhSach`, thanh báo cáo, `NutBang`, `PrintButton`) tự khoá theo mã của màn đang mở (`useInXuatMan`). Không tự viết điều kiện trong trang.

**Giao diện** — khai màn ở `apps/web/src/screens/<nhóm menu>.ts`:
```ts
{ id: 'kho.chuyen-kho', code: 'KHO01', name: 'Chuyển kho', module: 'kho', path: '/kho/chuyen-kho',
  actions: {
    read:    { permission: 'kho:transfer-read',    label: 'Xem',   kind: 'read' },
    create:  { permission: 'kho:transfer-create',  label: 'Thêm',  kind: 'write' },
    approve: { permission: 'kho:transfer-approve', label: 'Duyệt', kind: 'write' },
    print:   { permission: 'kho:transfer-print',   label: 'In',    kind: 'export' },
    export:  { permission: 'kho:transfer-export',  label: 'Xuất Excel', kind: 'export' },
  } },
```

**Nút không giấu.** Thiếu quyền thì nút **vẫn hiện, khoá lại, rê chuột thấy lý do** — người dùng biết chức năng có, cần xin quyền gì. Trang hỏi qua `useQuyenMan` (`lib/auth.tsx`):
```tsx
const q = useQuyenMan('kho.chuyen-kho');           // bỏ id = màn đang mở theo đường dẫn
<button disabled={!q.co('approve')} title={q.lyDo('approve')}>Duyệt</button>
// q.co(nut): được bấm · q.lyDo(nut): câu khoá chung ("Thiếu quyền Duyệt (kho:transfer-approve)") · q.quyen(nut): mã của nút
```
Thanh nút chung đã làm sẵn việc này cho Thêm / Nhập / Xuất / In — màn dùng `ThanhDanhSach` thì không phải viết gì thêm.
`useScreenActions(id)` (trả `true/false` từng nút) vẫn còn cho mã cũ; màn mới dùng `useQuyenMan`.
**Không** viết cứng mã quyền hay tên vai trò trong trang; **không** kiểm `role === '…'` ở máy chủ (trừ `owner`); **không** `{can && <button>}` để giấu nút. Quyết định cuối luôn ở máy chủ.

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
| P12 | **Trình duyệt** (mục 4): vòng đời mới / vừa sửa còn bước Trả lại (`return`), hoặc Huỷ / Xoá được sau Duyệt cuối → CHẶN; vòng đời cũ vi phạm → cảnh báo gộp theo phân hệ. Duyệt cuối thẳng từ Nháp (bỏ qua Trình duyệt) → tạm cảnh báo, sẽ chặn khi test / công cụ nạp bỏ đường tắt |

**Phân quyền là gác cổng, không tuỳ ý.** Mọi tính năng đẩy lên đều phải qua cổng quyền ở **hai chỗ**:

1. **Máy mình** — hook trước khi đẩy (`node scripts/moi-truong-dev.mjs --sua` cài một lần) chạy cổng mỗi lần `git push`. Không dùng `--no-verify`.
2. **CI của PR** (job *Kiểm chuẩn* ở `.github/workflows/ci.yml`) — chạy `node scripts/cong-quyen.mjs --base origin/main` và `node scripts/sinh-quyen.mjs --kiem`; đỏ thì PR không được gộp, bỏ qua hook ở máy cũng không lọt.

Route không gác quyền: kiểm chuẩn SC-API-3 chặn (bộ kiểm nhận `requirePermission`, `requireAuthenticated` ở `preHandler` — route gác bằng `coMotTrong` / hàm tự viết thì đặt `[requireAuthenticated(), <hàm gác>]`).

**Trước khi mở PR có đụng quyền:** `npm run kiem:quyen` (= cổng quyền) · `node scripts/sinh-quyen.mjs --kiem` · sinh lại `bizcity.authz.json` (mục 12) · test theo vị trí (mục 6) · kiểm lại vị trí nào có quyền mới ở `vai-tro-nen.json` (P10).

## 8. API lấy quyền (JSON)

**Danh mục — quyền nào, vị trí nào tồn tại:**

| API | Ai gọi | Trả |
|---|---|---|
| `GET /api/v1/permissions` | mọi người dùng | Module → nhóm → quyền: mã, nhãn, rủi ro, quyền lõi kéo theo, vòng đời; `viTri` = tên các vị trí nền nắm quyền (trực tiếp hoặc qua `impliedBy`) |
| `GET /api/v1/permissions/workflows` | mọi người dùng | Vòng đời mọi loại chứng từ: trạng thái, bước, mã quyền gác từng bước |
| `GET /api/v1/approval-flows` | mọi người dùng | Quy trình duyệt mọi loại chứng từ: các cấp (tên, mã quyền, ngưỡng), đang bật / tắt |
| `PUT /api/v1/approval-flows/:type` | quản trị (`settings:write`) | Bật / tắt quy trình, từng cấp, hạn mức tiền (`amounts`); bắt `reason` |
| `GET /api/v1/approval-flows/people?permission=` | quản trị (`users:write`) | Người đang có một mã quyền: tên, email, vai trò · nơi |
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
| `GET /api/v1/quyen-chi-nhanh/ghe-cua-toi` | chính người đăng nhập | Các ghế (vai trò × nơi × từ / đến ngày, trạng thái hiệu lực / hết hạn / thu hồi) |

**Duyệt:**

| API | Ai gọi | Trả |
|---|---|---|
| `GET /api/v1/trinh-duyet` | mọi người dùng | Mọi loại chứng từ có vòng đời: khâu gửi duyệt, các cấp duyệt (mã quyền), chính sách số cấp đang hiệu lực |
| `POST /api/v1/policies` | `settings:write` | Phát hành chính sách số cấp `DUYET.<LOẠI>[.<CN>]` |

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
| `apps/api/src/modules/access/approval-flow.ts` | Quy trình duyệt: đọc `approvalFlows`, bật / tắt ở CSDL, `flowState`, API `/api/v1/approval-flows` |
| `apps/api/src/modules/access/trinh-duyet.ts` | `capDuyet` (yêu cầu thanh toán), `GET /trinh-duyet` |
| `packages/ledger-port/src/approval.ts` | Cổng `APPROVAL` cho module SDK: `flow(type, { amount, trail })` |
| `apps/web/src/lib/auth.tsx` | `useQuyenMan`, `useInXuatMan` — nút theo màn, khoá kèm lý do |
| `bizcity.authz.json` | Sổ quyền tổng hợp (bản sinh). Đổi quyền có chủ đích: `UPDATE_AUTHZ=1 npx vitest run test/authz-manifest.test.ts` (trong `apps/api`) rồi commit — thiếu là hook chặn đẩy |
| `apps/api/src/modules/access/permission-routes.ts` | API mục 8 |
| `apps/api/src/modules/access/desks.ts`, `ban-lam-viec.ts` | Bàn làm việc, việc theo ghế |
| `apps/web/src/screens/<nhóm>.ts`, `lib/screenActions.ts` | Màn, menu, nút → mã quyền |
| `modules/phan-quyen/web` | Màn HT12 (thẻ Quy trình duyệt: `QuyTrinhDuyetTab.tsx`; Xuất Excel + Nhập Excel ở trang Thêm / Sửa: `BangKeQuyen.tsx`) |
| `scripts/sinh-quyen.mjs`, `scripts/cong-quyen.mjs` | Sinh manifest; cổng quyền P1–P11 |
