/** GET /api/v1/m/nhan-su/bang-luong — danh sách bảng lương (kỳ, chi nhánh, trạng thái, tổng). */
// [2026-12-09 11:15 AM khanhtd] PHASE-044 — B2 (S044-4): danh sách bảng lương tính thử (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsBangLuong } from '../bang-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-luong.list', title: 'Danh sách bảng lương', tags: ['Nhân sự'],
  permission: P.blXem, effect: 'read', idempotency: 'none',
  input: z.object({
    period: z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(), status: z.enum(['draft', 'submitted', 'approved', 'posted', 'paid', 'cancelled']).optional(),
    branchCodes: z.string().max(2000).optional(),
    kind: z.enum(['salary', 'bonus', 'all']).optional(), // [2026-12-11 02:30 PM khanhtd] PHASE-044 — B8: màn chi lương lấy cả đợt thưởng (đóng góp)
  }),
  output: z.object({ items: z.array(z.record(z.string(), z.unknown())), count: z.number() }),
  expose: { http: { method: 'GET', path: '/bang-luong' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsBangLuong(ctx, i),
});
