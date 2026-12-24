/** GET /api/v1/m/nhan-su/cham-cong-pos — lượt chấm công nhận từ POS theo khoảng ngày, chi nhánh; lọc lượt chưa ghép hồ sơ. */
// [2026-12-24 10:30 AM khanhtd] PHASE-044 — B12 / NT-NS-018: chấm công POS — nhận lượt, danh sách, ghép tay (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsLuotCham } from '../cham-cong-pos.js';
import { P } from '../service.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export default defineAction({
  id: 'nhan-su.cham-cong-pos.list', title: 'Lượt chấm công POS', tags: ['Nhân sự'],
  permission: P.ccXem, effect: 'read', idempotency: 'none',
  errors: ['FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({
    from: day, to: day,
    branchCodes: z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(z.string().max(32)).max(200)).optional(),
    unmatched: z.preprocess((v) => v === true || v === 'true' || v === '1', z.boolean()).optional(),
    employeeId: z.string().regex(/^\d{1,18}$/).optional(),
    limit: z.coerce.number().int().min(1).max(2000).optional(),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/cham-cong-pos' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsLuotCham(ctx, i),
});
