/** POST /api/v1/m/nhan-su/nghi-viec/quyet-toan/:id/tra-lai — trả bảng quyết toán đang chờ duyệt / đã duyệt về nháp (lý do bắt buộc). */
// [2026-12-14 01:10 PM khanhtd] PHASE-044 — B10 (S044-12): trả lại bảng quyết toán nghỉ việc (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfTermRun, chiTietQuyetToanRun } from '../nghi-viec.js';
import { traLai } from '../duyet-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.nghi-viec.quyet-toan-tra-lai', title: 'Trả lại bảng quyết toán nghỉ việc', tags: ['Nhân sự'],
  permission: P.nvViecDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), reason: z.string().trim().min(1).max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nghi-viec/quyet-toan/:id/tra-lai' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTermRun(tx, i.id)),
  handler: async (ctx, i) => traLai(ctx, { ...i, kind: 'termination' }).then(() => chiTietQuyetToanRun(ctx, i.id)),
});
