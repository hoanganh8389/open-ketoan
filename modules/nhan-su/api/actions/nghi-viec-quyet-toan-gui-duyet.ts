/** POST /api/v1/m/nhan-su/nghi-viec/quyet-toan/:id/gui-duyet — gửi duyệt bảng quyết toán (khoá bảng; thuế tháng phải còn đúng). */
// [2026-12-14 01:10 PM khanhtd] PHASE-044 — B10 (S044-12): gửi duyệt bảng quyết toán nghỉ việc (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfTermRun, chiTietQuyetToanRun } from '../nghi-viec.js';
import { guiDuyet } from '../duyet-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.nghi-viec.quyet-toan-gui-duyet', title: 'Gửi duyệt bảng quyết toán nghỉ việc', tags: ['Nhân sự'],
  permission: P.nvViecLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nghi-viec/quyet-toan/:id/gui-duyet' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTermRun(tx, i.id)),
  handler: async (ctx, i) => guiDuyet(ctx, { ...i, kind: 'termination' }).then(() => chiTietQuyetToanRun(ctx, i.id)),
});
