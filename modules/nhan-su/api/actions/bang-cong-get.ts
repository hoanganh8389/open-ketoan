/** GET /api/v1/m/nhan-su/bang-cong/:id — một bảng công kèm ngày công từng nhân viên và tổng hợp công (công hưởng lương, không lương, làm thêm theo loại ngày, giờ đêm). */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): chi tiết bảng công (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfTimesheet, chiTietBangCong } from '../cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-cong.get', title: 'Chi tiết bảng công', tags: ['Nhân sự'],
  permission: P.ccXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/bang-cong/:id' }, mcp: false, ai: 'deny' },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTimesheet(tx, i.id)),
  handler: async (ctx, i) => chiTietBangCong(ctx, i.id),
});
