// @bizcity-layer P apps/api
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-10-30 11:27 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — bằng chứng chỉ thêm, chuỗi băm theo đơn vị, biên nhận (PHASES 2.6).
// [2026-10-30 11:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — MCP cho trợ lý AI: POST /mcp, công cụ sinh từ action, xác nhận trước khi ghi (PHASES 2.11, 2.12).
// [2026-10-30 12:10 PM Johnny Chu - Chu Hoàng Anh] ADR-0007 — chuẩn hoá mã lỗi, quan sát, bộ giám sát, cài nhanh, kiến trúc, đóng góp.
// [2026-10-30 07:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-006 — transactional outbox, subscriber, đồng hồ, correlation_id.
// [2026-10-30 09:36 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — cổng công khai apps/api/src/kernel/public.ts, SC-KERNEL-6: ngoài Kernel chỉ import qua cổng.
// [2026-10-31 10:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — báo cáo về phan-he/ke-toan/reports; GOODS (nhập xuất tồn + báo cáo hàng hoá tách theo miền) lắp ở đây cho kho, mua-hang — phân hệ không import báo cáo của ke-toan (SC-MOD-1)
// [2026-11-01 12:16 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — CORE_ROUTES thêm docRefRoutes (documents.* — phiên bản, liên kết, đính kèm chung)
// [2026-11-01 03:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — GOODS thêm inventoryReportRoutes (báo cáo kho tách khỏi route Kernel)
// [2026-11-02 10:43 AM Johnny Chu - Chu Hoàng Anh] PHASE-011 — CORE_ROUTES thêm appsRoutes (app ngoài tiến trình, PHASES 3.14)
// [2026-11-02 07:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — CORE_ROUTES thêm intakeRoutes (bể chờ đầu vào)
/**
 * LÕI máy chủ — luôn bật ở mọi tiến trình: đăng nhập, hệ thống, người dùng, danh mục dùng chung, cổng nhận chứng từ, kết nối.
 * Mã nguồn lõi ở src/core + src/modules (chứng từ, định khoản, sổ cái, kho, công nợ, báo cáo…).
 * LEDGER: sổ sách, báo cáo, công nợ dùng chung — phân hệ nghiệp vụ nào cũng cần.
 * GOODS: nhập xuất tồn (Kernel) + báo cáo hàng hoá: lãi gộp (ban-hang), chuyển kho (kho), kết quả theo cửa hàng (ke-toan) —
 *   phân hệ có hàng (kho, mua-hang) cùng cần; lắp ở đây để phân hệ không import nhau (SC-MOD-1).
 */
import type { Routes } from './types.js';
import { authRoutes } from '../modules/auth/auth.routes.js';
import { systemRoutes } from '../modules/system/system.routes.js';
import { EVIDENCE_ACTIONS } from '@bizcity/platform/core/evidence-actions'; // S046-12 A3: bản của lõi
import { EVENTS_ACTIONS } from '@bizcity/platform/core/events-actions'; // S046-12 A3: bản của lõi
// [2026-11-02 11:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-024 — CORE_ROUTES thêm findingsRoutes (thư viện mã hai cổng, ADR-0019)
import { findingsActions } from '@bizcity/platform/core/findings-actions'; // S046-12 A3: bản của lõi
// [2026-11-10 10:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B3a (S034-5): GET /api/v1/system/gates cho thẻ Cổng & bộ kiểm ở HT10
import { gatesRoutes } from '../modules/system/gates.routes.js';
// [2026-11-10 11:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B4 (S034-7): GET /api/v1/system/engines cho thẻ Bộ máy ở HT10
import { enginesRoutes } from '../modules/system/engines.routes.js';
// [2026-11-11 12:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B5a (S034-8): GET /api/v1/system/dev-tools cho thẻ Nhà phát triển ở HT10
import { devToolsBoardRoutes } from '../modules/system/dev-tools-board.routes.js';
// [2026-11-07 10:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-45: CORE_ROUTES thêm librariesRoutes (thư viện dùng chung bizcity_library@1, ADR-0032)
import { libraryActions, mountLibraryRoutes } from '@bizcity/platform/core/library-actions'; // S046-13: bản của lõi
// [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — CORE_ROUTES thêm catalogRulesRoutes (HT09 Quy định dữ liệu danh mục)
import { catalogRulesRoutes } from '../modules/system/catalog-rules.routes.js';
// [2026-11-01 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-019 — W2: CORE_ROUTES thêm devtoolsRoutes (Bàn điều tra — API trung gian chỉ đọc)
import { devtoolsRoutes } from '../modules/system/devtools.routes.js';
import { congCuRoutes } from '../modules/system/cong-cu.routes.js';
import { loiHeThongRoutes } from '../modules/system/loi-he-thong.js'; // [2026-11-25 Nguyễn Văn Thủy] HT20 Lỗi hệ thống (đóng góp) // [2026-11-25 Nguyễn Văn Thủy] HT13 Công cụ & giám sát (đóng góp)
import { mountMcpRoutes } from '@bizcity/platform/core/mcp'; // S046-13: bản của lõi
import { metricsRoutes } from '../modules/system/metrics.routes.js';
import { mountPresenceRoutes } from '@bizcity/platform/core/presence'; // S046-12 A3: bản của lõi
import { mountClientErrorRoutes } from '@bizcity/platform/core/client-errors'; // S046-12 A3: bản của lõi (route lỗi giao diện PHASE-038 B4b)
import { accessRoutes } from '../modules/access/access.routes.js';
import { mountAppRoutes } from '@bizcity/platform/core/apps-actions'; // S046-13: bản của lõi
// [2026-11-22 10:48 AM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B5a: CORE_ROUTES thêm provisioningRoutes (Provisioning API /_sites/v1, chỉ chế độ multi + tên miền điều hành)
import { provisioningRoutes } from '../modules/sites/provisioning.routes.js';
// [2026-11-02 03:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — gắn route Kiểm chuẩn (conformanceRoutes) vào nhóm Core
import { accountRoutes, taxCodeRoutes, postingConfigRoutes, periodRoutes, documentRoutes, defaultDataRoutes, taxInfoRoutes, ledgerRoutes, debtRoutes, inventoryRoutes, conformanceRoutes, intakeRoutes, lineageRoutes, reviewRoutes } from '../kernel/public.js';
import { branchRoutes } from '../modules/branches/branch.routes.js';
// [2026-11-20 Nguyễn Văn Thủy] cơ cấu một bảng: đơn vị – phân kho – bộ phận (0173) (đóng góp)
import { coCauRoutes } from '../modules/co-cau/co-cau.js';
import { warehouseRoutes } from '../modules/warehouses/warehouse.routes.js';
import { warehouseTypeRoutes } from '../modules/warehouses/warehouse-types.js';
import { catalogTrashRoutes } from '../modules/catalog-trash/catalog-trash.js';
// [2026-11-13 Nguyễn Văn Thủy] lịch sử thay đổi nút Cơ cấu tổ chức (đóng góp)
import { coCauHistoryRoutes } from '../modules/co-cau/co-cau-history.js';
import { unitNameRoutes } from '../modules/unit-names/unit-name.routes.js';
import { helpActions, mountHelpRoutes } from '@bizcity/platform/core/help'; // S046-14 lượt C: bản của lõi
import { partnerRoutes } from '../modules/partners/partner.routes.js';
import { connectionRoutes } from '../modules/connections/connection.routes.js';
import { dimensionRoutes } from '../modules/dimensions/dimension.routes.js';
import { contractScheduleRoutes } from '../modules/dimensions/contract-schedule.routes.js';
import { bankAccountRoutes } from '../modules/bank-accounts/bank-account.routes.js';
import { productRoutes } from '../modules/products/product.routes.js';
import { catalogRoutes } from '../modules/catalog/catalog.routes.js';
// [2026-12-23 11:30 PM Nguyễn Văn Thủy] TRIEN-KHAI-DM — công cụ triển khai danh mục (cấp nhóm, nạp cây, nạp mặt hàng, làm mới) (đóng góp)
import { trienKhaiRoutes } from '../modules/catalog/trien-khai.js';
// [2026-11-05 01:10 PM Nguyễn Văn Thủy] PHASE-026 — S024-11: action và đọc mặt hàng theo định danh (đóng góp)
import { itemRoutes } from '../modules/catalog/item.routes.js';
// [2026-11-10 03:00 PM Nguyễn Văn Thủy] PHASE-026 — chương trình bán có hạn mức thay mã phụ (đóng góp)
import { saleProgramRoutes } from '../modules/sale-programs/sale-programs.routes.js';
// [2026-11-10 06:30 PM Nguyễn Văn Thủy] PHASE-026 — lô hàng (đóng góp)
import { lotRoutes } from '../modules/lots/lots.routes.js';
import { voucherTemplateRoutes } from '../modules/voucher-templates/voucher-template.routes.js';
import { signatureRoutes } from '../modules/signatures/signature.routes.js';
import { mountPrintRoutes, printProfileActions, type PrintOptions } from '@bizcity/platform/core/print'; // S046-14 lượt C: bản của lõi (hồ sơ in + cấu hình mẫu in)
// [2026-11-11 12:00 AM Nguyễn Văn Thủy] HT16 — hồ sơ in HT16 (đóng góp)
import { mergePrintProfile, printProfileSchema, type PrintProfileInput } from '@ketoan/contracts'; import type { Db as AppDb } from '../db/client.js'; // S046-14 lượt C: khuôn hồ sơ in kế toán truyền vào lõi
import { referenceDocumentRoutes } from '../modules/reference-documents/reference-document.routes.js';
import { docRefRoutes } from '../modules/doc-refs/doc-ref.routes.js';
// [2026-12-27 09:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — CORE_ROUTES thêm khungChungTuRoutes (vùng việc + trao đổi của khung chứng từ chung)
import { khungChungTuRoutes } from '../modules/khung-chung-tu/khung-chung-tu.routes.js';
// [2026-12-20 12:57 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-32: đăng ký chi nhánh của tệp đính kèm
import '../modules/access/chi-nhanh-tep.js';
import { reportRoutes } from './ke-toan/reports/report.routes.js';
import { departmentReportRoutes } from './ke-toan/reports/department-reports.js';
import { grossProfitRoutes } from './ban-hang/gross-profit.js';
import { stockTransferRoutes } from './kho/stock-transfers.js';
// [2026-11-10 08:30 PM Nguyễn Văn Thủy] PHASE-026 — phiếu chuyển kho lập trên phần mềm kế toán (KHO01) (đóng góp)
import { transferDocRoutes } from './kho/phieu-chuyen-kho.js';
// [2026-12-10 12:41 AM Johnny Chu - Chu Hoàng Anh] CAT-0.4.1 — kiểm kê (KHO02, NT-KHO-002) và phiếu nhập / xuất kho lập ở Kho (KHO08 / KHO09) dời về phân hệ Kho (phan-he/kho/index.ts): quyền kho:kiem-ke-* / kho:dieu-chinh-* chỉ có khi bật Kho, lắp ở GOODS thì bật riêng Mua hàng API không khởi động
import { inventoryReportRoutes } from '../modules/inventory/inventory-report.routes.js';
// [2026-11-24 07:10 PM Johnny Chu - Chu Hoàng Anh] SPINE-3 — Q-SPINE-3: changefeed + digest danh mục (bizcity_sync@1)
import { syncRoutes } from '../modules/sync/sync.routes.js';
// [2026-12-08 08:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-12 A3 (LUOT-A §2): khối 1–3 lượt A gắn BẢN CỦA LÕI (@bizcity/platform 0.8.0-beta.12, open-silk #513) — cùng mã action,
//   đường, quyền như năm tệp đã xoá (system/{events,evidence,findings}.routes.ts, presence.ts, client-errors.routes.ts). Một chỗ gắn cho cả đường cũ lẫn UAR.
//   Mã phát hiện: lõi để app chọn quyền đọc (luật ranh giới lõi của open-silk) — kế toán dùng quyền danh mục như trước.
import { mountActions } from '@bizcity/platform/core/actions';

const evidenceRoutes: Routes = async (app) => { mountActions(app, [...EVIDENCE_ACTIONS]); };
const eventRoutes: Routes = async (app) => { mountActions(app, [...EVENTS_ACTIONS]); };
// Tạo MỘT lần: sổ action là của tiến trình, dựng app lần hai (test, UAR) với đối tượng mới ⇒ "Trùng mã action".
const KETOAN_FINDINGS_ACTIONS = findingsActions('catalog:read');
const findingsRoutes: Routes = async (app) => { mountActions(app, [...KETOAN_FINDINGS_ACTIONS]); };
const presenceRoutes: Routes = mountPresenceRoutes;
const clientErrorsRoutes: Routes = mountClientErrorRoutes;
// [2026-12-08 10:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-13 (lượt B, bước 5): thư viện / MCP / quản lý ứng dụng gắn BẢN CỦA LÕI; phần theo app đi qua tuỳ chọn
//   (giá trị open-ketoan ghi sẵn trong chú thích của lõi). Bộ action thư viện tạo MỘT lần (dựng app lần hai ⇒ "Trùng mã action").
import { discoverSdkModules } from '../core/sdk-modules.js';
import { KETOAN_PERMISSIONS } from '@ketoan/legacy/index';
// [2026-12-20 09:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-22: khai đường đơn vị công nợ nội bộ
import { internalUnitRoutes } from '../modules/co-cau/don-vi-cong-no.js';
const KETOAN_LIBRARY_ACTIONS = libraryActions({
  read: 'catalog:read', write: 'catalog:write', basisLibrary: 'vn.can-cu-phap-ly',
  modules: () => discoverSdkModules().map((m) => ({ key: m.key, label: m.manifest.label, libraries: (m.manifest as { libraries?: never[] }).libraries ?? [] })),
});
const librariesRoutes: Routes = (app) => mountLibraryRoutes(app, KETOAN_LIBRARY_ACTIONS);
const mcpRoutes: Routes = (app) => mountMcpRoutes(app, {
  name: 'bizcity-core-ketoan', title: 'Bizcity Core kế toán',
  instructions: 'Công cụ kế toán của một đơn vị: đọc sổ, báo cáo, công nợ; lập chứng từ nháp. Mọi thao tác ghi phải xem trước rồi người dùng xác nhận (confirm_token). Số tiền là đồng (number). data.as_of là thời điểm số liệu.',
  mode: { read: 'accounting', write: 'accounting_entry' }, aliasPrefix: 'kt_',
});
const appsRoutes: Routes = (app) => mountAppRoutes(app, { reportedPermissions: () => KETOAN_PERMISSIONS });
// [2026-12-09 08:41 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-14 lượt C: trợ giúp / mẫu in gắn bản của lõi (open-silk #532, beta.13). Bộ action tạo MỘT lần ở mức module
//   (sổ action là của tiến trình: dựng app lần hai — test, đường UAR — không "Trùng mã action"). Giá trị theo app giữ như bản cũ của app.
const KETOAN_HELP = { read: 'catalog:read', write: 'catalog:read' } as const;
const KETOAN_HELP_ACTIONS = helpActions(KETOAN_HELP);
const helpRoutes: Routes = (app) => mountHelpRoutes(app, KETOAN_HELP, KETOAN_HELP_ACTIONS);
/** Bỏ chuỗi rỗng / mảng rỗng để chỉ lưu phần có giá trị (như print-profile.routes.ts cũ). */
const compactPrintProfile = (p: PrintProfileInput): PrintProfileInput => {
  const out: PrintProfileInput = {};
  const company = Object.fromEntries(Object.entries(p.company ?? {}).filter(([, v]) => v));
  if (Object.keys(company).length) out.company = company;
  if (p.show && Object.keys(p.show).length) out.show = p.show;
  if (p.signDate && Object.keys(p.signDate).length) out.signDate = p.signDate;
  const signers = (p.signers ?? []).filter((s) => s.title || s.name);
  if (signers.length) out.signers = signers;
  return out;
};
const KETOAN_PRINT: PrintOptions = {
  profile: { schema: printProfileSchema, merge: (...layers) => mergePrintProfile(...(layers as PrintProfileInput[])), compact: (p) => compactPrintProfile(p as PrintProfileInput) },
  // chuỗi chi nhánh: cha trước, chi nhánh đang in sau (lớp sau thắng)
  branch: async (trx, tenantId, code) => (await (trx as unknown as AppDb).selectFrom('branches as b').leftJoin('branches as p', 'p.id', 'b.parent_id').select(['b.code', 'p.code as parent'])
    .where('b.tenant_id', '=', tenantId).where('b.code', '=', code).executeTakeFirst()) ?? null,
};
const KETOAN_PRINT_ACTIONS = printProfileActions(KETOAN_PRINT);
const printRoutes: Routes = (app) => mountPrintRoutes(app, KETOAN_PRINT, KETOAN_PRINT_ACTIONS);

export const CORE_ROUTES: Routes[] = [
  authRoutes, systemRoutes, evidenceRoutes, eventRoutes, findingsRoutes, gatesRoutes, enginesRoutes, devToolsBoardRoutes, librariesRoutes, catalogRulesRoutes, devtoolsRoutes, congCuRoutes, loiHeThongRoutes, mcpRoutes, metricsRoutes, presenceRoutes, clientErrorsRoutes, accessRoutes, appsRoutes, provisioningRoutes,
  accountRoutes, branchRoutes, coCauRoutes, internalUnitRoutes, warehouseRoutes, warehouseTypeRoutes, catalogTrashRoutes, coCauHistoryRoutes, unitNameRoutes, helpRoutes, partnerRoutes, taxCodeRoutes, postingConfigRoutes, periodRoutes,
  documentRoutes, connectionRoutes, dimensionRoutes, contractScheduleRoutes, defaultDataRoutes, bankAccountRoutes,
  productRoutes, catalogRoutes, trienKhaiRoutes, itemRoutes, saleProgramRoutes, lotRoutes, voucherTemplateRoutes, signatureRoutes, printRoutes, taxInfoRoutes, referenceDocumentRoutes, docRefRoutes, khungChungTuRoutes,
  conformanceRoutes,
  intakeRoutes,
  // [2026-11-03 09:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-025 — W1: CORE_ROUTES thêm lineageRoutes (truy vết vòng đời mặt hàng, ADR-0021)
  lineageRoutes,
  // [2026-11-24 07:10 PM Johnny Chu - Chu Hoàng Anh] SPINE-3 — Q-SPINE-3: GET /api/v1/sync/:axis, /digest
  syncRoutes,
  // [2026-11-02 10:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-022 — W4: Bàn đánh giá (HT08)
  reviewRoutes,
];

export const LEDGER: Routes[] = [ledgerRoutes, reportRoutes, debtRoutes];
export const GOODS: Routes[] = [inventoryRoutes, inventoryReportRoutes, grossProfitRoutes, stockTransferRoutes, transferDocRoutes, departmentReportRoutes];
