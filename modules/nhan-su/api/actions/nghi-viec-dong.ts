/** POST /api/v1/m/nhan-su/nghi-viec/:id/dong — đóng hồ sơ khi bàn giao xong, lương tháng nghỉ đã ghi sổ, quyết toán đã chi đủ; ngừng dùng hồ sơ nhân viên. */
// [2026-12-14 01:10 PM khanhtd] PHASE-044 — B10 (S044-12): đóng hồ sơ nghỉ việc (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dongNghiViec } from '../nghi-viec.js';
import { P } from '../service.js';
import { branchOfTermination } from '../store-nv.js';

export default defineAction({
  id: 'nhan-su.nghi-viec.dong', title: 'Đóng hồ sơ nghỉ việc', tags: ['Nhân sự'],
  permission: P.nvViecDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nghi-viec/:id/dong' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.termination', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTermination(tx, i.id)),
  handler: async (ctx, i) => dongNghiViec(ctx, i),
});
