/** POST /api/v1/m/nhan-su/nghi-viec — lập hồ sơ nghỉ việc nháp: lý do, ngày nộp đơn, ngày làm việc cuối, căn cứ; tự tính thời hạn báo trước, hạn thanh toán 14 ngày làm việc, danh sách kiểm bàn giao. */
// [2026-12-14 01:10 PM khanhtd] PHASE-044 — B10 (S044-12): lập hồ sơ nghỉ việc (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { lapNghiViec } from '../nghi-viec.js';
import { P, branchOfEmployee } from '../service.js';

export default defineAction({
  id: 'nhan-su.nghi-viec.lap', title: 'Lập hồ sơ nghỉ việc', tags: ['Nhân sự'],
  permission: P.nvViecLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ employeeId: z.string().regex(/^\d{1,18}$/), reason: z.enum(['resign', 'resign_unlawful', 'mutual', 'contract_end', 'probation_end', 'dismissal']), requestDate: z.string().trim(), lastDay: z.string().trim(), basis: z.string().trim().max(500), note: z.string().trim().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nghi-viec' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.termination', objectId: (i) => i.employeeId },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEmployee(tx, i.employeeId)),
  handler: async (ctx, i) => lapNghiViec(ctx, i),
});
