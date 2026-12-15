/** POST /api/v1/m/nhan-su/nghi-viec/quyet-toan/:id/ghi-so — gửi phiếu kế toán quyết toán nghỉ việc (mỗi nhân viên một phiếu) vào sổ. */
// [2026-12-14 01:10 PM khanhtd] PHASE-044 — B10 (S044-12): ghi sổ bảng quyết toán nghỉ việc (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfTermRun, chiTietQuyetToanRun } from '../nghi-viec.js';
import { ghiSo } from '../duyet-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.nghi-viec.quyet-toan-ghi-so', title: 'Ghi sổ bảng quyết toán nghỉ việc', tags: ['Nhân sự'],
  permission: P.nvViecDuyet, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nghi-viec/quyet-toan/:id/ghi-so' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTermRun(tx, i.id)),
  handler: async (ctx, i) => ghiSo(ctx, { ...i, kind: 'termination' }).then(() => chiTietQuyetToanRun(ctx, i.id)),
});
