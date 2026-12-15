/** POST /api/v1/m/nhan-su/nghi-viec/:id/quyet-toan — lập bảng quyết toán nháp: tiền phép chưa nghỉ, trợ cấp thôi việc, bồi thường, khấu trừ thiếu hụt; thuế gộp tháng. */
// [2026-12-14 01:10 PM khanhtd] PHASE-044 — B10 (S044-12): lập bảng quyết toán nghỉ việc (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { lapQuyetToanNghiViec } from '../nghi-viec.js';
import { P } from '../service.js';
import { branchOfTermination } from '../store-nv.js';

export default defineAction({
  id: 'nhan-su.nghi-viec.quyet-toan-lap', title: 'Lập bảng quyết toán nghỉ việc', tags: ['Nhân sự'],
  permission: P.nvViecLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), leaveDays: z.coerce.number().min(0).max(366).optional(), standardDays: z.coerce.number().min(1).max(31).optional(), insuredMonths: z.coerce.number().int().min(0).max(1200).optional(), paidBeforeMonths: z.coerce.number().int().min(0).max(1200).optional(), severancePaid: z.coerce.number().min(0).nullable().optional(), compensation: z.coerce.number().min(0).nullable().optional(), shortage: z.coerce.number().min(0).optional(), note: z.string().trim().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nghi-viec/:id/quyet-toan' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.termination', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTermination(tx, i.id)),
  handler: async (ctx, i) => lapQuyetToanNghiViec(ctx, i),
});
