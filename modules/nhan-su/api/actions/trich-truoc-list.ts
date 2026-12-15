/** GET /api/v1/m/nhan-su/trich-truoc — phiếu trích trước lương tháng 13 / thưởng Tết (lọc năm, chi nhánh). */
// [2026-12-11 02:40 PM khanhtd] PHASE-044 — B8 (S044-10): danh sách trích trước (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsTrichTruoc } from '../thuong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.trich-truoc.list', title: 'Danh sách trích trước', tags: ['Nhân sự'],
  permission: P.thXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ year: z.coerce.number().int().min(2000).max(2100).optional(), branchCodes: z.string().max(2000).optional(), all: z.enum(['true', 'false']).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/trich-truoc' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsTrichTruoc(ctx, { ...i, all: i.all === 'true' }),
});
