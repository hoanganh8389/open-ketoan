// @bizcity-layer D modules/quy
// [2026-11-01 12:16 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — số đề nghị lấy từ documentNumbers.next của Kernel (documents.numbering), khoá dãy payment_request giữ nguyên; thôi ghi document_sequences (A-17)
/**
 * Yêu cầu thanh toán: đề nghị chi → duyệt một / hai cấp → lập phiếu chi hoặc báo nợ.
 * Mẫu đầu tiên chuyển sang defineAction (PHASES 2.5, bizcity_action@1 §9): mỗi thao tác là một action, runtime (core/actions.ts)
 * lo quyền, kiểm input, idempotency, giao dịch, bằng chứng, dry-run. Đường dẫn và khuôn phản hồi giữ như cũ.
 * Trạng thái, chuyển, cấp duyệt: vòng đời ở modules/phan-quyen/permissions (documents.workflow, PHASES 3.5) — runtime core/workflow.ts.
 *   GET  /api/v1/payment-requests?status=&partnerCode=&from=&to=      quy.payment-request.list
 *   GET  /api/v1/payment-requests/:id                                 quy.payment-request.get
 *   POST /api/v1/payment-requests                 (Idempotency-Key)   quy.payment-request.create — nháp, hoặc gửi duyệt luôn với submit = true
 *   PUT  /api/v1/payment-requests/:id                                 quy.payment-request.update — khi còn nháp / bị từ chối
 *   POST /api/v1/payment-requests/:id/submit                          quy.payment-request.submit
 *   POST /api/v1/payment-requests/:id/approve                         quy.payment-request.approve — cấp 1: payments:approve; cấp 2: payments:approve-final
 *   POST /api/v1/payment-requests/:id/reject                          quy.payment-request.reject — kèm lý do
 *   POST /api/v1/payment-requests/:id/cancel                          quy.payment-request.cancel — chưa chi
 *   POST /api/v1/payment-requests/:id/pay[?dryRun=1] (Idempotency-Key) quy.payment-request.pay — lập phiếu chi / báo nợ, trừ công nợ đã chọn
 *   GET / PUT /api/v1/payment-request-settings                        quy.payment-request-settings.get / .update — ngưỡng cấp duyệt thứ hai
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { fromCents, toCents, voucherInputSchema } from '@ketoan/contracts';
import { toNumber, type Db } from '../../../db/client.js';
import { Errors } from '../../../core/errors.js';
import { getSetting, setSetting } from '@bizcity/platform/core/settings';
import { idSchema } from '../../../core/http.js';
import { defineAction, mountActions, type ActionContext, type ActionDef, type ActionSideEffect, type AnyActionDef } from '../../../core/actions.js';
import type { WorkflowStep } from '../../../core/workflow.js';
import { workflowOf } from '../../../modules/access/workflows.js';
import { capDuyet } from '../../../modules/access/trinh-duyet.js';
import { documentNumbers, voucherService } from '../../../kernel/public.js';
import { CONTRACT_TYPE_DEFAULTS } from '@ketoan/contracts';
// [2026-12-20 11:34 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-31: lệnh theo mã đề nghị thanh toán tính chi nhánh của bản ghi, không theo header X-Chi-Nhanh
import { dangKyChiNhanhBanGhi, theoBang, thamSoChiNhanh } from '../../../modules/access/quyen-chi-nhanh.js';
dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/payment-requests\/:id(\/.*)?$/, tra: theoBang('payment_requests') });

const tags = ['Yêu cầu thanh toán'];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Máy trạng thái khai báo (documents.workflow): trạng thái, nhóm chuẩn, chuyển, quyền, cấp duyệt — modules/phan-quyen/permissions (vòng đời quy.payment-request). */
export const paymentRequestWorkflow = workflowOf('quy.payment-request');
const wf = paymentRequestWorkflow;

const bodySchema = z.object({
  requestDate: day,
  branchCode: z.string().trim().min(1).max(32),
  partnerCode: z.string().trim().min(1).max(64),
  dueDate: day.optional(),
  method: z.enum(['cash', 'bank']).default('bank'),
  description: z.string().trim().max(1000).default(''),
  sourceRef: z.string().trim().max(255).default('').describe('Chứng từ nguồn: số hợp đồng, đơn đặt hàng…'),
  items: z.array(z.object({ debtItemId: z.string().regex(/^[1-9][0-9]*$/), amount: z.number().finite().positive() })).max(200).default([]).describe('Các khoản phải trả đề nghị thanh toán'),
  amount: z.number().finite().positive().optional().describe('Số tiền, khi không chọn khoản công nợ nào'),
  debitAccount: z.string().trim().max(20).optional().describe('Tài khoản ghi Nợ, khi không chọn khoản công nợ nào'),
  contractScheduleId: z.string().regex(/^[1-9][0-9]*$/).optional(),
  submit: z.boolean().default(false),
});
type Body = z.infer<typeof bodySchema>;
interface StoredItem { debtItemId: string; docNo: string; accountCode: string; amount: number }

/** Số đề nghị: bộ đếm của Kernel (documents.numbering), khoá dãy payment_request giữ như cũ để không nhảy số. */
async function nextNo(trx: Db, tenantId: string, year: number): Promise<string> {
  const n = await documentNumbers.next(trx, tenantId, 'payment_request', year);
  return `YC${String(year).slice(2)}-${String(n).padStart(5, '0')}`;
}

/** Kiểm nội dung yêu cầu và dựng các trường lưu. */

/** [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9: loại hợp đồng của kỳ có bắt nghiệm thu không (DM19 ghép bộ mặc định; đọc danh mục, không import phân hệ hợp đồng) (đóng góp) */
async function canNghiemThu(trx: Db, tenantId: string, contractCode: string): Promise<boolean> {
  const c = await trx.selectFrom('dimensions').select('extra').where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', contractCode).executeTakeFirst();
  const type = String((c?.extra as { type?: string } | undefined)?.type ?? '');
  const t = await trx.selectFrom('dimensions').select('extra').where('tenant_id', '=', tenantId).where('kind', '=', 'contract_type').where('code', '=', type).executeTakeFirst();
  const x = { ...(CONTRACT_TYPE_DEFAULTS.find((d) => d.code === type)?.flags ?? {}), ...((t?.extra ?? {}) as Record<string, unknown>) } as { hasAcceptance?: boolean };
  return Boolean(x.hasAcceptance);
}

async function resolve(trx: Db, tenantId: string, b: Body, selfId?: string) {
  const partner = await trx.selectFrom('partners').select(['id', 'is_active']).where('tenant_id', '=', tenantId).where('code', '=', b.partnerCode).executeTakeFirst();
  if (!partner) throw Errors.validation(`Mã đối tượng này không tồn tại: ${b.partnerCode}`);
  const branch = await trx.selectFrom('branches').select('id').where('tenant_id', '=', tenantId).where('code', '=', b.branchCode).executeTakeFirst();
  if (!branch) throw Errors.validation(`Chi nhánh ${b.branchCode} chưa khai báo`);
  let items: StoredItem[] = [];
  let amount = b.amount ?? 0;
  if (b.items.length) {
    const rows = await trx.selectFrom('debt_items').selectAll().where('tenant_id', '=', tenantId).where('id', 'in', b.items.map((i) => i.debtItemId)).execute();
    items = b.items.map((i) => {
      const r = rows.find((x) => x.id === i.debtItemId);
      if (!r) throw Errors.validation('Khoản công nợ được chọn không còn tồn tại');
      if (r.partner_id !== partner.id) throw Errors.validation(`Chứng từ ${r.doc_no} không thuộc đối tượng ${b.partnerCode}`);
      if (r.side !== 'credit') throw Errors.validation(`Chứng từ ${r.doc_no} không phải khoản phải trả`);
      const left = toCents(toNumber(r.amount)) - toCents(toNumber(r.settled_amount));
      if (toCents(i.amount) > left) throw Errors.validation(`Số đề nghị ${i.amount.toLocaleString('vi-VN')} lớn hơn phần còn lại ${fromCents(left).toLocaleString('vi-VN')} của chứng từ ${r.doc_no}`);
      return { debtItemId: r.id, docNo: r.doc_no, accountCode: r.account_code, amount: i.amount };
    });
    amount = fromCents(items.reduce((s, i) => s + toCents(i.amount), 0));
  } else {
    if (!(amount > 0)) throw Errors.validation('Cần chọn khoản công nợ hoặc nhập số tiền');
    if (!b.debitAccount) throw Errors.validation('Khoản chi chưa ghi công nợ: cần chọn tài khoản ghi Nợ');
    const acc = await trx.selectFrom('accounts').select(['is_posting']).where('tenant_id', '=', tenantId).where('code', '=', b.debitAccount).executeTakeFirst();
    if (!acc?.is_posting) throw Errors.validation(`Tài khoản ${b.debitAccount} chưa có hoặc không phải tài khoản chi tiết`);
  }
  if (b.contractScheduleId) {
    const s = await trx.selectFrom('contract_schedules').select(['id', 'status', 'contract_code', 'seq', 'accepted_at']).where('tenant_id', '=', tenantId).where('id', '=', b.contractScheduleId).executeTakeFirst();
    if (!s) throw Errors.validation('Kỳ thanh toán hợp đồng không tồn tại');
    if (s.status !== 'pending') throw Errors.conflict('Kỳ hợp đồng này không còn ở trạng thái chưa trả');
    // [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9 tài liệu 30: loại hợp đồng có nghiệm thu từng kỳ → nghiệm thu xong mới lập yêu cầu thanh toán (đóng góp)
    if (!s.accepted_at && (await canNghiemThu(trx, tenantId, s.contract_code))) throw Errors.validation(`Kỳ ${s.seq} của hợp đồng ${s.contract_code} chưa nghiệm thu — nghiệm thu kỳ ở bước Kỳ thanh toán của hợp đồng rồi lập yêu cầu thanh toán`);
    // Một kỳ hợp đồng chỉ một yêu cầu thanh toán đang hiệu lực.
    let dup = trx.selectFrom('payment_requests').select('request_no').where('tenant_id', '=', tenantId).where('contract_schedule_id', '=', b.contractScheduleId).where('status', 'not in', ['rejected', 'cancelled']);
    if (selfId) dup = dup.where('id', '<>', selfId);
    const d = await dup.executeTakeFirst();
    if (d) throw Errors.conflict(`Kỳ hợp đồng này đã có yêu cầu thanh toán ${d.request_no}`);
  }
  return {
    request_date: b.requestDate, branch_code: b.branchCode, partner_id: partner.id, amount, due_date: b.dueDate ?? null, method: b.method,
    debit_account: items.length ? null : b.debitAccount ?? null, description: b.description, source_ref: b.sourceRef, items: JSON.stringify(items),
    contract_schedule_id: b.contractScheduleId ?? null,
  };
}

// [2026-11-18 Nguyễn Văn Thủy] ngưỡng duyệt cấp 2 ở kho cấu hình chung setting_values (0159, bỏ payment_request_settings) (đóng góp)
const THRESHOLD_KEY = 'bizcity.payment.approval_thresholds';
/** Ngưỡng cần cấp duyệt thứ hai (đ); null = mọi yêu cầu một cấp. */
async function secondLevelFrom(trx: Db, tenantId: string): Promise<number | null> {
  const v = Number((await getSetting(trx, tenantId, THRESHOLD_KEY)).value ?? 0);
  return v > 0 ? v : null;
}
// [2026-12-29 08:58 PM Nguyễn Văn Thủy] TRINH-DUYET — mẫu của khung trình duyệt chung: chính sách DUYET.QUY.PAYMENT-REQUEST[.<CN>] (HT12 · Trình duyệt) trước,
// chưa phát hành thì theo ngưỡng cấu hình cũ. Vòng đời CN05 có hai cấp nên số cấp kẹp trong 1..2 (đóng góp)
// [2026-12-30 01:11 AM Nguyễn Văn Thủy] VFER-D8 — truyền người lập: chính sách có luật nâng cấp theo vị trí người lập (PD-002) thì áp (đóng góp)
async function levelsFor(trx: Db, tenantId: string, amount: number, branchCode: string, nguoiLap: string): Promise<1 | 2> {
  const c = await capDuyet(trx, tenantId, 'quy.payment-request', { amount, branchCode, nguoiLap });
  if (c) return c.count >= 2 ? 2 : 1;
  const s = await secondLevelFrom(trx, tenantId);
  return s !== null && amount >= s ? 2 : 1;
}

async function load(trx: Db, tenantId: string, id: string, lock = false) {
  let q = trx.selectFrom('payment_requests').selectAll().where('tenant_id', '=', tenantId).where('id', '=', id);
  if (lock) q = q.forUpdate();
  const r = await q.executeTakeFirst();
  if (!r) throw Errors.notFound('yêu cầu thanh toán');
  return r;
}

async function list(trx: Db, tenantId: string, f: { status?: string; partnerCode?: string; from?: string; to?: string; id?: string; branchCodes?: string[] }) {
  let q = trx
    .selectFrom('payment_requests as r')
    .innerJoin('partners as p', 'p.id', 'r.partner_id')
    .leftJoin('accounting_events as d', 'd.id', 'r.paid_event_id')
    .selectAll('r')
    .select(['p.code as partner_code', 'p.name as partner_name', 'p.bank_account_no', 'p.bank_account_holder', 'p.bank_name', 'd.doc_no as paid_doc_no'])
    .where('r.tenant_id', '=', tenantId);
  if (f.id) q = q.where('r.id', '=', f.id);
  if (f.status === 'pending') q = q.where('r.status', 'in', wf.statesIn('pending'));
  else if (f.status) q = q.where('r.status', '=', f.status);
  if (f.partnerCode) q = q.where('p.code', '=', f.partnerCode);
  if (f.branchCodes?.length) q = q.where('r.branch_code', 'in', f.branchCodes);
  if (f.from) q = q.where('r.request_date', '>=', f.from);
  if (f.to) q = q.where('r.request_date', '<=', f.to);
  const rows = await q.orderBy('r.request_date', 'desc').orderBy('r.id', 'desc').execute();
  return rows.map((x) => ({
    id: x.id, requestNo: x.request_no, requestDate: x.request_date, branchCode: x.branch_code, partnerCode: x.partner_code, partnerName: x.partner_name,
    partnerBank: { accountNo: x.bank_account_no, holder: x.bank_account_holder, bankName: x.bank_name },
    amount: toNumber(x.amount), dueDate: x.due_date, method: x.method, debitAccount: x.debit_account, description: x.description, sourceRef: x.source_ref,
    items: x.items as unknown as StoredItem[], contractScheduleId: x.contract_schedule_id,
    status: x.status, statusLabel: wf.label(x.status), levelsRequired: x.levels_required,
    createdBy: x.created_by, createdByName: x.created_by_name, submittedAt: x.submitted_at,
    approved1By: x.approved1_by, approved1At: x.approved1_at, approved2By: x.approved2_by, approved2At: x.approved2_at,
    rejectedBy: x.rejected_by, rejectedReason: x.rejected_reason, paidDocumentId: x.paid_event_id, paidDocNo: x.paid_doc_no,
  }));
}

const idInput = z.object({ id: idSchema });
const prSchema = z.object({
  id: z.string(), requestNo: z.string(), requestDate: z.string(), branchCode: z.string(), partnerCode: z.string(), partnerName: z.string(),
  amount: z.number(), status: z.string(), statusLabel: z.string(), levelsRequired: z.number(),
}).passthrough();
const stateSchema = z.object({ id: z.string(), requestNo: z.string(), status: z.string() });

type Current = Awaited<ReturnType<typeof load>>;
type Patch = Record<string, unknown> & { extra?: Record<string, unknown> };
const reasonBody = z.object({ reason: z.string().trim().min(1, 'Cần ghi lý do').max(500) });

/**
 * Một chuyển của workflow thành một action (STD-DOC-3). Runtime workflow quyết định trạng thái nguồn hợp lệ, quyền (theo cấp /
 * theo trạng thái), chỉ người lập, lý do bắt buộc, trạng thái đích; `run` chỉ thêm cột riêng của chuyển (người duyệt, lúc duyệt…)
 * và việc chạm sổ. Mặc định idempotency 'natural': gửi lại thì trạng thái đã đổi, workflow chặn, không tạo thêm gì. Bằng chứng
 * (audit_logs, mã action, chuyển "từ → sang") do runtime action ghi.
 */
function transition<B extends z.ZodObject>(def: {
  verb: string; body?: B;
  idempotency?: 'required' | 'natural'; dryRun?: boolean; errors?: ActionDef['errors']; sideEffects?: ActionSideEffect[];
  run?: (ctx: ActionContext, cur: Current, body: z.infer<B>, step: WorkflowStep) => Promise<Patch>;
}): AnyActionDef {
  const t = wf.transition(def.verb);
  const body = (def.body ?? (wf.requiresReason(def.verb) ? reasonBody : z.object({}))) as z.ZodObject;
  return defineAction({
    id: `quy.payment-request.${def.verb}`, title: t.title, tags, permission: wf.gate(def.verb), effect: 'write',
    idempotency: def.idempotency ?? 'natural', dryRun: def.dryRun, errors: def.errors ?? ['NOT_FOUND', 'CONFLICT', 'FORBIDDEN'],
    sideEffects: def.sideEffects ?? ['documents'],
    input: idInput.merge(body), output: stateSchema.passthrough(),
    expose: { http: { method: 'POST', path: `/api/v1/payment-requests/:id/${def.verb}` }, mcp: true, ai: 'deny' },
    evidence: { objectType: 'payment_request', objectId: (_i, o) => o.requestNo },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const { id, ...body } = input as { id: string } & Record<string, unknown>;
      const cur = await load(trx, ctx.tenant.id, id, true);
      const step = wf.plan(def.verb, { status: cur.status, createdBy: cur.created_by, levelsRequired: cur.levels_required }, { id: ctx.actor.id, can: (p) => ctx.can(p) }, body as { reason?: string });
      const { extra, ...set } = (await def.run?.(ctx, cur, body as z.infer<B>, step)) ?? {};
      await trx.updateTable('payment_requests').set({ ...set, status: step.to, updated_at: new Date() }).where('id', '=', cur.id).execute();
      ctx.evidence.note('transition', `${step.from} → ${step.to}`);
      return { id: cur.id, requestNo: cur.request_no, status: step.to, ...extra };
    },
  });
}

export const paymentRequestActions: AnyActionDef[] = [
  defineAction({
    id: 'quy.payment-request.list', title: 'Danh sách yêu cầu thanh toán', tags, permission: 'documents:read', effect: 'read', idempotency: 'none',
    input: z.object({ status: z.string().optional().describe('draft, submitted, approved1, approved, rejected, paid, cancelled; pending = đang chờ duyệt'), partnerCode: z.string().optional(), from: day.optional(), to: day.optional(), branchCodes: thamSoChiNhanh.describe('Mã chi nhánh, cách nhau dấu phẩy; máy chủ ép theo phạm vi người dùng') }),
    output: z.array(prSchema),
    expose: { http: { method: 'GET', path: '/api/v1/payment-requests' }, mcp: true, ai: 'read' },
    handler: (ctx, input) => list(ctx.data.tx, ctx.tenant.id, input),
  }),
  defineAction({
    id: 'quy.payment-request.get', title: 'Một yêu cầu thanh toán', tags, permission: 'documents:read', effect: 'read', idempotency: 'none',
    input: idInput, output: prSchema,
    expose: { http: { method: 'GET', path: '/api/v1/payment-requests/:id' }, mcp: true, ai: 'read' },
    handler: async (ctx, input) => {
      const [row] = await list(ctx.data.tx, ctx.tenant.id, { id: input.id });
      if (!row) throw Errors.notFound('yêu cầu thanh toán');
      return row;
    },
  }),
  defineAction({
    id: 'quy.payment-request.create', title: 'Lập yêu cầu thanh toán', tags, permission: 'documents:write', effect: 'write', idempotency: 'required', dryRun: true, sideEffects: ['documents'],
    description: 'Lập nháp, hoặc gửi duyệt luôn với submit = true.',
    input: bodySchema, output: stateSchema, errors: ['VALIDATION_ERROR', 'CONFLICT', 'IDEMPOTENCY_CONFLICT'],
    expose: { http: { method: 'POST', path: '/api/v1/payment-requests', status: 201 }, mcp: true, ai: 'propose' },
    evidence: { objectType: 'payment_request', objectId: (_i, o) => o.requestNo },
    handler: async (ctx, b) => {
      const trx = ctx.data.tx;
      const values = await resolve(trx, ctx.tenant.id, b);
      const requestNo = await nextNo(trx, ctx.tenant.id, Number(b.requestDate.slice(0, 4)));
      const row = await trx.insertInto('payment_requests').values({
        tenant_id: ctx.tenant.id, request_no: requestNo, ...values, status: b.submit ? 'submitted' : 'draft', submitted_at: b.submit ? new Date() : null,
        levels_required: await levelsFor(trx, ctx.tenant.id, values.amount, values.branch_code, ctx.actor.id), created_by: ctx.actor.id, created_by_name: ctx.actor.name,
      }).returning(['id', 'request_no', 'status']).executeTakeFirstOrThrow();
      return { id: row.id, requestNo: row.request_no, status: row.status };
    },
  }),
  defineAction({
    id: 'quy.payment-request.update', title: 'Sửa yêu cầu thanh toán (nháp hoặc bị từ chối)', tags, permission: 'documents:write', effect: 'write', idempotency: 'natural', sideEffects: ['documents'],
    input: idInput.merge(bodySchema), output: z.object({ id: z.string(), requestNo: z.string() }), errors: ['NOT_FOUND', 'VALIDATION_ERROR', 'CONFLICT', 'FORBIDDEN'],
    expose: { http: { method: 'PUT', path: '/api/v1/payment-requests/:id' }, mcp: true, ai: 'propose' },
    evidence: { objectType: 'payment_request', objectId: (_i, o) => o.requestNo },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const { id, ...b } = input;
      const cur = await load(trx, ctx.tenant.id, id, true);
      if (!wf.editable(cur.status)) throw Errors.conflict('Chỉ sửa được yêu cầu còn nháp hoặc bị từ chối');
      if (cur.created_by !== ctx.actor.id && !ctx.can('documents:edit-all')) throw Errors.forbidden('Bạn chỉ sửa được yêu cầu do chính mình lập');
      const values = await resolve(trx, ctx.tenant.id, b, cur.id);
      await trx.updateTable('payment_requests').set({
        ...values, status: b.submit ? 'submitted' : 'draft', submitted_at: b.submit ? new Date() : null, levels_required: await levelsFor(trx, ctx.tenant.id, values.amount, values.branch_code, cur.created_by),
        approved1_by: null, approved1_at: null, approved2_by: null, approved2_at: null, rejected_by: null, rejected_reason: '', updated_at: new Date(),
      }).where('id', '=', cur.id).execute();
      return { id: cur.id, requestNo: cur.request_no };
    },
  }),
  transition({
    verb: 'submit',
    run: async (ctx, cur) => ({ submitted_at: new Date(), levels_required: await levelsFor(ctx.data.tx, ctx.tenant.id, toNumber(cur.amount), cur.branch_code, cur.created_by), rejected_by: null, rejected_reason: '' }),
  }),
  // Cấp 1 (payments:approve) hay cấp 2 (payments:approve-final) do workflow chọn theo trạng thái; đủ số cấp thì sang "Đã duyệt".
  transition({
    verb: 'approve',
    run: async (ctx, _cur, _b, step) => (step.level === 1 ? { approved1_by: ctx.actor.name, approved1_at: new Date() } : { approved2_by: ctx.actor.name, approved2_at: new Date() }),
  }),
  transition({
    verb: 'reject', body: z.object({ reason: z.string().trim().min(1, 'Cần ghi lý do từ chối').max(500) }),
    run: async (ctx, _cur, body) => ({ rejected_by: ctx.actor.name, rejected_reason: body.reason }),
  }),
  transition({ verb: 'cancel' }),
  // Chạm sổ: lập phiếu chi / báo nợ (voucherService → cửa ghi sổ). Gửi lặp sẽ tạo phiếu trùng nên idempotency bắt buộc;
  // ?dryRun=1 = xem trước phiếu và bút toán trong giao dịch rồi huỷ.
  transition({
    verb: 'pay', idempotency: 'required', dryRun: true, sideEffects: ['documents', 'ledger'],
    errors: ['NOT_FOUND', 'CONFLICT', 'FORBIDDEN', 'VALIDATION_ERROR', 'IDEMPOTENCY_CONFLICT', 'PERIOD_LOCKED', 'POSTING_FAILED'],
    // [2026-12-14 10:40 PM Nguyễn Văn Thủy] CPTT — bộ phận khi chi: TK ghi Nợ theo dõi bộ phận (vd 242 chờ phân bổ) thì chọn lúc chi, ghi vào dòng hạch toán (đóng góp)
    body: z.object({ docDate: day, moneyAccount: z.string().trim().min(3).max(20), counterparty: z.string().trim().max(255).optional(), department: z.string().trim().max(64).optional() }),
    run: async (ctx, cur, body) => {
      const trx = ctx.data.tx;
      const partner = await trx.selectFrom('partners').select(['code', 'name']).where('id', '=', cur.partner_id).executeTakeFirstOrThrow();
      const items = cur.items as unknown as StoredItem[];
      const description = cur.description || `Thanh toán theo yêu cầu ${cur.request_no}`;
      // Mỗi tài khoản công nợ một dòng; khoản chi chưa ghi công nợ thì một dòng theo tài khoản ghi Nợ đã khai.
      const byAccount = new Map<string, number>();
      for (const i of items) byAccount.set(i.accountCode, (byAccount.get(i.accountCode) ?? 0) + toCents(i.amount));
      const lines = items.length
        ? [...byAccount].map(([debitAccount, cents]) => ({ debitAccount, creditAccount: body.moneyAccount, amount: fromCents(cents), description }))
        : [{ debitAccount: cur.debit_account!, creditAccount: body.moneyAccount, amount: toNumber(cur.amount), description, ...(body.department ? { department: body.department } : {}) }];
      const input = voucherInputSchema.parse({
        docType: body.moneyAccount.startsWith('112') ? 'bank_payment' : 'payment',
        branchCode: cur.branch_code, docDate: body.docDate, description, counterparty: body.counterparty || partner.name, partnerCode: partner.code,
        reference: `Yêu cầu thanh toán ${cur.request_no}`, lines,
        // Chi chưa ghi công nợ mà ghi Nợ TK phải trả (331…): là khoản trả trước / đặt cọc cho nhà cung cấp.
        purpose: !items.length && cur.debit_account?.startsWith('331') ? 'deposit_paid' : undefined,
        settle: items.length ? items.map((i) => ({ debtItemId: i.debtItemId, amount: i.amount })) : undefined,
      });
      const created = await voucherService.createIn(trx, ctx.legacyAuth, input);
      // [2026-11-03 12:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W5 (SC-MOD-2): kỳ hợp đồng do bên sở hữu lịch hợp đồng đánh dấu "đã chi" khi nghe sự kiện — quy không ghi bảng contract_schedules
      if (cur.contract_schedule_id) {
        await ctx.events.emit('quy.payment-request.paid', { contractScheduleId: String(cur.contract_schedule_id), paidDate: body.docDate, paidRef: created.docNo }, { subject: `quy.payment-request:${cur.id}` });
      }
      ctx.evidence.note('voucher', created.docNo);
      return { paid_event_id: created.id, extra: { paidDocumentId: created.id, paidDocNo: created.docNo } };
    },
  }),
  defineAction({
    id: 'quy.payment-request-settings.get', title: 'Cấu hình duyệt yêu cầu thanh toán', tags, permission: 'documents:read', effect: 'read', idempotency: 'none',
    input: z.object({}), output: z.object({ secondLevelFrom: z.number().nullable() }),
    expose: { http: { method: 'GET', path: '/api/v1/payment-request-settings' }, mcp: true, ai: 'read' },
    handler: async (ctx) => {
      return { secondLevelFrom: await secondLevelFrom(ctx.data.tx, ctx.tenant.id) };
    },
  }),
  defineAction({
    id: 'quy.payment-request-settings.update', title: 'Đặt ngưỡng cần cấp duyệt thứ hai', tags, permission: 'settings:write', effect: 'write', idempotency: 'natural', sideEffects: ['settings'],
    input: z.object({ secondLevelFrom: z.number().positive().nullable().describe('null = mọi yêu cầu chỉ một cấp duyệt') }),
    output: z.object({ secondLevelFrom: z.number().nullable() }),
    expose: { http: { method: 'PUT', path: '/api/v1/payment-request-settings' }, ai: 'deny' },
    evidence: { objectType: 'setting_values' },
    handler: async (ctx, input) => {
      await setSetting(ctx.data.tx, { tenantId: ctx.tenant.id, actor: ctx.legacyAuth.actor, can: (p) => ctx.can(p as never) }, THRESHOLD_KEY,
        { value: Math.round(input.secondLevelFrom ?? 0) });
      return input;
    },
  }),
];

/** Gắn route HTTP cho các action yêu cầu thanh toán. */
export async function paymentRequestRoutes(app: FastifyInstance): Promise<void> {
  mountActions(app, paymentRequestActions);
}
