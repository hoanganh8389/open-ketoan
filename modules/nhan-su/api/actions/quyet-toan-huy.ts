/** POST /api/v1/m/nhan-su/quyet-toan/:id/huy — huỷ bản quyết toán nháp. */
// [2026-12-13 06:00 PM khanhtd] PHASE-044 — B9 (S044-11): huỷ quyết toán nháp (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { huyQuyetToan } from '../thue-tncn.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.quyet-toan.huy', title: 'Huỷ quyết toán thuế năm', tags: ['Nhân sự'],
  permission: P.tncnLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), reason: z.string().trim().min(1, 'Nhập lý do').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/quyet-toan/:id/huy' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.pit-settlement', objectId: (i) => i.id },
  handler: async (ctx, i) => huyQuyetToan(ctx, i),
});
