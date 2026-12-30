// @bizcity-layer P apps/api
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-10-30 10:29 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — tự chẩn đoán L1 / L3, diagnostic_runs, khoá kỳ chặn khi sổ lỗi (PHASES 2.10).
// [2026-10-30 12:10 PM Johnny Chu - Chu Hoàng Anh] ADR-0007 — chuẩn hoá mã lỗi, quan sát, bộ giám sát, cài nhanh, kiến trúc, đóng góp.
// [2026-10-30 07:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-006 — transactional outbox, subscriber, đồng hồ, correlation_id.
// [2026-10-30 09:36 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — cổng công khai apps/api/src/kernel/public.ts, SC-KERNEL-6: ngoài Kernel chỉ import qua cổng.
// [2026-10-31 08:14 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — ledger.query (PHASES 3.7, S012-2): đăng ký bộ đọc sổ của Kernel cho ctx.ledger.query.
// [2026-11-01 12:04 AM Johnny Chu - Chu Hoàng Anh] PHASE-018 — đăng ký bộ thu ghi sổ (60 s), outbox (60 s), đơn vị theo dải (15 phút).
/**
 * Dựng ứng dụng Fastify: plugin chung, xác thực, các module nghiệp vụ, add-in.
 *
 * Thêm một module mới:
 *   1. Tạo thư mục src/modules/<ten>/ với <ten>.schemas.ts, .repository.ts, .service.ts, .routes.ts
 *   2. Khai routes vào lõi hoặc phân hệ tương ứng ở src/phan-he/.
 */
import type { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { jsonSchemaTransform } from 'fastify-type-provider-zod';
import { env } from './config/env.js';
import { db } from './db/client.js';
import { selectEnabled } from './core/addins.js';
import { BUILTIN_ADDINS, ADDIN_MANIFESTS } from './addins/index.js';

import { enabledModules, CORE_ROUTES, MODULE_MANIFESTS } from './phan-he/index.js';
import type { Routes } from './phan-he/types.js';
import { decideLoad, hashModuleDir, moduleGate, readRegistry, recordLoad, type LoadDecision } from '@bizcity/platform/core/module-registry';
import { bundledModules } from './core/module-lifecycle.js';
import { contractSchedulePaidSubscriber } from './modules/dimensions/contract-schedule.routes.js';
import { theTuPhieuMuaSubscriber } from './modules/assets/asset.service.js';
// [2026-11-03 12:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W5 (SC-LAYER-2): bản thật cho cổng của Platform
import { provideCorePorts } from '@bizcity/platform/core/ports';
import { usedDimensionCodes } from './kernel/public.js';
// [2026-11-17 09:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-7 B5b: gốc lắp ráp nối seed của Kernel cho bộ chạy Công ty Mẫu (lớp P không import Kernel)
import { seed as kernelSeed } from './kernel/public.js';
import { useSeedTenant } from './modules/system/setup-run.js';
useSeedTenant(kernelSeed);
// [2026-12-11 09:18 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-23 SSO: gắn cổng phiên lõi cho vé SSO (adapter WordPress) — lớp quyền gọi qua wpCoreSessionPort
import { loginWithWpTicket, wpTicketCoreSession } from './modules/auth/wp-sso.js';
import { provideWpCoreSession } from './modules/auth/core-auth.js';
import { primaryConnection } from './modules/connections/connection.service.js';
import { lookupTaxCode } from './modules/partners/tra-mst.js';
import { provideKeToanPorts } from './phan-he/ke-toan/ports.js';
import { provideThuePorts } from './phan-he/thue/ports.js';
import { provideMuaHangPorts } from './phan-he/mua-hang/ports.js';
import { assetService, xemTruocThang } from './modules/assets/asset.service.js';
import { valuedMovements } from './modules/inventory/inventory-report.service.js';
import { discoverSdkModules, importSdkModule, sdkModuleSettings } from './core/sdk-modules.js';
import { registerModuleSettings } from '@bizcity/platform/core/settings';
import { registerHooks } from '@bizcity/platform/core/hooks';
import { mountActions } from '@bizcity/platform/core/actions';
import { catalogNotifySubscriber, emitCatalogChanged, isCatalogWrite } from './modules/catalog/catalog-notify.js';
import { collectOutboxMetrics, registerSubscribers, retentionSubscriber } from './core/events.js';
import { diagnosticsNightlySubscriber, registerCloseConditions, registerDiagnostics } from './modules/system/diagnostics.js';
// [2026-11-06 09:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-30b: bản niêm phong bằng chứng (ADR-0030) — tác vụ evidence.seal + chẩn đoán EVIDENCE_SEAL_*
import { evidenceSealSubscriber, SEAL_DIAGNOSTICS } from '@bizcity/platform/core/evidence-export';
import { ASSET_DIAGNOSTICS } from './modules/assets/asset.diagnostics.js';
import { ADJUSTMENT_DIAGNOSTICS } from './phan-he/mua-hang/dieu-chinh.diagnostics.js';
import { BALANCE_DIAGNOSTICS, CLOSE_CONDITIONS, CONFORMANCE_DIAGNOSTICS, DEBT_DIAGNOSTICS, INTAKE_DIAGNOSTICS, INVENTORY_DIAGNOSTICS, LEDGER_DIAGNOSTICS, PERIOD_DIAGNOSTICS, PROFILE_DIAGNOSTICS, REGISTRY_DIAGNOSTICS, TAX_DIAGNOSTICS, conformanceNightlySubscriber, collectLedgerMetrics, collectPostingMetrics, collectTenantMetrics, documentNumbers, ledgerQuery, registerIncomingPreparer, submitDocumentIn, requestCancelIn, documentStatusIn, allocateByDocKeysIn, intakeRetentionSubscriber, recheckInboxForSkus } from './kernel/public.js';
// [2026-11-03 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-29: mặt hàng kích hoạt → bể chờ kiểm lại (danh mục không import Kernel)
import { registerItemsActivatedHook } from './modules/products/item.hints.js';
import { registerAfterCostingHook } from './kernel/public.js'; // [2026-12-14 12:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-024 (đóng góp)
import { capNhatGiaTuDong } from './modules/catalog/gia-ty-le-lai.js'; // [2026-12-14 12:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-024 (đóng góp)
import { registerAfterSupplierPriceHook } from './phan-he/mua-hang/sau-gia-mua.js'; // [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027 (đóng góp)
import { connectionService } from './modules/connections/connection.service.js';
import { unknownActionPermissions } from './core/actions.js'; // [2026-12-06 06:34 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đợt B bước 3b: bỏ registerLedger* (lõi 0.8.0-beta.7 xoá)
import { provideLedgerPort } from '@ketoan/ledger-port'; // [2026-12-05 12:07 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đợt B
import { provideApprovalPort } from '@ketoan/ledger-port/approval'; // [2026-12-30 01:50 AM Johnny Chu - Chu Hoàng Anh] TRINH-DUYET — cổng cấp duyệt chung (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
import { capDuyet } from './modules/access/trinh-duyet.js';
import { flowState } from './modules/access/approval-flow.js'; // [2026-12-30 02:06 PM Johnny Chu - Chu Hoàng Anh] APPROVAL-FLOW (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
import { registerModulePermissions } from '@bizcity/platform/core/auth';
import { registerAppManifests } from '@bizcity/platform/core/apps';
import { APP_MANIFESTS } from './ung-dung/index.js';
import { registerDocumentNumberer } from './core/documents.js';
import { registerCollector } from './core/metrics.js';
import { quyenChiNhanh } from './modules/access/quyen-chi-nhanh.js';
// [2026-12-22 06:55 PM Nguyễn Văn Thủy] KHUNG-ERP — quyền khai ở modules/phan-quyen/permissions; quyền lõi kéo theo đăng ký một lần trước khi gắn route (đóng góp)
import { checkModuleActions, registerImpliedPermissions } from './modules/access/permissions.js';
import { dongBoNenMoiDonVi } from './modules/access/tenant-role.service.js';



// [2026-12-13 01:19 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-4: một đường chạy (Universal App Runner). buildApp() chỉ còn là lối dựng app cho bộ test.
/** App đã start trên cổng ngẫu nhiên, không chạy vòng sự kiện (test tự gọi dispatchOnce). Chạy thật: main-uar.ts. */
export async function buildApp(opts: { modulesDir?: string } = {}): Promise<FastifyInstance> {
  const { createKetoanServer } = await import('./main-uar.js');
  const handle = await createKetoanServer({ ...opts, logger: false, profile: 'dev', events: false });
  await handle.start({ port: 0, host: '127.0.0.1' });
  return handle.app as unknown as FastifyInstance;
}

export interface AssembleAppOptions { modulesDir?: string }

// [2026-12-06 12:09 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B3a (S045-11): phần nghiệp vụ của buildApp tách thành assembleApp, dùng chung cho đường cũ (buildApp) và đường UAR (createServer({ extend })); đường cũ giữ nguyên thứ tự đăng ký
/**
 * Lắp phần của open-ketoan lên app do lõi dựng (đã có zod, ngữ cảnh yêu cầu, xử lý lỗi, quan sát, xác thực, health): CORS, OpenAPI,
 * quyền chi nhánh, subscriber, cổng, chẩn đoán, route phân hệ, add-in, module SDK. Không tạo Fastify, không mở cổng, không migrate.
 */
export async function assembleApp(app: FastifyInstance, opts: AssembleAppOptions = {}): Promise<FastifyInstance> {
  await app.register(cors, {
    origin: env.CORS_ORIGINS.split(',').map((s) => s.trim()),
    credentials: true,
  });

  await app.register(swagger, {
    openapi: {
      info: {
        title: 'API ERP',
        version: '1.0.0',
        description:
          'API phần mềm kế toán. Xác thực bằng `Authorization: Bearer <token>` (người dùng) hoặc `X-Api-Key: <khoá>` (hệ thống tích hợp). Mọi phản hồi theo khuôn `{ ok, data | error }`.',
      },
      components: {
        securitySchemes: {
          bearer: { type: 'http', scheme: 'bearer' },
          apiKey: { type: 'apiKey', in: 'header', name: 'X-Api-Key' },
        },
      },
      security: [{ bearer: [] }, { apiKey: [] }],
    },
    transform: jsonSchemaTransform,
  });
  await app.register(swaggerUi, { routePrefix: '/api/docs' });

  await app.register(quyenChiNhanh); // [2026-11-13 06:30 PM kiennt] PHAN-QUYEN — bản thử: quyền theo chi nhánh (móc kiểm toàn app) (đóng góp)

  // Sự kiện miền (core/events.ts): subscriber của Platform. Vòng dispatcher + đồng hồ chạy ở main.ts, không chạy trong test.
  // [2026-11-02 02:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — Kiểm chuẩn mỗi đêm cho từng đơn vị (bizcity.clock.daily 01:00 giờ VN)
  // [2026-11-02 07:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W2: dọn bể chờ theo hạn giữ (bizcity.clock.daily)
  // [2026-11-03 12:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W5 (SC-MOD-2): kỳ hợp đồng "đã chi" theo sự kiện yêu cầu thanh toán
  // [2026-11-09 11:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-032 — B2c-1: tự chẩn đoán L3 mỗi đêm (core.diagnostics-nightly, bizcity.clock.daily 01:00 giờ VN)
  registerSubscribers([retentionSubscriber, catalogNotifySubscriber, conformanceNightlySubscriber, intakeRetentionSubscriber, contractSchedulePaidSubscriber, theTuPhieuMuaSubscriber, evidenceSealSubscriber, diagnosticsNightlySubscriber]);
  // Danh mục hàng đổi (thêm / sửa / xoá mặt hàng, ĐVT, giá, bảng giá, nhóm hàng) → sự kiện → báo hệ thống bán hàng kéo về ngay.
  app.addHook('onResponse', async (req, reply) => {
    if (req.auth && isCatalogWrite(req.method, req.url, reply.statusCode)) {
      // [2026-12-11 07:00 PM Johnny Chu - Chu Hoàng Anh] INFRA-DEBT-1 — ghi đối tượng lỗi (giữ stack), không String(err) (SC-LOG-1, R-LOG-1)
      await emitCatalogChanged(req.auth).catch((err: unknown) => req.log.warn({ err }, 'Phát sự kiện danh mục đổi: lỗi (hệ thống bán hàng vẫn tự kéo theo lịch)'));
    }
  });

  // Tự chẩn đoán: Kernel đăng ký kiểm sổ vào bộ chẩn đoán của Platform (Platform không import Kernel — LAYOUT-1).
  // [2026-11-03 12:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W5 (SC-LAYER-2): Platform / danh mục gọi Kernel, adapter qua cổng
  provideCorePorts({ usedDimensionCodes: (trx, t, kind, codes) => usedDimensionCodes(trx, t, kind as never, codes), wpLogin: loginWithWpTicket, primaryConnection, lookupTaxCode });
  // [2026-12-11 09:18 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-23 SSO: cổng phiên lõi cho vé SSO (lớp quyền gọi qua wpCoreSessionPort)
  provideWpCoreSession(wpTicketCoreSession);
  // phân hệ dùng phân hệ khác qua cổng do phía dùng khai (Kế toán, Thuế ← Tài sản; Mua hàng ← Kho)
  provideKeToanPorts({
    prepaidSplit: (trx, t, asOf) => assetService.prepaidSplit(trx, t, asOf),
    // [2026-12-15 07:10 PM kiennt] NT-KT-001 — phân bổ chi phí chung hỏi Tài sản số thẻ tháng chưa ghi sổ (đóng góp)
    theChuaGhiSo: async (trx, auth, year, month) => (await xemTruocThang(trx, auth, { year, month })).items.filter((i) => i.amount > 0 && Math.abs(i.amount - i.posted) >= 1).length,
  });
  provideThuePorts({ assetRegister: (auth, q) => assetService.register(auth, q) });
  provideMuaHangPorts({ valuedMovements });
  registerDiagnostics(LEDGER_DIAGNOSTICS);
  registerDiagnostics(SEAL_DIAGNOSTICS);
  // [2026-11-02 03:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — kiểm cấu hình tầng L5 (hồ sơ kế toán, gói cùng chế độ) cho Conformance Engine (ADR-0012)
  registerDiagnostics(PROFILE_DIAGNOSTICS);
  // [2026-11-02 10:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — kiểm L3 lớp Doanh nghiệp (tồn kho âm, việc cuối kỳ) cho Conformance Engine (S020-19)
  registerDiagnostics(PERIOD_DIAGNOSTICS);
  // [2026-11-02 06:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — S020-11: kiểm L3 thuế GTGT và hoá đơn (C03, C04)
  registerDiagnostics(TAX_DIAGNOSTICS);
  // [2026-11-02 08:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-022 — W2: kiểm số dư, kho, khấu hao, lịch kiểm chuẩn (remedy có cấu trúc)
  registerDiagnostics([...BALANCE_DIAGNOSTICS, ...INVENTORY_DIAGNOSTICS, ...ASSET_DIAGNOSTICS, ...CONFORMANCE_DIAGNOSTICS]);
  // [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W4 (S021-19): bể chờ đầu vào — mục mở quá ngưỡng
  registerDiagnostics(INTAKE_DIAGNOSTICS);
  // [2026-12-20 07:09 PM Johnny Chu - Chu Hoàng Anh] UIU-10 — phép kiểm công nợ và sổ chứng từ theo quy tắc Silk
  registerDiagnostics([...DEBT_DIAGNOSTICS, ...REGISTRY_DIAGNOSTICS, ...ADJUSTMENT_DIAGNOSTICS]);
  // [2026-11-10 09:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-032 — B2c-2 (S032-35): phép kiểm trỏ điều kiện khoá sổ closeRef (RULE-SELF-DIAGNOSTICS §2b, PHASE-032 · 70 §3a)
  registerCloseConditions(CLOSE_CONDITIONS);
  registerCollector('ledger', collectLedgerMetrics);
  registerCollector('postings', () => collectPostingMetrics());
  registerCollector('outbox', collectOutboxMetrics);
  registerCollector('tenants', collectTenantMetrics, 15 * 60_000);
  // [2026-11-01 12:16 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — documents.numbering: bộ đếm document_sequences của Kernel cho ctx.documents.nextNumber
  registerDocumentNumberer((tx, tenantId, key, year) => documentNumbers.next(tx, tenantId, key, year));
  // [2026-11-01 03:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — adapter kết nối chuẩn hoá chứng từ đẩy vào bằng khoá API (trước: Kernel import thẳng adapter)
  registerIncomingPreparer((tenantId, raw) => connectionService.prepareIncoming(tenantId, raw));
  registerItemsActivatedHook((trx, auth, skus) => recheckInboxForSkus(trx, auth, skus));
  // [2026-12-14 12:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-024: tính giá vốn kỳ mới xong thì ghi lại bảng giá tự động (lỗi không làm hỏng lượt tính) (đóng góp)
  registerAfterCostingHook((trx, auth) => capNhatGiaTuDong(trx, auth.tenantId, auth.actor));
  // [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027: giá bán cố định tính từ giá mua NCC — lưu / xoá giá mua thì ghi lại bảng giá tự động các mã đó (đóng góp)
  registerAfterSupplierPriceHook((trx, tenantId, actor, skus) => capNhatGiaTuDong(trx, tenantId, actor, skus));
  // [2026-12-05 12:07 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đợt B bước 1: cổng LEDGER của kế toán (@ketoan/ledger-port) — cùng các hàm trên; lõi chuyển mọi ctx.ledger.* sang cổng này.
  // [2026-12-06 06:34 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đợt B bước 3b: ba lời đăng ký registerLedger* (no-op từ lõi beta.5) đã bỏ — sổ chỉ đi qua cổng này (ctx.port(LEDGER)).
  provideLedgerPort({
    read: (tx, tenantId, q) => ledgerQuery.query(tx, tenantId, q),
    submit: (tx, auth, doc) => submitDocumentIn(tx, auth, doc),
    cancel: (tx, auth, docKey, reason) => requestCancelIn(tx, auth, docKey, reason),
    get: (tx, tenantId, docKey) => documentStatusIn(tx, tenantId, docKey),
    allocate: (tx, tenantId, input, actor) => allocateByDocKeysIn(tx, tenantId, input, actor),
  });
  // [2026-12-30 01:50 AM Johnny Chu - Chu Hoàng Anh] TRINH-DUYET — module hỏi số cấp duyệt qua ctx.port(APPROVAL): cùng một capDuyet với phân hệ lõi (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  // [2026-12-30 01:20 PM Johnny Chu - Chu Hoàng Anh] VONG-DOI — cùng cổng: quy trình duyệt chung (đọc chính sách bằng kết nối của app) (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  provideApprovalPort((tenantId, type, x) => capDuyet(db, tenantId, type, x), (tenantId, type, x) => flowState(db, tenantId, type, x));
  // [2026-11-02 10:43 AM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.14: app ngoài tiến trình cài trong bản này (manifest kind "app") → registry + subscriber webhook; khoá trùng phân hệ / add-in → dừng
  const sdkModules = discoverSdkModules(opts.modulesDir);
  registerAppManifests([...APP_MANIFESTS], [...MODULE_MANIFESTS.keys(), ...ADDIN_MANIFESTS.keys(), ...sdkModules.map((m) => m.key)]);

  // Lõi + các phân hệ bật (ENABLED_MODULES) — xem src/phan-he/.
  // Hệ thống (người dùng, kết nối…) thuộc lõi — luôn báo là bật.
  // [2026-11-02 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.13 (ADR-0011 D1, D2): nạp phân hệ / add-in theo registry (active + hash khớp; lệch → bỏ riêng module, ghi last_load_result); route của module bọc cổng MODULE_DISABLED theo đơn vị
  // Registry bản cài (module_registry): chỉ nạp module active, hash thư mục khớp (bản thật). Trống → nạp như cũ + cảnh báo.
  const registry = await readRegistry();
  const enforceHash = env.NODE_ENV === 'production' && !env.BIZCITY_DEV_MODULES;
  const bundled = new Map(bundledModules(opts.modulesDir).map((b) => [b.key, b]));
  const decisions = new Map<string, LoadDecision>();
  const decide = (key: string) => {
    const b = bundled.get(key);
    const d = b ? decideLoad(key, hashModuleDir(b.dir), registry, enforceHash) : { key, load: true, result: 'loaded' as const, hash: '' };
    if (d.warning) app.log[d.load ? 'warn' : 'error']({ module: key, result: d.result }, d.warning);
    decisions.set(key, d);
    return d.load;
  };
  const loaded = enabledModules(env.ENABLED_MODULES, sdkModules.map((m) => m.key)).filter((m) => decide(m.key));
  // [2026-11-02 05:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.3: quyền module khai trong manifest permissions[] vào registry quyền (trước khi gắn route)
  for (const m of loaded) registerModulePermissions(m.key, MODULE_MANIFESTS.get(m.key)?.permissions ?? []);
  // [2026-12-21 09:50 PM Nguyễn Văn Thủy] HT12-CHUAN — K2: phân hệ cũ khai chức năng bổ sung bằng extensions.screens[] trong manifest của nó (cùng định dạng module mới) (đóng góp)
  // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — quyền lõi kéo theo quyền chi tiết (impliedBy ở modules/phan-quyen/permissions) đăng ký trước khi gắn route (đóng góp)
  registerImpliedPermissions();
  app.decorate('enabledModules', [...new Set([...loaded.map((m) => m.key), 'he-thong'])]);
  // Lõi: không cổng. Route của phân hệ: cổng theo đơn vị — route dùng chung chỉ bị chặn khi mọi phân hệ sở hữu đều tắt.
  const owners = new Map<Routes, string[]>();
  for (const m of loaded) for (const r of m.routes) if (!CORE_ROUTES.includes(r)) owners.set(r, [...(owners.get(r) ?? []), m.key]);
  for (const routes of CORE_ROUTES) await app.register(routes);
  for (const [routes, keys] of owners) {
    await app.register(async (scope) => {
      scope.addHook('preHandler', moduleGate(keys));
      await scope.register(routes);
    });
  }

  // Add-in: mỗi add-in có không gian đường dẫn riêng, cùng registry + cổng theo đơn vị.
  const addins = selectEnabled(BUILTIN_ADDINS, env.ADDINS).filter((a) => decide(a.manifest.id));
  for (const addin of addins) {
    await app.register(
      async (scope) => {
        scope.addHook('preHandler', moduleGate([addin.manifest.id]));
        await addin.register(scope, { db, log: app.log });
      },
      { prefix: `/api/v1/addins/${addin.manifest.id}` },
    );
    app.log.info(`Add-in bật: ${addin.manifest.id} ${addin.manifest.version}`);
  }
  app.decorate('addins', addins);

  // [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W1: module SDK (modules/<key>/, BIZCITY-EXTENSION §3) — registry + cổng theo đơn vị như phân hệ; route sinh từ action dưới
  // /api/v1/m/<key>/; quyền manifest vào registry quyền; subscriber vào bộ sự kiện (dispatcher bỏ qua đơn vị tắt module).
  // Mã module lỗi (thiếu, defineModule sai) → dừng khởi động như manifest phân hệ hỏng.
  const wantSdk = env.ENABLED_MODULES.split(',').map((s) => s.trim()).filter(Boolean);
  const sdkLoaded = sdkModules.filter((m) => (!wantSdk.length || wantSdk.includes('*') || wantSdk.includes(m.key)) && decide(m.key));
  for (const m of sdkLoaded) {
    const def = await importSdkModule(m);
    registerModulePermissions(m.key, m.manifest.permissions ?? []);
    // [2026-12-22 06:55 PM Nguyễn Văn Thủy] KHUNG-ERP — action ghi dùng quyền chưa khai ở tệp quyền → cảnh báo (đóng góp)
    for (const w of checkModuleActions(m.key, def.actions)) app.log.warn({ module: m.key }, w);
    // [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W4 (G2): khoá cấu hình của module (ctx.settings.get)
    registerModuleSettings(m.key, sdkModuleSettings(m), (m.manifest.settings as string[] | undefined) ?? []);
    await app.register(async (scope) => {
      scope.addHook('preHandler', moduleGate([m.key]));
      mountActions(scope, def.actions);
    }, { prefix: `/api/v1/m/${m.key}` });
    registerSubscribers(def.subscribers);
    registerHooks(def.hooks ?? []);
    app.log.info(`Module bật: ${m.key} ${m.manifest.version}`);
  }
  app.enabledModules.push(...sdkLoaded.map((m) => m.key));
  // [2026-11-01 11:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — manifest của phân hệ / add-in đang bật (GET /api/v1/system/modules?detail=true)
  app.decorate('moduleManifests', [
    ...app.enabledModules.map((k) => MODULE_MANIFESTS.get(k)).filter((m) => m !== undefined),
    ...addins.map((a) => ADDIN_MANIFESTS.get(a.manifest.id)).filter((m) => m !== undefined),
    ...sdkLoaded.map((m) => m.manifest),
  ]);
  // [2026-11-02 05:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.3: action khai quyền không có trong Core / manifest → dừng khởi động (gõ sai, module chưa khai quyền)
  const unknownPerms = unknownActionPermissions();
  if (unknownPerms.length) throw new Error(`Action khai quyền chưa đăng ký: ${unknownPerms.map((u) => `${u.action} → ${u.permission}`).join(', ')} (khai ở permissions[] của manifest module)`);
  // Kết quả nạp vào registry (DG-MOD-1 đọc); module có trong registry mà mã không có → skipped_missing.
  await recordLoad([...decisions.values()].filter((d) => d.hash), registry ? [...registry.keys()].filter((k) => !bundled.has(k)) : []);
  // [2026-12-26 02:56 PM Nguyễn Văn Thủy] HT12-CHUAN — vai trò nền là chuẩn của hệ thống: mọi đơn vị tự đúng vai-tro-nen.json mỗi lần khởi động (đóng góp)
  let dongBoNen: Awaited<ReturnType<typeof dongBoNenMoiDonVi>> | null = null;
  app.addHook('onReady', async () => { dongBoNen = await dongBoNenMoiDonVi(app.log); });
  app.addHook('onClose', async () => { dongBoNen?.dung(); await dongBoNen?.nen; });

  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    addins: import('./core/addins.js').ApiAddIn[];
    /** Mã các phân hệ bật trong tiến trình này (ENABLED_MODULES). */
    enabledModules: string[];
    /** Manifest bizcity.module.json của phân hệ + add-in đang bật (PHASES 3.2). */
    moduleManifests: import('./core/module-manifest.js').ModuleManifest[];
  }
}
