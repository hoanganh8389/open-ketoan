/** GET /api/v1/m/nhan-su/thue-tncn/bang-ke — bảng kê thuế đã khấu trừ theo nhân viên của tháng (YYYY-MM) hoặc quý (YYYY-Qn) từ bảng lương / đợt thưởng đã ghi sổ, kèm tổng theo cách khấu trừ. */
// [2026-12-13 06:00 PM khanhtd] PHASE-044 — B9 (S044-11): bảng kê thuế đã khấu trừ (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { bangKe } from '../thue-tncn.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.thue-tncn.bang-ke', title: 'Bảng kê thuế TNCN đã khấu trừ', tags: ['Nhân sự'],
  permission: P.tncnXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ period: z.string().trim().max(10), branchCodes: z.string().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/thue-tncn/bang-ke' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => bangKe(ctx, i),
});
