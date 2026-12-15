/** GET /api/v1/m/nhan-su/don-tu — đơn nghỉ phép, nghỉ có / không lương, ốm, làm thêm, quên chấm công (lọc chi nhánh, trạng thái, khoảng ngày, nhân viên). */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): danh sách đơn từ (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsDonTu } from '../cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.don-tu.list', title: 'Danh sách đơn từ', tags: ['Nhân sự'],
  permission: P.ccXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ branchCodes: z.string().max(2000).optional(), status: z.enum(['submitted', 'approved', 'rejected', 'cancelled']).optional(), from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), employeeId: z.string().regex(/^\d{1,18}$/).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/don-tu' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsDonTu(ctx, i),
});
