/** POST /api/v1/m/nhan-su/bang-luong/:id/gui-duyet — gửi bảng lương nháp đi duyệt; bảng bị khoá sửa tới khi trả lại. Người gửi không được duyệt. */
// [2026-12-11 11:00 AM khanhtd] PHASE-044 — B4 (S044-6): gửi duyệt bảng lương (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { guiDuyet } from '../duyet-luong.js';
import { branchOfRun } from '../bang-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-luong.gui-duyet', title: 'Gửi duyệt bảng lương', tags: ['Nhân sự'],
  permission: P.blLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-luong/:id/gui-duyet' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRun(tx, i.id)),
  handler: async (ctx, i) => guiDuyet(ctx, i),
});
