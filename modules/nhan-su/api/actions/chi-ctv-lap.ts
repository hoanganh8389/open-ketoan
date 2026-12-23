/** POST /api/v1/m/nhan-su/chi-ctv — lập bảng chi nháp (kỳ, chi nhánh, tiêu đề, căn cứ hợp đồng dịch vụ / nghiệm thu). */
// [2026-12-18 12:09 PM khanhtd] PHASE-044 — G21 / NT-NS-011: lập bảng chi cộng tác viên (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { lapChiCtv } from '../chi-ctv.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.chi-ctv.lap', title: 'Lập bảng chi cộng tác viên', tags: ['Nhân sự'],
  permission: P.blLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ period: z.string().trim(), branchCode: z.string().trim().min(1).max(32), title: z.string().trim().min(1).max(200), basis: z.string().trim().max(500), reasonCode: z.string().trim().max(64).optional(), note: z.string().trim().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/chi-ctv' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => `${i.branchCode}:${i.period}` },
  branchOf: async (ctx, i) => i.branchCode,
  handler: async (ctx, i) => lapChiCtv(ctx, i),
});
