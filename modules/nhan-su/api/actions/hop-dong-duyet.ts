/** POST /api/v1/m/nhan-su/hop-dong/:id/duyet — duyệt bản nháp → đang hiệu lực; kiểm lại luật tại lúc duyệt. */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): duyệt hợp đồng lao động (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { P, branchOfContract, duyetHopDong } from '../service.js';

export default defineAction({
  id: 'nhan-su.hop-dong.duyet', title: 'Duyệt hợp đồng lao động', tags: ['Nhân sự'],
  permission: P.hdDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/hop-dong/:id/duyet' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.contract', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfContract(tx, i.id)),
  handler: async (ctx, i) => duyetHopDong(ctx, i),
});
