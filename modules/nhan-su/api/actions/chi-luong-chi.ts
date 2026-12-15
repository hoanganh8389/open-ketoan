/** POST /api/v1/m/nhan-su/bang-luong/:id/chi-luong — lập phiếu chi lương cho từng nhân viên còn phải chi của bảng đã ghi sổ (mỗi người một phiếu). */
// [2026-12-11 11:00 AM khanhtd] PHASE-044 — B5 (S044-7): chi lương (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { chiLuong } from '../chi-luong.js';
import { branchOfRun } from '../bang-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.chi-luong.chi', title: 'Chi lương', tags: ['Nhân sự'],
  permission: P.chiLap, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), payDate: z.string().trim(), reasonCode: z.string().trim().min(1).max(32).optional(), employeeIds: z.array(z.string().regex(/^\d{1,18}$/)).max(2000).optional(), note: z.string().trim().max(500).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-luong/:id/chi-luong' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRun(tx, i.id)),
  handler: async (ctx, i) => chiLuong(ctx, { ...i, runId: i.id }),
});
