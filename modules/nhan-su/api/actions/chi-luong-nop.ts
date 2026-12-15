/** POST /api/v1/m/nhan-su/bang-luong/:id/nop — phiếu nộp BHXH / BHYT / BHTN / KPCĐ / thuế TNCN của bảng lương đã ghi sổ cho cơ quan khai ở cài đặt. */
// [2026-12-11 11:00 AM khanhtd] PHASE-044 — B5 (S044-7): nộp cơ quan (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { nopCoQuan } from '../chi-luong.js';
import { branchOfRun } from '../bang-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.chi-luong.nop', title: 'Nộp bảo hiểm / KPCĐ / thuế TNCN', tags: ['Nhân sự'],
  permission: P.chiLap, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), kind: z.enum(['bhxh', 'bhyt', 'bhtn', 'kpcd', 'pit']), payDate: z.string().trim(), reasonCode: z.string().trim().min(1).max(32).optional(), amount: z.coerce.number().finite().positive().max(1e13).optional(), note: z.string().trim().max(500).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-luong/:id/nop' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRun(tx, i.id)),
  handler: async (ctx, i) => nopCoQuan(ctx, { ...i, runId: i.id }),
});
