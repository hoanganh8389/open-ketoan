/** GET /api/v1/m/nhan-su/hop-dong — danh sách hợp đồng lao động, cờ sắp hết hạn (≤ 30 ngày). */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): danh sách hợp đồng lao động (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { P, dsHopDong } from '../service.js';

export default defineAction({
  id: 'nhan-su.hop-dong.list', title: 'Danh sách hợp đồng lao động', tags: ['Nhân sự'],
  permission: P.hdXem, effect: 'read', idempotency: 'none',
  input: z.object({
    employeeId: z.string().regex(/^\d{1,18}$/).optional(), status: z.enum(['draft', 'running', 'terminated', 'cancelled']).optional(),
    branchCodes: z.string().max(2000).optional(), q: z.string().trim().max(100).optional(),
  }),
  output: z.object({ items: z.array(z.record(z.string(), z.unknown())), count: z.number() }),
  expose: { http: { method: 'GET', path: '/hop-dong' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsHopDong(ctx, i),
});
