/** GET /api/v1/m/nhan-su/bang-cong — danh sách bảng công (kỳ, chi nhánh, trạng thái). */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): danh sách bảng công (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsBangCong } from '../cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-cong.list', title: 'Danh sách bảng công', tags: ['Nhân sự'],
  permission: P.ccXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ period: z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(), status: z.enum(['open', 'closed', 'cancelled']).optional(), branchCodes: z.string().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/bang-cong' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsBangCong(ctx, i),
});
