// @bizcity-layer D modules/mua-hang
// [2026-11-01 12:47 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — gỡ tệp đính kèm = lưu trữ (đính kèm chung, 0046), ghi người gỡ
/**
 * API phân hệ Mua hàng — hợp đồng: docs/api/14-mua-hang.md.
 *   Chứng từ   GET/POST /api/v1/purchase/documents · GET/PUT /…/:id · POST /…/:id/{submit,approve,override,unapprove,cancel}
 *              POST /api/v1/purchase/analyze (chạy bộ máy, không lưu)
 *   Chính sách GET/POST /api/v1/purchase/policies · PUT /…/:id · POST /…/:id/transfer-limit · GET /api/v1/purchase/policy-lookup (tra theo mã)
 *   Báo cáo    GET /api/v1/purchase/{credit,due,lots,gifts,logs} · POST /…/rebates/preview · GET /…/allocations/:id · GET /…/real-cost/:id
 *   Cài đặt    GET/PUT /api/v1/purchase/settings · Dữ liệu mẫu POST /api/v1/purchase/demo/{seed,clear}
 *   NCC        GET /api/v1/purchase/suppliers · GET /…/suppliers/:code (hồ sơ)
 *   Đính kèm   GET/POST /api/v1/purchase/attachments · GET /…/attachments/:id/file · DELETE /…/attachments/:id
 *   Hợp đồng   GET /api/v1/purchase/contracts · GET /…/contracts/detail?code= · PUT /…/contracts?code= · GET /…/contract-debts (0163)
 */
import { kiemQuyenXuatVatChinhSach } from './xuat-vat-mua.js';
import { phieuNhapChoMua } from './nhap-truoc.js';
import { sql } from 'kysely';
import { quyenCuaVaiTro } from '../../modules/access/tenant-role.service.js';
import { dangKyNguonViec, type OpenTask } from '../../modules/system/queue.routes.js'; // [2026-12-26 11:48 AM Nguyễn Văn Thủy] HT12-CHUAN (đóng góp)
import type { Permission } from '@bizcity/platform/core/auth';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { runScenarios, toShelfLife, kiemPhanBoTuan, maTuan, ngayCuaTuan, nhanTuan, layHanMucTuan, scopeBranches, type RuleHanMucNhan } from '@bizcity/mua-hang-domain';
import { db } from '../../db/client.js';
import { authOf, requireAuthenticated, requirePermission } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { idParamSchema, ok } from '../../core/http.js';
import { loadCtx, loadSettings, priceHistory, resolveAccounts, saveSettings } from './analysis.js';
import { checkSeedPassword, clearDemo, ensureDemoWarehouses, seedDemo } from './demo.js';
import { readLog, logEvents } from './log.js';
import { contractExecutionByUnit, contractPendingList, brandBranchUsage, costAllocation, creditOverview, dueList, giftLedger, lotStock, openOrdersReport, orderReconcileReport, purchaseSummary, purchaseTodo, realCost, rebateOverview, rebatePreview, contractExecution, contractPriceCheck, policyExecution } from './reports.js';
import { ATTACHMENT_KINDS, addAttachment, deleteAttachment, listAttachments, readAttachment, supplierBrandList, supplierList, supplierProfile } from './ncc.js';
import { purchaseSchema } from './csdl.js';
import { branchContracts, shareBranchPolicy } from './chi-nhanh-hop-dong.js';
import { chiTietBanBangGia, dsBanBangGia } from './bang-gia-phien-ban.js';
import { adoptPricesToContract, deleteSupplierProduct, listSupplierProducts, productCost, saveSupplierProducts, supplierProductSchema, unitsOf } from './gia-mua.js';
import { sauGiaMua } from './sau-gia-mua.js'; // [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027 (đóng góp)
import { purchaseService } from './service.js';
import { boDocCauHinh, buocTiep, caiDatDuyet, gheToiNoi, quyenBuoc, tenBuoc } from './duyet-nhieu-cap.js'; // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — duyệt nhiều cấp QT.KS.02 (đóng góp)
import { tonSauGhi } from './ton-sau-ghi.js';
import { stockLedgerBySku, stockOnHandBySku } from './bao-cao-kho.js';
import { saveVariantSeparate, variantOverview, variantSeparate } from './bien-the.js';
import { skuInfoRows } from './thong-tin-ma.js';
import { chiTietTraTien, deletePolicy, doiTrangThaiChinhSach, listDocs, listPolicies, policyInputSchema, policyVersions, savePolicy, soDuKien } from './store.js';
import { dsMauDieuKhoan, luuMauDieuKhoan } from './dieu-khoan-bo-sung.js'; // [2026-12-16 Nguyễn Văn Thủy] HD-DK (đóng góp)
import { hieuQuaKhuyenMai, soSanhChinhSach, soSanhKhuyenMai } from './so-sanh-chinh-sach.js'; // [2026-12-12 12:30 AM Nguyễn Văn Thủy] SSCS (đóng góp)
import { defineAction, mountActions, type AnyActionDef, sameTx } from '@bizcity/platform/core/actions';
// [2026-11-13 08:00 PM kiennt] NT-HT-003 — chứng từ mua hàng gác theo thao tác màn MH11 (xem / them / sua / gửi duyệt / duyệt / bỏ duyệt / huỷ), báo cáo theo xem của màn; documents:read / write kéo theo (đóng góp)
import { perm } from '../../modules/access/permissions.js';
import { coMotTrong, thamSoChiNhanh } from '../../modules/access/quyen-chi-nhanh.js';
import { purchaseContractTypes, contractDebts, contractDetail, contractInput, ensureRetailRecord, listContracts, saveContract, transitionContract } from './hop-dong.js';
import { APPENDIX_FIELDS, APPENDIX_KINDS, appendixInput, listAppendices, saveAppendix, transitionAppendix } from './phu-luc-hop-dong.js';
import { PURCHASE_PERIODS, applicationInput, generateApplications, listApplications, saveApplication, transitionApplication } from './dang-ky-ap-dung.js';
import { writeAudit } from '../../core/audit.js';
import { today } from './reports.js';
import { contractProgress } from './tien-do-hop-dong.js';
import { CONTRACT_IMPORT_KEYS, importContracts } from './nhap-hop-dong.js'; // [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — nhập hàng loạt hợp đồng (đóng góp) // [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — tiến độ hợp đồng (đóng góp)
import { traChinhSachTheoMa } from './tra-chinh-sach.js';
import { CONTROL_LEVELS, CONTROL_RULES, contractAudit, controlsOf, internalPartners, type ControlRule } from './kiem-soat-hop-dong.js';
import type { PurchaseSettings } from './analysis.js';
import { defineWorkspaceSource } from '@bizcity/module-sdk';
// [2026-12-23 11:50 PM Nguyễn Văn Thủy] BL-09 — so bốn bên của đơn mua (MH21); cột giá che theo kho:stock-value-read như BL-13 (đóng góp)
import { maskFields } from '@bizcity/platform/core/field-mask';
import { CACH_CHOT, COT_GIA_BON_BEN, chotPhanCho, soBonBen, type CachChot } from './so-bon-ben.js';

const tags = ['Mua hàng'];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Lưu chính sách: áp bản mới cho chứng từ từ ngày nào, vì sao (PHASE-031 W1). */
const policyVersionInput = z.object({ effectiveFrom: day.nullish(), reason: z.string().trim().max(500).nullish() });

// [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): trợ giúp dời ra cấp tệp để action dùng chung
// [2026-12-29 05:36 PM Nguyễn Văn Thủy] VFER-G3B — ngữ cảnh tính toán thu theo phạm vi chi nhánh: lệnh đọc khai `branchCodes: thamSoChiNhanh` rồi truyền vào đây (tầng quyền đã ép về phạm vi người xem) (đóng góp)
const ctxOf = async (tenantId: string, branchCodes?: string[]) => loadCtx(db, tenantId, await listDocs(db, tenantId, branchCodes?.length ? { branchCodes } : {}), { full: true });
// [2026-12-22 11:30 PM Nguyễn Văn Thủy] KHUNG-ERP — việc cần làm của Mua hàng (lệch giá, nợ đến hạn, lô hết hạn…) đưa lên Bàn làm việc chung (đóng góp)
// [2026-12-23 12:30 AM Nguyễn Văn Thủy] BL-25 — thành nguồn `mua-hang.purchase-todo` của bàn làm việc lõi; chỉ tính cho cả đơn vị ⇒ ghế một nơi nhận "không xác định", không nhận số sai (đóng góp)
// [2026-12-26 03:14 PM Nguyễn Văn Thủy] HT12-CHUAN — loại việc → mã quyền của người phải xử lý (Bàn làm việc chỉ giao việc cho người làm được) (đóng góp)
const NGUOI_XU_LY: Record<string, string> = {
  pending: 'mua-hang:document-approve', order_pending: 'mua-hang:document-approve',
  drafts: 'mua-hang:document-update', blocked: 'mua-hang:document-update', return_no_ref: 'mua-hang:document-update',
  order_no_contract: 'mua-hang:document-update', price_diff: 'mua-hang:document-update', gifts: 'mua-hang:document-update',
  inv_qty_diff: 'mua-hang:receipt-invoice-check', inv_unmatched: 'mua-hang:receipt-invoice-check', inv_replace: 'mua-hang:receipt-invoice-check',
  inv_no_receipt: 'mua-hang:receipt-invoice-check', inv_late: 'mua-hang:receipt-invoice-check', receipt_no_invoice: 'mua-hang:receipt-invoice-check',
  inv_wait: 'mua-hang:receipt-invoice-check', rebates: 'mua-hang:receipt-invoice-check', costs: 'mua-hang:receipt-invoice-check',
  overdue: 'ke-toan:debt-matching-create', due: 'ke-toan:debt-matching-create', soon: 'ke-toan:debt-matching-create',
  contract_period_overdue: 'ke-toan:debt-matching-create', contract_period_due: 'ke-toan:debt-matching-create',
  credit_over: 'mua-hang:credit-limit-adjust', orders: 'mua-hang:document-create',
  expired: 'kho:stock-count-create', near: 'kho:stock-count-create',
  contract_expired: 'mua-hang:contract-update', contract_expiring: 'mua-hang:contract-update', contract_auto_renew: 'mua-hang:contract-update',
  contract_no_price: 'mua-hang:contract-update', contract_pending: 'mua-hang:contract-approve',
  ncc_no_tax: 'he-thong:partner-update', ncc_dup_tax: 'he-thong:partner-update', bridge_stale: 'settings:write',
};
defineWorkspaceSource({ key: 'mua-hang.purchase-todo', async load(c) {
  const asOf = c.now.toISOString();
  if (c.scope.kind !== 'all') return { rows: [], sources: [{ key: 'purchase-todo', state: 'unknown', asOf, expected: null, actual: null }] };
  // [2026-12-26 03:14 PM Nguyễn Văn Thủy] HT12-CHUAN — quy trách nhiệm: mỗi loại việc chỉ hiện cho ghế có quyền XỬ LÝ việc đó (không phải ai xem được chứng từ mua cũng nhận cả 30 loại việc) (đóng góp)
  const quyen = await quyenCuaVaiTro(c.tx, c.tenantId, c.seat.role);
  const items = (await purchaseTodo(db, c.tenantId, await ctxOf(c.tenantId))).items
    .filter((i) => quyen === 'all' || quyen.has(NGUOI_XU_LY[i.key] ?? 'mua-hang:document-update'));
  return {
    rows: items.filter((i) => i.count).map((i) => ({ label: i.text, count: i.count, level: i.level === 'error' ? 'error' : i.level === 'warn' ? 'warning' : 'info', area: 'mua-hang', openAt: i.path, ...(i.amount ? { amount: i.amount } : {}) })),
    sources: [{ key: 'purchase-todo', state: 'complete', asOf, expected: items.length, actual: items.length }],
  };
} });
// [2026-12-26 11:48 AM Nguyễn Văn Thủy] HT12-CHUAN — khâu duyệt nhiều cấp vào hàng việc chung: phiếu đang ở khâu nào thì việc hiện cho người có quyền khâu đó
//   tại chi nhánh của phiếu (Việc của tôi trên Bàn làm việc, thanh việc mép phải); tắt khâu thì để hàng việc chung tính như cũ (đóng góp)
dangKyNguonViec(async (tenantId) => {
  // [2026-12-30 12:25 PM Nguyễn Văn Thủy] VONG-DOI — khâu theo vòng đời của loại + chi nhánh phiếu, khâu tự thêm tính theo vết (đóng góp)
  const cauHinh = boDocCauHinh(db, tenantId);
  const rows = await db.selectFrom('purchase_documents').select(['id', 'kind', 'status', 'doc_no', 'branch_code', 'total', 'created_by', sql<unknown>`data->'duyet'`.as('duyet')])
    .where('tenant_id', '=', tenantId).where('status', 'in', ['pending_approval', 'checked', 'pending_final', 'received', 'invoice_checked']).orderBy('doc_date').orderBy('id').execute();
  const thay = new Set<string>(), viec: OpenTask[] = [];
  for (const r of rows) {
    const p = { kind: String(r.kind), status: String(r.status), branchCode: r.branch_code, totals: { total: Number(r.total ?? 0) } };
    const c = await cauHinh(p);
    const t = buocTiep(p, c, Array.isArray(r.duyet) ? (r.duyet as { buoc: string }[]) : []);
    if (!t) continue;
    thay.add(`purchase_document:${r.id}`);
    const ten = t.hanhDong === 'escalate' ? 'Duyệt đơn, chuyển GĐCN' : tenBuoc(c, t.buoc);
    viec.push({ key: `purchase_document:${r.id}:${t.buoc}`, source: 'purchase_document', docNo: String(r.doc_no ?? ''), action: ten, branchCode: String(r.branch_code ?? ''),
      path: `/mua-hang/chung-tu?trang-thai=${encodeURIComponent(String(r.status))}`, dueAt: null, createdBy: r.created_by ? String(r.created_by) : null,
      permission: quyenBuoc(c, t.buoc) as Permission, kind: t.hanhDong === 'confirm' || t.hanhDong === 'invoice-check' ? 'do' : 'approve' });
  }
  return { thay, viec };
});
const seedBody = z.object({ password: z.string().default(''), reset: z.boolean().default(false), mode: z.enum(['mixed', 'contract', 'none']).optional() }).optional();

// [2026-11-03 12:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 7 (SC-ACT-1): chủ của tệp đính kèm — dùng ở GET và action
const attachmentOwner = z.object({ ownerType: z.enum(['partner', 'document', 'policy', 'invoice', 'contract']), ownerId: z.string().min(1) });

export async function purchaseRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  // [2026-12-29 01:57 PM Nguyễn Văn Thủy] QUYEN-API-MH — đọc / ghi phụ trợ của màn chứng từ mua gác bằng quyền phân hệ (vị trí giữ mua-hang:document-*); quyền lõi cũ vẫn qua vì kéo theo (impliedBy) (đóng góp)
  const read = requirePermission(perm('mua-hang:document-read'));
  const write = requirePermission(perm('mua-hang:document-update'));
  const catalog = requirePermission('catalog:write');
  const settings = requirePermission('settings:write');
  // [2026-11-13 08:00 PM kiennt] NT-HT-003 — xem chứng từ (MH11) và báo cáo chỉ xem theo màn đã đăng ký (đóng góp)
  const xemCT = requirePermission(perm('mua-hang:document-read'));

  // ---------------- Chứng từ
  // [2026-12-29 04:50 PM Nguyễn Văn Thủy] THANH-NUT-CHUNG — danh sách MH11 nhận branchCodes: người giao theo chi nhánh / vùng mở được danh sách (lớp quyền chi nhánh ép về phạm vi được giao; thiếu tham số này lớp đó bỏ quyền đọc ⇒ 403 cho mọi vị trí chi nhánh) (đóng góp)
  r.get('/api/v1/purchase/documents', { preHandler: xemCT, schema: { tags, summary: 'Danh sách chứng từ mua hàng', querystring: z.object({ kind: z.string().optional(), status: z.string().optional(), partnerCode: z.string().optional(), from: day.optional(), to: day.optional(),
    branchCodes: thamSoChiNhanh }) },
    handler: async (req) => {
      const rows = await purchaseService.list(authOf(req), req.query);
      return ok(rows, { total: rows.length, page: 1, pageSize: rows.length });
    } });
  // [2026-12-07 Nguyễn Văn Thủy] KHO — nhập trước, mua sau: phiếu nhập kho "Nhập mua chưa có chứng từ" còn chờ chứng từ mua (đóng góp)
  // [2026-12-26 06:30 PM Nguyễn Văn Thủy] PHAN-QUYEN — KHO10 Chờ nhập / chờ xuất đọc hai danh sách này bằng khoá xem của màn (đóng góp)
  const xemCtHoacCho = coMotTrong(perm('mua-hang:document-read'), perm('kho:report-pending-stock-move-read'));
  r.get('/api/v1/purchase/stock-receipts-pending', { preHandler: [requireAuthenticated(), xemCtHoacCho], schema: { tags, summary: 'Phiếu nhập kho (nhập mua chưa có chứng từ) chờ lập chứng từ mua', querystring: z.object({ branchCode: z.string().max(64).optional(), partnerCode: z.string().max(64).optional() }) },
    handler: async (req) => { const rows = await phieuNhapChoMua(db, authOf(req).tenantId, req.query); return ok(rows, { total: rows.length, page: 1, pageSize: rows.length }); } });
  // [2026-12-07 Nguyễn Văn Thủy] KHO10 — đơn đặt hàng đã duyệt chưa nhận đủ (báo cáo chờ nhập) (đóng góp)
  r.get('/api/v1/purchase/orders-open', { preHandler: [requireAuthenticated(), xemCtHoacCho], schema: { tags, summary: 'Đơn đặt hàng đã duyệt chưa nhận đủ hàng', querystring: z.object({ branchCode: z.string().max(64).optional() }) },
    handler: async (req) => { const a = authOf(req); const rows = await openOrdersReport(db, a.tenantId, await ctxOf(a.tenantId), req.query); return ok(rows, { total: rows.length, page: 1, pageSize: rows.length }); } });
  r.get('/api/v1/purchase/documents/:id', { preHandler: xemCT, schema: { tags, summary: 'Một chứng từ + kết quả bộ máy', params: idParamSchema }, handler: async (req) => ok(await purchaseService.get(authOf(req), req.params.id)) });
  // [2026-12-30 10:39 AM Nguyễn Văn Thủy] VFER-D1 — trình duyệt của một phiếu: toàn bộ bước + người đủ quyền từng bước (đóng góp)
  r.get('/api/v1/purchase/documents/:id/trinh-duyet', { preHandler: xemCT, schema: { tags, summary: 'Trình duyệt của chứng từ: các bước, ai đã làm, ai đủ quyền làm bước đang chờ / sắp tới', params: idParamSchema }, handler: async (req) => ok(await purchaseService.trinhDuyet(authOf(req), req.params.id)) });
  // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — lịch sử điều chỉnh: phiếu gốc + mọi phiếu điều chỉnh của chuỗi (đóng góp)
  r.get('/api/v1/purchase/documents/:id/lich-su-dieu-chinh', { preHandler: xemCT, schema: { tags, summary: 'Lịch sử điều chỉnh của chứng từ (phiếu gốc → phiếu cuối)', params: idParamSchema }, handler: async (req) => ok(await purchaseService.lichSuDieuChinh(authOf(req), req.params.id)) });

  // ---------------- Nhà cung cấp (mọi việc mua hàng đi từ NCC)
  r.get('/api/v1/purchase/suppliers', { preHandler: read, schema: { tags, summary: 'Nhà cung cấp mua hàng: nợ, quá hạn, hạn mức, điều khoản, chính sách, hợp đồng, lần nhập gần nhất', querystring: z.object({ scope: z.enum(['active', 'all']).default('active'), asOf: day.optional() }) },
    handler: async (req) => { const a = authOf(req); return ok(await supplierList(db, a.tenantId, await ctxOf(a.tenantId), req.query.scope, req.query.asOf)); } });
  r.get('/api/v1/purchase/suppliers/:code', { preHandler: read, schema: { tags, summary: 'Hồ sơ một nhà cung cấp', params: z.object({ code: z.string().min(1) }) },
    handler: async (req) => { const a = authOf(req); return ok(await supplierProfile(db, a.tenantId, await ctxOf(a.tenantId), req.params.code)); } });

  // ---------------- Tệp đính kèm (hợp đồng, CO, CQ, báo giá, chứng từ) — lưu trên ổ dữ liệu ERP
  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — số phiếu dự kiến hiện trên form trước khi ghi (z=1: dải Z) (đóng góp)
  r.get('/api/v1/purchase/so-du-kien', { preHandler: read, schema: { tags, summary: 'Số phiếu mua dự kiến (số kế tiếp của dãy, chưa cấp); z=1 = dải Z (không hoá đơn / chờ hoá đơn)',
    querystring: z.object({ kind: z.string().max(32), docDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z: z.enum(['0', '1']).optional() }) },
    handler: async (req) => ok({ docNo: await soDuKien(db, authOf(req).tenantId, req.query.kind, req.query.docDate, req.query.z === '1') }) });
  // [2026-12-14 09:30 PM Nguyễn Văn Thủy] UXMH — phiếu trả tiền NCC mở lại: từng chứng từ mua đã / sẽ được trả, số còn nợ, phiếu trả khác cùng chứng từ (đóng góp)
  r.get('/api/v1/purchase/tra-tien/:id', { preHandler: read, schema: { tags, summary: 'Chi tiết phiếu trả tiền NCC: các chứng từ mua được trả (tổng nợ, còn nợ, số trả lần này, chiết khấu, phiếu trả khác)', params: idParamSchema },
    handler: async (req) => ok(await chiTietTraTien(db, authOf(req).tenantId, String(req.params.id))) });
  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — tồn theo phân kho của các mã trên phiếu mua, tách có hoá đơn / Z (cờ dòng sổ kho 0231) (đóng góp)
  r.get('/api/v1/purchase/ton-hoa-don', { preHandler: read, schema: { tags, summary: 'Tồn theo phân kho của các mã tại ngày: tổng và phần Z (chờ / không hoá đơn)',
    querystring: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), skus: z.string().max(20000), branchCodes: thamSoChiNhanh }) },
    // [2026-12-29 05:36 PM Nguyễn Văn Thủy] VFER-G3B — tồn chỉ tính kho của chi nhánh trong phạm vi người xem (đóng góp)
    handler: async (req) => {
      const cn = req.query.branchCodes;
      const skus = req.query.skus.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 2000);
      if (!skus.length) return ok([]);
      const r = await sql<{ sku: string; warehouse_code: string; ton: string; z: string }>`
        SELECT m.sku, m.warehouse_code, sum(m.qty)::text AS ton, COALESCE(sum(m.qty) FILTER (WHERE m.hoa_don IN ('cho_hoa_don', 'khong_hoa_don')), 0)::text AS z
          FROM inventory_movements m WHERE m.tenant_id = ${authOf(req).tenantId} AND m.sku = ANY(${skus}::text[]) AND m.doc_date <= ${req.query.date}::date
           ${cn?.length ? sql`AND m.branch_id IN (SELECT id FROM branches WHERE tenant_id = m.tenant_id AND code = ANY(${cn}::text[]))` : sql``}
         GROUP BY m.sku, m.warehouse_code`.execute(db);
      return ok(r.rows.map((x) => ({ sku: x.sku, warehouseCode: x.warehouse_code, ton: Number(x.ton), tonZ: Number(x.z) })));
    } });
  r.get('/api/v1/purchase/attachments', { preHandler: read, schema: { tags, summary: 'Tệp đính kèm của NCC / chứng từ / chính sách', querystring: attachmentOwner },
    handler: async (req) => ok({ files: await listAttachments(db, authOf(req).tenantId, req.query.ownerType, req.query.ownerId), kinds: ATTACHMENT_KINDS }) });
  r.get('/api/v1/purchase/attachments/:id/file', { preHandler: read, schema: { tags, summary: 'Tải nội dung tệp', params: idParamSchema },
    handler: async (req, reply) => {
      const f = await readAttachment(db, authOf(req).tenantId, req.params.id);
      return reply.header('content-type', f.mime).header('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.fileName)}`).send(f.data);
    } });

  // ---------------- Chính sách
  // [2026-12-12 12:30 AM Nguyễn Văn Thủy] SSCS — MH39 so sánh chính sách mua / bán giữa các chi nhánh, lọc nhãn (đóng góp)
  r.get('/api/v1/purchase/reports/policy-compare', {
    preHandler: read,
    schema: { tags, summary: 'So sánh chính sách mua / bán giữa các chi nhánh tại một ngày, lọc theo nhãn hàng',
      querystring: z.object({ side: z.enum(['purchase', 'sale']).default('purchase'), brand: z.string().trim().max(64).optional(), at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), branchCodes: thamSoChiNhanh }) },
    handler: async (req) => ok(await soSanhChinhSach(db, authOf(req).tenantId, { side: req.query.side, brand: req.query.brand || undefined, at: req.query.at ?? new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10), branchCodes: req.query.branchCodes })),
  });
  r.get('/api/v1/purchase/reports/promo-effect', { preHandler: read, // [2026-12-16 Nguyễn Văn Thủy] SSCS2 — MH39 thẻ Bán hàng (đóng góp)
    schema: { tags, summary: 'Hiệu quả một chương trình khuyến mại theo chi nhánh: doanh thu kỳ khuyến mại, kỳ gốc, chiết khấu đã giảm',
      querystring: z.object({ key: z.string().trim().min(1).max(200), kFrom: day, kTo: day, bFrom: day, bTo: day, branchCodes: thamSoChiNhanh }) },
    handler: async (req) => ok(await hieuQuaKhuyenMai(db, authOf(req).tenantId, req.query)) });
  r.get('/api/v1/purchase/reports/promo-compare', { preHandler: read, // [2026-12-16 Nguyễn Văn Thủy] SSCS2 — MH39 thẻ Bán hàng: mọi chương trình KM giao kỳ (đóng góp)
    schema: { tags, summary: 'So sánh hiệu quả các chương trình khuyến mại theo chi nhánh',
      querystring: z.object({ kmFrom: day, kmTo: day, baseFrom: day, baseTo: day, group: z.string().trim().max(4000).optional(), branchCodes: thamSoChiNhanh }) },
    handler: async (req) => ok(await soSanhKhuyenMai(db, authOf(req).tenantId, { ...req.query, group: req.query.group || undefined })) });
  // [2026-12-29 04:55 PM Nguyễn Văn Thủy] THANH-NUT-CHUNG — chính sách lọc theo chi nhánh áp (trống = mọi chi nhánh): người giao theo chi nhánh / vùng mở được MH11 (đóng góp)
  r.get('/api/v1/purchase/policies', { preHandler: read, schema: { tags, summary: 'Danh sách chính sách mua hàng (branchCodes: chỉ chính sách áp ở các chi nhánh này hoặc áp mọi chi nhánh)', querystring: z.object({ branchCodes: thamSoChiNhanh }) },
    handler: async (req) => { const ds = await listPolicies(db, authOf(req).tenantId); const cn = req.query.branchCodes; return ok(cn?.length ? ds.filter((p) => { const ap = scopeBranches(p.scope); return !ap.length || ap.some((c) => cn.includes(c)); }) : ds); } });
  // [2026-11-20 khanhtd] TRA-CUU — tra chính sách theo một mã (màn TC01 phân hệ Tra cứu): phiếu nhập giả một dòng, chạy đúng bộ máy phiếu nhập, chỉ đọc (đóng góp)
  r.get('/api/v1/purchase/policy-lookup', { preHandler: requirePermission(perm('mua-hang:policy-read')), schema: { tags,
    summary: 'Tra chính sách theo mã hàng: chính sách nào áp, bị chương trình áp riêng chặn, chưa đủ điều kiện, vì sao — tính bằng phiếu nhập giả một dòng (không lưu)',
    querystring: z.object({
      sku: z.string().trim().min(1).max(64),
      partnerCode: z.string().trim().max(64).optional().describe('Trống = NCC đầu tiên có chính sách / giá mua của mã'),
      qty: z.coerce.number().positive().max(1e9).optional().describe('Số lượng mua (mặc định 1)'),
      unit: z.string().trim().max(32).optional().describe('ĐVT (trống = ĐVT mua mặc định)'),
      price: z.coerce.number().min(0).max(1e12).optional().describe('Đơn giá (trống = giá mua của NCC còn hiệu lực)'),
      branchCode: z.string().trim().max(64).optional().describe('Chi nhánh nhập (chính sách khai theo chi nhánh chỉ khớp khi chọn)'),
      date: day.optional().describe('Ngày phiếu (mặc định hôm nay) — chính sách lấy bản có hiệu lực ngày này'),
    }) },
    handler: async (req) => ok(await traChinhSachTheoMa(db, authOf(req).tenantId, { ...req.query, date: req.query.date ?? today() })) });
  // [2026-11-07 09:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W1 (S031-5): các bản của một chính sách (sổ đăng ký 0079)
  r.get('/api/v1/purchase/policies/:id/versions', { preHandler: read, schema: { tags, summary: 'Các bản của chính sách mua hàng: nội dung, áp từ ngày, đến ngày, người phát hành, lý do', params: idParamSchema },
    handler: async (req) => ok(await policyVersions(db, authOf(req).tenantId, (req.params as { id: string }).id)) });

  // ---------------- Báo cáo
  r.get('/api/v1/purchase/credit', { preHandler: requirePermission(perm('mua-hang:credit-limit-read')), schema: { tags, summary: 'Hạn mức NCC / nhãn theo chi nhánh, chỉ tiêu cung ứng', querystring: z.object({ asOf: day.optional(), branchCodes: thamSoChiNhanh }) },
    handler: async (req) => { const a = authOf(req); return ok(await creditOverview(db, a.tenantId, await ctxOf(a.tenantId, req.query.branchCodes), req.query.asOf)); } });
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] báo cáo chính sách / giá theo hợp đồng (MH32, MH34) (đóng góp)
  const dsMa = z.string().optional().transform((v) => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : undefined));
  const kyBc = z.object({ from: day, to: day, partnerCode: z.string().optional(), contractCode: z.string().optional(), branchCodes: thamSoChiNhanh, warehouseCodes: dsMa });
  r.get('/api/v1/purchase/policy-execution', { preHandler: requirePermission(perm('mua-hang:contract-read')), schema: { tags, summary: 'Tình hình thực hiện chính sách mua hàng: doanh số đủ điều kiện, được hưởng, đã nhận, còn phải nhận (theo NCC / hợp đồng → chính sách → chứng từ). contractCode rỗng = ngoài hợp đồng', querystring: kyBc },
    handler: async (req) => { const a = authOf(req); return ok(await policyExecution(db, a.tenantId, await ctxOf(a.tenantId), req.query)); } });
  r.get('/api/v1/purchase/contract-prices', { preHandler: requirePermission(perm('mua-hang:contract-read')), schema: { tags, summary: 'Đối chiếu giá mua theo hợp đồng: giá thoả thuận ↔ giá trên phiếu nhập đã duyệt (chưa thuế), chênh lệch. contractCode rỗng = ngoài hợp đồng', querystring: kyBc },
    handler: async (req) => { const a = authOf(req); return ok(await contractPriceCheck(db, a.tenantId, await ctxOf(a.tenantId), req.query)); } });
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.3 tài liệu 30: rà soát phiếu mua theo quy tắc kiểm soát hợp đồng trước khi bật bắt buộc (MH36, chỉ đọc) (đóng góp)
  r.get('/api/v1/purchase/contract-audit', { preHandler: requirePermission(perm('mua-hang:contract-read')), schema: { tags, summary: 'Rà soát trước chuyển đổi: số phiếu mua vi phạm từng quy tắc kiểm soát hợp đồng (thiếu hợp đồng, phạm vi chi nhánh, đăng ký áp dụng, lệch giá, vượt hạn mức, đổi trả) + danh sách phiếu và nguyên nhân', querystring: kyBc },
    handler: async (req) => { const a = authOf(req); return ok(await contractAudit(db, a.tenantId, (await ctxOf(a.tenantId)).docs, (await loadSettings(db, a.tenantId)).controls ?? controlsOf({}), req.query)); } });
  // [2026-11-29 08:30 PM Nguyễn Văn Thủy] HD — GĐ7 tài liệu 30: thực hiện theo đơn vị đăng ký + danh sách chờ duyệt (đóng góp)
  // [2026-11-29 11:30 PM Nguyễn Văn Thủy] HD — GĐ10: NCC nội bộ không bắt chọn hợp đồng trên phiếu (đóng góp)
  // [2026-11-30 01:30 AM Nguyễn Văn Thủy] HD — GĐ12: màn chi nhánh — hợp đồng HO áp cho chi nhánh, đăng ký + số liệu + chính sách CỦA CHI NHÁNH ĐÓ (lọc theo phạm vi chi nhánh) (đóng góp)
  r.get('/api/v1/purchase/branch-contracts', { preHandler: requirePermission(perm('mua-hang:contract-read')), schema: { tags, summary: 'Hợp đồng mua đang hiệu lực áp cho một chi nhánh: đăng ký áp dụng, đã nhận / còn nợ trong năm, chính sách chung / của chi nhánh / chi nhánh khác đã khai (không trả hạn mức, công nợ của chi nhánh khác)', querystring: z.object({ branchCode: z.string().min(1).max(64), asOf: day.optional() }) },
    handler: async (req) => { const a = authOf(req); const d = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10); return ok(await branchContracts(db, a.tenantId, await ctxOf(a.tenantId), req.query.branchCode, req.query.asOf ?? d)); } });
  r.get('/api/v1/purchase/internal-partner/:code', { preHandler: read, schema: { tags, summary: 'NCC có phải nội bộ (chi nhánh / đơn vị cùng công ty: loại Nội bộ hoặc MST cùng gốc) — phiếu nội bộ không cần hợp đồng', params: z.object({ code: z.string().min(1) }) },
    handler: async (req) => { const a = authOf(req); return ok({ internal: (await internalPartners(db, a.tenantId, [req.params.code])).has(req.params.code) }); } });
  // [2026-12-12 10:00 AM Nguyễn Văn Thủy] BGM — giá mua nội bộ (đơn vị nội bộ + giá nhập nội bộ gần nhất) để so với giá NCC ở Bảng giá mua (đóng góp)
  r.get('/api/v1/purchase/internal-prices', { preHandler: read, schema: { tags, summary: 'Giá mua nội bộ: đơn vị nội bộ và giá nhập gần nhất (chưa thuế, sau CK dòng) theo mã × đơn vị nội bộ × chi nhánh nhận — so với giá NCC (MH38)' },
    handler: async (req) => ok(await (await import('./gia-noi-bo.js')).giaMuaNoiBo(db, authOf(req).tenantId)) });
  r.get('/api/v1/purchase/contract-execution-units', { preHandler: requirePermission(perm('mua-hang:contract-read')), schema: { tags, summary: 'Thực hiện hợp đồng theo đơn vị đăng ký: khung đăng ký (phân bổ, hạn mức, hạn TT, chính sách) và số thực hiện (đã đặt / nhận / trả, còn nợ) — so sánh giữa chi nhánh', querystring: kyBc },
    handler: async (req) => { const a = authOf(req); return ok(await contractExecutionByUnit(db, a.tenantId, await ctxOf(a.tenantId), req.query)); } });
  // [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — tiến độ hợp đồng theo kế hoạch tháng / quý: năm = năm của ngày "đến", kế hoạch đến ngày đó, tách theo đơn vị (đóng góp)
  r.get('/api/v1/purchase/contract-progress', { preHandler: requirePermission(perm('mua-hang:contract-read')), schema: { tags, summary: 'Tiến độ hợp đồng mua: kế hoạch năm theo kỳ, kế hoạch đến ngày, thực hiện (nhập − trả, chưa thuế), đánh giá chậm / đúng / vượt, theo đơn vị', querystring: kyBc },
    handler: async (req) => { const a = authOf(req); const q = req.query; return ok(await contractProgress(db, a.tenantId, await ctxOf(a.tenantId), { nam: Number(q.to.slice(0, 4)), asOf: q.to, partnerCode: q.partnerCode, contractCode: q.contractCode, branchCodes: q.branchCodes })); } });
  r.get('/api/v1/purchase/contract-pending', { preHandler: requirePermission(perm('mua-hang:contract-read')), schema: { tags, summary: 'Hợp đồng, phụ lục, đăng ký áp dụng đang chờ duyệt' },
    handler: async (req) => ok(await contractPendingList(db, authOf(req).tenantId)) });
  r.get('/api/v1/purchase/contract-execution', { preHandler: requirePermission(perm('mua-hang:contract-read')), schema: { tags, summary: 'Tình hình thực hiện hợp đồng mua: đã đặt (đơn) · đã nhận (phiếu nhập − trả) · đã nhận hoá đơn (hoá đơn NCC đính vào phiếu) · đã thanh toán · còn phải trả (sổ công nợ); dòng không theo hợp đồng theo NCC', querystring: kyBc },
    handler: async (req) => { const a = authOf(req); return ok(await contractExecution(db, a.tenantId, await ctxOf(a.tenantId), req.query)); } });
  r.get('/api/v1/purchase/due', { preHandler: read, schema: { tags, summary: 'Khoản phải trả NCC đang mở, từng đợt, tuổi nợ', querystring: z.object({ partnerCode: z.string().optional(), asOf: day.optional(), branchCodes: thamSoChiNhanh }) },
    handler: async (req) => { const a = authOf(req); return ok(await dueList(db, a.tenantId, await ctxOf(a.tenantId, req.query.branchCodes), req.query)); } });
  r.get('/api/v1/purchase/price-history/:sku', { preHandler: read, schema: { tags, summary: 'Các lần nhập gần nhất của một mã (đơn giá thực tế sau CK, mọi nguồn nhập)', params: z.object({ sku: z.string().min(1) }), querystring: z.object({ asOf: day.optional(), limit: z.coerce.number().int().min(1).max(50).default(10) }) },
    handler: async (req) => { const a = authOf(req); return ok(await priceHistory(db, a.tenantId, req.params.sku, req.query.asOf ?? '9999-12-31', undefined, req.query.limit)); } });
  r.get('/api/v1/purchase/lots', { preHandler: requirePermission(perm('mua-hang:lot-expiry-read')), schema: { tags, summary: 'Tồn theo lô / hạn dùng (FEFO)', querystring: z.object({ asOf: day.optional(), branchCodes: thamSoChiNhanh }) },
    handler: async (req) => { const a = authOf(req); return ok(await lotStock(db, a.tenantId, await ctxOf(a.tenantId, req.query.branchCodes), req.query.asOf)); } });
  r.get('/api/v1/purchase/gifts', { preHandler: requirePermission(perm('mua-hang:gift-read')), schema: { tags, summary: 'Nhập - xuất - tồn quà theo kỳ, ngân sách chương trình', querystring: z.object({ from: day.optional(), to: day.optional(), branchCodes: thamSoChiNhanh }) },
    handler: async (req) => ok(giftLedger(await ctxOf(authOf(req).tenantId, req.query.branchCodes), req.query)) });
  r.get('/api/v1/purchase/order-reconcile', { preHandler: requirePermission(perm('mua-hang:order-match-read')), schema: { tags, summary: 'Đối chiếu đơn đặt ↔ phiếu nhập theo mã (đặt / nhận / chờ / chênh / lệch giá / ngoài đơn / đổi mã) + phiếu nhập ngoài đơn', querystring: z.object({ from: day.optional(), to: day.optional(), partnerCode: z.string().max(64).optional(), branchCode: z.string().max(64).optional() }) },
    handler: async (req) => { const a = authOf(req); return ok(await orderReconcileReport(db, a.tenantId, await ctxOf(a.tenantId), req.query)); } });
  // [2026-12-23 11:50 PM Nguyễn Văn Thủy] BL-09 — so bốn bên: đặt / nhận / hoá đơn / trả tiền, phần khớp, phần chờ chốt, nơi ghi tồn; vai kho thấy lượng, không thấy giá (đóng góp)
  r.get('/api/v1/purchase/order-four-way', { preHandler: requirePermission(perm('mua-hang:order-match-read')), schema: { tags, summary: 'So bốn bên của đơn đặt (đặt, nhận, hoá đơn, trả tiền), phần khớp, phần chờ chốt, nơi ghi tồn, giá nhập gồm cước — giá che khi thiếu kho:stock-value-read', querystring: z.object({ orderId: z.string().regex(/^[1-9][0-9]*$/).optional(), from: day.optional(), to: day.optional(), partnerCode: z.string().max(64).optional(), branchCode: z.string().max(64).optional() }) },
    handler: async (req) => { const a = authOf(req); const v = await soBonBen(db, a.tenantId, await ctxOf(a.tenantId), req.query);
      const m = maskFields(v, Object.fromEntries(COT_GIA_BON_BEN.map((k) => [k, perm('kho:stock-value-read')])), { can: (p) => a.permissions.has(p) });
      return ok({ ...m.value, masked: m.masked }); } });
  const codes = z.string().optional().transform((v) => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : undefined));
  r.get('/api/v1/purchase/stock-ledger', { preHandler: requirePermission(perm('mua-hang:stock-ledger-read')), schema: { tags, summary: 'Sổ kho theo mặt hàng: tồn đầu, nhập, nhập lại, nhập / xuất nội bộ, xuất bán, xuất trả, xuất điều chỉnh, SL điều chỉnh ±, khác, tồn cuối', querystring: z.object({ from: day, to: day, branchCodes: codes, warehouseCodes: codes, search: z.string().optional() }) },
    handler: async (req) => ok(await stockLedgerBySku(db, authOf(req).tenantId, req.query)) });
  r.get('/api/v1/purchase/stock-on-hand', { preHandler: requirePermission(perm('mua-hang:stock-read')), schema: { tags, summary: 'Tồn kho theo mặt hàng theo kho: số lượng, đơn giá, thành tiền, đi đường, tồn max / min, SL cần nhập', querystring: z.object({ to: day, branchCodes: codes, warehouseCodes: codes, search: z.string().optional() }) },
    handler: async (req) => ok(await stockOnHandBySku(db, authOf(req).tenantId, req.query)) });
  r.get('/api/v1/purchase/summary', { preHandler: read, schema: { tags, summary: 'Tổng hợp mua hàng theo NCC / nhãn / ngành / nhóm / mã / chi nhánh', querystring: z.object({ from: day, to: day, groupBy: z.enum(['partner', 'brand', 'industry', 'group', 'sku', 'branch']).default('sku'), branchCodes: thamSoChiNhanh }) },
    handler: async (req) => { const a = authOf(req); return ok(await purchaseSummary(db, a.tenantId, await ctxOf(a.tenantId), req.query)); } });
  r.get('/api/v1/purchase/rebates/overview', { preHandler: requirePermission(perm('mua-hang:rebate-read')), schema: { tags, summary: 'Tổng hợp thưởng mọi chính sách trong kỳ', querystring: z.object({ month: z.string().regex(/^\d{4}-\d{2}$/), branchCodes: thamSoChiNhanh }) },
    handler: async (req) => { const a = authOf(req); return ok(await rebateOverview(db, a.tenantId, await ctxOf(a.tenantId, req.query.branchCodes), req.query.month)); } });
  // [2026-12-27 07:45 AM Nguyễn Văn Thủy] HT12-CHUAN — màn MH07 gác ở máy chủ: phân bổ / giá vốn thực tế theo quyền của màn (gồm người đọc chứng từ) (đóng góp)
  r.get('/api/v1/purchase/allocations/:id', { preHandler: requirePermission(perm('mua-hang:cost-allocation-read')), schema: { tags, summary: 'Phân bổ phiếu chi phí vào phiếu nhập', params: idParamSchema, querystring: z.object({ basis: z.enum(['value', 'qty']).optional() }) },
    handler: async (req) => ok(costAllocation(await ctxOf(authOf(req).tenantId), req.params.id, req.query.basis)) });
  r.get('/api/v1/purchase/real-cost/:id', { preHandler: requirePermission(perm('mua-hang:cost-allocation-read')), schema: { tags, summary: 'Giá vốn thực tế từng mã của phiếu nhập', params: idParamSchema }, handler: async (req) => ok(await realCost(db, authOf(req).tenantId, await ctxOf(authOf(req).tenantId), req.params.id)) });
  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] nháp lỗi còn chờ sửa: bản mới nhất của mỗi phiếu, bỏ phiếu đã ghi được / đã bỏ (90 ngày gần nhất) (đóng góp)
  // [2026-12-29 04:55 PM Nguyễn Văn Thủy] THANH-NUT-CHUNG — nháp lỗi lọc theo chi nhánh của phiếu (đóng góp)
  r.get('/api/v1/purchase/save-failed', { preHandler: read, schema: { tags, summary: 'Nháp lỗi chờ sửa (phiếu không ghi được), mới nhất trước', querystring: z.object({ branchCodes: thamSoChiNhanh }) }, handler: async (req) => {
    const cn = req.query.branchCodes;
    const from = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);
    const rows = await readLog(authOf(req).tenantId, { from });
    const xong = new Map<string, string>();
    for (const x of rows) if (x.event === 'luu_loi_xong') { const k = String(x.data.key ?? ''); if (!xong.has(k)) xong.set(k, x.ts); }
    const out = new Map<string, unknown>();
    for (const x of rows) {
      if (x.event !== 'luu_loi') continue;
      const k = String(x.data.key ?? '');
      if (out.has(k) || (xong.get(k) ?? '') >= x.ts) continue;
      if (cn?.length && !cn.includes(String(x.data.branchCode ?? ''))) continue;
      out.set(k, { key: k, ts: x.ts, user: x.user, docNo: x.docNo, action: x.data.action, kind: x.data.kind, partnerCode: x.data.partnerCode, branchCode: x.data.branchCode, error: x.data.error, doc: x.data.doc });
    }
    return ok([...out.values()]);
  } });
  r.get('/api/v1/purchase/logs', { preHandler: read, schema: { tags, summary: 'Nhật ký mua hàng (JSONL)', querystring: z.object({ event: z.string().optional(), from: z.string().optional(), to: z.string().optional(), docNo: z.string().optional(), partnerCode: z.string().optional(), sku: z.string().optional(), contractCode: z.string().optional().describe('Nhật ký một hợp đồng: ghi hợp đồng, giá mua, chính sách thuộc hợp đồng'), branchCodes: thamSoChiNhanh }) },
    handler: async (req) => {
      const q = req.query;
      // docNo: số phiếu / mã chính sách (lịch sử một phiếu, một chính sách); partnerCode: mọi việc của một NCC.
      // [2026-11-19 12:00 AM Nguyễn Văn Thủy] contractCode: mọi việc của một hợp đồng (đóng góp)
      const ofContract = (r: { docNo: string; event: string; data: Record<string, unknown> }) => { const d = r.data as { contractCode?: string; contractCodes?: string[]; scope?: { contractCode?: string } };
        return ((r.event === 'contract_saved' || (r.event === 'attachment_added' && (r.data as { ownerType?: string }).ownerType === 'contract')) && r.docNo === q.contractCode) || d.contractCode === q.contractCode || d.scope?.contractCode === q.contractCode || (d.contractCodes ?? []).includes(q.contractCode!); };
      // [2026-12-29 05:36 PM Nguyễn Văn Thủy] VFER-G3B — nhật ký không ghi chi nhánh: ẩn dòng của phiếu ngoài phạm vi người xem; dòng chính sách / hợp đồng (dùng chung) vẫn hiện (đóng góp)
      const cn = q.branchCodes;
      const ngoai = cn?.length ? new Set((await db.selectFrom('purchase_documents').select(['doc_no', 'branch_code']).where('tenant_id', '=', authOf(req).tenantId).execute()).filter((x) => !cn.includes(x.branch_code)).map((x) => x.doc_no)) : null;
      const rows = (await readLog(authOf(req).tenantId, q)).filter((r) => (!ngoai || !ngoai.has(r.docNo)) && (!q.contractCode || ofContract(r)) && (!q.docNo || r.docNo === q.docNo) && (!q.partnerCode || (r.data as { partnerCode?: string })?.partnerCode === q.partnerCode)
        // sku: lịch sử giá NCC của một mã (bản ghi cũ không có skus thì dò theo dòng tóm tắt).
        && (!q.sku || ((r.data as { skus?: string[] }).skus ?? ((r.data as { rows?: string[] }).rows ?? []).map((x) => String(x).split(' ')[0])).includes(q.sku)));
      return ok(rows);
    } });
  // Mặt hàng & giá mua của NCC (một nơi: hồ sơ NCC và form mặt hàng cùng dùng).
  // [2026-11-18 12:00 AM Nguyễn Văn Thủy] Hợp đồng mua hàng (0163): danh sách, chi tiết (giá, chính sách, chứng từ), công nợ theo hợp đồng (đóng góp)
  r.get('/api/v1/purchase/contract-term-templates', { preHandler: read, schema: { tags, summary: 'Danh mục mẫu điều khoản bổ sung hợp đồng (mã, tiêu đề, nội dung mặc định, đang dùng)' }, // [2026-12-16 Nguyễn Văn Thủy] HD-DK (đóng góp)
    handler: async (req) => ok(await dsMauDieuKhoan(db, authOf(req).tenantId)) });
  r.get('/api/v1/purchase/contracts', { preHandler: read, schema: { tags, summary: 'Hợp đồng mua hàng (Danh mục hợp đồng loại NCC hàng hoá): trạng thái, số giá / chính sách / chứng từ thuộc hợp đồng, đã mua, nợ còn lại', querystring: z.object({ partnerCode: z.string().max(64).optional(), asOf: day.optional(), type: z.string().max(64).optional() }) },
    // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ2 tài liệu 30: type=all mọi loại hợp đồng, type=<mã loại> một loại; không truyền = hợp đồng mua (như cũ) (đóng góp)
    handler: async (req) => { const a = authOf(req); const ctx = await ctxOf(a.tenantId); const t = req.query.type; return ok(await listContracts(db, a.tenantId, { partnerCode: req.query.partnerCode, types: t === 'all' ? ['*'] : t === 'purchase' ? (await purchaseContractTypes(db, a.tenantId)).all : t ? [t] : undefined, asOf: req.query.asOf ?? today(), docs: ctx.docs, policies: ctx.policies })); } });
  r.get('/api/v1/purchase/contracts/detail', { preHandler: read, schema: { tags, summary: 'Một hợp đồng mua + bảng giá mua, chính sách, chứng từ thuộc hợp đồng', querystring: z.object({ code: z.string().min(1).max(64) }) },
    handler: async (req) => { const a = authOf(req); const ctx = await ctxOf(a.tenantId); return ok(await contractDetail(db, a.tenantId, req.query.code, { asOf: today(), docs: ctx.docs, policies: ctx.policies })); } });
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ4 tài liệu 30: phụ lục của một hợp đồng + danh sách trường điều chỉnh được (đóng góp)
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ5 tài liệu 30: đăng ký áp dụng — theo hợp đồng hoặc theo đơn vị; người bị giới hạn chi nhánh chỉ thấy đơn vị của mình (đóng góp)
  r.get('/api/v1/purchase/contract-applications', { preHandler: read, schema: { tags, summary: 'Đăng ký áp dụng hợp đồng của đơn vị (theo hợp đồng / đơn vị / trạng thái)', querystring: z.object({ contractCode: z.string().max(64).optional(), branchCode: z.string().max(64).optional(), status: z.string().max(20).optional() }) },
    handler: async (req) => {
      const a = authOf(req);
      const scope = (a as { branchScope?: readonly string[] | null }).branchScope ?? null;
      const branches = req.query.branchCode ? [req.query.branchCode].filter((c) => !scope || scope.includes(c)) : scope;
      return ok({ rows: await listApplications(db, a.tenantId, { contractCode: req.query.contractCode, branchCodes: branches, status: req.query.status }), periods: PURCHASE_PERIODS });
    } });
  r.get('/api/v1/purchase/contracts/appendices', { preHandler: read, schema: { tags, summary: 'Phụ lục / điều chỉnh của một hợp đồng (mới nhất trước) + trường điều chỉnh được', querystring: z.object({ code: z.string().min(1).max(64) }) },
    handler: async (req) => ok({ rows: await listAppendices(db, authOf(req).tenantId, req.query.code), fields: APPENDIX_FIELDS, kinds: APPENDIX_KINDS }) });
  r.get('/api/v1/purchase/contract-debts', { preHandler: read, schema: { tags, summary: 'Công nợ phải trả theo hợp đồng (sổ TK 331 có mã hợp đồng): tổng hợp đầu kỳ / phát sinh / cuối kỳ; chi tiết từng bút toán, số dư luỹ kế', querystring: z.object({ from: day, to: day, partnerCode: z.string().max(64).optional(), contractCode: z.string().max(64).optional(), detail: z.coerce.boolean().default(false), branchCodes: thamSoChiNhanh }) },
    handler: async (req) => ok(await contractDebts(db, authOf(req).tenantId, req.query)) });

  // [2026-12-02 07:00 PM Nguyễn Văn Thủy] HD — tài liệu 33: phiên bản bảng giá mua (sổ chứng từ pricing.price_list, 0198) (đóng góp)
  const bangGiaQ = z.object({ partnerCode: z.string().max(64).optional(), contractCode: z.string().max(64).optional() });
  r.get('/api/v1/purchase/price-lists/versions', { preHandler: read, schema: { tags, summary: 'Các bản của bảng giá mua (NCC × hợp đồng), mới trước, kèm số dòng thêm / bỏ / đổi so với bản trước', querystring: bangGiaQ },
    handler: async (req) => ok(await dsBanBangGia(db, authOf(req).tenantId, req.query)) });
  r.get('/api/v1/purchase/price-lists/version', { preHandler: read, schema: { tags, summary: 'Một bản của bảng giá mua: mọi dòng + dòng đổi so với bản trước', querystring: bangGiaQ.extend({ version: z.coerce.number().int().min(1) }) },
    handler: async (req) => ok(await chiTietBanBangGia(db, authOf(req).tenantId, req.query)) });

  r.get('/api/v1/purchase/supplier-products', { preHandler: read, schema: { tags, summary: 'Mặt hàng & giá mua: theo NCC (kèm giá chung nếu withGeneral=1) hoặc theo mã; units=1 trả kèm ĐVT các mã', querystring: z.object({ partnerCode: z.string().optional(), sku: z.string().optional(), withGeneral: z.coerce.boolean().optional(), all: z.coerce.boolean().optional() }) },
    handler: async (req) => {
      const a = authOf(req);
      const rows = await listSupplierProducts(db, a.tenantId, req.query);
      return ok({ rows, units: await unitsOf(db, a.tenantId, rows.map((r) => r.sku).concat(req.query.sku ? [req.query.sku] : [])) });
    } });
  r.get('/api/v1/purchase/suppliers/:code/brands', { preHandler: read, schema: { tags, summary: 'Các nhãn hàng NCC bán (suy từ mặt hàng NCC bán / đã nhập, nhãn theo danh mục mặt hàng) — gợi ý khi lập chính sách', params: z.object({ code: z.string().min(1).max(64) }) },
    handler: async (req) => ok(await supplierBrandList(db, authOf(req).tenantId, req.params.code)) });
  r.get('/api/v1/purchase/product-cost/:sku', { preHandler: read, schema: { tags, summary: 'Giá vốn của một mã theo ĐVT nhỏ nhất: bình quân tháng gần nhất + tạm tính theo tồn hiện tại', params: z.object({ sku: z.string().min(1).max(64) }) },
    handler: async (req) => ok(await productCost(db, authOf(req).tenantId, req.params.sku)) });
  r.get('/api/v1/purchase/units', { preHandler: read, schema: { tags, summary: 'ĐVT của các mã (tỉ lệ, bán chính, mua mặc định)', querystring: z.object({ skus: z.string() }) },
    handler: async (req) => ok(await unitsOf(db, authOf(req).tenantId, req.query.skus.split(',').map((x) => x.trim()))) });
  r.get('/api/v1/purchase/db-schema', { preHandler: read, schema: { tags, summary: 'Cấu trúc CSDL phân hệ Mua hàng đọc thẳng từ PostgreSQL: bảng, cột, chú thích, chỉ mục, trigger, số dòng' },
    handler: async (req) => ok(await purchaseSchema(db, authOf(req).tenantId)) });
  r.get('/api/v1/purchase/todo', { preHandler: read, schema: { tags, summary: 'Việc cần làm + số chứng từ theo loại (trang Quy trình)', querystring: z.object({ asOf: day.optional(), branchCodes: thamSoChiNhanh }) },
    // [2026-12-29 05:21 PM Nguyễn Văn Thủy] VFER G3b — việc cần làm chỉ đếm chứng từ của chi nhánh trong phạm vi người xem (tầng quyền chi nhánh ép branchCodes) (đóng góp)
    handler: async (req) => { const a = authOf(req); return ok(await purchaseTodo(db, a.tenantId, await ctxOf(a.tenantId, req.query.branchCodes), req.query.asOf)); } });
  r.get('/api/v1/purchase/scenarios', { preHandler: read, schema: { tags, summary: '25 tình huống của tài liệu yêu cầu — phép thử công thức' }, handler: async () => ok(runScenarios().map(({ actual: _a, ...x }) => x)) });

  // ---------------- Cài đặt, dữ liệu mẫu
  r.get('/api/v1/purchase/settings', { preHandler: read, schema: { tags, summary: 'Cài đặt mua hàng: ngày nghỉ, số dư nhãn đầu kỳ, tài khoản' },
    handler: async (req) => { const a = authOf(req); const s = await loadSettings(db, a.tenantId); return ok({ ...s, approval: caiDatDuyet(s.approval), resolvedAccounts: await resolveAccounts(db, a.tenantId, s), controlRules: Object.fromEntries(Object.entries(CONTROL_RULES).map(([k, r]) => [k, r.label])), controlLevels: CONTROL_LEVELS }); } });
  r.get('/api/v1/purchase/variants', { preHandler: read, schema: { tags, summary: 'Biến thể mặt hàng (MH26): đuôi mã, số mã con, đuôi nào tách riêng khi phân tích đặt hàng' },
    handler: async (req) => ok(await variantOverview(db, authOf(req).tenantId)) });
  // @bizcity-route: công cụ dữ liệu tình huống (cần mật khẩu) — dựng / xoá từng tình huống bằng service ghi sổ, mỗi tình huống một giao dịch, cố ý bỏ qua lỗi từng phần
  r.post('/api/v1/purchase/demo/seed', { preHandler: settings, schema: { tags, summary: 'Nạp dữ liệu tình huống (25 tình huống + ví dụ bổ sung) vào sổ thật — cần mật khẩu; reset = xoá bản cũ rồi nạp', body: seedBody },
    handler: async (req) => { await checkSeedPassword(authOf(req).tenantId, req.body?.password); return ok(await seedDemo(authOf(req), { reset: req.body?.reset, mode: req.body?.mode })); } });
  // @bizcity-route: công cụ dữ liệu tình huống (cần mật khẩu) — dựng / xoá từng tình huống bằng service ghi sổ, mỗi tình huống một giao dịch, cố ý bỏ qua lỗi từng phần
  r.post('/api/v1/purchase/demo/warehouses', { preHandler: settings, schema: { tags, summary: 'Thêm kho mặc định cho chi nhánh mẫu chưa có kho (CN-NA, CN-ND, CN-PT, CN-HCM) — không sửa phiếu; cần mật khẩu', body: seedBody },
    handler: async (req) => { await checkSeedPassword(authOf(req).tenantId, req.body?.password); return ok(await ensureDemoWarehouses(authOf(req))); } });
  // @bizcity-route: công cụ dữ liệu tình huống (cần mật khẩu) — dựng / xoá từng tình huống bằng service ghi sổ, mỗi tình huống một giao dịch, cố ý bỏ qua lỗi từng phần
  r.post('/api/v1/purchase/demo/clear', { preHandler: settings, schema: { tags, summary: 'Xoá dữ liệu tình huống (đảo bút toán đã ghi) — cần mật khẩu', body: seedBody },
    handler: async (req) => { await checkSeedPassword(authOf(req).tenantId, req.body?.password); return ok(await clearDemo(authOf(req))); } });
  mountActions(app, routesTsWriteActions);
  mountActions(app, routesWriteActions);
}

// [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): route ghi qua defineAction — quyền, kiểm input, idempotency, giao dịch, bằng chứng do runtime; đường dẫn / thân yêu cầu / mã 201 như cũ.
// Mã cũ trong handler chạy trong giao dịch của action (sameTx); service tự mở giao dịch có bản *In.
const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);

export const routesTsWriteActions: AnyActionDef[] = [
  defineAction({
    id: 'mua-hang.purchase.document-upsert', title: 'Sửa chứng từ nháp / chờ duyệt', tags,
    get permission() { return perm('mua-hang:document-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: idParamSchema.passthrough(), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/purchase/documents/:id' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: (ctx, input) => {
      const { id, ...reqBody } = input;
      return purchaseService.saveIn(ctx.data.tx, ctx.legacyAuth, reqBody, id);
    },
  }),
  defineAction({
    id: 'mua-hang.purchase.analyze', title: 'Chạy bộ máy cho phiếu đang nhập: tiền, hạn, cảnh báo, hạn mức, giá mua, bút toán xem trước', tags,
    get permission() { return perm('mua-hang:document-read'); }, effect: 'read', idempotency: 'none',
    input: z.object({}).passthrough(), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/analyze' }, mcp: false, ai: 'read' },
    handler: (ctx, input) => purchaseService.analyzeIn(ctx.data.tx, ctx.legacyAuth, input),
  }),
  // [2026-12-13 Nguyễn Văn Thủy] MH — tồn từng mã × kho của chi nhánh phiếu: trước / phiếu / sau khi ghi sổ, thấp nhất từ ngày hạch toán (cảnh báo âm khi Ghi sổ) (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.ton-sau-ghi', title: 'Tồn trước / sau khi ghi sổ phiếu đang nhập (kho của chi nhánh phiếu); id có thì bỏ phần phiếu đang trong sổ', tags,
    get permission() { return perm('mua-hang:document-read'); }, effect: 'read', idempotency: 'none',
    input: z.object({}).passthrough(), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/ton-sau-ghi' }, mcp: false, ai: 'read' },
    handler: async (ctx, input) => {
      const b = input as Record<string, unknown> & { id?: string };
      const tenantId = ctx.legacyAuth.tenantId;
      let ev: string[] = [];
      if (b.id && /^\d+$/.test(String(b.id))) {
        const row = await ctx.data.tx.selectFrom('purchase_documents').select('links').where('tenant_id', '=', tenantId).where('id', '=', String(b.id)).executeTakeFirst();
        ev = ((row?.links ?? []) as { eventId?: string }[]).map((l) => String(l.eventId ?? '')).filter(Boolean);
      }
      // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — phiếu điều chỉnh: phiếu cũ sẽ bị đảo khi ghi sổ → tồn "trước" bỏ cả phần của phiếu cũ (không cộng hai lần) (đóng góp)
      const dcId = String((b.adjustOf as { id?: unknown } | undefined)?.id ?? '');
      if (/^\d+$/.test(dcId)) {
        const goc = await ctx.data.tx.selectFrom('purchase_documents').select(['links', 'status']).where('tenant_id', '=', tenantId).where('id', '=', dcId).executeTakeFirst();
        if (goc?.status === 'approved') ev.push(...((goc.links ?? []) as { eventId?: string }[]).map((l) => String(l.eventId ?? '')).filter(Boolean));
      }
      return tonSauGhi(ctx.data.tx, tenantId, b as never, ev);
    },
  }),
  defineAction({
    id: 'mua-hang.purchase.documents-submit', title: 'Gửi duyệt', tags,
    get permission() { return perm('mua-hang:document-submit'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents/:id/submit' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: (ctx, input) => purchaseService.submitIn(ctx.data.tx, ctx.legacyAuth, input.id),
  }),
  // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — một lệnh cho các bước duyệt trước ghi sổ (kiểm đơn, chuyển GĐCN, xác nhận nhận hàng, kiểm hoá đơn) — [2026-12-30 10:52 AM Nguyễn Văn Thủy] VFER-D1: bỏ trả lại;
  //   quyền đích danh của bước + vai trò nền kiểm trong service (duyet-nhieu-cap.ts) — lệnh chỉ cần xem được chứng từ (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.documents-step', title: 'Bước duyệt chứng từ mua (kiểm, chuyển GĐCN, nhận hàng, kiểm hoá đơn)', tags,
    get permission() { return perm('mua-hang:document-read'); }, effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'natural',
    input: idParamSchema.extend({ action: z.enum(['check', 'escalate', 'confirm', 'invoice-check', 'khau']) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents/:id/step' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => { await gheToiNoi(ctx, perm('mua-hang:document-read'), false); return purchaseService.stepIn(ctx.data.tx, ctx.legacyAuth, input.id, input.action); },
  }),
  defineAction({
    id: 'mua-hang.purchase.documents-approve', title: 'Duyệt = ghi sổ (409 nếu còn cảnh báo chặn)', tags,
    // [2026-11-10 10:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — S029-25 đợt 1 (RV-R1-11, DOCUMENT 1.4.0 §5.1, R-WF-17): duyệt = ghi sổ → sideEffects có 'ledger' (SC-ACT-2, STD-ACT-9)
    get permission() { return perm('mua-hang:document-approve'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents/:id/approve' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => theDaGhiSo(ctx, await purchaseService.approveIn(ctx.data.tx, ctx.legacyAuth, input.id)),
  }),
  defineAction({
    id: 'mua-hang.purchase.documents-override', title: 'Duyệt ngoại lệ vượt hạn mức (bắt buộc lý do)', tags,
    // [2026-11-10 10:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — S029-25 đợt 1 (RV-R1-11, DOCUMENT 1.4.0 §5.1, R-WF-17): duyệt = ghi sổ → sideEffects có 'ledger' (SC-ACT-2, STD-ACT-9)
    get permission() { return perm('mua-hang:document-approve-exception'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    input: (z.object({ reason: z.string().trim().min(3, 'Ghi lý do duyệt ngoại lệ') })).merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents/:id/override' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: (ctx, input) => {
      const { id, ...reqBody } = input;
      return purchaseService.approveIn(ctx.data.tx, ctx.legacyAuth, id, { reason: reqBody.reason }).then((d) => theDaGhiSo(ctx, d));
    },
  }),
  defineAction({
    id: 'mua-hang.purchase.documents-review-outside', title: 'Rà soát phiếu nhập ngoài đơn đã duyệt (ghi người, lúc, ghi chú)', tags,
    get permission() { return perm('mua-hang:document-approve-exception'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: (z.object({ note: z.string().trim().max(500).default('') })).merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents/:id/review-outside' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: (ctx, input) => {
      const { id, ...reqBody } = input;
      return purchaseService.reviewOutsideIn(ctx.data.tx, ctx.legacyAuth, id, reqBody.note);
    },
  }),
  defineAction({
    id: 'mua-hang.purchase.documents-cancel', title: 'Xoá chứng từ chưa duyệt cuối (giữ tên cũ cancel; đã duyệt cuối không huỷ, không xoá)', tags,
    get permission() { return perm('mua-hang:document-cancel'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    input: idParamSchema.extend({ reason: z.string().trim().max(500).optional() }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents/:id/cancel' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    // [2026-12-30 10:52 AM Nguyễn Văn Thủy] VFER-D1 — không còn Huỷ: lệnh cũ làm như Xoá (chỉ khi chưa duyệt cuối, xoá mềm còn dấu vết) (đóng góp)
    handler: (ctx, input) => purchaseService.xoaIn(ctx.data.tx, ctx.legacyAuth, input.id),
  }),
  // [2026-12-30 10:52 AM Nguyễn Văn Thủy] VFER-D1 — sửa ghi chú kể cả khi đã ghi sổ (thông tin phụ, không đổi số liệu / sổ / quy trình duyệt) (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.documents-ghi-chu', title: 'Sửa ghi chú chứng từ (được cả khi đã ghi sổ)', tags,
    get permission() { return perm('mua-hang:document-update'); }, effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'natural', errors: ['CONFLICT', 'NOT_FOUND'],
    input: idParamSchema.extend({ note: z.string().max(1000) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents/:id/ghi-chu' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: (ctx, input) => purchaseService.ghiChuIn(ctx.data.tx, ctx.legacyAuth, input.id, input.note),
  }),
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — Xoá chứng từ chưa ghi sổ (mềm: Đã huỷ + dấu đã xoá) (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.documents-xoa', title: 'Xoá chứng từ chưa duyệt cuối (xoá mềm: còn ở sổ chứng từ, ghi người / giờ xoá)', tags,
    get permission() { return perm('mua-hang:document-cancel'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural', errors: ['CONFLICT', 'NOT_FOUND', 'PERIOD_LOCKED'],
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents/:id/xoa' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: (ctx, input) => purchaseService.xoaIn(ctx.data.tx, ctx.legacyAuth, input.id),
  }),
  defineAction({
    id: 'mua-hang.purchase.products-lookup', title: 'Tra nhiều mã hàng một lần (nhập Excel): tên, ĐVT, thuế đầu vào, nhãn, thời hạn sử dụng', tags,
    get permission() { return perm('mua-hang:document-read'); }, effect: 'read', idempotency: 'none',
    input: z.object({ skus: z.array(z.string()).max(5000) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/products-lookup' }, mcp: false, ai: 'read' },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const skus = [...new Set(input.skus.map((s) => s.trim()).filter(Boolean))];
      // [2026-11-30 11:17 AM kiennt] NT-DM-020 — kèm thời hạn sử dụng để phiếu nhập tự tính hạn dùng (đóng góp)
      const rows = skus.length ? await trx.selectFrom('products').select(['sku', 'name', 'unit', 'tax_in_code', 'brand_code', 'shelf_life_value', 'shelf_life_unit', 'shelf_life_basis']).where('tenant_id', '=', ctx.legacyAuth.tenantId).where('sku', 'in', skus).execute() : [];
      return rows.map((p) => ({ sku: p.sku, name: p.name, unit: p.unit, taxInCode: p.tax_in_code, brandCode: p.brand_code, shelfLife: toShelfLife(p.shelf_life_value, p.shelf_life_unit, p.shelf_life_basis) }));
    },
  }),
  defineAction({
    id: 'mua-hang.purchase.attachment-delete', title: 'Gỡ tệp khỏi hồ sơ (lưu trữ, không xoá cứng — tệp vẫn trên ổ)', tags,
    get permission() { return perm('mua-hang:document-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'DELETE', path: '/api/v1/purchase/attachments/:id' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx; const a = ctx.legacyAuth; await deleteAttachment(trx, a.tenantId, input.id, a.actorName); return { deleted: true }; },
  }),
  defineAction({
    id: 'mua-hang.purchase.policy-delete', title: 'Xoá chính sách chưa áp vào phiếu nào (đã áp: 409, tắt "Áp dụng")', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'DELETE', path: '/api/v1/purchase/policies/:id' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      const p = await sameTx(trx, (trx) => deletePolicy(trx, auth.tenantId, input.id));
      await logEvents(auth.tenantId, [{ event: 'policy_deleted', docNo: p.code, user: auth.actorName, data: { code: p.code, kind: p.kind, name: p.name, partnerCode: p.scope.partnerCode, rule: p.rule, scope: p.scope } }]);
      return { id: input.id };
    },
  }),
  // [2026-12-15 Nguyễn Văn Thủy] CSTM — bình luận / trao đổi trên chính sách (khung Bình luận ở trang chi tiết): ghi nhật ký thao tác JSONL, không thêm bảng (đóng góp)
  defineAction({
    id: 'mua-hang.policy.comment', title: 'Bình luận / trao đổi trên chính sách mua hàng', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: idParamSchema.extend({ text: z.string().trim().min(1, 'nhập nội dung bình luận').max(2000) }),
    output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/policies/:id/comment' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'policy', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const auth = ctx.legacyAuth;
      const p = (await listPolicies(ctx.data.tx, auth.tenantId)).find((x) => x.id === String(input.id));
      if (!p) throw Errors.notFound(`chính sách #${input.id}`);
      await logEvents(auth.tenantId, [{ event: 'policy_comment', docNo: p.code, user: auth.actorName, data: { code: p.code, kind: p.kind, text: input.text } }]);
      return { ok: true };
    },
  }),
  // [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — vòng đời chứng từ chính sách (không ghi sổ, không bút toán): Nháp → Duyệt → Ngừng ⇄ Áp lại; Bỏ duyệt khi chưa áp (đóng góp)
  defineAction({
    id: 'mua-hang.policy.lifecycle', title: 'Trình duyệt / rút / từ chối / duyệt / bỏ duyệt / ngừng áp dụng / áp dụng lại chính sách mua hàng', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: idParamSchema.extend({ action: z.enum(['submit', 'recall', 'reject', 'approve', 'unapprove', 'stop', 'resume']), effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), reason: z.string().trim().max(500).optional() }),
    output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/policies/:id/lifecycle' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'policy', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const auth = ctx.legacyAuth;
      const { before, after } = await doiTrangThaiChinhSach(ctx.data.tx, auth.tenantId, auth.actorName, input.id, input.action, { effectiveFrom: input.effectiveFrom, reason: input.reason, coQuyen: (q) => auth.permissions.has(q as never) }); // [2026-12-30 01:25 PM Nguyễn Văn Thủy] VONG-DOI — kiểm quyền từng khâu (đóng góp)
      const event0 = ({ submit: 'policy_submitted', recall: 'policy_recalled', reject: 'policy_rejected', approve: 'policy_approved', unapprove: 'policy_unapproved', stop: 'policy_stopped', resume: 'policy_resumed' } as const)[input.action];
      // [2026-12-16] CSTM — duyệt một bước (chưa tới bước cuối) ghi riêng để lịch sử hiện đủ từng cấp
      const event = input.action === 'approve' && after.docStatus === 'pending' ? 'policy_step_approved' : event0;
      await logEvents(auth.tenantId, [{ event, docNo: after.code, user: auth.actorName, data: { code: after.code, kind: after.kind, name: after.name, step: (after.rule as { duyet?: { buoc?: number } }).duyet?.buoc, partnerCode: after.scope.partnerCode, contractCode: after.scope.contractCode, effectiveFrom: input.effectiveFrom, reason: input.reason, before: { docStatus: before.docStatus, isActive: before.isActive }, after: { docStatus: after.docStatus, isActive: after.isActive } } }]);
      return after;
    },
  }),
  defineAction({
    id: 'mua-hang.purchase.supplier-products', title: 'Thêm / sửa nhiều dòng mặt hàng & giá mua (chọn mã, dán nhiều mã, nhập Excel); ĐVT phải có ở mặt hàng', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: z.object({ rows: z.array(supplierProductSchema).min(1).max(5000) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/supplier-products' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase' },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const a = ctx.legacyAuth;
      const out = await sameTx(trx, (trx) => saveSupplierProducts(trx, a.tenantId, a.actorName, input.rows));
      // [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027: giá mua đổi thì ghi lại bảng giá tự động của các mã (đóng góp)
      await sameTx(trx, (trx) => sauGiaMua(trx, a.tenantId, a.actorName, input.rows.map((r) => r.sku)));
      const partners = [...new Set(input.rows.map((r) => r.partnerCode ?? ''))];
      await logEvents(a.tenantId, partners.map((pc) => ({ event: 'supplier_products', docNo: '', user: a.actorName, data: { partnerCode: pc || undefined, added: out.added, updated: out.updated, skus: [...new Set(input.rows.filter((r) => (r.partnerCode ?? '') === pc).map((r) => r.sku))], rows: input.rows.filter((r) => (r.partnerCode ?? '') === pc).slice(0, 30).map((r) => `${r.sku} ${r.unit}${r.price !== null && r.price !== undefined ? ` ${r.price.toLocaleString('vi-VN')}đ` : ''}${r.isActive ? '' : ' (bỏ)'}`), changes: out.changes.filter((c) => (c.partnerCode ?? '') === pc).slice(0, 100), contractCodes: [...new Set(input.rows.filter((r) => (r.partnerCode ?? '') === pc).map((r) => r.contractCode ?? '').filter(Boolean))] } })));
      return { added: out.added, updated: out.updated };
    },
  }),
  defineAction({
    id: 'mua-hang.purchase.policy-branch-share', title: 'Chi nhánh dùng lại chính sách chi nhánh khác đã khai trong hợp đồng: áp chung (thêm chi nhánh vào phạm vi, một bản) hoặc sao chép thành bản riêng', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: z.object({ id: z.string().min(1), branchCode: z.string().min(1).max(64), mode: z.enum(['join', 'copy']) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/policies/branch-share' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'policy', objectId: (i) => i.id },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      const out = await sameTx(ctx.data.tx, (trx) => shareBranchPolicy(trx, a.tenantId, a.actorName, input.id, input.branchCode, input.mode));
      await logEvents(a.tenantId, [{ event: 'policy_branch_share', docNo: out.code, user: a.actorName, data: { ...input, code: out.code } }]);
      return out;
    },
  }),
  // [2026-11-30 12:30 AM Nguyễn Văn Thủy] HD — GĐ11: đưa giá ngoài hợp đồng của NCC vào hợp đồng (một nguồn giá, không khai lại) (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.contract-adopt-prices', title: 'Đưa giá mua đã khai ngoài hợp đồng của NCC vào hợp đồng (gắn số hợp đồng cho các dòng giá đó; mã tự thêm vào hàng hoá hợp đồng nếu hợp đồng có danh sách mã)', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: z.object({ code: z.string().min(1) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/contracts/adopt-prices' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract', objectId: (i) => i.code },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      const out = await sameTx(ctx.data.tx, async (trx) => {
        const hd = await trx.selectFrom('dimensions').select(['extra']).where('tenant_id', '=', a.tenantId).where('kind', '=', 'contract').where('code', '=', input.code).executeTakeFirst();
        const x = (hd?.extra ?? {}) as Record<string, unknown>;
        if (!hd) throw Errors.notFound(`hợp đồng ${input.code}`);
        if (x.status === 'cancelled' || x.status === 'liquidated') throw Errors.validation(`Hợp đồng ${input.code} đã huỷ / thanh lý — không đưa giá vào`);
        const ncc = String(x.partnerCode ?? '');
        if (!ncc) throw Errors.validation(`Hợp đồng ${input.code} chưa có nhà cung cấp`);
        return adoptPricesToContract(trx, a.tenantId, a.actorName, input.code, ncc);
      });
      if (out.moved) await logEvents(a.tenantId, [{ event: 'supplier_products', docNo: input.code, user: a.actorName, data: { contractCode: input.code, adopted: out.moved, skus: out.skus } }]);
      return out;
    },
  }),
  defineAction({
    id: 'mua-hang.purchase.supplier-product-delete', title: 'Xoá hẳn một dòng mặt hàng & giá mua', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'DELETE', path: '/api/v1/purchase/supplier-products/:id' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const a = ctx.legacyAuth;
      const row = await sameTx(trx, (trx) => deleteSupplierProduct(trx, a.tenantId, input.id, a.actorName));
      await sameTx(trx, (trx) => sauGiaMua(trx, a.tenantId, a.actorName, [row.sku])); // [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027 (đóng góp)
      await logEvents(a.tenantId, [{ event: 'supplier_products', docNo: '', user: a.actorName, data: { partnerCode: row.partnerCode || undefined, added: 0, updated: 0, skus: [row.sku], changes: [{ sku: row.sku, partnerCode: row.partnerCode, text: `Xoá: ${row.unit}${row.price !== null && row.price !== undefined ? ` ${row.price.toLocaleString('vi-VN')}đ (${row.priceIncludesVat ? 'gồm' : 'chưa'} thuế)` : ''}${row.validFrom ? `, hiệu lực từ ${row.validFrom.split('-').reverse().join('/')}` : ''}` }], rows: [`${row.sku} ${row.unit}${row.price !== null && row.price !== undefined ? ` ${row.price.toLocaleString('vi-VN')}đ (${row.priceIncludesVat ? 'gồm' : 'chưa'} thuế)` : ' chưa có giá'}${row.validFrom ? `, hiệu lực từ ${row.validFrom.split('-').reverse().join('/')}` : ''}${row.validTo ? ` đến ${row.validTo.split('-').reverse().join('/')}` : ''}${row.note ? `, ghi chú: ${row.note}` : ''} (xoá vĩnh viễn)`], deleted: row } }]);
      return { id: input.id };
    },
  }),
  defineAction({
    id: 'mua-hang.purchase.settings', title: 'Lưu cài đặt mua hàng', tags,
    permission: 'settings:write', effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    // [2026-12-04 06:04 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — zod 4: controls dùng partialRecord (z.record(z.string(), enum) bắt buộc đủ khoá)
    input: z.object({ holidays: z.array(day).default([]), brandOpening: z.record(z.string(), z.record(z.string(), z.number())).prefault({}), warnDays: z.number().int().min(0).max(60).default(3), priceWarnPct: z.number().min(0).max(100).default(2), requireOrder: z.boolean().default(false), blockOverOrder: z.boolean().default(false), requireContract: z.boolean().default(false), contractOwnerApproveFrom: z.number().min(0).default(0), invoiceLater: z.boolean().default(true), invoiceList: z.boolean().default(true), transferEInvoice: z.boolean().default(false), controls: z.partialRecord(z.enum(Object.keys(CONTROL_RULES) as [ControlRule, ...ControlRule[]]), z.enum(['off', 'warn', 'block'])).optional() }), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/purchase/settings' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase' },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const a = ctx.legacyAuth;
      // Giữ cấu hình biến thể (MH26) — màn MH12 không gửi trường này.
      const cu = await loadSettings(trx, a.tenantId);
      const keep = cu.variantSeparate;
      await saveSettings(trx, a.tenantId, { ...input, controls: input.controls as PurchaseSettings['controls'], ...(keep ? { variantSeparate: keep } : {}), ...(cu.simpleReceipt ? { simpleReceipt: true } : {}) });
      return input;
    },
  }),
  // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — HT12 · Trình duyệt chứng từ (phần Mua hàng): bật từng khâu, kiểu duyệt GĐCN + ngưỡng (chung / từng chi nhánh);
  //   cài ở Phân quyền nên cần quyền quản trị người dùng; lưu riêng, giữ nguyên mọi mục khác (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.settings.approval', title: 'Lưu trình duyệt chứng từ mua', tags,
    permission: 'users:write', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'natural',
    input: z.object({
      order: z.object({ check: z.boolean(), final: z.enum(['off', 'over', 'all']), finalFrom: z.number().min(0).max(1e13), finalFromByBranch: z.record(z.string().max(40), z.number().min(0).max(1e13)).prefault({}) }),
      receipt: z.object({ confirm: z.boolean(), invoiceCheck: z.boolean() }),
    }), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/purchase/settings/approval' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase' },
    handler: async (ctx, input) => {
      await gheToiNoi(ctx, 'users:write', true);
      const trx = ctx.data.tx;
      const a = ctx.legacyAuth;
      const cu = await loadSettings(trx, a.tenantId);
      const moi = caiDatDuyet(input);
      await saveSettings(trx, a.tenantId, { ...cu, approval: moi });
      await writeAudit(trx, { tenantId: a.tenantId, actor: a.actor, action: 'purchase.approval_settings', objectType: 'purchase', objectId: 'approval', before: { approval: caiDatDuyet(cu.approval) }, after: { approval: moi } });
      return moi;
    },
  }),
  // [2026-12-09 07:30 AM Nguyễn Văn Thủy] MH — bật / tắt chế độ Nhập mua trực tiếp ngay ở phiếu nhập (lưu cấu hình mua hàng của đơn vị, giữ nguyên mọi mục khác) (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.settings.simple-receipt', title: 'Bật / tắt nhập mua trực tiếp', tags,
    permission: 'settings:write', effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: z.object({ on: z.boolean() }), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/purchase/settings/simple-receipt' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase' },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const a = ctx.legacyAuth;
      const cu = await loadSettings(trx, a.tenantId);
      const con: PurchaseSettings = { ...cu };
      delete con.simpleReceipt;
      await saveSettings(trx, a.tenantId, { ...con, ...(input.on ? { simpleReceipt: true } : {}) });
      return { simpleReceipt: input.on };
    },
  }),
  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] lịch sử sắp xếp cột bảng hàng: thứ tự lưu ở máy người dùng; mỗi lần đổi ghi một dòng JSONL (ai, máy, loại phiếu, trước → sau)
  //   chỉ để tham khảo chọn thứ tự mặc định — không dùng làm cấu hình (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.line-columns-log', title: 'Ghi lịch sử đổi thứ tự cột bảng hàng (thứ tự lưu ở máy người dùng)', tags,
    get permission() { return perm('mua-hang:document-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: z.object({ kind: z.string().trim().min(1).max(20), order: z.array(z.string().trim().min(1).max(20)).max(60), before: z.array(z.string().trim().min(1).max(20)).max(60), machine: z.string().trim().max(80).default('') }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/line-columns-log' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase' },
    handler: async (ctx, input) => {
      await logEvents(ctx.legacyAuth.tenantId, [{ event: 'line_columns', docNo: '', user: ctx.legacyAuth.actorName, data: { kind: input.kind, order: input.order, before: input.before, machine: input.machine } }]);
      return { ok: true };
    },
  }),
  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] NHÁP LỖI: bấm Ghi / Gửi duyệt / Duyệt mà máy chủ từ chối (hoặc thoát khi đang sửa dở) → giữ nguyên nội dung
  //   phiếu + lỗi vào nhật ký JSONL (không vào bảng chứng từ — phiếu lỗi không được tính tồn, công nợ, tiến độ đơn). MH11 liệt kê để mở lại,
  //   sửa, ghi; dev truy vết theo mã lỗi / mã tra cứu. Ghi được phiếu hoặc bấm Bỏ thì đánh dấu xong (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.save-failed', title: 'Lưu nháp lỗi (phiếu không ghi được) để mở lại / truy vết', tags,
    get permission() { return perm('mua-hang:document-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: z.object({
      key: z.string().trim().min(1).max(80), doc: z.record(z.string(), z.unknown()), action: z.string().trim().max(40).default('save'),
      error: z.object({ code: z.string().max(80).default(''), message: z.string().max(2000).default(''), requestId: z.string().max(80).optional() }),
    }),
    output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/save-failed', bodyLimit: 5 * 1024 * 1024 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase' },
    handler: async (ctx, input) => {
      const d = input.doc as { kind?: string; docNo?: string; partnerCode?: string; branchCode?: string };
      await logEvents(ctx.legacyAuth.tenantId, [{ event: 'luu_loi', docNo: String(d.docNo ?? ''), user: ctx.legacyAuth.actorName, data: { key: input.key, action: input.action, kind: d.kind, partnerCode: d.partnerCode, branchCode: d.branchCode, error: input.error, doc: input.doc } }]);
      return { ok: true };
    },
  }),
  defineAction({
    id: 'mua-hang.purchase.save-failed-done', title: 'Đánh dấu xong nháp lỗi (đã ghi được phiếu / bỏ)', tags,
    get permission() { return perm('mua-hang:document-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: z.object({ key: z.string().trim().min(1).max(80), how: z.enum(['saved', 'discarded']), docNo: z.string().max(64).optional() }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/save-failed/done' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase' },
    handler: async (ctx, input) => {
      await logEvents(ctx.legacyAuth.tenantId, [{ event: 'luu_loi_xong', docNo: input.docNo ?? '', user: ctx.legacyAuth.actorName, data: { key: input.key, how: input.how } }]);
      return { ok: true };
    },
  }),
  defineAction({
    id: 'mua-hang.purchase.variants', title: 'Lưu đuôi mã tách riêng khi phân tích đặt hàng', tags,
    permission: 'settings:write', effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: z.object({ separate: z.array(z.string().trim().min(1).max(3)).max(30) }), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/purchase/variants' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase' },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const a = ctx.legacyAuth;
      const before = await variantSeparate(trx, a.tenantId);
      const separate = await saveVariantSeparate(trx, a.tenantId, input.separate);
      await logEvents(a.tenantId, [{ event: 'variants_saved', docNo: '', user: a.actorName, data: { before, after: separate } }]);
      return { separate };
    },
  }),
  // [2026-12-16 Nguyễn Văn Thủy] HD-DK — danh mục mẫu điều khoản bổ sung: thêm / sửa / ngừng (người quản trị cấu hình) (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.contract-term-template-save', title: 'Thêm / sửa mẫu điều khoản bổ sung hợp đồng', tags,
    permission: 'settings:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ goc: z.string().trim().max(40).optional(), code: z.string().max(100), title: z.string().max(1000), content: z.string().max(10000), isActive: z.boolean().default(true) }), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/purchase/contract-term-templates' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract', objectId: (i) => String(i.code) },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      const m = await luuMauDieuKhoan(ctx.data.tx, a.tenantId, a.actorName, input);
      await writeAudit(ctx.data.tx, { tenantId: a.tenantId, actor: a.actor, action: 'contract-term-template.save', objectType: 'contract-term-template', objectId: m.code, before: null, after: m });
      return m;
    },
  }),
  // [2026-11-18 12:00 AM Nguyễn Văn Thủy] ghi hợp đồng mua vào Danh mục hợp đồng (0163) (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.contract-save', title: 'Thêm / sửa hợp đồng mua hàng (Danh mục hợp đồng, loại NCC hàng hoá); sửa = bản mới ở Sổ chứng từ', tags,
    get permission() { return perm('mua-hang:contract-update'); }, effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ code: z.string().trim().min(1).max(64), isNew: z.boolean().default(false), contract: contractInput }), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/purchase/contracts' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract', objectId: (i) => String(i.code) },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const a = ctx.legacyAuth;
      const out = await sameTx(trx, async (trx) => {
        const r = await saveContract(trx, a.tenantId, a.actorName, input.code, input.isNew, input.contract, { canApprove: (a.permissions as ReadonlySet<string>).has('mua-hang:contract-approve') });
        await writeAudit(trx, { tenantId: a.tenantId, actor: a.actor, action: 'dimension.save', objectType: 'dimension:contract', objectId: input.code, before: r.before, after: r.after });
        return r;
      });
      await logEvents(a.tenantId, [{ event: 'contract_saved', docNo: input.code, user: a.actorName, data: { partnerCode: input.contract.partnerCode, contractCode: input.code, isNew: input.isNew, changes: out.changes, before: out.before, after: out.after } }]);
      return { code: out.code };
    },
  }),
  // [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — nhập hàng loạt hợp đồng mua từ Excel: kiểm thử (dryRun) không ghi; ghi thật chỉ giữ dòng đúng (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.contract-import', title: 'Nhập hàng loạt hợp đồng mua từ Excel (mỗi dòng một hợp đồng; dòng mới là Nháp)', tags,
    get permission() { return perm('mua-hang:contract-update'); }, effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ dryRun: z.boolean().default(true), mode: z.enum(['create', 'update', 'both']).default('both'),
      rows: z.array(z.object({ row: z.number().int(), ...Object.fromEntries(CONTRACT_IMPORT_KEYS.map((k) => [k, z.string().max(5000).optional()])) })).min(1).max(2000) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/contracts/import' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract' },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      const kq = await importContracts(ctx.data.tx, a.tenantId, a.actorName, await ctxOf(a.tenantId), input.rows as never, input.dryRun, input.mode, (a.permissions as ReadonlySet<string>).has('mua-hang:contract-approve'));
      if (!input.dryRun && (kq.created || kq.updated)) await logEvents(a.tenantId, [{ event: 'contract_imported', docNo: '', user: a.actorName, data: { created: kq.created, updated: kq.updated, codes: kq.rows.filter((r) => r.action !== 'error').map((r) => r.code) } }]);
      return kq;
    },
  }),
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6 tài liệu 30: hồ sơ mua lẻ — phiếu không có hợp đồng khung lấy / tự lập hồ sơ mua lẻ của NCC trong năm (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.contract-retail', title: 'Lấy / lập hồ sơ mua lẻ của nhà cung cấp (HD10)', tags,
    permission: 'mua-hang:purchase-voucher-create', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ partnerCode: z.string().trim().min(1).max(64), docDate: day, branchCode: z.string().trim().max(64).default('') }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/contracts/retail' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract', objectId: (i) => `ML-${i.partnerCode}` },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      const canApprove = (a.permissions as ReadonlySet<string>).has('mua-hang:contract-approve');
      const out = await sameTx(ctx.data.tx, (trx) => ensureRetailRecord(trx, a.tenantId, { id: a.actor, name: a.actorName, canApprove }, input.partnerCode, input.docDate, input.branchCode || undefined));
      if (out.created) await logEvents(a.tenantId, [{ event: 'contract_retail_created', docNo: out.code, user: a.actorName, data: { ...input, status: out.status } }]);
      return out;
    },
  }),
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ5 tài liệu 30: đăng ký áp dụng hợp đồng của đơn vị — lập / sửa nháp, Gửi duyệt · HO Duyệt · Từ chối · Huỷ (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.contract-application-save', title: 'Lập / sửa đăng ký áp dụng hợp đồng của đơn vị (nháp)', tags,
    get permission() { return perm('mua-hang:contract-update'); }, effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: applicationInput, output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/purchase/contract-applications' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract_application', objectId: (i) => `${i.contractCode}/${i.branchCode}` },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      const out = await sameTx(ctx.data.tx, (trx) => saveApplication(trx, a.tenantId, { id: a.actor, name: a.actorName }, input));
      await logEvents(a.tenantId, [{ event: 'contract_application_saved', docNo: input.contractCode, user: a.actorName, data: { ...input, id: out.id, warnings: out.warnings.length ? out.warnings : undefined } }]);
      return out;
    },
  }),
  defineAction({
    id: 'mua-hang.purchase.contract-application-generate', title: 'Sinh đăng ký áp dụng (nháp) cho các chi nhánh áp dụng của hợp đồng', tags,
    get permission() { return perm('mua-hang:contract-update'); }, effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ contractCode: z.string().trim().min(1).max(64) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/contract-applications/generate' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract_application', objectId: (i) => i.contractCode },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      const out = await sameTx(ctx.data.tx, (trx) => generateApplications(trx, a.tenantId, { id: a.actor, name: a.actorName }, input.contractCode));
      await logEvents(a.tenantId, [{ event: 'contract_application_generated', docNo: input.contractCode, user: a.actorName, data: out }]);
      return out;
    },
  }),
  // [2026-11-30 11:30 AM Nguyễn Văn Thủy] huỷ nhanh mọi đăng ký NHÁP của hợp đồng (lỡ sinh từ khung HO quá nhiều đơn vị) — từng đăng ký vẫn qua
  // transitionApplication (sổ chứng từ, nhật ký như huỷ lẻ); không xoá dòng (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.contract-application-cancel-drafts', title: 'Huỷ mọi đăng ký áp dụng đang nháp của hợp đồng (hoặc các đăng ký được chọn)', tags,
    get permission() { return perm('mua-hang:contract-update'); }, effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ contractCode: z.string().trim().min(1).max(64), ids: z.array(z.string().max(40)).max(5000).optional(), reason: z.string().trim().max(500).default('') }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/contract-applications/cancel-drafts' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract_application', objectId: (i) => i.contractCode },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      const canApprove = (a.permissions as ReadonlySet<string>).has('mua-hang:contract-approve');
      const out = await sameTx(ctx.data.tx, async (trx) => {
        let q = trx.selectFrom('contract_applications').select(['id', 'branch_code']).where('tenant_id', '=', a.tenantId).where('contract_code', '=', input.contractCode).where('status', '=', 'draft');
        if (input.ids?.length) q = q.where(sql<boolean>`id::text = ANY(${input.ids}::text[])`);
        const ds = await q.execute();
        for (const d of ds) {
          await transitionApplication(trx, a.tenantId, { id: a.actor, name: a.actorName, isOwner: a.role === 'owner', canApprove }, String(d.id), 'cancel', input.reason || 'Huỷ hàng loạt đăng ký nháp');
          await writeAudit(trx, { tenantId: a.tenantId, actor: a.actor, action: 'contract_application.cancel', objectType: 'contract_application', objectId: String(d.id), before: { status: 'draft' }, after: { status: 'cancelled', reason: input.reason || 'Huỷ hàng loạt đăng ký nháp' } });
        }
        return { cancelled: ds.length, branchCodes: ds.map((d) => d.branch_code) };
      });
      await logEvents(a.tenantId, [{ event: 'contract_application_cancel', docNo: input.contractCode, user: a.actorName, data: { contractCode: input.contractCode, bulk: true, ...out, reason: input.reason || undefined } }]);
      return out;
    },
  }),
  ...(['submit', 'approve', 'reject', 'cancel'] as const).map((act) => defineAction({
    id: `mua-hang.purchase.contract-application-${act}`, title: { submit: 'Gửi duyệt đăng ký áp dụng hợp đồng', approve: 'Duyệt đăng ký áp dụng hợp đồng', reject: 'Từ chối đăng ký áp dụng hợp đồng', cancel: 'Huỷ đăng ký áp dụng hợp đồng' }[act], tags,
    get permission() { return perm(act === 'approve' || act === 'reject' ? 'mua-hang:contract-approve' : 'mua-hang:contract-update'); }, effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ reason: z.string().trim().max(500).default('') }).merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: `/api/v1/purchase/contract-applications/:id/${act}` }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract_application', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      const canApprove = (a.permissions as ReadonlySet<string>).has('mua-hang:contract-approve');
      const out = await sameTx(ctx.data.tx, async (trx) => {
        const r = await transitionApplication(trx, a.tenantId, { id: a.actor, name: a.actorName, isOwner: a.role === 'owner', canApprove }, String(input.id), act, input.reason);
        await writeAudit(trx, { tenantId: a.tenantId, actor: a.actor, action: `contract_application.${act}`, objectType: 'contract_application', objectId: String(input.id), before: { status: r.from }, after: { status: r.to, reason: input.reason || undefined } });
        return r;
      });
      await logEvents(a.tenantId, [{ event: `contract_application_${act}`, docNo: out.contractCode, user: a.actorName, data: { contractCode: out.contractCode, branchCode: out.branchCode, from: out.from, to: out.to, reason: input.reason || undefined } }]);
      return out;
    },
  })),
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ4 tài liệu 30: phụ lục hợp đồng — lập / sửa nháp, Gửi duyệt · Duyệt (áp vào hợp đồng) · Từ chối · Huỷ (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.contract-appendix-save', title: 'Lập / sửa phụ lục hợp đồng (nháp)', tags,
    get permission() { return perm('mua-hang:contract-update'); }, effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: appendixInput, output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/purchase/contracts/appendices' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract_appendix', objectId: (i) => String(i.contractCode) },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      const out = await sameTx(ctx.data.tx, (trx) => saveAppendix(trx, a.tenantId, { id: a.actor, name: a.actorName }, input));
      await logEvents(a.tenantId, [{ event: 'contract_appendix_saved', docNo: input.contractCode, user: a.actorName, data: { contractCode: input.contractCode, id: out.id, changes: input.changes, reason: input.reason, effectiveDate: input.effectiveDate } }]);
      return out;
    },
  }),
  ...(['submit', 'approve', 'reject', 'cancel'] as const).map((act) => defineAction({
    id: `mua-hang.purchase.contract-appendix-${act}`, title: { submit: 'Gửi duyệt phụ lục hợp đồng', approve: 'Duyệt phụ lục hợp đồng (áp vào hợp đồng)', reject: 'Từ chối phụ lục hợp đồng', cancel: 'Huỷ phụ lục hợp đồng' }[act], tags,
    get permission() { return perm(act === 'approve' || act === 'reject' ? 'mua-hang:contract-approve' : 'mua-hang:contract-update'); }, effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ id: z.string().regex(/^\d+$/), reason: z.string().trim().max(500).default('') }), output: anyOut,
    expose: { http: { method: 'POST', path: `/api/v1/purchase/contracts/appendices/${act}` }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract_appendix', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      const out = await sameTx(ctx.data.tx, async (trx) => {
        const r = await transitionAppendix(trx, a.tenantId, { id: a.actor, name: a.actorName, isOwner: a.role === 'owner' }, input.id, act, input.reason);
        await writeAudit(trx, { tenantId: a.tenantId, actor: a.actor, action: `contract_appendix.${act}`, objectType: 'contract_appendix', objectId: input.id, before: { status: r.from }, after: { status: r.to, reason: input.reason || undefined } });
        return r;
      });
      await logEvents(a.tenantId, [{ event: `contract_appendix_${act}`, docNo: out.contractCode, user: a.actorName, data: { contractCode: out.contractCode, appendixNo: out.appendixNo, from: out.from, to: out.to, reason: input.reason || undefined } }]);
      return out;
    },
  })),
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ3 tài liệu 30: Gửi duyệt · Duyệt · Từ chối · Huỷ hợp đồng (đóng góp)
  ...(['submit', 'approve', 'reject', 'cancel'] as const).map((act) => defineAction({
    id: `mua-hang.purchase.contract-${act}`, title: { submit: 'Gửi duyệt hợp đồng', approve: 'Duyệt hợp đồng', reject: 'Từ chối hợp đồng (trả về Nháp)', cancel: 'Huỷ hợp đồng (nháp / chờ duyệt)' }[act], tags,
    get permission() { return perm(act === 'approve' || act === 'reject' ? 'mua-hang:contract-approve' : 'mua-hang:contract-update'); }, effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ code: z.string().trim().min(1).max(64), reason: z.string().trim().max(500).default('') }), output: anyOut,
    expose: { http: { method: 'POST', path: `/api/v1/purchase/contracts/${act}` }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract', objectId: (i) => String(i.code) },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const a = ctx.legacyAuth;
      const out = await sameTx(trx, async (trx) => {
        const r = await transitionContract(trx, a.tenantId, { id: a.actor, name: a.actorName, isOwner: a.role === 'owner' }, input.code, act, input.reason, { ownerApproveFrom: (await loadSettings(trx, a.tenantId)).contractOwnerApproveFrom ?? 0, coQuyen: (q) => (a.permissions as ReadonlySet<string>).has(q) }); // [2026-12-30 01:55 PM Nguyễn Văn Thủy] VONG-DOI — quyền theo khâu (đóng góp)
        await writeAudit(trx, { tenantId: a.tenantId, actor: a.actor, action: `contract.${act}`, objectType: 'dimension:contract', objectId: input.code, before: { status: r.from }, after: { status: r.to, reason: input.reason || undefined } });
        return r;
      });
      await logEvents(a.tenantId, [{ event: `contract_${act}`, docNo: input.code, user: a.actorName, data: { contractCode: input.code, partnerCode: out.partnerCode, from: out.from, to: out.to, reason: input.reason || undefined } }]);
      return out;
    },
  })),
];

// [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): route ghi qua defineAction — quyền, kiểm input, idempotency, giao dịch, bằng chứng do runtime; đường dẫn / thân yêu cầu / mã 201 như cũ.
// Mã cũ trong handler chạy trong giao dịch của action (sameTx); service tự mở giao dịch có bản *In.


export const routesWriteActions: AnyActionDef[] = [
  // [2026-12-23 11:50 PM Nguyễn Văn Thủy] BL-09 — chốt phần hoá đơn vượt thực nhận của đơn (NCC điều chỉnh giảm / giao bù): phần chờ về 0, không ghi sổ (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.order-four-way-close', title: 'Chốt phần chờ của đơn đặt (hoá đơn vượt thực nhận): NCC điều chỉnh giảm / NCC giao bù — không ghi sổ, nợ phần khớp giữ nguyên', tags,
    get permission() { return perm('mua-hang:document-approve'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: idParamSchema.extend({ method: z.enum(Object.keys(CACH_CHOT) as [CachChot, ...CachChot[]]), note: z.string().trim().max(500).default('') }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/order-four-way/:id/close' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: (ctx, input) => chotPhanCho(ctx.data.tx, ctx.legacyAuth, input.id, input.method, input.note),
  }),
  // [2026-11-03 12:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 7 (SC-ACT-1): đính kèm, chính sách. Nhật ký mua hàng (tệp JSONL, log.ts) ghi trong handler — trước commit của giao dịch action
  defineAction({
    id: 'mua-hang.attachment.add', title: 'Gửi tệp (nội dung base64, tối đa 15 MB)', tags,
    get permission() { return perm('mua-hang:document-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: attachmentOwner.extend({ kind: z.string().default('khac'), fileName: z.string().min(1).max(200), mime: z.string().max(120).default(''), dataBase64: z.string().min(1), note: z.string().max(500).optional() }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/attachments', status: 201 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'attachment', objectId: (i) => `${i.ownerType}:${i.ownerId}` },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      const out = await addAttachment(ctx.data.tx, a.tenantId, a.actorName, input);
      await logEvents(a.tenantId, [{ event: 'attachment_added', docNo: input.ownerType === 'partner' ? '' : input.ownerId, user: a.actorName, data: { ownerType: input.ownerType, ownerId: input.ownerId, partnerCode: input.ownerType === 'partner' ? input.ownerId : undefined, fileName: input.fileName, kind: input.kind } }]);
      return out;
    },
  }),
  ...([['create', 'POST', '/api/v1/purchase/policies', 'Thêm chính sách (nội dung kiểm theo loại)'], ['update', 'PUT', '/api/v1/purchase/policies/:id', 'Sửa chính sách']] as const).map(([verb, method, path, title]) => defineAction({
    id: `mua-hang.policy.${verb}`, title, tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['settings'], idempotency: verb === 'create' ? 'required' : 'natural',
    // Nội dung kiểm theo loại (policyInputSchema có superRefine): kiểm trong handler, lỗi vẫn là VALIDATION_ERROR
    input: (verb === 'create' ? z.object({}) : idParamSchema.partial()).passthrough(), output: z.object({ id: z.string() }),
    expose: { http: { method, path, ...(verb === 'create' ? { status: 201 as const } : {}) }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'policy', objectId: (_i, o) => o.id },
    handler: async (ctx, { id: rawId, ...body }) => {
      // Thêm mới: giao diện gửi kèm id tạm trong thân ("new-…") — như route cũ, chỉ lệnh sửa lấy id (từ đường dẫn)
      const id = verb === 'update' ? (rawId as string) : undefined;
      const auth = ctx.legacyAuth;
      const trx = ctx.data.tx;
      const p = policyInputSchema.parse(body);
      // [2026-11-07 09:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W1 (S031-5): nội dung đổi → bản mới, áp cho chứng từ từ ngày effectiveFrom (mặc định hôm nay)
      const ver = policyVersionInput.parse(body);
      const before = id ? (await listPolicies(trx, auth.tenantId)).find((x) => x.id === id) : undefined;
      kiemQuyenXuatVatChinhSach(auth, before, p); // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: đổi ô Xuất VAT của mã cần quyền (đóng góp)
      const saved = await savePolicy(trx, auth.tenantId, auth.actorName, p, id, false, ver);
      await logEvents(auth.tenantId, [{ event: id ? 'policy_changed' : 'policy_created', docNo: p.code, user: auth.actorName, data: { code: p.code, kind: p.kind, name: p.name, partnerCode: p.scope.partnerCode, rule: p.rule, scope: p.scope, isActive: p.isActive, validFrom: p.validFrom, validTo: p.validTo, ...(before ? { before: { name: before.name, rule: before.rule, scope: before.scope, isActive: before.isActive, validFrom: before.validFrom, validTo: before.validTo } } : {}) } }]);
      return { id: String(saved) };
    },
  })),
  // [2026-11-03 11:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 6: hai route dạng r.post(url, opts, handler) công cụ chuyển đổi bỏ sót
  defineAction({
    id: 'mua-hang.sku-info.lookup', title: 'Tên theo danh mục, đường dẫn nhóm hàng, ngành · nhãn · nhóm của nhiều mã (báo cáo MH23)', tags,
    get permission() { return perm('mua-hang:document-read'); }, effect: 'read', idempotency: 'none',
    input: z.object({ skus: z.array(z.string().max(64)).max(20000) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/sku-info' }, mcp: false, ai: 'read' },
    handler: (ctx, input) => skuInfoRows(ctx.data.tx, ctx.tenant.id, input.skus),
  }),
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] gắn hoá đơn NCC nhận sau vào phiếu nhập (màn Đối chiếu hoá đơn) (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.documents-attach-invoice', title: 'Gắn hoá đơn NCC (MH22) vào phiếu nhập — phiếu đã ghi sổ thì điều chỉnh + duyệt lại (body { invoiceId })', tags,
    get permission() { return perm('mua-hang:document-approve'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    input: idParamSchema.extend({ invoiceId: z.string().regex(/^[1-9][0-9]*$/) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents/:id/attach-invoice' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: (ctx, input) => purchaseService.attachInvoiceIn(ctx.data.tx, ctx.legacyAuth, input.id, input.invoiceId),
  }),
  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — đánh dấu lại ô Hoá đơn của phiếu nhập (Z ↔ có hoá đơn / bảng kê): số cấp lại đúng dải, sổ kho mang cờ mới (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.documents-mark-invoice', title: 'Đánh dấu hoá đơn phiếu nhập: đã nhận hoá đơn / kèm bảng kê / nhận sau / Z — phiếu đã ghi sổ thì điều chỉnh + duyệt lại, số phiếu cấp lại đúng dải (body { mode, receivedDate? })', tags,
    get permission() { return perm('mua-hang:document-approve'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    input: idParamSchema.extend({ mode: z.enum(['with_goods', 'later', 'list', 'none']), receivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents/:id/mark-invoice' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: (ctx, input) => purchaseService.danhDauHoaDonIn(ctx.data.tx, ctx.legacyAuth, input.id, input.mode, input.receivedDate),
  }),
  // [2026-12-12 02:00 PM Nguyễn Văn Thủy] TACHZ — tách dòng không hoá đơn sang chứng từ Z (số + "Z") (đóng góp)
  // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: dòng cần tách = dòng bỏ tích Xuất VAT (thay cột Z) (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.documents-split-z', title: 'Tách hàng không xuất VAT (dòng bỏ tích Xuất VAT) của phiếu chưa duyệt sang phiếu số + "Z" (không hoá đơn): cùng NCC / ngày, phiếu chính là chứng từ cha', tags,
    get permission() { return perm('mua-hang:document-create'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents/:id/split-z' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: (ctx, input) => purchaseService.tachZIn(ctx.data.tx, ctx.legacyAuth, input.id),
  }),
  // [2026-11-15 12:00 AM Nguyễn Văn Thủy] sửa phiếu đã ghi sổ bằng bản điều chỉnh: sổ giữ bản cũ tới khi duyệt bản mới (đóng góp)
  defineAction({
    id: 'mua-hang.purchase.documents-adjust', title: 'Lập điều chỉnh: phiếu nháp mới (số tiếp theo) sao từ phiếu đã ghi sổ, tham chiếu phiếu trước + phiếu gốc (body { reason })', tags,
    get permission() { return perm('mua-hang:document-update'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    input: idParamSchema.extend({ reason: z.string().trim().min(5).max(500) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents/:id/adjust' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: (ctx, input) => purchaseService.startAdjustIn(ctx.data.tx, ctx.legacyAuth, input.id, input.reason),
  }),
  defineAction({
    id: 'mua-hang.purchase.documents-adjust-cancel', title: 'Huỷ điều chỉnh: phiếu về bản đã duyệt, sổ không đổi', tags,
    get permission() { return perm('mua-hang:document-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents/:id/adjust-cancel' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: (ctx, input) => purchaseService.cancelAdjustIn(ctx.data.tx, ctx.legacyAuth, input.id),
  }),
  // [2026-11-03 06:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 4: bỏ duyệt trong giao dịch của action (huỷ chứng từ con + về nháp cùng lúc)
  defineAction({
    id: 'mua-hang.purchase.documents-unapprove', title: 'Mở lại đơn đặt đã duyệt về nháp (chứng từ đã ghi sổ không bỏ ghi sổ — Lập điều chỉnh / Huỷ) (body tuỳ chọn { reason })', tags,
    get permission() { return perm('mua-hang:document-unapprove'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    input: idParamSchema.extend({ reason: z.string().trim().max(500).optional() }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents/:id/unapprove' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase', objectId: (i) => String(i.id) },
    handler: (ctx, input) => purchaseService.unapproveIn(ctx.data.tx, ctx.legacyAuth, input.id, input.reason || undefined),
  }),
  defineAction({
    id: 'mua-hang.purchase.document-create', title: 'Thêm chứng từ (nháp); số phiếu trống thì tự cấp', tags,
    get permission() { return perm('mua-hang:document-create'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: z.object({}).passthrough(), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/documents', status: 201 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase' },
    handler: (ctx, input) => purchaseService.saveIn(ctx.data.tx, ctx.legacyAuth, input),
  }),
  defineAction({
    id: 'mua-hang.policy.transfer-limit', title: 'Điều chuyển hạn mức nhãn giữa chi nhánh', tags,
    // [2026-12-11 04:00 PM Nguyễn Văn Thủy] HMTUAN — điều chỉnh hạn mức dùng quyền riêng "Điều chỉnh hạn mức" (MH05), không dùng quyền sửa danh mục (đóng góp)
    permission: 'mua-hang:credit-limit-adjust', effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: (z.object({ from: z.string().default(''), to: z.string().min(1), amount: z.number().positive() })).merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/policies/:id/transfer-limit' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'policy', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const { id: _id, ...reqBody } = input;
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      const p = (await listPolicies(trx, auth.tenantId)).find((x) => x.id === input.id && x.kind === 'credit_limit');
      if (!p) throw Errors.notFound('chính sách hạn mức');
      const rule = p.rule as unknown as RuleHanMucNhan;
      // HMTUAN: tuần này đã có phân bổ theo tuần (đúng tuần / giữ từ tuần trước) → điều chuyển ghi vào phân bổ TUẦN NÀY; chưa có → phân bổ mặc định như cũ
      const pbNay = layHanMucTuan(rule, today());
      const theoTuan = pbNay.nguon !== 'mac-dinh';
      const branches = { ...pbNay.branches };
      const { from, to, amount } = reqBody;
      if (from === to) throw Errors.validation('Nơi chuyển và nơi nhận trùng nhau');
      const pool = from ? branches[from] ?? 0 : rule.limit - Object.values(branches).reduce((a, b) => a + b, 0);
      // Chuyển từ chi nhánh: chỉ được chuyển phần CÒN TRỐNG (hạn mức − nợ nhãn đã ghi − phiếu đang chờ); phần đã bị nợ chiếm vẫn nằm ở chi nhánh đó
      const used = from ? await brandBranchUsage(trx, auth.tenantId, await ctxOf(auth.tenantId), p.scope.brandCode!, from) : { current: 0, pending: 0 };
      const free = Math.max(0, pool - used.current - used.pending);
      if (amount > free) throw Errors.validation(from
        ? `Số chuyển vượt phần còn trống của ${from}: chỉ còn ${free.toLocaleString('vi-VN')} (hạn mức ${pool.toLocaleString('vi-VN')} − nợ đã ghi ${used.current.toLocaleString('vi-VN')} − đang chờ ${used.pending.toLocaleString('vi-VN')})`
        : `Số chuyển vượt hạn mức chưa phân bổ (${pool.toLocaleString('vi-VN')})`);
      if (from) branches[from] = pool - amount;
      branches[to] = (branches[to] ?? 0) + amount;
      const ruleMoi = theoTuan ? { ...rule, weeks: { ...(rule.weeks ?? {}), [pbNay.tuan]: branches } } : { ...rule, branches };
      await sameTx(trx, (trx) => savePolicy(trx, auth.tenantId, auth.actor, policyInputSchema.parse({ ...p, rule: ruleMoi, validFrom: p.validFrom ?? null, validTo: p.validTo ?? null }), p.id));
      await logEvents(auth.tenantId, [{ event: 'limit_transfer', docNo: '', user: auth.actorName, data: { policy: p.code, brand: p.scope.brandCode, from: from || 'Chưa phân bổ', to, amount, week: theoTuan ? pbNay.tuan : '', before: pbNay.branches, after: branches } }]);
      return { branches };
    },
  }),
  // [2026-12-11 04:00 PM Nguyễn Văn Thủy] HMTUAN — mục 8: ghi phân bổ hạn mức nhãn cho MỘT TUẦN (tuần này trở đi; tuần đã qua giữ nguyên làm lịch sử); bỏ phân bổ
  // riêng của tuần → tuần đó quay về giữ tuần trước / mặc định. Tổng không vượt hạn mức nhãn; chi nhánh bị hạ dưới số đang nợ → cảnh báo (không chặn) (đóng góp)
  defineAction({
    id: 'mua-hang.policy.week-limit', title: 'Phân bổ hạn mức nhãn cho chi nhánh theo tuần', tags,
    permission: 'mua-hang:credit-limit-adjust', effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: z.object({ week: z.string().regex(/^\d{4}-W\d{2}$/, 'Mã tuần dạng 2026-W50'), branches: z.record(z.string().min(1).max(64), z.number()).nullable(), note: z.string().trim().max(500).default('') }).merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/purchase/policies/:id/week-limit' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'policy', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      const p = (await listPolicies(trx, auth.tenantId)).find((x) => x.id === input.id && x.kind === 'credit_limit' && x.scope.brandCode && !x.scope.partnerCode);
      if (!p) throw Errors.notFound('hạn mức nhãn');
      const rule = p.rule as unknown as RuleHanMucNhan;
      try { ngayCuaTuan(input.week); } catch (e) { throw Errors.validation((e as Error).message); }
      const nay = maTuan(today());
      if (input.week < nay) throw Errors.validation(`${nhanTuan(input.week)} đã qua — phân bổ tuần cũ giữ làm lịch sử, chỉ điều chỉnh tuần này (${nhanTuan(nay)}) trở đi`);
      const truoc = layHanMucTuan(rule, ngayCuaTuan(input.week).tu);
      const weeks = { ...(rule.weeks ?? {}) };
      const canhBao: string[] = [];
      if (input.branches === null) delete weeks[input.week];
      else {
        const loi = kiemPhanBoTuan(rule.limit, input.branches);
        if (loi.length) throw Errors.validation(loi.join('; '));
        const cnCo = new Set((await trx.selectFrom('branches').select('code').where('tenant_id', '=', auth.tenantId).execute()).map((b) => b.code));
        const la = Object.keys(input.branches).filter((c) => !cnCo.has(c));
        if (la.length) throw Errors.validation(`Chi nhánh không có trong cơ cấu tổ chức: ${la.join(', ')}`);
        // Tuần này: hạ phân bổ thấp hơn số nhãn đang nợ + chờ duyệt → phiếu mới của chi nhánh đó sẽ vượt hạn mức (báo cho người điều chỉnh)
        if (input.week === nay) {
          const c = await ctxOf(auth.tenantId);
          for (const [cn, v] of Object.entries(input.branches)) {
            const u = await brandBranchUsage(trx, auth.tenantId, c, p.scope.brandCode!, cn);
            if (u.current + u.pending > v) canhBao.push(`${cn}: phân bổ ${v.toLocaleString('vi-VN')} thấp hơn số đang nợ + chờ duyệt ${(u.current + u.pending).toLocaleString('vi-VN')} — phiếu mới của chi nhánh sẽ vượt hạn mức`);
          }
        }
        weeks[input.week] = Object.fromEntries(Object.entries(input.branches).filter(([, v]) => v > 0));
      }
      await sameTx(trx, (trx) => savePolicy(trx, auth.tenantId, auth.actor, policyInputSchema.parse({ ...p, rule: { ...rule, weeks }, validFrom: p.validFrom ?? null, validTo: p.validTo ?? null }), p.id));
      await logEvents(auth.tenantId, [{ event: 'limit_week', docNo: '', user: auth.actorName, data: { policy: p.code, brand: p.scope.brandCode, week: input.week, note: input.note, before: truoc.branches, beforeSource: truoc.nguon, after: input.branches === null ? 'bỏ phân bổ riêng của tuần' : weeks[input.week] } }]);
      return { week: input.week, branches: weeks[input.week] ?? null, warnings: canhBao };
    },
  }),
  defineAction({
    id: 'mua-hang.rebate.preview', title: 'Tính thưởng cuối kỳ (xem trước)', tags,
    get permission() { return perm('mua-hang:rebate-read'); }, effect: 'read', idempotency: 'none',
    input: z.object({ policyCode: z.string().min(1), period: z.string().min(4), manualTotal: z.number().nonnegative().optional() }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/rebates/preview' }, mcp: false, ai: 'read' },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const a = ctx.legacyAuth; const cx = await ctxOf(a.tenantId);
      const p = cx.policies.find((x) => x.code === input.policyCode && ['period_rebate', 'target_rebate', 'stage_rebate'].includes(x.kind));
      if (!p) throw Errors.notFound('chính sách thưởng');
      if (p.kind === 'stage_rebate' && input.manualTotal !== undefined) throw Errors.validation('Thưởng theo giai đoạn tính theo doanh số từng ngày từ phiếu đã duyệt — không nhập doanh số tay');
      return await rebatePreview(trx, a.tenantId, cx, p, input.period, input.manualTotal);
    },
  }),
  defineAction({
    id: 'mua-hang.unit.lookup', title: 'ĐVT của nhiều mã (danh sách dài: gửi trong thân)', tags,
    get permission() { return perm('mua-hang:document-read'); }, effect: 'read', idempotency: 'none',
    input: z.object({ skus: z.array(z.string().max(64)).max(20000) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/units' }, mcp: false, ai: 'read' },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      return await unitsOf(trx, ctx.legacyAuth.tenantId, input.skus);
    },
  }),
];

/**
 * [2026-12-08 10:30 PM Nguyễn Văn Thủy] TS — phiếu mua CCDC / TSCĐ / chờ phân bổ ghi sổ xong: phát sự kiện mua-hang.receipt.asset-cards-posted kèm mã thẻ
 *   khai trên dòng; phân hệ Tài sản nghe để nối thẻ về chứng từ mua + phiếu Ghi tăng (không ghi bảng tài sản từ đây — SC-MOD-2, SC-LAYER-2) (đóng góp)
 */
async function theDaGhiSo<T extends { status?: string; docNo?: string; docDate?: string; lines?: { assetCodes?: string[] }[]; links?: { eventId: string; role: string }[] }>(ctx: { events: { emit: (type: string, data: Record<string, unknown>, opts: { subject: string; dedupeKey?: string }) => Promise<unknown> } }, d: T): Promise<T> {
  const codes = [...new Set((d.lines ?? []).flatMap((l) => l.assetCodes ?? []))];
  const ln = d.links ?? [];
  const ev = ln.filter((l) => l.role.startsWith('Mua — ')).slice(-1)[0]?.eventId ?? ln.slice(-1)[0]?.eventId;
  if (d.status === 'approved' && codes.length && ev) await ctx.events.emit('mua-hang.receipt.asset-cards-posted', { docNo: d.docNo, docDate: d.docDate, eventId: ev, codes }, { subject: `mua-hang.document:${d.docNo}`, dedupeKey: `the-mua:${d.docNo}:${ev}` });
  return d;
}
