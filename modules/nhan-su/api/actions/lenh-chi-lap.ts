/** POST /api/v1/m/nhan-su/bang-luong/:id/lenh-chi — lập lệnh chi nháp (một lệnh gộp cho bảng, kèm bảng kê) từ bảng lương đã ghi sổ. */
// [2026-12-16 01:56 PM khanhtd] PHASE-044 — G02 (S044-15): lệnh chi lương (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { lapLenhChi } from '../lenh-chi.js';
import { branchOfRun } from '../bang-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.lenh-chi.lap', title: 'Lập lệnh chi lương', tags: ['Nhân sự'],
  permission: P.chiLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), retryOf: z.string().regex(/^\d{1,18}$/).optional(), payDate: z.string().trim(), reasonCode: z.string().trim().min(1).max(32).optional(), cashReasonCode: z.string().trim().min(1).max(32).optional(), note: z.string().trim().max(500).optional(), lines: z.array(z.object({ employeeId: z.string().regex(/^\d{1,18}$/), amount: z.coerce.number().positive().max(1e12), method: z.enum(['bank', 'cash']).optional(), cashNote: z.string().trim().max(500).optional() })).max(2000) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-luong/:id/lenh-chi' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRun(tx, i.id)),
  handler: async (ctx, i) => lapLenhChi(ctx, { ...i, runId: i.id }),
});
