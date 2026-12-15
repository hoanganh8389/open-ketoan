/** POST /api/v1/m/nhan-su/bang-cong/:id/mo-lai — mở lại bảng công đã chốt kèm lý do; chặn khi bảng lương của kỳ đã gửi duyệt / ghi sổ (NS_CC_RUN_LOCKED). */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): mở lại công (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfTimesheet, moLaiCong } from '../cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-cong.mo-lai', title: 'Mở lại công', tags: ['Nhân sự'],
  permission: P.ccDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), reason: z.string().trim().min(1, 'Nhập lý do').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-cong/:id/mo-lai' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.timesheet', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTimesheet(tx, i.id)),
  handler: async (ctx, i) => moLaiCong(ctx, i),
});
