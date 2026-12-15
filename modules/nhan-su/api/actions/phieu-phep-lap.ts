/** POST /api/v1/m/nhan-su/phieu-phep — lập phiếu điều chỉnh phép (số dư đầu khi bắt đầu dùng phần mềm, sửa sai) — chờ người khác duyệt; năm đã chốt phép thì chặn. */
// [2026-12-12 05:45 PM khanhtd] PHASE-044 — B7: lập phiếu điều chỉnh phép (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { lapPhieuPhep } from '../phep-nam.js';
import { P, branchOfEmployee } from '../service.js';

export default defineAction({
  id: 'nhan-su.phieu-phep.lap', title: 'Lập phiếu điều chỉnh phép', tags: ['Nhân sự'],
  permission: P.pnLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ employeeId: z.string().regex(/^\d{1,18}$/), year: z.coerce.number().int().min(2000).max(2100), days: z.coerce.number().finite(), reason: z.string().trim().max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/phieu-phep' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.leave-adjust', objectId: (i) => i.employeeId },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEmployee(tx, i.employeeId)),
  handler: async (ctx, i) => lapPhieuPhep(ctx, i),
});
