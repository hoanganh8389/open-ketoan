/** GET /api/v1/m/nhan-su/nang-suat — quỹ lương năng suất cửa hàng theo kỳ, trạng thái, chi nhánh. */
// [2026-12-14 05:40 PM khanhtd] PHASE-044 — B11 (S044-13): danh sách quỹ năng suất (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsNangSuat } from '../nang-suat.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.nang-suat.list', title: 'Danh sách quỹ năng suất', tags: ['Nhân sự'],
  permission: P.nsXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ period: z.string().trim().max(7).optional(), status: z.enum(['draft', 'approved', 'cancelled']).optional(), branchCodes: z.string().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/nang-suat' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsNangSuat(ctx, i),
});
