/** POST /api/v1/m/nhan-su/lenh-chi/:id/tra-ve — lệnh đã chuyển bị ngân hàng trả về: huỷ cả lệnh, hoặc tách những người bị trả về sang lệnh riêng (đảo phiếu chi của họ), bảng về còn phải chi. */
// [2026-12-17 01:59 PM khanhtd] PHASE-044 — G13 / NT-NS-004: ghi ngân hàng trả về lệnh chi lương (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { traVeLenhChi } from '../lenh-chi.js';
import { branchOfOrder } from '../store-lenh-chi.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.lenh-chi.tra-ve', title: 'Ghi ngân hàng trả về lệnh chi lương', tags: ['Nhân sự'],
  permission: P.chiHuy, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({
    id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(),
    bouncedOn: z.string().trim().max(10), reason: z.string().trim().min(1, 'Nhập lý do ngân hàng trả về').max(300),
    employeeIds: z.array(z.string().regex(/^\d{1,18}$/)).max(2000).optional(), // trống = cả lệnh; có = chỉ những người này, lệnh tách làm hai
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/lenh-chi/:id/tra-ve' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-order', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfOrder(tx, i.id)),
  handler: async (ctx, i) => traVeLenhChi(ctx, i),
});
