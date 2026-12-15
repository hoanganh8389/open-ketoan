/** POST /api/v1/m/nhan-su/phieu-phep/:id/duyet — duyệt phiếu điều chỉnh phép. Người lập không tự duyệt (NS_PN_SOD); phiếu trừ không làm số dư âm. */
// [2026-12-12 05:45 PM khanhtd] PHASE-044 — B7: duyệt phiếu điều chỉnh phép (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfEntry, duyetPhieuPhep } from '../phep-nam.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.phieu-phep.duyet', title: 'Duyệt phiếu điều chỉnh phép', tags: ['Nhân sự'],
  permission: P.pnDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/phieu-phep/:id/duyet' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.leave-adjust', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEntry(tx, i.id)),
  handler: async (ctx, i) => duyetPhieuPhep(ctx, i),
});
