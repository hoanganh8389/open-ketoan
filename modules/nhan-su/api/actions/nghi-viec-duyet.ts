/** POST /api/v1/m/nhan-su/nghi-viec/:id/duyet — duyệt hồ sơ nghỉ việc (người khác người lập): chấm dứt hợp đồng tại ngày làm việc cuối. */
// [2026-12-14 01:10 PM khanhtd] PHASE-044 — B10 (S044-12): duyệt hồ sơ nghỉ việc (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { duyetNghiViec } from '../nghi-viec.js';
import { P } from '../service.js';
import { branchOfTermination } from '../store-nv.js';

export default defineAction({
  id: 'nhan-su.nghi-viec.duyet', title: 'Duyệt hồ sơ nghỉ việc', tags: ['Nhân sự'],
  permission: P.nvViecDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nghi-viec/:id/duyet' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.termination', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTermination(tx, i.id)),
  handler: async (ctx, i) => duyetNghiViec(ctx, i),
});
