/** GET /api/v1/m/nhan-su/trich-truoc/goi-y — gợi ý số trích lương tháng 13 của kỳ: Σ lương cơ bản hợp đồng còn hiệu lực cuối kỳ / 12. */
// [2026-12-11 02:40 PM khanhtd] PHASE-044 — B8 (S044-10): gợi ý số trích trước (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { goiYTrichTruoc } from '../thuong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.trich-truoc.goi-y', title: 'Gợi ý số trích trước', tags: ['Nhân sự'],
  permission: P.thXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ period: z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])$/), branchCode: z.string().trim().min(1).max(32) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/trich-truoc/goi-y' }, mcp: false, ai: 'deny' },
  branchOf: async (ctx, i) => i.branchCode,
  handler: async (ctx, i) => goiYTrichTruoc(ctx, i),
});
