/** POST /api/v1/m/nhan-su/bang-cong/:id/chot — chốt bảng công: không còn đơn chờ duyệt, nhân viên khớp hợp đồng, không ai vượt công chuẩn. Bảng lương lấy công từ bảng đã chốt. */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): chốt công (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfTimesheet, chotCong } from '../cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-cong.chot', title: 'Chốt công', tags: ['Nhân sự'],
  permission: P.ccDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-cong/:id/chot' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.timesheet', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTimesheet(tx, i.id)),
  handler: async (ctx, i) => chotCong(ctx, i),
});
