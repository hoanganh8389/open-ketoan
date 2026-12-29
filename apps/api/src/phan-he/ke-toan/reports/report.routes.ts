// @bizcity-layer D modules/ke-toan
// [2026-12-24 05:55 PM Nguyễn Văn Thủy] LOAI-TRU — tham số loaiTruNoiBo cho cân đối phát sinh và công nợ đối tượng (đóng góp)
/**
 * Báo cáo.
 *   GET /api/v1/reports/trial-balance     Bảng cân đối số phát sinh
 *   GET /api/v1/reports/account-ledger    Sổ chi tiết tài khoản
 *   GET /api/v1/reports/sales-invoices    Bảng kê hoá đơn bán ra
 *   GET /api/v1/reports/income-statement  Báo cáo kết quả hoạt động kinh doanh
 *   GET /api/v1/reports/balance-sheet     Báo cáo tình hình tài chính (B01-DN)
 *   GET /api/v1/reports/tax-summary       Bảng tổng hợp thuế GTGT
 *   GET /api/v1/reports/cash-balances     Bảng kê số dư tiền
 *   GET /api/v1/reports/cash-items        Dòng tiền theo mục thu / chi
 *   GET /api/v1/reports/posting-summary   Bảng tổng hợp chứng từ
 *   GET /api/v1/reports/expense-by-dimension  Chi phí theo khoản mục, bộ phận, hợp đồng
 *   GET /api/v1/reports/aging             Công nợ theo tuổi nợ
 *   GET /api/v1/reports/profit-by-contract  Lãi lỗ theo hợp đồng (tổng hợp / chi tiết theo tài khoản)
 *   GET /api/v1/reports/debt-by-employee  Công nợ theo nhân viên
 *   GET /api/v1/reports/debt-by-item      Công nợ theo mặt hàng
 *   GET /api/v1/reports/internal-pairs    Đối soát nội bộ theo cặp đơn vị hạch toán
 *   GET /api/v1/reports/chain-control     Trung tâm kiểm soát chuỗi: tám chỉ số, cây đơn vị (BL-14)
 *   GET /api/v1/reports/chain-control/docs  Danh sách chứng từ của một chỉ số (BL-14)
 *   GET /api/v1/reports/document-checks   Kiểm tra chứng từ, hoá đơn
 *   GET /api/v1/reports/journal           Sổ nhật ký chung
 *   GET /api/v1/reports/partner-balances  Tổng hợp công nợ theo đối tượng
 *   GET /api/v1/reports/dashboard         Số liệu tổng quan
 *   GET /api/v1/reports/cash-journal      Sổ nhật ký thu tiền / chi tiền (S03a1)
 *   GET /api/v1/reports/sales-journal     Sổ nhật ký bán hàng
 *   GET /api/v1/reports/purchase-journal  Sổ nhật ký mua hàng
 *   GET /api/v1/reports/voucher-listing   Bảng kê chi tiết chứng từ
 *   GET /api/v1/reports/cash-flow         Báo cáo lưu chuyển tiền tệ
 *
 * branchCodes: danh sách mã chi nhánh cách nhau dấu phẩy; bỏ trống = toàn bộ.
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { authOf, requireAuthenticated, requirePermission } from '../../../core/auth.js';
import { ok, pageMeta, pageQuerySchema, queryBool } from '../../../core/http.js';
import { reportService, resolveScope } from './report.service.js';
import { Errors } from '../../../core/errors.js';
import { KPIS, chainControl, chainControlDocs, type KpiKey } from './kiem-soat-chuoi.js'; // [2026-12-21 09:45 PM kiennt] BL-14 — trung tâm kiểm soát chuỗi (đóng góp)
import { listActions, runAction } from '@bizcity/platform/core/actions';
import { periodReadiness, viecChanCua } from './san-sang-khoa-ky.js'; // [2026-12-22 10:20 AM kiennt] BL-11 — sẵn sàng khoá kỳ theo đơn vị (đóng góp)
import { internalPairDetail, internalPairs } from './internal-pairs.js';
import { BCTC_REPORTS, bctcSaveSchema, lapBctcService } from './lap-bctc.js';
import { bctcTongHopService } from './bctc-tong-hop.js'; // [2026-12-22 08:50 AM kiennt] BL-12 — bộ báo cáo tổng hợp có loại trừ (đóng góp)
// [2026-11-13 08:00 PM kiennt] NT-HT-003 — Lập BCTC gác theo thao tác màn ACC99 (lưu / xoá) (đóng góp)
import { perm } from '../../../modules/access/permissions.js';
import { coMotTrong } from '../../../modules/access/quyen-chi-nhanh.js';
import { defineAction, mountActions, registerActions, type AnyActionDef } from '../../../core/actions.js';
import { reportActions } from './report.actions.js';
import { EXPENSE_GROUPS, type ExpenseGroup } from './control-reports.js';

const tags = ['Báo cáo'];
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const branchCodes = z
  .string()
  .optional()
  .transform((s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : undefined));
const POSTING_GROUPS = ['branch', 'month', 'docType', 'costItem', 'reason'] as const;
const postingGroups = z
  .string()
  .optional()
  .transform((s) => (s ? s.split(',').map((x) => x.trim()).filter((x): x is (typeof POSTING_GROUPS)[number] => (POSTING_GROUPS as readonly string[]).includes(x)) : undefined))
  .describe('Gom thêm theo: branch, month, docType, costItem, reason (cách nhau dấu phẩy)');

// [2026-12-02 06:50 PM Johnny Chu - Chu Hoàng Anh] AN-TOAN-807 — SC-ACT-1 (#807): ghi / xoá BCTC đã lập qua defineAction — cùng quyền (thao tác luu / xoa của màn ACC99), cùng đường,
//   cùng dịch vụ; thêm bằng chứng (audit_logs), Idempotency-Key, kiểm zod của lõi. Web (lib/api.ts) và test (helpers.call) luôn gửi khoá.
// mỗi lần dựng app gắn CÙNG đối tượng action (registry của lõi chặn trùng mã khác đối tượng)
const bctcWriteActions = [
  defineAction({
    id: 'ke-toan.financial-statement.save', title: 'Ghi bộ báo cáo tài chính đã lập', tags,
    get permission() { return perm('ke-toan:financial-statement-save'); }, // [2026-11-13 08:00 PM kiennt] NT-HT-003 — thao tác luu của màn ACC99 (đóng góp)
    effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: bctcSaveSchema, output: z.any(),
    expose: { http: { method: 'PUT', path: '/api/v1/financial-statements' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'financial_statement', objectId: (i, o) => String((o as { id?: unknown } | null)?.id ?? i.id ?? '') || undefined },
    handler: async (ctx, input) => lapBctcService.ghiBo(ctx.legacyAuth, input),
  }),
  defineAction({
    id: 'ke-toan.financial-statement.delete', title: 'Xoá bộ báo cáo tài chính đã lập', tags,
    get permission() { return perm('ke-toan:financial-statement-delete'); }, // [2026-11-13 08:00 PM kiennt] NT-HT-003 — thao tác xoa của màn ACC99 (đóng góp)
    effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: z.object({ id: z.coerce.number().int().positive() }), output: z.any(),
    expose: { http: { method: 'DELETE', path: '/api/v1/financial-statements/:id' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'financial_statement', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => lapBctcService.remove(ctx.legacyAuth, input.id),
  }),
] as AnyActionDef[];

// [2026-12-22 12:10 PM kiennt] BL-11 — khoá kỳ một đơn vị khi hết việc chặn (Q-06, UAT56): tính lại việc chặn của đúng đơn vị; còn việc chặn ⇒ 409 nêu từng việc;
//   không còn ⇒ chạy action khoá kỳ của lõi (core.period.lock: tự chẩn đoán, nhật ký khoá, sự kiện giữ nguyên), khoá mọi loại chứng từ của đơn vị (đóng góp)
const khoaDonViActions = [
  defineAction({
    id: 'ke-toan.period.lock-unit', title: 'Khoá kỳ một đơn vị khi không còn việc chặn', tags,
    permission: 'periods:lock' as never, effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: z.object({
      year: z.number().int().min(2000).max(2100), month: z.number().int().min(1).max(12), branchCode: z.string().trim().min(1).max(64),
      acceptDiagnostics: z.string().trim().max(500).optional().describe('Lý do chấp nhận lỗi chẩn đoán khi sổ có lỗi toàn vẹn (≥ 10 ký tự)'),
    }),
    output: z.object({ locked: z.literal(true) }),
    expose: { http: { method: 'POST', path: '/api/v1/periods/unit-locks' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'period', objectId: (i) => `${i.year}-${String(i.month).padStart(2, '0')}:${i.branchCode}` },
    handler: async (ctx, b) => {
      const u = await viecChanCua(ctx.legacyAuth, b.year, b.month, b.branchCode);
      if (!u) throw Errors.notFound(`đơn vị ${b.branchCode}`);
      if (u.status === 'bi_chan') {
        throw Errors.conflict(`Chưa khoá được kỳ ${String(b.month).padStart(2, '0')}/${b.year} của ${u.name}: ${u.blockers.map((x) => `${x.label} (${x.detail})`).join('; ')}`, { blockers: u.blockers });
      }
      const def = listActions().find((a) => a.id === 'core.period.lock');
      if (!def) throw Errors.notReady('Chưa đăng ký action core.period.lock');
      await runAction(def, { year: b.year, month: b.month, branchCode: b.branchCode, docType: '*', ...(b.acceptDiagnostics ? { acceptDiagnostics: b.acceptDiagnostics } : {}) },
        { auth: ctx.legacyAuth, requestId: ctx.requestId });
      return { locked: true as const };
    },
  }),
] as AnyActionDef[];

// [2026-12-22 08:50 AM kiennt] BL-12 — lập / gửi / duyệt / trả lại bộ báo cáo tổng hợp: lập và gửi theo thao tác lapTongHop của ACC99,
//   duyệt và trả lại đòi quyền khoá kỳ (kế toán trưởng); người lập không tự duyệt (409). Không ghi gì vào sổ (đóng góp)
const kyTongHop = z.object({ year: z.coerce.number().int().min(2000).max(2100), month: z.coerce.number().int().min(1).max(12).optional() });
const idTongHop = z.object({ id: z.coerce.number().int().positive() });
const tongHopActions = [
  defineAction({
    id: 'ke-toan.combined-report.prepare', title: 'Lập bộ báo cáo tài chính tổng hợp (loại trừ ngoài sổ)', tags,
    get permission() { return perm('ke-toan:financial-statement-consolidate'); },
    effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: kyTongHop, output: z.any(),
    expose: { http: { method: 'POST', path: '/api/v1/combined-reports' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'combined_report', objectId: (_i, o) => String((o as { id?: unknown } | null)?.id ?? '') || undefined },
    handler: async (ctx, input) => bctcTongHopService.lapBo(ctx.legacyAuth, input),
  }),
  defineAction({
    id: 'ke-toan.combined-report.submit', title: 'Gửi duyệt bộ báo cáo tổng hợp', tags,
    get permission() { return perm('ke-toan:financial-statement-consolidate'); },
    effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: idTongHop, output: z.any(),
    expose: { http: { method: 'POST', path: '/api/v1/combined-reports/:id/submit' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'combined_report', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => bctcTongHopService.guiDuyetBo(ctx.legacyAuth, input.id),
  }),
  defineAction({
    id: 'ke-toan.combined-report.approve', title: 'Duyệt bộ báo cáo tổng hợp', tags,
    permission: 'periods:lock',
    effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: idTongHop, output: z.any(),
    expose: { http: { method: 'POST', path: '/api/v1/combined-reports/:id/approve' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'combined_report', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => bctcTongHopService.duyetBo(ctx.legacyAuth, input.id),
  }),
  defineAction({
    id: 'ke-toan.combined-report.return', title: 'Trả lại bộ báo cáo tổng hợp (ghi lý do)', tags,
    permission: 'periods:lock',
    effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: idTongHop.extend({ reason: z.string().trim().min(1, 'Ghi lý do trả lại') }), output: z.any(),
    expose: { http: { method: 'POST', path: '/api/v1/combined-reports/:id/return' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'combined_report', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => bctcTongHopService.traLaiBo(ctx.legacyAuth, input.id, input.reason),
  }),
] as AnyActionDef[];

export async function reportRoutes(app: FastifyInstance): Promise<void> {
  // Công cụ đọc accounting.* cho trợ lý AI (MCP) — chỉ vào registry action, không thêm route HTTP.
  registerActions(reportActions);
  const r = app.withTypeProvider<ZodTypeProvider>();
  const pre = requirePermission('reports:read');
  // [2026-12-27 07:45 AM Nguyễn Văn Thủy] HT12-CHUAN — màn ACC99 gác ở máy chủ: quyền báo cáo hoặc quyền xem lập BCTC (đóng góp)

  // [2026-11-11 Nguyễn Văn Thủy] Lập báo cáo tài chính (ACC99): lập số theo kỳ, lưu bộ đã lập (đóng góp)
  const idParam = z.object({ id: z.coerce.number().int().positive() });
  r.get('/api/v1/financial-statements', {
    preHandler: [requireAuthenticated(), coMotTrong('reports:read', perm('ke-toan:financial-statement-read'))],
    schema: { tags, summary: 'Báo cáo tài chính đã lập (danh sách)' },
    handler: async (req) => ok(await lapBctcService.list(authOf(req))),
  });
  r.get('/api/v1/financial-statements/build', {
    preHandler: [requireAuthenticated(), coMotTrong('reports:read', perm('ke-toan:financial-statement-read'))],
    schema: { tags, summary: 'Lập số báo cáo tài chính cho một kỳ (B01, B02, B03 từ sổ)', querystring: z.object({ from: date, to: date, reports: z.string().default(BCTC_REPORTS.join(',')).transform((s) => s.split(',').filter((x): x is (typeof BCTC_REPORTS)[number] => (BCTC_REPORTS as readonly string[]).includes(x))) }) },
    handler: async (req) => ok(await lapBctcService.build(authOf(req), req.query)),
  });
  r.get('/api/v1/financial-statements/:id', {
    preHandler: [requireAuthenticated(), coMotTrong('reports:read', perm('ke-toan:financial-statement-read'))],
    schema: { tags, summary: 'Một bộ báo cáo tài chính đã lập', params: idParam },
    handler: async (req) => ok(await lapBctcService.get(authOf(req), req.params.id)),
  });
  mountActions(app, bctcWriteActions);
  // [2026-12-22 08:50 AM kiennt] BL-12 — bộ báo cáo tổng hợp: xem bộ theo sổ hiện tại + các lần đã lập (đóng góp)
  r.get('/api/v1/combined-reports', {
    preHandler: pre,
    schema: { tags, summary: 'Bộ báo cáo tài chính tổng hợp của kỳ: số theo sổ hiện tại và các lần đã lập', querystring: kyTongHop },
    handler: async (req) => ok(await bctcTongHopService.xem(authOf(req), req.query)),
  });
  r.get('/api/v1/combined-reports/:id', {
    preHandler: pre,
    schema: { tags, summary: 'Một lần lập bộ báo cáo tổng hợp (số đã chụp, lịch sử gửi / trả lại / duyệt)', params: idTongHop },
    handler: async (req) => ok(await bctcTongHopService.mot(authOf(req), req.params.id)),
  });
  mountActions(app, tongHopActions);

  r.get('/api/v1/reports/trial-balance', {
    preHandler: pre,
    schema: {
      tags,
      summary: 'Bảng cân đối số phát sinh',
      querystring: z.object({ from: date, to: date, branchCodes, account: z.string().optional(), postingOnly: queryBool, loaiTruNoiBo: queryBool.describe('Loại trừ nội bộ khi phạm vi từ 2 chi nhánh: thêm loaiTru / tongHop mỗi dòng') }),
    },
    handler: async (req) => ok(await reportService.trialBalance(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/account-ledger', {
    preHandler: pre,
    schema: {
      tags,
      summary: 'Sổ chi tiết tài khoản',
      querystring: z.object({
        account: z.string().min(1),
        from: date,
        to: date,
        branchCodes,
        partnerCode: z.string().optional(),
        showCorrections: queryBool.describe('Hiện cả bút toán gốc đã sửa và bút toán ghi số âm'),
        kind: z.enum(['detail', 'ledger', 'partner', 'cash']).default('detail').describe('detail sổ chi tiết | ledger sổ cái | partner sổ chi tiết công nợ | cash sổ quỹ, tiền gửi'),
        groupMode: z.coerce.number().int().min(1).max(3).default(1).transform((v) => v as 1 | 2 | 3).describe('1 từng dòng | 2 theo chứng từ + TK đối ứng | 3 theo chứng từ'),
        counterAccount: z.string().optional().describe('Lọc theo tài khoản đối ứng (đầu số)'),
        docType: z.string().optional().describe('Lọc theo loại chứng từ'),
        sku: z.string().trim().max(64).optional().describe('Mã hàng, mã cũ hay mã đã gộp đều được: lấy toàn bộ dòng sổ của mặt hàng, số dư đầu kỳ cũng vậy (vd 156 chi tiết theo mã hàng)'),
        codeOnly: queryBool.optional().describe('Chỉ lấy phần ghi dưới đúng mã này, không gồm mã cũ / mã đã gộp'),
      }),
    },
    handler: async (req) => ok(await reportService.accountLedger(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/sales-invoices', {
    preHandler: pre,
    schema: { tags, summary: 'Bảng kê hoá đơn bán ra (direction=output) hoặc mua vào (direction=input)', querystring: z.object({ from: date, to: date, branchCodes, direction: z.enum(['output', 'input']).default('output'), merge: z.enum(['0', '1']).optional().transform((v) => v === '1').describe('1 = cộng gộp theo từng hoá đơn') }) },
    handler: async (req) => ok(await reportService.salesInvoices(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/income-statement', {
    preHandler: pre,
    schema: { tags, summary: 'Báo cáo kết quả hoạt động kinh doanh (B02-DN)', querystring: z.object({ from: date, to: date, branchCodes }) },
    handler: async (req) => ok(await reportService.incomeStatement(authOf(req), req.query)),
  });

  const ranged = z.object({ from: date, to: date, branchCodes });

  r.get('/api/v1/reports/balance-sheet', {
    preHandler: pre,
    schema: { tags, summary: 'Báo cáo tình hình tài chính (B01-DN, Thông tư 99)', querystring: ranged },
    handler: async (req) => ok(await reportService.balanceSheet(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/tax-summary', {
    preHandler: pre,
    schema: { tags, summary: 'Bảng tổng hợp thuế GTGT theo chi nhánh', querystring: z.object({ from: date, to: date, branchCodes }) },
    handler: async (req) => ok(await reportService.taxSummary(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/cash-items', {
    preHandler: pre,
    schema: { tags, summary: 'Dòng tiền: thu / chi trên tài khoản tiền theo mục thu / chi', querystring: ranged },
    handler: async (req) => ok(await reportService.cashItems(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/cash-balances', {
    preHandler: pre,
    schema: {
      tags,
      summary: 'Bảng kê số dư tiền',
      querystring: ranged.extend({ accounts: z.string().optional().transform((s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : undefined)).describe('Đầu số tài khoản tiền, cách nhau dấu phẩy; mặc định 111,112,113') }),
    },
    handler: async (req) => ok(await reportService.cashBalances(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/posting-summary', {
    preHandler: pre,
    schema: {
      tags,
      summary: 'Bảng tổng hợp chứng từ theo cặp tài khoản',
      querystring: ranged.extend({ docType: z.string().trim().optional(), groups: postingGroups, byDocType: queryBool.describe('Cũ: tương đương groups=docType') }),
    },
    handler: async (req) => {
      const groups = [...(req.query.groups ?? []), ...(req.query.byDocType ? (['docType'] as const) : [])];
      return ok(await reportService.postingSummary(authOf(req), { ...req.query, groups }));
    },
  });

  r.get('/api/v1/reports/cash-journal', {
    preHandler: pre,
    schema: {
      tags,
      summary: 'Sổ nhật ký thu tiền / chi tiền (mẫu S03a1)',
      querystring: ranged.extend({
        account: z.string().trim().min(1).default('111'),
        direction: z.enum(['in', 'out']).default('in').describe('in sổ thu tiền | out sổ chi tiền'),
        columns: z.string().optional().transform((s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 5) : undefined)).describe('Tối đa 5 đầu số tài khoản đối ứng, cách nhau dấu phẩy'),
      }),
    },
    handler: async (req) => ok(await reportService.cashJournal(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/sales-journal', {
    preHandler: pre,
    schema: {
      tags, summary: 'Sổ nhật ký bán hàng',
      querystring: ranged.extend({
        partnerCode: z.string().optional(),
        account: z.string().trim().max(20).optional().describe('Đầu số tài khoản doanh thu (5111, 5113…)'),
        productSkus: z.string().optional().describe('Mã hàng, cách nhau dấu phẩy'),
      }),
    },
    handler: async (req) => ok(await reportService.salesJournal(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/purchase-journal', {
    preHandler: pre,
    schema: { tags, summary: 'Sổ nhật ký mua hàng', querystring: ranged.extend({ partnerCode: z.string().optional() }) },
    handler: async (req) => ok(await reportService.purchaseJournal(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/voucher-listing', {
    preHandler: pre,
    schema: { tags, summary: 'Bảng kê chi tiết chứng từ (tối đa 1 tháng)', querystring: ranged.merge(pageQuerySchema).extend({ account: z.string().optional(), docType: z.string().optional() }) },
    handler: async (req) => {
      const data = await reportService.voucherListing(authOf(req), req.query);
      return ok(data, pageMeta(req.query, data.total));
    },
  });

  r.get('/api/v1/reports/cash-flow', {
    preHandler: pre,
    schema: { tags, summary: 'Báo cáo lưu chuyển tiền tệ (phương pháp trực tiếp)', querystring: ranged },
    handler: async (req) => ok(await reportService.cashFlow(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/expense-by-dimension', {
    preHandler: pre,
    schema: {
      tags,
      summary: 'Chi phí theo khoản mục, bộ phận, hợp đồng',
      querystring: ranged.extend({
        account: z.string().trim().min(1).default('64').describe('Đầu số tài khoản chi phí'),
        groupBy: z.string().default('costItem').transform((s) => s.split(',').map((x) => x.trim()).filter((x): x is ExpenseGroup => (EXPENSE_GROUPS as readonly string[]).includes(x))).describe('Gom theo: costItem, department, contract, employee, case, project, capitalSource, account (cách nhau dấu phẩy)'),
      }),
    },
    handler: async (req) => ok(await reportService.expenseByDimension(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/profit-by-contract', {
    preHandler: pre,
    schema: {
      tags,
      summary: 'Lãi lỗ theo hợp đồng',
      querystring: ranged.extend({ detail: queryBool.describe('true = chi tiết theo tài khoản'), contract: z.string().trim().optional().describe('Chỉ một hợp đồng') }),
    },
    handler: async (req) => ok(await reportService.profitByContract(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/aging', {
    preHandler: pre,
    schema: {
      tags,
      summary: 'Công nợ theo tuổi nợ',
      querystring: z.object({ asOf: date, account: z.string().trim().min(1).default('131'), step: z.coerce.number().int().min(1).max(365).default(30), branchCodes }),
    },
    handler: async (req) => ok(await reportService.aging(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/aging-due', {
    preHandler: pre,
    schema: {
      tags,
      summary: 'Công nợ theo tuổi nợ (theo hạn thanh toán từng khoản)',
      querystring: z.object({
        asOf: date, account: z.string().trim().min(1).default('131'), step: z.coerce.number().int().min(1).max(365).default(30), branchCodes,
        partnerCode: z.string().trim().optional(), groupCode: z.string().trim().optional().describe('Nhóm đối tượng'),
      }),
    },
    handler: async (req) => ok(await reportService.agingByDue(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/debt-by-term', {
    preHandler: pre,
    schema: {
      tags,
      summary: 'Sổ công nợ theo hạn thanh toán (theo chứng từ, kèm phiếu thanh toán)',
      querystring: z.object({ from: date, to: date, account: z.string().trim().min(1).default('131'), branchCodes, partnerCode: z.string().trim().optional(), groupCode: z.string().trim().optional() }),
    },
    handler: async (req) => ok(await reportService.debtByTerm(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/debt-by-employee', {
    preHandler: pre,
    schema: {
      tags,
      summary: 'Công nợ theo nhân viên',
      querystring: ranged.extend({
        account: z.string().trim().min(1).default('131').describe('Đầu số tài khoản công nợ'),
        employee: z.string().trim().optional().describe('Mã nhân viên; chuỗi rỗng = các dòng chưa gắn nhân viên'),
      }),
    },
    handler: async (req) => ok(await reportService.debtByEmployee(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/debt-by-item', {
    preHandler: pre,
    schema: {
      tags,
      summary: 'Công nợ theo mặt hàng',
      querystring: ranged.extend({
        account: z.string().trim().min(1).default('131').describe('Đầu số tài khoản công nợ'),
        partnerCode: z.string().trim().optional(),
      }),
    },
    handler: async (req) => ok(await reportService.debtByItem(authOf(req), req.query)),
  });

  // [2026-12-19 11:23 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-14: đọc bizcity_internal_pair_reconciliation cho màn TC02; không có tham số chi nhánh nên người bị giới hạn chi nhánh không đọc được (NT-HT-003)
  r.get('/api/v1/reports/internal-pairs', {
    preHandler: pre,
    schema: { tags, summary: 'Đối soát nội bộ theo cặp đơn vị công nợ, từng chiều, tới ngày (căn cứ theo chính sách tại ngày)', querystring: ranged.pick({ to: true }) },
    handler: async (req) => ok(await internalPairs(authOf(req).tenantId, req.query.to)),
  });

  // [2026-12-20 08:40 PM Nguyễn Văn Thủy] BL-02 — chi tiết một cặp: hai chiều, từng chứng từ còn mở có tuổi nợ, chứng từ lệch; cùng quyền với bảng cặp
  r.get('/api/v1/reports/internal-pairs/detail', {
    preHandler: pre,
    schema: { tags, summary: 'Chi tiết một cặp đơn vị công nợ nội bộ theo từng chiều, từng chứng từ', querystring: z.object({ to: date, unit: z.string().trim().min(1).max(64), counter: z.string().trim().min(1).max(64) }) },
    handler: async (req) => ok(await internalPairDetail(authOf(req).tenantId, req.query.to, req.query.unit, req.query.counter)),
  });

  // [2026-12-21 09:45 PM kiennt] BL-14 — trung tâm kiểm soát chuỗi (M01): tám chỉ số từ sổ, cây đơn vị cộng dồn; danh sách chứng từ của một chỉ số (đóng góp)
  //   Giá trị hàng (giá vốn) chỉ trả cho người có quyền xem giá vốn (ke-toan:cogs-read); thiếu quyền nhận null, không phải 0.
  const chainQuery = z.object({ from: date, to: date, branchCodes, unit: z.string().trim().min(1).max(64).optional().describe('Mã đơn vị: chỉ lấy đơn vị đó và các cấp con') });
  const chainArgs = async (req: Parameters<typeof authOf>[0], q: { from: string; to: string; branchCodes?: string[]; unit?: string }) => {
    const auth = authOf(req);
    const { branchIds } = await resolveScope(auth, q.branchCodes);
    return { tenantId: auth.tenantId, from: q.from, to: q.to, branchIds, unit: q.unit, canSeeCost: auth.permissions.has('ke-toan:cogs-read' as never) };
  };
  r.get('/api/v1/reports/chain-control', {
    preHandler: pre,
    schema: { tags, summary: 'Trung tâm kiểm soát chuỗi: tám chỉ số đọc từ sổ và số theo cây đơn vị (phần ghi tại đơn vị, cộng cả cấp con)', querystring: chainQuery },
    handler: async (req) => ok(await chainControl(await chainArgs(req, req.query))),
  });
  r.get('/api/v1/reports/chain-control/docs', {
    preHandler: pre,
    schema: {
      tags, summary: 'Danh sách chứng từ của một chỉ số ở trung tâm kiểm soát chuỗi: số dư đầu kỳ + từng chứng từ trong kỳ = số của chỉ số',
      querystring: chainQuery.merge(pageQuerySchema).extend({
        kpi: z.enum(KPIS.map((k) => k.key) as [KpiKey, ...KpiKey[]]),
      }),
    },
    handler: async (req) => {
      if (req.query.kpi === 'noiBo') throw Errors.validation('Công nợ nội bộ xem theo từng chiều, từng chứng từ ở thẻ B (đối soát cặp đơn vị)');
      const data = await chainControlDocs({ ...(await chainArgs(req, req.query)), kpi: req.query.kpi, page: req.query.page, pageSize: req.query.pageSize });
      return ok(data, pageMeta(req.query, data.total));
    },
  });

  r.get('/api/v1/reports/document-checks', {
    preHandler: pre,
    schema: { tags, summary: 'Kiểm tra chứng từ, hoá đơn', querystring: z.object({ from: date, to: date, branchCodes }) },
    handler: async (req) => ok(await reportService.documentChecks(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/journal', {
    preHandler: pre,
    schema: {
      tags,
      summary: 'Sổ nhật ký chung',
      querystring: pageQuerySchema.extend({
        from: date,
        to: date,
        branchCodes,
        docType: z.string().trim().optional().describe('Lọc một loại chứng từ: sale, sale_return, receipt, payment, manual'),
        search: z.string().trim().max(100).optional().describe('Số chứng từ, số bút toán, diễn giải, hoặc đầu số tài khoản'),
        account: z.string().trim().max(20).optional().describe('Số tài khoản (lọc theo đầu số, ví dụ 131)'),
        counterAccount: z.string().trim().max(20).optional().describe('Tài khoản đối ứng (đầu số)'),
        sku: z.string().trim().max(64).optional().describe('Mã hàng, mã cũ hay mã đã gộp đều được: lấy toàn bộ dòng định khoản của mặt hàng (vd hàng nhập mua, giá vốn)'),
        codeOnly: queryBool.optional().describe('Chỉ lấy phần ghi dưới đúng mã này, không gồm mã cũ / mã đã gộp'),
        groupMode: z.coerce.number().int().min(1).max(3).default(1).transform((v) => v as 1 | 2 | 3).describe('1 theo chi tiết chứng từ | 2 theo chứng từ + TK đối ứng | 3 theo chứng từ'),
        showCorrections: queryBool,
        corrections: z.enum(['hide', 'all', 'only']).optional().describe('hide = chỉ bút toán hiệu lực; all = cả bút toán đã đảo và ghi số âm; only = chỉ hai loại đó'),
      }),
    },
    handler: async (req) => {
      const data = await reportService.journal(authOf(req), req.query);
      return ok({ rows: data.rows, totals: data.totals }, pageMeta(req.query, data.total));
    },
  });

  r.get('/api/v1/reports/partner-balances', {
    preHandler: pre,
    schema: {
      tags,
      summary: 'Sổ tổng hợp công nợ phát sinh theo đối tượng',
      querystring: z.object({
        account: z.string().default('131').transform((s) => (s.trim() === '*' ? '' : s.trim())).describe('Đầu số tài khoản; * = mọi tài khoản theo dõi đối tượng'),
        from: date, to: date, branchCodes,
        hideZero: queryBool.describe('Ẩn đối tượng đã hết số dư cuối kỳ'),
        byBranch: queryBool.describe('Tách theo chi nhánh'),
        loaiTruNoiBo: queryBool.describe('Loại trừ nội bộ khi phạm vi từ 2 chi nhánh: thêm loaiTru / tongHop mỗi dòng'),
      }),
    },
    handler: async (req) => ok(await reportService.partnerBalances(authOf(req), req.query)),
  });

  r.get('/api/v1/reports/dashboard', {
    preHandler: pre,
    schema: { tags, summary: 'Số liệu tổng quan', querystring: z.object({ from: date, to: date }) },
    handler: async (req) => ok(await reportService.dashboard(authOf(req), req.query)),
  });

  // [2026-12-22 10:20 AM kiennt] BL-11 — sẵn sàng khoá kỳ theo đơn vị (M12, FR56, UAT56): ma trận ACC2; khoá một đơn vị khi hết việc chặn (đóng góp)
  //   Khoá: action ke-toan.period.lock-unit (khai ở đầu tệp).
  const kyQuery = z.object({ year: z.coerce.number().int().min(2000).max(2100), month: z.coerce.number().int().min(1).max(12) });
  r.get('/api/v1/reports/period-readiness', {
    preHandler: requirePermission('ledger:read'),
    schema: { tags, summary: 'Sẵn sàng khoá kỳ theo đơn vị: khoá được / bị chặn / đã khoá, việc chặn, cảnh báo', querystring: kyQuery.extend({ branchCodes }) },
    handler: async (req) => ok(await periodReadiness(authOf(req), req.query.year, req.query.month, req.query.branchCodes ?? null)),
  });
  mountActions(app, khoaDonViActions);
}
