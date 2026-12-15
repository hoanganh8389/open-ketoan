/** POST /api/v1/m/nhan-su/bang-luong/:id/ghi-so — gửi chứng từ payroll của bảng đã duyệt vào sổ (ctx.port(LEDGER).submit). Kernel từ chối thì không gì được ghi. */
// [2026-12-11 11:00 AM khanhtd] PHASE-044 — B4 (S044-6): ghi sổ bảng lương (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { ghiSo } from '../duyet-luong.js';
import { branchOfRun } from '../bang-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-luong.ghi-so', title: 'Ghi sổ bảng lương', tags: ['Nhân sự'],
  permission: P.blDuyet, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-luong/:id/ghi-so' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRun(tx, i.id)),
  handler: async (ctx, i) => ghiSo(ctx, i),
});
