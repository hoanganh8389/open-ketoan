/** GET /api/v1/m/nhan-su/phieu-phep — phiếu điều chỉnh phép (lọc năm, trạng thái, chi nhánh). */
// [2026-12-12 05:45 PM khanhtd] PHASE-044 — B7: danh sách phiếu điều chỉnh phép (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsPhieuPhep } from '../phep-nam.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.phieu-phep.list', title: 'Danh sách phiếu điều chỉnh phép', tags: ['Nhân sự'],
  permission: P.pnXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ year: z.coerce.number().int().min(2000).max(2100).optional(), status: z.enum(['submitted', 'approved', 'cancelled']).optional(), branchCodes: z.string().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/phieu-phep' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsPhieuPhep(ctx, i),
});
