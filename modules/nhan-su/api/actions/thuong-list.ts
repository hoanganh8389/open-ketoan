/** GET /api/v1/m/nhan-su/thuong — đợt thưởng, lương tháng 13 (lọc kỳ, chi nhánh, trạng thái). */
// [2026-12-11 02:40 PM khanhtd] PHASE-044 — B8 (S044-10): danh sách đợt thưởng (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsDotThuong } from '../thuong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.thuong.list', title: 'Danh sách đợt thưởng', tags: ['Nhân sự'],
  permission: P.thXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ period: z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(), status: z.enum(['draft', 'submitted', 'approved', 'posted', 'paid', 'cancelled']).optional(), branchCodes: z.string().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/thuong' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsDotThuong(ctx, i),
});
