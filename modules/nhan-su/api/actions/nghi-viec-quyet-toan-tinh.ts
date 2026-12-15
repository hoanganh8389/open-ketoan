/** POST /api/v1/m/nhan-su/nghi-viec/quyet-toan/:id/tinh — sửa số ngày phép, công chuẩn, thời gian BHTN, trợ cấp thực chi, bồi thường, thiếu hụt rồi tính lại (bảng nháp). */
// [2026-12-14 01:10 PM khanhtd] PHASE-044 — B10 (S044-12): tính lại bảng quyết toán (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfTermRun, tinhQuyetToanNghiViec } from '../nghi-viec.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.nghi-viec.quyet-toan-tinh', title: 'Tính lại bảng quyết toán nghỉ việc', tags: ['Nhân sự'],
  permission: P.nvViecLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), leaveDays: z.coerce.number().min(0).max(366).optional(), standardDays: z.coerce.number().min(1).max(31).optional(), insuredMonths: z.coerce.number().int().min(0).max(1200).optional(), paidBeforeMonths: z.coerce.number().int().min(0).max(1200).optional(), severancePaid: z.coerce.number().min(0).nullable().optional(), compensation: z.coerce.number().min(0).nullable().optional(), shortage: z.coerce.number().min(0).optional(), note: z.string().trim().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nghi-viec/quyet-toan/:id/tinh' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTermRun(tx, i.id)),
  handler: async (ctx, i) => tinhQuyetToanNghiViec(ctx, { ...i, runId: i.id }),
});
