// @bizcity-layer D modules/hop-dong
/**
 * Lịch thanh toán hợp đồng.
 *   GET /api/v1/contracts/:code/schedules       các kỳ của một hợp đồng
 *   PUT /api/v1/contracts/:code/schedules       thay toàn bộ lịch của hợp đồng (kỳ đã trả giữ nguyên trạng thái nếu gửi lại cùng số kỳ)
 *   PATCH /api/v1/contract-schedules/:id        đánh dấu đã trả / chưa trả / huỷ một kỳ
 *   GET /api/v1/contract-schedules?from=&to=&status=&type=   các kỳ đến hạn của mọi hợp đồng (nhắc hạn)
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { db, toNumber, type Db } from '../../db/client.js';
import { CONTRACT_TYPE_DEFAULTS } from '@ketoan/contracts';
import { authOf, requirePermission } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { ok } from '../../core/http.js';
import { writeAudit } from '../../core/audit.js';
import { defineSubscriber } from '../../core/events.js';
import { defineAction, mountActions, type AnyActionDef, sameTx } from '@bizcity/platform/core/actions';

const tags = ['Danh mục: Hợp đồng'];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const STATUS = ['pending', 'paid', 'cancelled'] as const;

async function contractOf(tenantId: string, code: string) {
  const c = await db.selectFrom('dimensions').select(['code', 'name', 'extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', code).executeTakeFirst();
  if (!c) throw Errors.notFound(`hợp đồng ${code}`);
  return c;
}

const toDto = (s: { id: string; contract_code: string; seq: number; due_date: string; amount: string; tax_amount: string; description: string; status: string; paid_date: string | null; paid_ref: string; accepted_at?: Date | null; accepted_by?: string; acceptance_note?: string; recon?: unknown }) => ({
  id: s.id, contractCode: s.contract_code, seq: s.seq, dueDate: s.due_date, amount: toNumber(s.amount), taxAmount: toNumber(s.tax_amount),
  description: s.description, status: s.status, paidDate: s.paid_date, paidRef: s.paid_ref,
  // [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9: nghiệm thu, đối soát của kỳ (đóng góp)
  acceptedAt: s.accepted_at ? new Date(s.accepted_at).toISOString() : null, acceptedBy: s.accepted_by ?? '', acceptanceNote: s.acceptance_note ?? '', recon: (s.recon ?? null) as Recon | null,
});
interface Recon { revenue: number; fee: number; other: number; net: number; note: string; by: string; at: string }

/** [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9: cờ của loại hợp đồng (DM19 ghép bộ mặc định) — nghiệm thu / đối soát từng kỳ (đóng góp) */
export async function contractTypeFlagsOf(trx: Db, tenantId: string, contractCode: string): Promise<{ hasAcceptance: boolean; hasReconcile: boolean; type: string }> {
  const c = await trx.selectFrom('dimensions').select('extra').where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', contractCode).executeTakeFirst();
  const type = String((c?.extra as { type?: string } | undefined)?.type ?? 'goods_supplier');
  const t = await trx.selectFrom('dimensions').select('extra').where('tenant_id', '=', tenantId).where('kind', '=', 'contract_type').where('code', '=', type).executeTakeFirst();
  const d = CONTRACT_TYPE_DEFAULTS.find((x) => x.code === type)?.flags;
  const x = { ...(d ?? {}), ...((t?.extra ?? {}) as Record<string, unknown>) } as { hasAcceptance?: boolean; hasReconcile?: boolean };
  return { hasAcceptance: Boolean(x.hasAcceptance), hasReconcile: Boolean(x.hasReconcile), type };
}

// [2026-11-03 12:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W5 (SC-MOD-2)
/** Yêu cầu thanh toán gắn kỳ hợp đồng đã chi (quy.payment-request.paid) → kỳ "đã chi" + ngày + số phiếu. Giao lại không đổi gì. */
export const contractSchedulePaidSubscriber = defineSubscriber({
  id: 'ke-toan.contract-schedule-paid', module: 'ke-toan', on: ['quy.payment-request.paid'],
  handle: async (ctx, evt) => {
    const d = evt.data as { contractScheduleId: string; paidDate: string; paidRef: string };
    await ctx.tx.updateTable('contract_schedules')
      .set({ status: 'paid', paid_date: d.paidDate, paid_ref: d.paidRef, updated_by: `subscriber:ke-toan.contract-schedule-paid`, updated_at: new Date() })
      .where('tenant_id', '=', ctx.tenantId).where('id', '=', d.contractScheduleId).where('status', '<>', 'paid').execute();
  },
});

export async function contractScheduleRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();

  r.get('/api/v1/contracts/:code/schedules', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Lịch thanh toán của một hợp đồng', params: z.object({ code: z.string().min(1) }) },
    handler: async (req) => {
      const auth = authOf(req);
      await contractOf(auth.tenantId, req.params.code);
      const rows = await db.selectFrom('contract_schedules').selectAll().where('tenant_id', '=', auth.tenantId).where('contract_code', '=', req.params.code).orderBy('seq').execute();
      // [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9: kèm yêu cầu thanh toán đang hiệu lực của từng kỳ (đóng góp)
      const ids = rows.map((s) => s.id);
      const reqs = ids.length ? await db.selectFrom('payment_requests').select(['contract_schedule_id', 'request_no', 'status']).where('tenant_id', '=', auth.tenantId)
        .where('contract_schedule_id', 'in', ids).where('status', 'not in', ['rejected', 'cancelled']).execute() : [];
      return ok(rows.map((s) => { const pr = reqs.find((r) => r.contract_schedule_id === s.id); return { ...toDto(s), paymentRequestNo: pr?.request_no ?? '', paymentRequestStatus: pr?.status ?? '' }; }));
    },
  });

  r.get('/api/v1/contract-schedules', {
    preHandler: requirePermission('catalog:read'),
    schema: {
      tags,
      summary: 'Các kỳ thanh toán hợp đồng đến hạn (nhắc hạn)',
      querystring: z.object({ from: day.optional(), to: day, status: z.enum([...STATUS, 'all']).default('pending'), type: z.string().trim().optional() }),
    },
    handler: async (req) => {
      const auth = authOf(req);
      const q = req.query;
      let sel = db
        .selectFrom('contract_schedules as s')
        .innerJoin('dimensions as c', (j) => j.onRef('c.tenant_id', '=', 's.tenant_id').onRef('c.code', '=', 's.contract_code').on('c.kind', '=', 'contract'))
        .selectAll('s')
        .select(['c.name as contract_name', 'c.extra'])
        .where('s.tenant_id', '=', auth.tenantId)
        .where('s.due_date', '<=', q.to);
      if (q.from) sel = sel.where('s.due_date', '>=', q.from);
      if (q.status !== 'all') sel = sel.where('s.status', '=', q.status);
      const rows = await sel.orderBy('s.due_date').orderBy('s.contract_code').orderBy('s.seq').execute();
      const extraOf = (x: unknown) => (x ?? {}) as { type?: string; partnerCode?: string };
      const filtered = q.type ? rows.filter((s) => extraOf(s.extra).type === q.type) : rows;
      const partnerCodes = [...new Set(filtered.map((s) => extraOf(s.extra).partnerCode).filter((c): c is string => Boolean(c)))];
      const partners = partnerCodes.length ? await db.selectFrom('partners').select(['code', 'name']).where('tenant_id', '=', auth.tenantId).where('code', 'in', partnerCodes).execute() : [];
      // Yêu cầu thanh toán đang hiệu lực đã lập từ kỳ (DM-012): một kỳ chỉ một yêu cầu.
      const ids = filtered.map((s) => s.id);
      const reqs = ids.length
        ? await db.selectFrom('payment_requests').select(['contract_schedule_id', 'request_no', 'status']).where('tenant_id', '=', auth.tenantId)
            .where('contract_schedule_id', 'in', ids).where('status', 'not in', ['rejected', 'cancelled']).execute()
        : [];
      const today = new Date().toISOString().slice(0, 10);
      return ok(filtered.map((s) => {
        const e = extraOf(s.extra);
        const pr = reqs.find((r) => r.contract_schedule_id === s.id);
        return {
          paymentRequestNo: pr?.request_no ?? '', paymentRequestStatus: pr?.status ?? '',
          ...toDto(s), contractName: s.contract_name, contractType: e.type ?? '', partnerCode: e.partnerCode ?? '',
          partnerName: partners.find((p) => p.code === e.partnerCode)?.name ?? '', overdue: s.status === 'pending' && s.due_date < today,
        };
      }));
    },
  });
  mountActions(app, contractScheduleWriteActions);
}

// [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): route ghi qua defineAction — quyền, kiểm input, idempotency, giao dịch, bằng chứng do runtime; đường dẫn / thân yêu cầu / mã 201 như cũ.
// Mã cũ trong handler chạy trong giao dịch của action (sameTx); service tự mở giao dịch có bản *In.
const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);

export const contractScheduleWriteActions: AnyActionDef[] = [
  defineAction({
    id: 'core.contract-schedule.replace', title: 'Lưu lịch thanh toán của hợp đồng (thay toàn bộ)', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: (z.object({
        schedules: z.array(z.object({
          seq: z.number().int().positive(),
          dueDate: day,
          amount: z.number().min(0),
          taxAmount: z.number().min(0).default(0),
          description: z.string().trim().max(500).default(''),
          status: z.enum(STATUS).default('pending'),
          paidDate: day.nullish(),
          paidRef: z.string().trim().max(255).default(''),
        })).max(600),
      })).merge(z.object({ code: z.string().min(1) })), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/contracts/:code/schedules' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract_schedule', objectId: (i) => String(i.code) },
    handler: async (ctx, input) => {
      const { code: _code, ...reqBody } = input;
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      const code = input.code;
      await contractOf(auth.tenantId, code);
      const seqs = reqBody.schedules.map((s) => s.seq);
      if (new Set(seqs).size !== seqs.length) throw Errors.validation('Số kỳ bị trùng');
      await sameTx(trx, async (trx) => {
        // [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9: giữ nghiệm thu / đối soát theo số kỳ khi lưu lại lịch (đóng góp)
        const cu = new Map((await trx.selectFrom('contract_schedules').select(['seq', 'accepted_at', 'accepted_by', 'acceptance_note', 'recon']).where('tenant_id', '=', auth.tenantId).where('contract_code', '=', code).execute()).map((r) => [r.seq, r]));
        await trx.deleteFrom('contract_schedules').where('tenant_id', '=', auth.tenantId).where('contract_code', '=', code).execute();
        if (reqBody.schedules.length) {
          await trx.insertInto('contract_schedules').values(reqBody.schedules.map((s) => ({
            tenant_id: auth.tenantId, contract_code: code, seq: s.seq, due_date: s.dueDate, amount: s.amount, tax_amount: s.taxAmount,
            description: s.description, status: s.status, paid_date: s.status === 'paid' ? s.paidDate ?? null : null, paid_ref: s.paidRef, updated_by: auth.actor,
            accepted_at: cu.get(s.seq)?.accepted_at ?? null, accepted_by: cu.get(s.seq)?.accepted_by ?? '', acceptance_note: cu.get(s.seq)?.acceptance_note ?? '',
            recon: cu.get(s.seq)?.recon ? JSON.stringify(cu.get(s.seq)!.recon) : null,
          }))).execute();
        }
        await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'contract_schedule.save', objectType: 'contract', objectId: code, after: { periods: reqBody.schedules.length } });
      });
      return { code, periods: reqBody.schedules.length };
    },
  }),
  defineAction({
    id: 'core.contract-schedule.update', title: 'Đánh dấu một kỳ đã trả / chưa trả / huỷ', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: (z.object({ status: z.enum(STATUS), paidDate: day.nullish(), paidRef: z.string().trim().max(255).default('') })).merge(z.object({ id: z.string().regex(/^\d+$/) })), output: anyOut,
    expose: { http: { method: 'PATCH', path: '/api/v1/contract-schedules/:id' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract_schedule', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const { id: _id, ...reqBody } = input;
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      const b = reqBody;
      const res = await trx.updateTable('contract_schedules')
        .set({ status: b.status, paid_date: b.status === 'paid' ? b.paidDate ?? new Date().toISOString().slice(0, 10) : null, paid_ref: b.status === 'paid' ? b.paidRef : '', updated_by: auth.actor, updated_at: new Date() })
        .where('tenant_id', '=', auth.tenantId).where('id', '=', input.id)
        .returningAll().executeTakeFirst();
      if (!res) throw Errors.notFound('kỳ thanh toán');
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'contract_schedule.status', objectType: 'contract', objectId: `${res.contract_code}#${res.seq}`, after: b });
      return toDto(res);
    },
  }),
  // [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9 tài liệu 30: nghiệm thu / bỏ nghiệm thu một kỳ — loại hợp đồng có nghiệm thu thì phải nghiệm thu mới lập yêu cầu thanh toán (đóng góp)
  defineAction({
    id: 'core.contract-schedule.acceptance', title: 'Nghiệm thu / bỏ nghiệm thu một kỳ hợp đồng', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ accepted: z.boolean(), note: z.string().trim().max(1000).default('') }).merge(z.object({ id: z.string().regex(/^\d+$/) })), output: anyOut,
    expose: { http: { method: 'PATCH', path: '/api/v1/contract-schedules/:id/acceptance' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract_schedule', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      const s = await trx.selectFrom('contract_schedules').selectAll().where('tenant_id', '=', auth.tenantId).where('id', '=', input.id).executeTakeFirst();
      if (!s) throw Errors.notFound('kỳ thanh toán');
      if (!(await contractTypeFlagsOf(trx, auth.tenantId, s.contract_code)).hasAcceptance) throw Errors.validation('Loại hợp đồng này không có nghiệm thu từng kỳ (bật ở Danh mục › Loại hợp đồng)');
      if (s.status === 'cancelled') throw Errors.conflict('Kỳ đã huỷ');
      if (!input.accepted) {
        if (s.status === 'paid') throw Errors.conflict('Kỳ đã trả — không bỏ nghiệm thu');
        const pr = await trx.selectFrom('payment_requests').select('request_no').where('tenant_id', '=', auth.tenantId).where('contract_schedule_id', '=', s.id).where('status', 'not in', ['rejected', 'cancelled']).executeTakeFirst();
        if (pr) throw Errors.conflict(`Kỳ đã có yêu cầu thanh toán ${pr.request_no} — huỷ yêu cầu trước rồi mới bỏ nghiệm thu`);
      } else if (!input.note) throw Errors.validation('Ghi nội dung / số biên bản nghiệm thu');
      const res = await trx.updateTable('contract_schedules').set(input.accepted
        ? { accepted_at: new Date(), accepted_by: auth.actorName || auth.actor, acceptance_note: input.note, updated_by: auth.actor, updated_at: new Date() }
        : { accepted_at: null, accepted_by: '', acceptance_note: '', updated_by: auth.actor, updated_at: new Date() })
        .where('tenant_id', '=', auth.tenantId).where('id', '=', input.id).returningAll().executeTakeFirstOrThrow();
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: input.accepted ? 'contract_schedule.accept' : 'contract_schedule.unaccept', objectType: 'contract', objectId: `${s.contract_code}#${s.seq}`, after: { note: input.note } });
      return toDto(res);
    },
  }),
  // [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9 tài liệu 30: đối soát kỳ (sàn TMĐT, hợp tác) — doanh thu, phí, khấu trừ khác → số còn thu; chỉ ghi nhận, chưa tự ghi sổ (đóng góp)
  defineAction({
    id: 'core.contract-schedule.reconcile', title: 'Đối soát một kỳ hợp đồng (doanh thu, phí, khấu trừ)', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ revenue: z.number().min(0), fee: z.number().min(0).default(0), other: z.number().min(0).default(0), note: z.string().trim().max(1000).default('') }).merge(z.object({ id: z.string().regex(/^\d+$/) })), output: anyOut,
    expose: { http: { method: 'PATCH', path: '/api/v1/contract-schedules/:id/reconcile' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract_schedule', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      const s = await trx.selectFrom('contract_schedules').selectAll().where('tenant_id', '=', auth.tenantId).where('id', '=', input.id).executeTakeFirst();
      if (!s) throw Errors.notFound('kỳ thanh toán');
      if (!(await contractTypeFlagsOf(trx, auth.tenantId, s.contract_code)).hasReconcile) throw Errors.validation('Loại hợp đồng này không có đối soát từng kỳ (bật ở Danh mục › Loại hợp đồng)');
      if (s.status === 'paid') throw Errors.conflict('Kỳ đã thu / trả xong — không sửa đối soát');
      if (input.fee + input.other > input.revenue) throw Errors.validation('Phí và khấu trừ lớn hơn doanh thu — kiểm lại số đối soát');
      const recon: Recon = { revenue: input.revenue, fee: input.fee, other: input.other, net: Math.round((input.revenue - input.fee - input.other) * 100) / 100, note: input.note, by: auth.actorName || auth.actor, at: new Date().toISOString() };
      const res = await trx.updateTable('contract_schedules').set({ recon: JSON.stringify(recon), updated_by: auth.actor, updated_at: new Date() })
        .where('tenant_id', '=', auth.tenantId).where('id', '=', input.id).returningAll().executeTakeFirstOrThrow();
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'contract_schedule.reconcile', objectType: 'contract', objectId: `${s.contract_code}#${s.seq}`, before: { recon: s.recon ?? null }, after: { recon } });
      return toDto(res);
    },
  }),
];
