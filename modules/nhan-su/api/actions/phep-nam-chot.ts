/** POST /api/v1/m/nhan-su/phep-nam/chot-nam — chốt phép năm của chi nhánh: số dư cuối năm chuyển thành phép tồn năm sau, có hạn dùng (cài đặt leave_carry_expiry). Cần bảng công tháng 12 đã chốt. */
// [2026-12-12 05:45 PM khanhtd] PHASE-044 — B7: chốt phép năm (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { chotNamPhep } from '../phep-nam.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.phep-nam.chot', title: 'Chốt phép năm', tags: ['Nhân sự'],
  permission: P.pnDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ year: z.coerce.number().int().min(2000).max(2100), branchCode: z.string().trim().min(1).max(32) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/phep-nam/chot-nam' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.leave-year', objectId: (i) => `${i.branchCode}:${i.year}` },
  branchOf: async (ctx, i) => i.branchCode,
  handler: async (ctx, i) => chotNamPhep(ctx, i),
});
