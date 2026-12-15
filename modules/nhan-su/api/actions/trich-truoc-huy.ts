/** POST /api/v1/m/nhan-su/trich-truoc/:id/huy — huỷ phiếu trích trước (đảo bút toán); năm đã hoàn nhập thì chặn. */
// [2026-12-11 02:40 PM khanhtd] PHASE-044 — B8 (S044-10): huỷ phiếu trích trước (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfAccrual, huyTrichTruoc } from '../thuong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.trich-truoc.huy', title: 'Huỷ phiếu trích trước', tags: ['Nhân sự'],
  permission: P.thDuyet, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), reason: z.string().trim().min(1, 'Nhập lý do').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/trich-truoc/:id/huy' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.bonus-accrual', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfAccrual(tx, i.id)),
  handler: async (ctx, i) => huyTrichTruoc(ctx, i),
});
