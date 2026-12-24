/** POST /api/v1/m/nhan-su/lenh-chi/:id/duyet — duyệt lệnh chi: cấp 1 cần nhan-su:payment-order-approve, cấp 2 cần thêm nhan-su:payment-order-approve-final (Workflow lõi kiểm theo cấp); người lập và người đã duyệt cấp 1 không duyệt tiếp (NS_LC_SOD). */
// [2026-12-16 01:56 PM khanhtd] PHASE-044 — G02 (S044-15): lệnh chi lương (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { duyetLenhChi } from '../lenh-chi.js';
import { branchOfOrder } from '../store-lenh-chi.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.lenh-chi.duyet', title: 'Duyệt lệnh chi lương', tags: ['Nhân sự'],
  permission: P.lcDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/lenh-chi/:id/duyet' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-order', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfOrder(tx, i.id)),
  handler: async (ctx, i) => duyetLenhChi(ctx, i),
});
