// @bizcity-layer K kernel/public
// [2026-10-30 09:36 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — cổng công khai apps/api/src/kernel/public.ts, SC-KERNEL-6: ngoài Kernel chỉ import qua cổng.
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/kernel/public.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
/**
 * CỔNG CÔNG KHAI CỦA KERNEL (PHASE-010, PHASES 2.3; ADR-0008: một gói packages/kernel).
 *
 * Mọi chỗ NGOÀI Kernel — Platform, phân hệ, add-in, phần lắp ráp (app.ts, phan-he/) — chỉ import Kernel qua tệp này
 * (SC-KERNEL-6, block). Bên trong Kernel import nhau tự do. Khi tách gói (PHASE-010 W2), tệp này thành `@ketoan/kernel`
 * và nơi gọi chỉ đổi đường dẫn import.
 *
 * Thêm một mục vào đây là mở rộng bề mặt công khai của Kernel: cần người duyệt nhóm Lõi (RULE-KERNEL), và mục đó phải là
 * thao tác có kiểm bất biến (ghi qua cửa nạp / eventStore), không phải lối tắt vào bảng sổ.
 */

// [2026-11-01 04:13 PM Johnny Chu - Chu Hoàng Anh] ADR-0010 — OpenTelemetry từ lõi (PHASE-018 W5): span ở khớp nối Platform + cổng Kernel, lọc thuộc tính, traceparent qua outbox
// ── Truy vết ở cổng (S4, ADR-0010 §3, mức K1 — chỉ thêm quan sát, KHÔNG đổi hành vi ghi sổ) ───────────────────────────────
// Mọi lối vào Kernel từ bên ngoài đi qua tệp này (SC-KERNEL-6), nên bọc ở đây là đủ: mỗi lời gọi ghi / đọc sổ của module,
// phân hệ, add-in, MCP thành span `kernel <thao tác>` (bizcity.layer = K, bizcity.doc_type, bizcity.outcome). Lời gọi nội bộ giữa
// các phần của Kernel không qua cổng nên không sinh span thừa. Kernel không import @opentelemetry/* (R-KER-8, R-OBS-7): hàm bọc
// ở Platform (@bizcity/platform/core/tracing, chiều K → P được phép). Module mới không phải sửa Kernel để có trace.
import { traceKernelApi, traceKernelFn } from '@bizcity/platform/core/tracing';
import { preflight as preflightRaw } from './modules/intake/preflight.js';
import { allocateByDocKeysIn as allocateByDocKeysInRaw } from './modules/debts/debt.service.js';
import { postDocumentIn as postDocumentInRaw, documentService as documentServiceRaw, submitDocumentIn as submitDocumentInRaw, requestCancelIn as requestCancelInRaw, documentStatusIn as documentStatusInRaw } from './modules/documents/document.service.js';
import { eventStore as eventStoreRaw } from './modules/documents/event-store.js';
import { voucherService as voucherServiceRaw } from './modules/vouchers/voucher.service.js';
import { documentNumbers as documentNumbersRaw } from './modules/documents/numbering.js';
import { ledgerQuery as ledgerQueryRaw } from './modules/ledger/ledger-query.js';
import { allocate as allocateRaw } from './modules/debts/debt.service.js';

// ── Nạp chứng từ, ghi sổ (một cửa — bizcity_ledger_intake@1, R-LEDGER-4) ─────────────────────────────────────────────────
export const postDocumentIn = traceKernelFn('postDocumentIn', postDocumentInRaw);
// [2026-11-02 12:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-011 — submitDocumentIn: nộp chứng từ trong giao dịch của người gọi; app.ts đăng ký cho ctx.ledger.submit (ADR-0011 D5)
export const submitDocumentIn = traceKernelFn('submitDocumentIn', submitDocumentInRaw);
// [2026-11-02 05:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.1: requestCancelIn, documentStatusIn qua cổng (ctx.ledger.cancel / get của module, app.ts đăng ký)
export const requestCancelIn = traceKernelFn('requestCancelIn', requestCancelInRaw);
export const documentStatusIn = traceKernelFn('documentStatusIn', documentStatusInRaw);
// [2026-11-02 07:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W1: preflight (tiền kiểm L1–L4, chỉ đọc) qua cổng
export const preflight = traceKernelFn('preflight', preflightRaw);
// [2026-11-02 07:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W2: route + subscriber bể chờ qua cổng
export { intakeRoutes } from './modules/intake/intake.routes.js';
// [2026-11-03 09:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-025 — W1: truy vết vòng đời mặt hàng (bizcity_lineage@1, chỉ đọc)
export { lineageRoutes } from './modules/lineage/lineage.routes.js';
// [2026-11-03 10:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-024 — B2a: Item Resolver (mã / itemId tại một ngày → item_id + phân loại hiệu lực)
export { resolveItem, resolveItems } from './modules/masterdata/item-resolver.js';
export { resolveEntity, resolveEntities } from './modules/masterdata/entity-resolver.js'; // [2026-11-08 01:49 PM Johnny Chu - Chu Hoàng Anh] PHASE-026 — S026-4: mã có phiên bản cho đối tượng / chi nhánh / kho
export { intakeRetentionSubscriber, deleteExpired as deleteExpiredIntake } from './modules/intake/inbox.js';
// [2026-11-03 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-28: bể chờ kiểm lại khi mặt hàng nháp được kích hoạt (R-GATE-6)
import { recheckInboxForSkus as recheckInboxForSkusRaw } from './modules/intake/inbox.js';
export const recheckInboxForSkus = traceKernelFn('recheckInboxForSkus', recheckInboxForSkusRaw);
// [2026-11-02 06:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.16: allocateByDocKeysIn qua cổng (ctx.ledger.allocateDebt, app.ts đăng ký)
export const allocateByDocKeysIn = traceKernelFn('allocateByDocKeysIn', allocateByDocKeysInRaw);
export const documentService = traceKernelApi('documentService', documentServiceRaw);
// [2026-11-01 03:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — adapter kết nối đăng ký bộ chuẩn hoá chứng từ đẩy vào (Kernel không import adapter)
export { registerIncomingPreparer, type IncomingPreparer } from './modules/documents/document.service.js';
export const eventStore = traceKernelApi('eventStore', eventStoreRaw);
export const voucherService = traceKernelApi('voucherService', voucherServiceRaw);
// [2026-11-01 12:16 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — documents.numbering (PHASES 2.7): bộ đếm số chứng từ một chỗ; Platform nhận qua registerDocumentNumberer ở app.ts
export const documentNumbers = traceKernelApi('documentNumbers', documentNumbersRaw);
export type { DraftLine } from './modules/ledger/ledger.types.js';

// ── Đọc sổ (ledger.query, PHASES 3.7): ngoài Kernel không đọc bảng ledger_* (SC-KERNEL-7) ─────────────────────────────────
// [2026-10-31 08:13 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — ledger.query (PHASES 3.7, S012-2): mở ledgerQuery + otherSide ra cổng công khai
// Truy vấn có sẵn theo mã; SQL viết tay của báo cáo đọc khung nhìn bizcity_read.* (migration 0043), dùng otherSide() lấy TK đối ứng.
export const ledgerQuery = traceKernelApi('ledgerQuery', ledgerQueryRaw);
export { otherSide } from './modules/ledger/ledger-query.js';
export type { LedgerQuery, LedgerQueryRow, LedgerQueryGroup } from './modules/ledger/ledger-query.js';
// [2026-10-31 10:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — documentChecks về Kernel kỳ kế toán (kiểm trước khoá kỳ); báo cáo ke-toan đọc qua cổng
export { documentChecks } from './modules/periods/document-checks.js';

// ── Sổ phụ, danh mục của Kernel ───────────────────────────────────────────────────────────────────────────────────────────
export const allocateDebt = traceKernelFn('allocateDebt', allocateRaw);
export { accountRepository } from './modules/accounts/account.repository.js';
export { usedDimensionCodes } from './modules/default-data/default-data.service.js';
export { readPostingModes } from './core/posting-modes.js';
export { seed } from './db/seed.js';

// ── Đăng ký vào Platform (lắp ráp ở app.ts) ──────────────────────────────────────────────────────────────────────────────
export { LEDGER_DIAGNOSTICS } from './modules/ledger/ledger.diagnostics.js';
// [2026-11-02 03:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — kiểm cấu hình tầng L5 (hồ sơ kế toán, gói định khoản cùng chế độ) cho Conformance Engine (ADR-0012)
export { PROFILE_DIAGNOSTICS } from './modules/posting-config/profile.diagnostics.js';
// [2026-11-02 10:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — kiểm L3 lớp Doanh nghiệp (tồn kho âm, việc cuối kỳ) cho Conformance Engine (S020-19)
export { PERIOD_DIAGNOSTICS } from './modules/periods/period.diagnostics.js';
// [2026-11-02 06:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — S020-11: kiểm L3 thuế GTGT và hoá đơn (C03 vat-vn, C04 einvoice-vn)
export { TAX_DIAGNOSTICS } from './modules/tax-info/tax.diagnostics.js';
// [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W4 (S021-19): INTAKE_OPEN_AGE — mục bể chờ mở quá ngưỡng
export { INTAKE_DIAGNOSTICS } from './modules/intake/intake.diagnostics.js';
// [2026-11-03 01:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W5 (S021-22): phân loại lỗi định khoản thử và giới hạn lượt — để test của Core kiểm; phân hệ không dùng
export { postingFindings, takeTrial, resetTrials, TRIAL_LIMIT } from './modules/intake/trial-posting.js';
// [2026-11-03 03:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-022 — S022-8: hàm kiểm thuế / hoá đơn theo một chứng từ (dùng chung tự chẩn đoán và Trạm tiền kiểm) — để test của Core kiểm; phân hệ không dùng
export { reducedRateWindow, outsideReducedWindow, invoiceFieldIssues, invoiceIssuedAfterDelivery } from './modules/tax-info/tax.findings.js';
// [2026-11-02 08:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-022 — W2: kiểm số dư, kho, lịch kiểm chuẩn
export { BALANCE_DIAGNOSTICS } from './modules/ledger/balance.diagnostics.js';
export { INVENTORY_DIAGNOSTICS } from './modules/inventory/inventory.diagnostics.js';
export { CONFORMANCE_DIAGNOSTICS } from './modules/conformance/conformance.diagnostics.js';
// [2026-11-10 09:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-032 — B2c-2 (S032-35): phép kiểm trỏ điều kiện khoá sổ closeRef (RULE-SELF-DIAGNOSTICS §2b, PHASE-032 · 70 §3a)
export { CLOSE_CONDITIONS } from './modules/periods/close-conditions.js';
// [2026-11-02 02:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — lịch đêm Kiểm chuẩn (subscriber bizcity.clock.daily, R-DIAG-3)
export { conformanceNightlySubscriber } from './modules/conformance/conformance.service.js';
export { collectLedgerMetrics } from './modules/ledger/ledger.metrics.js';
// [2026-11-01 12:04 AM Johnny Chu - Chu Hoàng Anh] PHASE-018 — bộ thu số đo ghi sổ (posting_log) và đơn vị theo dải cho app.ts đăng ký
export { collectPostingMetrics, collectTenantMetrics } from './modules/documents/posting.metrics.js';

// ── Route HTTP của Kernel (lắp ráp ở phan-he/) ───────────────────────────────────────────────────────────────────────────
export { accountRoutes } from './modules/accounts/account.routes.js';
export { closingRoutes } from './modules/closing/closing.routes.js';
export { debtRoutes } from './modules/debts/debt.routes.js';
export { defaultDataRoutes } from './modules/default-data/default-data.routes.js';
export { documentRoutes } from './modules/documents/document.routes.js';
export { inventoryRoutes } from './modules/inventory/inventory.routes.js';
export { ledgerRoutes } from './modules/ledger/ledger.routes.js';
export { periodRoutes } from './modules/periods/period.routes.js';
export { postingConfigRoutes } from './modules/posting-config/posting-config.routes.js';
// [2026-11-03 12:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W5 (SC-MOD-2): phân hệ nhờ Kernel thêm lý do riêng
export { ensurePostingReason, ensureStockPurpose, type EnsureReasonInput, type EnsurePurposeInput } from './modules/posting-config/reason-ensure.js';
export { taxCodeRoutes } from './modules/tax-codes/tax-code.routes.js';
export { taxInfoRoutes } from './modules/tax-info/tax-info.routes.js';
export { voucherRoutes } from './modules/vouchers/voucher.routes.js';
// [2026-11-02 03:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — Kiểm chuẩn (Conformance Engine, ADR-0012): core.conformance.run / latest
export { conformanceRoutes } from './modules/conformance/conformance.routes.js';
// [2026-11-02 10:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-022 — W4: Bàn đánh giá (route, danh mục giả định lỗi)
export { reviewRoutes } from './modules/review/review.routes.js';
export { FAULT_CATALOG, type FaultCase } from './modules/review/fault-catalog.js';
// [2026-11-15 Nguyễn Văn Thủy] nhãn cặp Nợ / Có (bỏ bảng quy tắc định khoản có điều kiện) (đóng góp)
export { stripPairTags, type RulePart, type RuleTags } from './modules/posting/pair-tags.js';
export { RULE_KEYS, SCHEME, PURPOSE_RANGE, inRange, type RuleKey, type SchemeBusiness, type SchemeGroup, type SchemeLine } from './modules/posting-config/scheme.js';
// [2026-11-10 06:30 PM Nguyễn Văn Thủy] PHASE-026 — lô hàng: phân lô lại theo thứ tự ngày (đóng góp)
export { rebuildLots, allocateLots } from './modules/inventory/lot.service.js';
// [2026-12-14 12:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-024: chỗ đăng ký ghi lại bảng giá tự động sau khi tính giá vốn (đóng góp)
export { registerAfterCostingHook, type AfterCostingHook } from './modules/inventory/costing.service.js';
// [2026-12-20 07:09 PM Johnny Chu - Chu Hoàng Anh] UIU-10 — phép kiểm công nợ và sổ chứng từ theo quy tắc Silk
export { DEBT_DIAGNOSTICS } from './modules/debts/debt.diagnostics.js';
export { REGISTRY_DIAGNOSTICS } from './modules/ledger/registry.diagnostics.js';
// [2026-12-24 02:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — cổng ghi sổ Store Day + lần chuyển sổ (BL-30-CONG-GHI-SO.md)
export { registerStoreDayScope, storeDayScopeOf, storeDayOnCancel, inScope as storeDayInScope, postsNowByPolicy, lockDay as lockStoreDay, stopTransfers as stopStoreDayTransfers, HOLD_CODE as STORE_DAY_HOLD_CODE, type StoreDayScope, type StoreDayScopeResolver, type GateReason as StoreDayReason } from './modules/store-day/gate.js';
export { grantTransfer as grantStoreDayTransfer, runTransfer as runStoreDayTransfer, getTransfer as getStoreDayTransfer, transfersOfDay as storeDayTransfers, docsOfDay as storeDayDocs, type TransferView as StoreDayTransferView } from './modules/store-day/transfer.js';
export { readDay as readStoreDay, saveDay as saveStoreDay, dayWatermark as storeDayWatermark, type DayRecordRow as StoreDayRow } from './modules/store-day/day.js';
