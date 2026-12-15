/** POST /api/v1/m/nhan-su/thue-nam — lưu cam kết thu nhập dưới ngưỡng (vãng lai tạm không khấu trừ) và uỷ quyền quyết toán của một nhân viên một năm. */
// [2026-12-13 06:00 PM khanhtd] PHASE-044 — B9 (S044-11): lưu cam kết / uỷ quyền (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { luuThueNam } from '../thue-tncn.js';
import { P, branchOfEmployee } from '../service.js';

export default defineAction({
  id: 'nhan-su.thue-nam.save', title: 'Lưu cam kết / uỷ quyền thuế năm', tags: ['Nhân sự'],
  permission: P.tncnLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ employeeId: z.string().regex(/^\d{1,18}$/), year: z.coerce.number().int().min(2000).max(2100), commitment: z.boolean(), authorized: z.boolean(), note: z.string().trim().max(500).optional(), version: z.coerce.number().int().nullable().optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/thue-nam' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.employee-tax-year', objectId: (i) => `${i.employeeId}:${i.year}` },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEmployee(tx, i.employeeId)),
  handler: async (ctx, i) => luuThueNam(ctx, i),
});
