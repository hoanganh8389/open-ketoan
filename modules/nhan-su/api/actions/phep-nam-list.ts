/** GET /api/v1/m/nhan-su/phep-nam — sổ phép năm theo chi nhánh: phép được hưởng, thâm niên, tồn năm trước, đã nghỉ, còn lại, hạn phép tồn. */
// [2026-12-12 05:45 PM khanhtd] PHASE-044 — B7: sổ phép năm (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { soPhep } from '../phep-nam.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.phep-nam.list', title: 'Sổ phép năm', tags: ['Nhân sự'],
  permission: P.pnXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ year: z.coerce.number().int().min(2000).max(2100), branchCodes: z.string().max(2000).optional(), asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/phep-nam' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => soPhep(ctx, i),
});
