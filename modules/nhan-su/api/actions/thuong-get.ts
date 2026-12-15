/** GET /api/v1/m/nhan-su/thuong/:id — đợt thưởng kèm dòng, người có thể thưởng thêm, số trích trước còn phải hoàn nhập. */
// [2026-12-11 02:40 PM khanhtd] PHASE-044 — B8 (S044-10): xem đợt thưởng (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfBonus, chiTietDotThuong } from '../thuong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.thuong.get', title: 'Xem đợt thưởng', tags: ['Nhân sự'],
  permission: P.thXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/thuong/:id' }, mcp: false, ai: 'deny' },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfBonus(tx, i.id)),
  handler: async (ctx, i) => chiTietDotThuong(ctx, i.id),
});
