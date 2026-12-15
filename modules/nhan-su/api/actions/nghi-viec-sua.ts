/** POST /api/v1/m/nhan-su/nghi-viec/:id — sửa hồ sơ nghỉ việc nháp (lý do, ngày, căn cứ). */
// [2026-12-14 01:10 PM khanhtd] PHASE-044 — B10 (S044-12): sửa hồ sơ nghỉ việc (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { suaNghiViec } from '../nghi-viec.js';
import { P } from '../service.js';
import { branchOfTermination } from '../store-nv.js';

export default defineAction({
  id: 'nhan-su.nghi-viec.sua', title: 'Sửa hồ sơ nghỉ việc', tags: ['Nhân sự'],
  permission: P.nvViecLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), reason: z.enum(['resign', 'resign_unlawful', 'mutual', 'contract_end', 'probation_end', 'dismissal']), requestDate: z.string().trim(), lastDay: z.string().trim(), basis: z.string().trim().max(500), note: z.string().trim().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nghi-viec/:id' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.termination', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTermination(tx, i.id)),
  handler: async (ctx, i) => suaNghiViec(ctx, i),
});
