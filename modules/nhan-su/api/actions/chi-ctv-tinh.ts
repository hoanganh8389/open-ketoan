/** POST /api/v1/m/nhan-su/chi-ctv/:id/tinh — ghi số tiền trước thuế từng người (0 = bỏ khỏi bảng), tính khấu trừ 10% / 20% không cư trú. */
// [2026-12-18 12:09 PM khanhtd] PHASE-044 — G21 / NT-NS-011: tính lại bảng chi cộng tác viên (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfCtv, tinhChiCtv } from '../chi-ctv.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.chi-ctv.tinh', title: 'Tính lại bảng chi cộng tác viên', tags: ['Nhân sự'],
  permission: P.blLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), title: z.string().trim().min(1).max(200), basis: z.string().trim().max(500), reasonCode: z.string().trim().max(64).optional(), note: z.string().trim().max(2000).optional(), lines: z.array(z.object({ employeeId: z.string().regex(/^\d{1,18}$/), amount: z.coerce.number().finite().min(0).max(1e13) })).max(2000).default([]) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/chi-ctv/:id/tinh' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfCtv(tx, i.id)),
  handler: async (ctx, i) => tinhChiCtv(ctx, i),
});
