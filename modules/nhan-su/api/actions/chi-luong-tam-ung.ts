/** POST /api/v1/m/nhan-su/tam-ung — phiếu chi tạm ứng lương (Nợ phải trả người lao động theo nhân viên), trừ vào bảng lương của kỳ. */
// [2026-12-11 11:00 AM khanhtd] PHASE-044 — B5 (S044-7): tạm ứng lương (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { chiTamUng } from '../chi-luong.js';
import { P, branchOfEmployee } from '../service.js';

export default defineAction({
  id: 'nhan-su.chi-luong.tam-ung', title: 'Chi tạm ứng lương', tags: ['Nhân sự'],
  permission: P.chiLap, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ employeeId: z.string().regex(/^\d{1,18}$/), period: z.string().trim(), payDate: z.string().trim(), amount: z.coerce.number().finite().positive().max(1e13), reasonCode: z.string().trim().min(1).max(32).optional(), note: z.string().trim().max(500).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/tam-ung' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payment', objectId: (i) => i.employeeId },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEmployee(tx, i.employeeId)),
  handler: async (ctx, i) => chiTamUng(ctx, i),
});
