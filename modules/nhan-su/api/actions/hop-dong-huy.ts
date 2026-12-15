/** POST /api/v1/m/nhan-su/hop-dong/:id/huy — huỷ bản nháp, hoặc chấm dứt hợp đồng đang hiệu lực (cần ngày chấm dứt). Lý do bắt buộc. */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): huỷ / chấm dứt hợp đồng lao động (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { P, branchOfContract, huyHopDong } from '../service.js';

export default defineAction({
  id: 'nhan-su.hop-dong.huy', title: 'Huỷ / chấm dứt hợp đồng lao động', tags: ['Nhân sự'],
  permission: P.hdHuy, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({
    id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), reason: z.string().trim().min(1, 'Nhập lý do').max(500),
    endedOn: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/hop-dong/:id/huy' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.contract', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfContract(tx, i.id)),
  handler: async (ctx, i) => huyHopDong(ctx, i),
});
