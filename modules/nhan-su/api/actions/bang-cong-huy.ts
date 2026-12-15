/** POST /api/v1/m/nhan-su/bang-cong/:id/huy — huỷ bảng công đang mở kèm lý do (thay cho xoá). */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): huỷ bảng công (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfTimesheet, huyBangCong } from '../cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-cong.huy', title: 'Huỷ bảng công', tags: ['Nhân sự'],
  permission: P.ccDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), reason: z.string().trim().min(1, 'Nhập lý do').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-cong/:id/huy' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.timesheet', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTimesheet(tx, i.id)),
  handler: async (ctx, i) => huyBangCong(ctx, i),
});
