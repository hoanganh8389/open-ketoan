/** POST /api/v1/m/nhan-su/phep-nam/mo-lai-nam — huỷ phép tồn đã chuyển của chi nhánh (lý do bắt buộc); chặn khi phép tồn đã được dùng ở năm sau. */
// [2026-12-12 05:45 PM khanhtd] PHASE-044 — B7: mở lại chốt phép năm (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { moLaiNamPhep } from '../phep-nam.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.phep-nam.mo-lai', title: 'Mở lại chốt phép năm', tags: ['Nhân sự'],
  permission: P.pnDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ year: z.coerce.number().int().min(2000).max(2100), branchCode: z.string().trim().min(1).max(32), reason: z.string().trim().min(3, 'Ghi lý do mở lại').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/phep-nam/mo-lai-nam' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.leave-year', objectId: (i) => `${i.branchCode}:${i.year}` },
  branchOf: async (ctx, i) => i.branchCode,
  handler: async (ctx, i) => moLaiNamPhep(ctx, i),
});
