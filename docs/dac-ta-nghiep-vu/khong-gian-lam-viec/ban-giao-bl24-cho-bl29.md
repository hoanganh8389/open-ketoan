<!-- [2026-12-23 10:35 PM Võ Hoàng] BL-24 — bàn giao bằng chứng BL-24 cho lane 4 làm BL-29 (UAT83), theo khuôn handoff của master ERP 10K §4 (đóng góp) -->
# Bàn giao BL-24 → BL-29: phiếu dở trên máy chủ, dấu vết để làm nhật ký

Khuôn: master ERP 10K §4 (mỗi handoff gồm mã việc, producer / consumer, commit + bản lõi, contract, fixture, receipt + test, giới hạn, gate, ngày nhận / ETA). Đây là tài liệu làm việc, không đổi phân công, CLAIMS hay scoreboard. Thiết kế gốc của BL-24: [bl-24-thiet-ke.md](bl-24-thiet-ke.md). Đặc tả: [không gian làm việc](khong-gian-lam-viec.md) (FR83, UAT83).

## 1. Mã việc, người giao, người nhận

| Mục | Giá trị |
|---|---|
| Việc giao | BL-24 (lane 2): phiếu dở trên máy chủ, gốc đổi thì dừng, bàn giao. Trạng thái 🟡 |
| Việc nhận | BL-29 (lane 4): nhật ký ghế, máy, phiếu dở gốc. Ca UAT83 (FR83). Trạng thái ☐ |
| Producer | Lane 2, Võ Hoàng (H-Joyy) |
| Consumer | Lane 4, Trọng Kiên (TrongKien125) |
| Lát trong tài liệu hội tụ | H3 của Hoàng → K5 của Kiên |
| Gate | BL-24 thuộc G2 (Workspace thống nhất, tiêu chí "draft"); BL-29 thuộc G4 (UAT83) |

## 2. Commit và phiên bản lõi

| Mục | Giá trị |
|---|---|
| Mã BL-24 | commit `04e142464` (PR #2421 vào `dev` ngày 22/12, đã có trên `main`); tiến độ PR #2498 |
| Đo trên `main` | `ce02ac312` (23/12) |
| Đo trên `dev` | `b6cec88b4` (23/12). `main` mới hơn `dev` ở hai sửa nhỏ phía web của Thủy (LOI-HDSD-#35, #46: lưu dở chạy nền không báo lỗi khi phiếu đã đóng ở máy khác). Đo cả hai, đều đạt |
| Lõi đang ghim | open-silk 0.9.11 (`@bizcity/platform`, `@bizcity/server`, `@bizcity/web-shell`, `@bizcity/testing` cùng bản) |
| Lõi có `core.draft.*` từ | 0.9.9 (ADR-0023 của open-silk, migration lõi 0032, bảng `document_drafts`) |

## 3. Hợp đồng

### 3.1. Action phiếu dở (lõi, app gắn qua `apps/api/src/modules/system/tuy-chon-ca-nhan.ts`)

App gắn sáu action của lõi, hạ gác từ `documents:read` về `catalog:read` để thủ kho, thu ngân lưu được phiếu của chính mình (YC-L1-BL24-2). Mỗi action chỉ thấy phiếu của chính người gọi; người khác nhận `NOT_FOUND`, không lộ có phiếu.

| Action | HTTP | Ghi? | Lỗi chính |
|---|---|---|---|
| `core.draft.save` | `PUT /api/v1/me/drafts` | ghi | `VALIDATION_ERROR` (đổi loại / nơi / gốc sau khi tạo, thiếu `expectedVersion`, nội dung > 256 KB); `CONFLICT` (lệch phiên bản, đang chờ người nhận, quá 50 phiếu) |
| `core.draft.mine` | `GET /api/v1/me/drafts` | đọc | — (trả `drafts` của mình và `incoming` đang chờ mình nhận) |
| `core.draft.get` | `GET /api/v1/me/drafts/:id?currentRev=` | đọc | `NOT_FOUND`; trả `sourceChanged` khi gốc đã đổi |
| `core.draft.discard` | `DELETE /api/v1/me/drafts/:id` | ghi | `NOT_FOUND`. **Xoá hẳn dòng phiếu**; dấu vết chỉ còn ở nhật ký (mục 3.3) |
| `core.draft.handover` | `POST /api/v1/me/drafts/:id/handover` `{ to, permission }` | ghi | `VALIDATION_ERROR` (giao cho mình, người không hoạt động, người không làm được `permission` ở nơi của phiếu) |
| `core.draft.accept` | `POST /api/v1/me/drafts/:id/accept` | ghi | `CONFLICT` (phiếu không chờ bạn, quá 50 phiếu) |

Khuôn đầu phiếu: `id, docType, docRef, title, baseRev, branchId, warehouseId, version, status (draft | handover), handoverTo, handedFrom, updatedAt`. App đặt `docType = ketoan.<loại hộp thoại>` (vd `ketoan.ck-nhan`). Quyền người nhận khi bàn giao: `kho:transfer-receive` với nhận hàng chuyển kho, còn lại `documents:write` (`apps/web/src/lib/phieu-do-may-chu.ts`).

### 3.2. Phía web

- Cửa gọi máy chủ: `apps/web/src/lib/phieu-do-may-chu.ts`. Lưu trên máy và đồng bộ (dock-kit của `@bizcity/web-shell`): `apps/web/src/layout/WindowDock.tsx`.
- Kết phiên: `apps/web/src/lib/auth.tsx` đẩy phiếu dở lên máy chủ (`core.draft.save`) rồi mới dọn máy; gọi `core.auth.logout` của lõi **chỉ khi** app chạy khuôn phiên lõi (`dungPhienLoi()`), khuôn cũ không gọi máy chủ.
- Lõi cũ (route trả 404): lùi về bộ nhớ máy như BL-20.

### 3.3. Nhật ký BL-29 đọc được: bảng `audit_logs` của lõi

Runtime action của lõi ghi **đúng một dòng** `audit_logs` cho mỗi lần gọi action ghi, kể cả khi bị từ chối (ghi ở giao dịch riêng). BL-24 không tự ghi nhật ký; BL-29 đọc từ đây, không cần bảng mới.

| Cột | Nghĩa với phiếu dở |
|---|---|
| `action` | `core.draft.save` / `discard` / `handover` / `accept`; đổi ghế `core.workspace.switch`; kết phiên `core.auth.logout` |
| `object_type`, `object_id`, `subject` | `draft`, mã phiếu, `draft:<mã>`. Ghế: `seat`, mã ghế |
| `actor`, `actor_kind` | `user:<id>`, `user` (ai) |
| `created_at` | thời điểm |
| `result_ok`, `result_code` | thành công / mã lỗi (`NOT_FOUND`, `VALIDATION_ERROR`…) |
| `after_data.input` | thân yêu cầu. Với `core.draft.save` có cả `payload`, `title` của phiếu |
| `after_data.notes.seat` | ghế của lần ghi, **chỉ có khi yêu cầu gửi kèm ghế** (header ghế của lõi) |
| `chain_seq`, `prev_hash`, `hash` | chuỗi băm. Trigger `audit_logs_no_update`, `audit_logs_no_truncate`, `audit_logs_chain`: không sửa, không xoá được |

Đọc theo mã: `core.evidence.get` (`GET /api/v1/evidence/:id`, gác `documents:read`) trả một dòng kèm kiểm băm. Lõi 0.9.11 **chưa có** action liệt kê nhật ký theo đối tượng hay theo người; app đã có tiền lệ đọc `audit_logs` trực tiếp ở `apps/api/src/modules/access/document-people.ts` và `apps/api/src/modules/co-cau/co-cau-history.ts`. Chọn cách nào là việc thiết kế của BL-29.

## 4. Fixture và kết quả mong đợi

Fixture là bộ test API của BL-24 (`apps/api/test/bl-24-phieu-do-may-chu.test.ts`), dữ liệu giả: một đơn vị mới qua `setupTenant`, chi nhánh `K106`, bốn kế toán (An, Cường, Bình, Dũng), một người chỉ xem, một thủ kho (vai `staff`). Chạy một lượt rồi đọc `audit_logs` của đơn vị đó (đo trên CSDL test ngày 23/12, đã xoá sau khi đo):

| `action` | `result_ok` | `result_code` | Số dòng |
|---|---|---|---|
| `core.draft.save` | đúng | — | 7 |
| `core.draft.save` | sai | `VALIDATION_ERROR` (đổi nơi sau khi tạo, UAT68) | 1 |
| `core.draft.handover` | đúng | — | 1 |
| `core.draft.handover` | sai | `VALIDATION_ERROR` (người nhận thiếu quyền, UAT82) | 1 |
| `core.draft.accept` | đúng | — | 1 |
| `core.draft.discard` | sai | `NOT_FOUND` (người khác huỷ phiếu của An, UAT70) | 1 |

Mọi dòng có `object_id` và `hash`. Không dòng nào có `notes.seat`. Dòng `core.draft.save` có `payload` trong `after_data.input`. Bộ test chưa có ca huỷ thành công, nên chưa có dòng `core.draft.discard` đạt; BL-29 cần tự thêm ca này.

## 5. Receipt và test

Ghi bằng `npx bizcity-evidence run --kind acceptance` (Evidence Ledger của lõi). Thư mục lượt chạy ở `.bizcity/evidence/runs/` của bản làm việc (không đưa lên git).

| run_id | Commit | Lệnh | Kết quả |
|---|---|---|---|
| `20261223T153405305Z-0e6ee486b60718df` | `ce02ac312` (main) | API: phiếu dở 7, gốc đổi 4, tuỳ chọn cá nhân 5 | PASS 16/16, 0 bỏ qua |
| `20261223T153453785Z-e5487ae283c5aba0` | `ce02ac312` (main) | Web: BL-24 10, BL-20 5 | PASS 15/15 |
| `20261223T153100100Z-97b2d763f81aca99` | `b6cec88b4` (dev) | API, như trên | PASS 16/16, 0 bỏ qua |
| `20261223T153156779Z-d3721622c9c60572` | `b6cec88b4` (dev) | Web, như trên | PASS 15/15 |

- Test: `apps/api/test/bl-24-phieu-do-may-chu.test.ts`, `apps/api/test/ck-2dau-duyet-nhan-phieu-bu.test.ts`, `apps/api/test/l1-12-tuy-chon-ca-nhan.test.ts`, `apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts`, `apps/web/src/layout/bl-20-tach-phieu-do.test.ts`.
- Môi trường: máy local Windows, Node 24, PostgreSQL docker cổng 5434, CSDL test riêng (xoá sau khi chạy). `node_modules` mượn từ bản sao chính (cùng lõi 0.9.11). Receipt còn thiếu `config_digest`, `test_digest`, `fixture_digest`, `source_digest` (công cụ báo `missing`).
- Lượt web in lỗi `ERR_INVALID_URL` cho `/api/v1/me/drafts` ở bước chạy nền; không làm ca nào hỏng. Chưa xử lý.
- Ca UAT đạt: UAT68, UAT70, UAT71, UAT82. Không chạy trên trình duyệt thật trong lượt này.

## 6. Giới hạn: BL-29 dùng được gì ngay, phải chờ gì

UAT83 cần mỗi thao tác "đổi ghế, kết phiên, bàn giao, bỏ phiếu dở" có một dòng nhật ký đủ bốn thông tin (ai, với tư cách nào, ở máy nào, lúc nào; FR83), và nhật ký không sửa được.

| Phần của UAT83 | Hiện trạng | BL-29 |
|---|---|---|
| Bàn giao, nhận | `core.draft.handover`, `core.draft.accept` có dòng, cả lần bị từ chối | **Dùng ngay** |
| Bỏ phiếu dở | `core.draft.discard` có dòng, mã phiếu giữ lại dù dòng phiếu đã xoá | **Dùng ngay**; tự thêm ca huỷ thành công |
| Lưu dở, đẩy phiếu khi kết phiên | `core.draft.save` có dòng | **Dùng ngay** |
| Ai, lúc nào | `actor`, `created_at` | **Dùng ngay** |
| Không sửa được | trigger chặn sửa / xoá, có chuỗi băm | **Dùng ngay**; ca KT01-C7 tự viết |
| Kết phiên | `core.auth.logout` chỉ có dòng khi app chạy khuôn phiên lõi; khuôn cũ không gọi máy chủ | Chờ: hỏi lane 1 khuôn phiên nào là chuẩn, hoặc ghi khuôn cũ là giới hạn |
| Đổi ghế | Lõi có `core.workspace.switch` (ghi ghế cũ, ghế mới, máy, giờ). Màn đổi ghế của app chưa gọi action này: nguồn ghế còn ở `apps/web/src/lib/ghe.ts` | Chờ lane 2 lát H2-3 (đổi ghế qua lõi) |
| Với tư cách nào (ghế của lần ghi) | `notes.seat` chỉ có khi yêu cầu gửi kèm ghế; app chưa gửi | Chờ lane 2 lát H2-6 (gửi ghế theo mỗi lần ghi) |
| Ở máy nào | Chỉ `core.workspace.switch` nhận `machine`. Action phiếu dở và đăng xuất không có cột máy | **Thiếu ở lõi.** Lane 4 gửi yêu cầu lane 1 (không tự thêm cột) |
| Người nhận chỉ gồm người đủ quyền (FR82) | Danh sách chưa lọc; máy chủ chỉ từ chối lúc bấm Giao. Chờ `core.draft.candidates` (YC-L1-BL24-3); open-silk `main` ngày 23/12 chưa có | Không chặn nhật ký: lần giao bị từ chối vẫn có dòng. Đây là lý do BL-24 còn 🟡 |

Lưu ý dữ liệu: `after_data.input` của `core.draft.save` chứa nội dung phiếu (có thể có số tiền, tên đối tác). Màn nhật ký chỉ hiện loại phiếu, mã, giờ, người, kết quả; không hiện `payload` hay `title` (Q-13: quản lý chỉ thấy loại phiếu và giờ lưu; R-LOG-4).

## 7. Phụ thuộc gate

- BL-29 dựa vào nhật ký lõi đã có (L1-05 ✅), nên làm được phần "dùng ngay" mà không chờ G2.
- UAT83 đủ bốn thông tin cần G2 xong phần ghế: H2-3 (đổi ghế qua `core.workspace.switch`) và H2-6 (mỗi lần ghi gửi đúng một ghế), cộng yêu cầu lõi về máy.
- BL-24 lên ✅ khi có `core.draft.candidates` (YC-L1-BL24-3) và danh sách người nhận lọc theo quyền.

## 8. Ngày nhận và ETA

| Mục | Giá trị |
|---|---|
| Ngày giao | 23/12/2026 |
| Ngày Kiên nhận, xác nhận tương thích | UNKNOWN (Kiên điền) |
| ETA H2-3, H2-6 (lane 2) | UNKNOWN |
| ETA `core.draft.candidates`, cột máy (lane 1 / lõi) | UNKNOWN |
| ETA BL-29 | UNKNOWN (lane 4 ước lượng) |
