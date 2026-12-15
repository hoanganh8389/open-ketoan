/** POST /api/v1/m/nhan-su/thuong/:id/tinh — ghi số thưởng từng người (0 = bỏ khỏi đợt) và tính thuế TNCN trên tổng thu nhập của tháng chi. */
// [2026-12-11 02:40 PM khanhtd] PHASE-044 — B8 (S044-10): tính lại đợt thưởng (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfBonus, tinhDotThuong } from '../thuong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.thuong.tinh', title: 'Tính lại đợt thưởng', tags: ['Nhân sự'],
  permission: P.thLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), title: z.string().trim().min(1).max(200), basis: z.string().trim().max(500), exemptCategory: z.enum(['state_title', 'emulation', 'national_award', 'invention', 'violation_report']).nullable().optional(), accrualYear: z.coerce.number().int().min(2000).max(2100).nullable().optional(), note: z.string().trim().max(2000).optional(), lines: z.array(z.object({ employeeId: z.string().regex(/^\d{1,18}$/), amount: z.coerce.number().finite().min(0).max(1e13) })).max(2000).default([]) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/thuong/:id/tinh' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfBonus(tx, i.id)),
  handler: async (ctx, i) => tinhDotThuong(ctx, i),
});
