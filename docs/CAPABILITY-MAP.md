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

## Nhân sự – bảo hiểm – lương (PHASE-044)

<!-- [2026-12-14 04:20 PM khanhtd] PHASE-044 — thêm mục nhân sự – bảo hiểm – lương: tra theo ý định tại lõi ghim, quyết định từng năng lực (đóng góp) -->

- **Đặc tả nghiệp vụ:** [PHASE-044 · 00-MASTER-PLAN](phases/PHASE-044-NHAN-SU-LUONG/00-MASTER-PLAN.md) — quyết định §2 (D044-1…8), khuôn `payroll` §4, định khoản §5, bản mô tả nghiệp vụ §8. Không tạo BUSINESS-SPEC thứ hai.
- **Bản lõi ghim:** open-silk `v0.8.0` (tag `b195b1b0`; `package.json` gốc → `@bizcity/module-sdk` / `@bizcity/platform` / `@bizcity/contracts` 0.8.0).
  <!-- [2026-12-15 10:50 AM khanhtd] PHASE-044 — main lên lõi 0.8.2, kiểm lại các dòng dưới tại tag mới (đóng góp) -->
  Từ 2026-12-15 (gộp `origin/main`): **`v0.8.2`** (tag `eb4560de`). Đã kiểm lại tại `v0.8.2`: `workflow.ts` dòng 230 `sod` vẫn chỉ so `createdBy`; `packages/contracts/src/documents.ts` vẫn **chưa có** `docType: 'payroll'`; `allocate()` không đổi ⇒ các quyết định dưới giữ nguyên. Tra Open Library `--release v0.8.2` vẫn `INDEX_STALE`.
- **Tra Open Library** (`node ../bizcity-platform/tools/library-agent.mjs search "<câu>" --release v0.8.0 --receipt`, 2026-12-14): mọi câu trả `INDEX_STALE` (chưa có chỉ mục v0.8.0, gần nhất 0.8.0-beta.22) ⇒ đã kiểm source open-silk tại tag `v0.8.0` bằng `git show v0.8.0:<tệp>`; cột "Tìm thấy" ghi đường đã kiểm.

| Năng lực | Yêu cầu (00 §) | Câu tra VI / EN | Bản ghim | Chỉ mục | Tìm thấy (symbol / hợp đồng / locator đã kiểm) | Quyết định | Lý do | PR | Bằng chứng (run_id) |
|---|---|---|---|---|---|---|---|---|---|
| Đăng ký module, action, quyền, chi nhánh bản ghi | D044-1 | "đăng ký module" / "module registration" | v0.8.0 | INDEX_STALE | `defineModule`, `defineAction` (`permission`, `branchOf`, `evidence`) — `@bizcity/module-sdk`; `packages/platform/src/core/actions.ts` | REUSE | Đúng trách nhiệm, đủ; 97 action của module đều khai qua `defineAction` | | `20261214T091743158Z-520d24226424359b` |
| Gửi lặp không ghi trùng | D044-7 | "gửi lặp" / "idempotency" | v0.8.0 | INDEX_STALE | `ActionIdempotency` (`idempotency: 'required' \| 'natural' \| 'none'`) của `defineAction` | REUSE | 97 / 97 action khai; không tự dựng bảng khoá gửi lặp | | `20261214T091743158Z-520d24226424359b` |
| Trạng thái + duyệt bảng lương, đợt thưởng, quyết toán nghỉ việc (gửi duyệt, duyệt 1–2 cấp, trả lại, ghi sổ, bỏ ghi sổ, huỷ) | §8.1 B4, B8, B10; D044-7 | "duyệt chứng từ hai cấp" / "document approval workflow" | v0.8.0 | INDEX_STALE | `loadWorkflow`, `Workflow.plan` (`levels`, `sod`, `requires: [reason]`, `ledger`) — `packages/platform/src/core/workflow.ts@v0.8.0`; khai ở `modules/nhan-su/api/documents/{bang-luong,dot-thuong,quyet-toan-nghi-viec}.workflow.yaml` | ADAPT | Trước đây viết tay trong `duyet-luong.ts`, trái CANON R-WF-15 ("module không tự viết logic duyệt"). Adapter `api/quy-trinh.ts`: suy trạng thái `approved1` từ `status = submitted + approved1_by` (không đổi CSDL), giữ câu báo và mã lỗi đã công bố. [obs-0004](learning/obs-0004.json) | | `20261214T091805365Z-a49c9dd8eade305e` (lượt FAIL chung; ca duyệt / chốt / đơn từ đạt, đối chứng + đột biến ở dưới) |
| Chốt / mở lại / huỷ bảng công | §8.1 B6 | "chốt công" / "close timesheet workflow" | v0.8.0 | INDEX_STALE | như trên; `Workflow.editable` cho sửa khi còn đang chấm — `documents/bang-cong.workflow.yaml` | ADAPT | Như trên; kiểm nghiệp vụ khi chốt (đơn chờ duyệt, trần công, phép năm) giữ ở `cham-cong.ts` | | `20261214T091805365Z-a49c9dd8eade305e` (lượt FAIL chung; ca duyệt / chốt / đơn từ đạt, đối chứng + đột biến ở dưới) |
| Duyệt / từ chối / huỷ đơn từ, người lập không tự duyệt | §8.1 B6 | "người lập không tự duyệt" / "segregation of duties" | v0.8.0 | INDEX_STALE | `sod: true` của Workflow — `documents/don-tu.workflow.yaml` | REUSE | Tách nhiệm do lõi chặn; adapter chỉ gắn lại mã `NS_DT_SOD` đã có ở hướng dẫn / bản đồ lỗi | | `20261214T091805365Z-a49c9dd8eade305e` (lượt FAIL chung; ca duyệt / chốt / đơn từ đạt, đối chứng + đột biến ở dưới) |
| Tách nhiệm ba người khi duyệt bảng lương (người tính, người gửi, người duyệt cấp 1 đều không được duyệt tiếp) | D044-7, §8.1 | "tách nhiệm nhiều vai" / "segregation of duties multi approver" | v0.8.0 | INDEX_STALE | `sod` của lõi chỉ so `createdBy` (`workflow.ts` dòng 230 @v0.8.0) — không có điều kiện nhiều vai | A | Lõi chặn người tính (createdBy); người gửi và người duyệt cấp 1 tạm chặn ở `duyet-luong.ts` (`NS_BL_SOD`). Đề xuất lõi: [obs-0005](learning/obs-0005.json). Không tự sửa lõi | | `20261214T091805365Z-a49c9dd8eade305e` (ca `NS_BL_SOD` đạt trong lượt FAIL chung) |
| Các luồng duyệt khác còn viết tay: hợp đồng lao động, phiếu phép, quỹ năng suất, hồ sơ nghỉ việc, trích trước, quyết toán thuế năm, huỷ phiếu chi lương | §8.1 B1, B7, B8, B9, B10, B11 | như trên | v0.8.0 | INDEX_STALE | như trên | ADAPT | Cùng cách như ba dòng trên, **chưa chuyển** — đợt sau, từng luồng một (không tự chuyển cả module trong một PR). Chưa tính là đạt | | — |
| Ghi sổ bảng lương (chứng từ `payroll` vào Kernel) | D044-3, §4, §5 | "bảng lương vào sổ" / "payroll ledger intake" | v0.8.0 | INDEX_STALE | `ctx.port(LEDGER).submit` (`@ketoan/ledger-port`) → Kernel `payroll.rule.ts`; **khuôn `docType: 'payroll'` không có** trong `@bizcity/contracts` `packages/contracts/src/documents.ts@v0.8.0` | A — **BLOCKED** | Khuôn `payroll` chỉ có ở nhánh cục bộ chưa đẩy của open-silk (`feat/payroll-doctype`, `3489379c`, `5365c929`, gốc beta.11). Cần chủ dự án duyệt đưa vào lõi + bản phát hành. Đến lúc đó mọi bước ghi sổ / chi / nộp / quyết toán đỏ trên lõi 0.8.0. [obs-0003](learning/obs-0003.json) | | `20261214T091805365Z-a49c9dd8eade305e` (FAIL) |
| Tài khoản định khoản lương | D044-4 | "tài khoản bảng lương" / "posting account resolver" | — | NOT_APPLICABLE | Kernel `AccountResolver`, khoá `payroll_*` (migration `0250`) | REUSE | Module không gửi số tài khoản (Bốn câu không thương lượng, câu 4) | | |
| Tham số pháp lý BHXH / BHYT / BHTN / KPCĐ, lương cơ sở, lương tối thiểu vùng, biểu thuế TNCN | §8.3 | "tham số pháp lý" / "statutory parameter library" | v0.8.0 | INDEX_STALE | `ctx.libraries.validate('vn.tham-so-phap-ly', …)` — `api/bang-luong.ts` | REUSE | Không viết cứng tỷ lệ; giá trị theo ngày cuối kỳ, chụp vào bảng lương | | `20261214T091743158Z-520d24226424359b` |
| Tính lương, bảo hiểm phần người lao động / doanh nghiệp, đoàn phí, thuế TNCN (cư trú, không cư trú, vãng lai), phép năm, trợ cấp thôi việc | §8.2, D044-5 | — | — | NOT_APPLICABLE | `modules/nhan-su/api/domain/*.ts` (hàm thuần) | C | Luật lương / BH / thuế của Việt Nam, đổi theo năm; Kernel không tính lương (D044-5) | | `20261214T091743158Z-520d24226424359b` |
| Chia quỹ lương năng suất cửa hàng | §8.1 B11 | "chia theo trọng số" / "allocate amount by weight" | v0.8.0 | INDEX_STALE | `allocate()` — `packages/contracts/src/money.ts@v0.8.0` (phương pháp dư lớn nhất) | C | Luật làm tròn khác lõi: phần lẻ dồn hết vào người có trọng số lớn nhất. Người chỉ đạo chốt giữ luật này 2026-12-14 | | `20261214T091743158Z-520d24226424359b` |
| Làm tròn tiền | §8.2 | "làm tròn đồng" / "round money" | v0.8.0 | INDEX_STALE | `roundMoney` — `@bizcity/module-sdk` | REUSE | | | |
| Cài đặt module (số cấp duyệt, lý do ghi sổ, đối tượng nộp) | D044-7 | "cài đặt module" / "module settings" | v0.8.0 | INDEX_STALE | `ctx.settings.get`, `modules/nhan-su/settings.registry.json` | REUSE | | | |
| Danh mục nhân viên | D044-2 | "danh mục nhân viên" / "employee dimension" | — | NOT_APPLICABLE | DM04 Core (`dimensions` kind `employee`) | REUSE | Không tạo bảng nhân viên riêng làm mã | | |
| Màn danh sách / form | — | "bảng dữ liệu" / "data grid" | — | NOT_APPLICABLE | `@ketoan/ui-kit` (main, S046-17) | REUSE | | | |
| Bảng trong màn nhân sự (lưới chấm công, chi lương, phép năm, thưởng, năng suất, nghỉ việc) | SC-UI-4 (R-VF-2) | "lưới dữ liệu" / "data grid" | — | NOT_APPLICABLE | `DataGrid`, `GridColumn` · `@ketoan/ui-kit` (`packages/ui-kit/src/grid.tsx`) | REUSE | 10 bảng HTML thô ở 8 màn chuyển sang DataGrid (commit `e72768ae3`); giữ bấm ô, tô lỗi, `data-field` cho `focusFirst`. Còn `BangLuongForm`, `NhanVienForm` là nợ có sẵn trên main, chưa chạm | | `20261215T030429232Z-4c12d6660b22555a` |
| Sự kiện, outbox, đồng bộ sang app khác | — | "outbox" | — | NOT_APPLICABLE | — | — | Chưa có app nào nghe sự kiện nhân sự; thêm khi có yêu cầu | | |

### Bằng chứng (PHASE-044)

Chạy cục bộ (`LOCAL_ONLY` — CI chưa chạy nhánh này), máy dev, CSDL `ketoan_test`, commit `468cb0c5d`, lõi open-silk 0.8.0. Mục "run_id" ghi lượt của Evidence Ledger (`npx bizcity-evidence run --kind acceptance -- <lệnh>`, `evidence/runs/`).

| Lệnh | Kết quả | run_id |
|---|---|---|
| `npx vitest run modules/nhan-su/test` | PASS 104 / 104 | `20261214T091743158Z-520d24226424359b` |
| `tsc -p modules/nhan-su/tsconfig.json --noEmit` + `web/tsconfig.json` | PASS | `20261214T091750382Z-6a83ae9d6d44735a`, `20261214T091757771Z-a0dbda82835494f5` |
| Lượt lại 2026-12-15, commit `e72768ae3`, lõi **0.8.2**: `npx vitest run modules/nhan-su/test` | PASS 104 / 104 | `20261215T030423037Z-3b47540b55b7ae62` |
| 2026-12-15, `e72768ae3`: `tsc -p modules/nhan-su/web/tsconfig.json` · `modules/nhan-su/tsconfig.json` | PASS | `20261215T030429232Z-4c12d6660b22555a`, `20261215T030446611Z-899de8683aa8a815` |
| 2026-12-15, `e72768ae3`, lõi 0.8.2: `cd apps/api && npx vitest run test/nhan-su- test/payroll-kernel` | **KHÔNG ĐẠT** 29 / 91 — cùng nguyên nhân `IN-SHAPE-004 docType payroll` (0.8.2 vẫn chưa có khuôn) | `20261215T030457146Z-59a72caacabea2b3` (FAIL) |
| `cd apps/api && npx vitest run test/nhan-su- test/payroll-kernel` | **KHÔNG ĐẠT** 29 / 91 — mọi ca đỏ dừng ở cửa nạp: `IN-SHAPE-004 docType payroll` (lõi 0.8.0 chưa có khuôn `payroll`, dòng BLOCKED ở trên) | `20261214T091805365Z-a49c9dd8eade305e` (FAIL) |
| Đối chứng trước / sau đổi workflow, cùng môi trường (lõi 0.8.0 + khuôn `payroll` dựng tạm từ nhánh cục bộ, không cài lại) | Danh sách ca đỏ **giống hệt** (27 / 91, đều ở bước ghi sổ) — đổi workflow không làm đỏ thêm ca nào | ghi trong mô tả PR |
| Đột biến: đặt `sod: false` ở `bang-luong.workflow.yaml` và `don-tu.workflow.yaml` | Ca `NS_BL_SOD` (B4–B5) và `NS_DT_SOD` (B6) chuyển đỏ ⇒ tách nhiệm đang do lõi chặn thật | ghi trong mô tả PR |

## Thêm bằng chứng

Chạy `npx bizcity-evidence run --kind acceptance -- <lệnh test>` trên cây sạch, commit tệp ở `evidence/runs/`, dán `run_id` vào dòng tương ứng. Đo: `node ../bizcity-platform/tools/capability-check.mjs --utilization --repo .`
