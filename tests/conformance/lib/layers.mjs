// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-10-30 10:29 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — tự chẩn đoán L1 / L3, diagnostic_runs, khoá kỳ chặn khi sổ lỗi (PHASES 2.10).
// [2026-10-30 11:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — runtime action defineAction, idempotency, dry-run (PHASES 2.5).
// [2026-10-30 11:27 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — bằng chứng chỉ thêm, chuỗi băm theo đơn vị, biên nhận (PHASES 2.6).
// [2026-10-30 11:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — MCP cho trợ lý AI: POST /mcp, công cụ sinh từ action, xác nhận trước khi ghi (PHASES 2.11, 2.12).
// [2026-10-30 12:10 PM Johnny Chu - Chu Hoàng Anh] ADR-0007 — chuẩn hoá mã lỗi, quan sát, bộ giám sát, cài nhanh, kiến trúc, đóng góp.
// [2026-10-30 12:50 PM Johnny Chu - Chu Hoàng Anh] CONG-BO — bản công bố kiến trúc: 4 lớp hợp đồng, luật hạ tầng, checklist nhận việc.
// [2026-10-30 07:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-006 — transactional outbox, subscriber, đồng hồ, correlation_id.
// [2026-10-30 09:36 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — cổng công khai apps/api/src/kernel/public.ts, SC-KERNEL-6: ngoài Kernel chỉ import qua cổng.
// [2026-10-31 03:34 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — core/workflow.ts → P documents (máy trạng thái khai báo documents.workflow).
// [2026-10-31 10:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — bỏ modules/reports/: báo cáo đã về phan-he/ke-toan/reports (lớp D modules/ke-toan theo quy tắc phan-he/); documentChecks về modules/periods (K)
// [2026-11-01 12:16 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — core/documents.ts, modules/doc-refs/ → P documents (documents.*, PHASES 2.7)
// [2026-11-01 03:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — modules/inventory/inventory-report.routes.ts → D modules/kho (route báo cáo kho tách khỏi Kernel)
// [2026-11-01 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — LAYER_ROOTS thêm packages/platform/src; nhãn masterdata/, system/diagnostics.ts, documents/signature.routes.ts của gói
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — LAYER_ROOTS thêm packages/kernel/src; index.ts (cổng công khai) và fastify-swagger.d.ts của gói là K
// [2026-11-01 04:13 PM Johnny Chu - Chu Hoàng Anh] ADR-0010 — OpenTelemetry từ lõi (PHASE-018 W5): span ở khớp nối Platform + cổng Kernel, lọc thuộc tính, traceparent qua outbox
// [2026-11-01 11:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — core/module-manifest.ts → P module-sdk (nạp bizcity.module.json, PHASES 3.2)
// [2026-11-02 12:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-011 — LAYER_ROOTS thêm packages/module-sdk/src (khoá có tiền tố gốc packages/… so đường dẫn đầy đủ); core/settings.ts → P bizcity.config
// [2026-11-02 10:43 AM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.14: core/apps.ts, modules/apps/ → P apps.external; ung-dung/index.ts → P apps/api (app ngoài tiến trình, ADR-0011 mức 2)
// [2026-11-02 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.13: core/module-registry.ts, core/module-lifecycle.ts → P module-sdk; cli/ → P cli (lệnh module)
// [2026-11-02 04:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.10: db/module-db.ts → P data (CSDL theo module, ADR-0011 D4)
// [2026-11-02 07:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W1: modules/intake/ → K kernel/intake (bộ tiền kiểm)
/**
 * Bảng lớp của code hiện tại (REUSE-MAP §3, docs/standard/REUSE-MAP.md): tệp nào sẽ về Kernel / Platform / Module…
 * Nguồn duy nhất cho nhãn đầu tệp `// @bizcity-layer <lớp> <đích>` (PHASES 1.2): scripts/gan-nhan-lop.mjs ghi nhãn từ bảng này,
 * check SC-LAYER-1 kiểm mọi tệp có nhãn và nhãn khớp bảng. Đổi phân loại → sửa REUSE-MAP + bảng này, chạy lại script.
 */

/** K Kernel kế toán · P Platform chung · M Danh mục chuẩn · D Module nghiệp vụ · A Adapter · U UI kit (REUSE-MAP §1). */
export const LAYERS = ['K', 'P', 'M', 'D', 'A', 'U'];
/** Gốc mã nguồn có nhãn lớp. Khoá LAYER_MAP là đường dẫn tương đối với gốc (cùng bảng cho mọi gốc). packages/platform: D010-7 chặng 2. */
// [2026-12-02 03:11 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — gói lớp P @ketoan/legacy (khu cách ly kế toán nhận từ lõi open-silk, đợt A)
export const LAYER_ROOTS = ['apps/api/src', 'packages/platform/src', 'packages/kernel/src', 'packages/module-sdk/src', 'packages/ketoan-legacy/src', 'packages/ledger-port/src']; // [2026-12-05 12:07 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đợt B: gói cổng sổ @ketoan/ledger-port
export const TAG_RE = /^\/\/ @bizcity-layer ([KPMDAU](?:\+[KPMDAU])*) (\S+)\s*$/;

/**
 * [tiền tố đường dẫn (sau apps/api/src/), lớp, đích]. Tiền tố dài nhất thắng; tiền tố kết thúc '/' là thư mục.
 * Đích viết theo TARGET-LAYOUT: kernel/…, data/…, permissions… (packages/*), modules/<key>, adapters/<x>, ui-kit/….
 */
export const LAYER_MAP = [
  // [2026-12-02 03:11 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — @ketoan/legacy: nhãn giữ như ở lõi open-silk
  ['packages/ketoan-legacy/src/index.ts', 'P', 'ketoan-legacy'],
  ['packages/ketoan-legacy/src/db-types.ts', 'P', 'data'],
  ['packages/ketoan-legacy/src/catalog-warn.ts', 'P', 'audit'],
  ['packages/ketoan-legacy/src/pos-installation-auth.ts', 'P', 'core/auth'],
  ['packages/ketoan-legacy/src/signature.routes.ts', 'P', 'documents/signatures'],
  ['packages/ketoan-legacy/src/authz-ke-toan.ts', 'P', 'permissions'], ['packages/ketoan-legacy/src/migrate-hooks.ts', 'P+A', 'data'], // [2026-12-06 02:32 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đợt C bước 1: bản sao preset vai + hook migration kế toán (cùng lớp với tệp gốc của lõi)
  ['packages/ketoan-legacy/src/masterdata/', 'M', 'data/masterdata'], ['packages/ledger-port/src/', 'P', 'ledger-port'], // [2026-12-05 12:07 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đợt B
  ['app.ts', 'P', 'apps/api'],
  ['main.ts', 'P', 'apps/api'],
  ['main-uar.ts', 'P', 'apps/api'], // [2026-12-06 07:47 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B3b phần 2: đường khởi động UAR (createServer)
  ['ketoan-legacy-nap.ts', 'P', 'apps/api'], // [2026-12-01 09:41 PM Johnny Chu - Chu Hoàng Anh] DOI-NGUON-0.7.7 — tệp nạp khu cách ly kế toán do codemod đổi nguồn tạo (apps/api, packages/kernel)
  ['config/', 'P', 'bizcity.config'],
  ['core/errors.ts', 'P', 'actions'],
  ['core/http.ts', 'P', 'actions'],
  // core/json-schema.ts: lên lõi (@bizcity/platform/core/mcp › zodToJson) — S046-13
  ['core/actions.ts', 'P', 'actions'],
  ['core/quy-tac.ts', 'P', 'actions'], // [2026-11-23 01:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10c-lõi (SC-LAYER-1): phủ tệp mới theo nhãn đang có
  ['core/metrics.ts', 'P', 'observability'],
  ['core/observability.ts', 'P', 'observability'],
  ['core/request-context.ts', 'P', 'observability'],
  ['core/tracing.ts', 'P', 'observability'],
  ['core/logger.ts', 'P', 'observability'], // [2026-11-21 04:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B1: nhật ký lỗi cố định logs/ (cùng lớp quan sát với tracing)
  ['core/run-log.ts', 'P', 'core'], // [2026-11-23 01:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10c-lõi (SC-LAYER-1): phủ tệp mới theo nhãn đang có
  ['core/nhat-ky-kiem.ts', 'P', 'observability'], // [2026-11-23 01:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10c-lõi (SC-LAYER-1): phủ tệp mới theo nhãn đang có
  ['core/events.ts', 'P', 'events'],
  ['core/auth.ts', 'P', 'permissions'],
  ['core/security/', 'P', 'permissions'],
  ['core/authz/', 'P', 'permissions'], // [2026-11-06 00:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W3 đợt 1: bộ tính quyền thuần
  ['core/audit.ts', 'P', 'audit'],
  ['core/evidence-export.ts', 'P', 'audit'], // [2026-11-06 10:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-30b: bản niêm phong bằng chứng (ADR-0030)
  ['core/catalog-warn.ts', 'P', 'audit'], // [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-023 — ghi nhận cảnh báo mềm form danh mục
  ['core/addins.ts', 'P', 'module-sdk'],
  ['core/module-manifest.ts', 'P', 'module-sdk'],
  ['core/settings.ts', 'P', 'bizcity.config'],
  ['core/policies.ts', 'P', 'bizcity.config'], // [2026-11-07 10:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W1: sổ đăng ký chính sách (ADR-0031), cùng lớp cấu hình
  ['core/libraries/', 'P', 'bizcity.config'], // [2026-11-07 11:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-45: thư viện dùng chung bizcity_library@1 (ADR-0032), cùng lớp cấu hình
  ['core/apps.ts', 'P', 'apps.external'],
  ['core/module-registry.ts', 'P', 'module-sdk'],
  ['core/module-lifecycle.ts', 'P', 'module-sdk'],
  // [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W1: chỗ nạp module SDK (modules/<key>/)
  ['core/sdk-modules.ts', 'P', 'module-sdk'],
  // [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W4: điểm móc, thông báo trong ứng dụng (Platform)
  ['core/hooks.ts', 'P', 'module-sdk'],
  ['core/notify.ts', 'P', 'module-sdk'],
  // [2026-11-03 12:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W5 (SC-LAYER-2): cổng của Platform
  ['core/ports.ts', 'P', 'module-sdk'],
  ['db/module-db.ts', 'P', 'data'],
  // [2026-11-22 10:16 AM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B2d: bộ định tuyến CSDL theo site và Site Registry (ADR-0036)
  ['db/site.ts', 'P', 'data'],
  ['db/site-registry.ts', 'P', 'data'],
  // [2026-11-22 10:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B4a: Site Provisioner
  ['db/site-provisioner.ts', 'P', 'data'],
  ['db/site-migrate.ts', 'P', 'data'], // [2026-11-22 11:19 AM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B3: Migration Runner theo site
  ['db/site-backup.ts', 'P', 'data'], // [2026-11-22 12:06 PM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B6a: Backup Manager theo site
  ['db/site-lifecycle.ts', 'P', 'data'], // [2026-11-22 01:18 PM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B6b: vòng đời site
  ['cli/doi-chieu-dinh-khoan.ts', 'K', 'kernel/posting'], // [2026-11-23 02:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10c-2 (SC-LAYER-2): công cụ của Kernel — định khoản lại mọi chứng từ trong giao dịch thử (chủ dự án quyết 2026-11-23)
  ['cli/', 'P', 'cli'],
  // Khoá có tiền tố gốc (packages/…) so với đường dẫn đầy đủ — gói có tên tệp trùng gói khác (index.ts của Kernel là K).
  ['packages/module-sdk/src/', 'P', 'module-sdk'],
  ['core/date-rules.ts', 'P', 'documents'],
  ['core/workflow.ts', 'P', 'documents'],
  ['core/documents.ts', 'P', 'documents'],
  ['core/posting-modes.ts', 'K', 'kernel/config'],
  ['core/version.ts', 'P', 'cli'],
  ['db/client.ts', 'P+A', 'data'],
  ['db/migrate.ts', 'P+A', 'data'],
  ['db/paths.ts', 'P', 'data'],
  // [2026-11-03 12:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W5 (SC-LAYER-2): setup.ts là điểm vào job (như main.ts)
  ['db/setup.ts', 'P', 'apps/api'],
  // [2026-11-22 10:43 AM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B4b: nối Site Provisioner với seed() (cùng lớp db/setup.ts)
  ['db/site-create.ts', 'P', 'apps/api'],
  ['db/seed.ts', 'K', 'kernel/seeds'],
  ['db/types.ts', 'P', 'data'],

  ['modules/documents/', 'K', 'kernel/intake'],
  ['modules/intake/', 'K', 'kernel/intake'],
  ['modules/lineage/', 'K', 'kernel/lineage'],
  ['modules/masterdata/', 'K', 'kernel/masterdata'], // [2026-11-03 10:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-024 — B2a: Item Resolver // [2026-11-03 09:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-025 — W1: truy vết vòng đời mặt hàng
  ['modules/posting/', 'K', 'kernel/posting'],
  ['modules/posting-config/', 'K', 'kernel/config'],
  ['modules/store-day/', 'K', 'kernel/store-day'], // [2026-12-24 06:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — cổng ghi sổ Store Day + lần chuyển sổ
  ['modules/ledger/', 'K', 'kernel/ledger'],
  ['modules/periods/', 'K', 'kernel/periods'],
  ['modules/accounts/', 'K', 'kernel/accounts'],
  ['modules/debts/', 'K', 'kernel/subledgers/debts'],
  ['modules/inventory/', 'K', 'kernel/subledgers/inventory'],
  // Báo cáo nhập xuất tồn chỉ đọc inventory_movements: module, không phải sổ phụ.
  ['modules/inventory/inventory-report.service.ts', 'D', 'modules/kho'],
  ['modules/inventory/inventory-report.routes.ts', 'D', 'modules/kho'],
  ['modules/tax-invoices/', 'K', 'kernel/tax'],
  ['modules/tax-info/', 'K', 'kernel/tax'],
  ['modules/tax-codes/', 'K', 'kernel/tax'],
  // ADR-0004: dòng bán (sales_lines) do Kernel dựng khi ghi sổ; ba tệp ở đây chỉ là báo cáo bán hàng.
  ['modules/sales/', 'D', 'modules/ban-hang'],
  ['modules/closing/', 'K', 'kernel/closing'],
  // [2026-11-02 03:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — Conformance Engine (ADR-0012): trụ cột Kernel, chỉ đọc sổ
  ['modules/conformance/', 'K', 'kernel/conformance'],
  // [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-022 — W4: Bàn đánh giá theo vai (danh mục F22 + checklist), chỉ đọc.
  ['modules/review/', 'K', 'kernel/review'],
  ['kernel/', 'K', 'kernel/public'],
  ['modules/vouchers/voucher.service.ts', 'K', 'kernel/intake'],
  ['modules/vouchers/', 'K+D', 'kernel/intake'],
  ['modules/default-data/', 'K', 'kernel/seeds'],

  ['modules/partners/', 'M', 'data/masterdata'],
  // Tra cứu MST qua dịch vụ ngoài.
  ['modules/partners/tra-mst.ts', 'A', 'adapters/tax-lookup'],
  ['modules/products/', 'M', 'data/masterdata'],
  ['modules/branches/', 'M', 'data/masterdata'],
  // [2026-11-20 08:34 PM Nguyễn Văn Thủy] CO-CAU — modules/co-cau/ (cơ cấu tổ chức một bảng đơn vị, 0174 thay org-units) cùng lớp M danh mục với chi nhánh (đóng góp)
  ['modules/sync/', 'M', 'data/masterdata'], // [2026-11-24 07:10 PM Johnny Chu - Chu Hoàng Anh] SPINE-3 — Q-SPINE-3: changefeed + digest danh mục (bizcity_sync@1), chỉ đọc trên items / partners / branches
  ['modules/co-cau/', 'M', 'data/masterdata'],
  ['core/secrets.ts', 'P', 'secrets'], // [2026-11-25 11:32 PM Võ Hoàng] FLOW — platform.secrets: bí mật mã hoá theo đơn vị (BIZCITY-SECRETS-v1) (đóng góp)
  // [2026-11-10 09:00 PM Nguyễn Văn Thủy] PHASE-026 — modules/posting-flow/ (thiết kế hạch toán: lý do theo màn, sơ đồ dây chuyền) cùng lớp M danh mục (đóng góp)
  ['modules/posting-flow/', 'M', 'data/masterdata'],
  // [2026-11-10 05:00 PM Nguyễn Văn Thủy] PHASE-026 — bảng quy tắc định khoản (chạy thử gọi Kernel) và chương trình bán có hạn mức: lớp module (đóng góp)
  ['modules/posting-flow/posting-rules.service.ts', 'D', 'modules/ke-toan'],
  ['modules/posting-flow/posting-rules.routes.ts', 'D', 'modules/ke-toan'],
  ['modules/sale-programs/', 'D', 'modules/ban-hang'],
  ['modules/lots/', 'D', 'modules/kho'],
  ['modules/warehouses/', 'M', 'data/masterdata'],
  ['modules/unit-names/', 'M', 'data/masterdata'],
  ['modules/bank-accounts/', 'M', 'data/masterdata'],
  ['modules/catalog/', 'M', 'data/masterdata'],
  ['modules/catalog-trash/', 'M', 'data/masterdata'], // [2026-11-23 01:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10c-lõi (SC-LAYER-1): phủ tệp mới theo nhãn đang có
  // modules/help/: lên lõi (@bizcity/platform/core/help › mountHelpRoutes) — S046-14
  ['modules/catalog/catalog-notify.ts', 'P', 'events'],
  ['modules/dimensions/', 'P', 'data'],
  // ADR-0003: lịch hợp đồng là nghiệp vụ của module hop-dong.
  ['modules/dimensions/contract-schedule.routes.ts', 'D', 'modules/hop-dong'],
  ['modules/signatures/', 'P', 'documents/signatures'],
  ['modules/reference-documents/', 'P', 'documents/links'],
  ['modules/doc-refs/', 'P', 'documents'],
  ['modules/khung-chung-tu/', 'P', 'documents'], // [2026-12-27 09:10 PM Johnny Chu - Chu Hoàng Anh] BL-27 — vùng việc + trao đổi của khung chứng từ chung
  // modules/print-templates/: lên lõi (@bizcity/platform/core/print › mountPrintRoutes) — S046-14
  ['modules/voucher-templates/', 'D', 'modules/ke-toan'],
  ['modules/assets/', 'D', 'modules/tai-san'],
  ['modules/access/', 'P', 'permissions'],
  ['modules/apps/', 'P', 'apps.external'],
  // [2026-11-22 10:48 AM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B5a: Provisioning API (cùng lớp db/site-create.ts)
  ['modules/sites/', 'P', 'apps/api'],
  ['modules/auth/', 'P', 'permissions'],
  ['modules/auth/wp-sso.ts', 'A', 'adapters/wordpress'],
  ['modules/system/', 'P', 'module-sdk'],
  ['modules/system/system.routes.ts', 'P', 'cli'],
  ['modules/system/diagnostics.ts', 'P', 'cli'],
  // packages/platform/src (D010-7 chặng 2): core/, db/, config/ dùng chung dòng ở trên; ba thư mục riêng của gói:
  ['masterdata/', 'M', 'data/masterdata'],
  ['system/diagnostics.ts', 'P', 'cli'],
  ['documents/signature.routes.ts', 'P', 'documents/signatures'],
  // packages/kernel/src (D010-7 chặng 3): modules/…, core/posting-modes.ts, db/seed.ts dùng chung dòng ở trên; gốc gói là cổng công khai.
  ['index.ts', 'K', 'kernel/public'],
  ['fastify-swagger.d.ts', 'K', 'kernel/public'],
  ['modules/system/catalog-rules.routes.ts', 'P', 'bizcity.config'], // [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — HT09 duyệt luật nhắc, công tắc tự thêm mặt hàng
  // modules/system/mcp.routes.ts: lên lõi (mountMcpRoutes) — S046-13
  ['modules/system/metrics.routes.ts', 'P', 'observability'],
  // [2026-11-01 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-019 — W2: Bàn điều tra (API trung gian đọc trace / log) → P observability
  ['modules/system/devtools.routes.ts', 'P', 'observability'],
  ['modules/system/devtools.sources.ts', 'P', 'observability'],
  ['modules/system/devtools.trace.ts', 'P', 'observability'],
  ['modules/connections/', 'A', 'adapters/wordpress'],

  // Danh sách phân hệ / add-in bật và route lõi: lắp ráp (apps/server, LAYOUT-6), không phải SDK. Kiểu ApiModule mới là SDK.
  ['phan-he/index.ts', 'P', 'apps/api'],
  ['phan-he/loi.ts', 'P', 'apps/api'],
  ['phan-he/types.ts', 'P', 'module-sdk'],
  ['phan-he/', 'D', 'modules/<key>'],
  ['addins/index.ts', 'P', 'apps/api'],
  ['ung-dung/index.ts', 'P', 'apps/api'],
  ['addins/tro-ly/', 'A+P', 'adapters/cell'],
  ['addins/spreadsheet-ai/', 'A', 'adapters/cell'],
  ['addins/excel-export/', 'D', 'modules/xuat-excel'],
];

/** Lớp + đích mong đợi của một tệp (đường dẫn tương đối repo), hoặc null nếu bảng chưa phủ. */
export function expectedLayer(file) {
  const root = LAYER_ROOTS.find((r) => file.startsWith(r + '/'));
  if (!root) return null;
  const rel = file.slice(root.length + 1);
  let best = null;
  for (const [prefix, layer, target] of LAYER_MAP) {
    const key = prefix.startsWith('packages/') ? file : rel;
    const hit = prefix.endsWith('/') ? key.startsWith(prefix) : key === prefix;
    if (hit && (!best || prefix.length > best.prefix.length)) best = { prefix, layer, target };
  }
  if (!best) return null;
  // phan-he/<key>/… → modules/<key>
  const target = best.target === 'modules/<key>' ? `modules/${rel.split('/')[1]}` : best.target;
  return { layer: best.layer, target };
}

export const tagLine = ({ layer, target }) => `// @bizcity-layer ${layer} ${target}`;

/** Nhãn đang có ở dòng đầu tệp (bỏ BOM), hoặc null. */
export function readTag(text) {
  const first = text.replace(/^﻿/, '').split(/\r?\n/, 1)[0];
  const m = TAG_RE.exec(first);
  return m ? { layer: m[1], target: m[2] } : null;
}
