/** GET /api/v1/m/nhan-su/phep-nam/:employeeId — sổ phép một nhân viên trong năm: số dư và từng dòng (cộng dồn, đã nghỉ, phép tồn, điều chỉnh). */
// [2026-12-12 05:45 PM khanhtd] PHASE-044 — B7: sổ phép một nhân viên (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { chiTietPhep } from '../phep-nam.js';
import { P, branchOfEmployee } from '../service.js';

export default defineAction({
  id: 'nhan-su.phep-nam.get', title: 'Sổ phép một nhân viên', tags: ['Nhân sự'],
  permission: P.pnXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ employeeId: z.string().regex(/^\d{1,18}$/), year: z.coerce.number().int().min(2000).max(2100) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/phep-nam/:employeeId' }, mcp: false, ai: 'deny' },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEmployee(tx, i.employeeId)),
  handler: async (ctx, i) => chiTietPhep(ctx, i),
});
