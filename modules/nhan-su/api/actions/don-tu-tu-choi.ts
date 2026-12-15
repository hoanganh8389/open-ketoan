/** POST /api/v1/m/nhan-su/don-tu/:id/tu-choi — từ chối đơn chờ duyệt kèm lý do. */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): từ chối đơn từ (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfRequest, tuChoiDonTu } from '../cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.don-tu.tu-choi', title: 'Từ chối đơn từ', tags: ['Nhân sự'],
  permission: P.ccDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), note: z.string().trim().min(1, 'Nhập lý do').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/don-tu/:id/tu-choi' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.leave-request', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRequest(tx, i.id)),
  handler: async (ctx, i) => tuChoiDonTu(ctx, i),
});
