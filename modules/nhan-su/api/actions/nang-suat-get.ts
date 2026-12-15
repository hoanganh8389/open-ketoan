/** GET /api/v1/m/nhan-su/nang-suat/:id — quỹ năng suất kèm số chia từng người, cảnh báo ngưỡng / trần, bảng lương tháng đã khoá. */
// [2026-12-14 05:40 PM khanhtd] PHASE-044 — B11 (S044-13): xem quỹ năng suất (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { chiTietNangSuat } from '../nang-suat.js';
import { P } from '../service.js';
import { branchOfFund } from '../store-ns.js';

export default defineAction({
  id: 'nhan-su.nang-suat.get', title: 'Xem quỹ năng suất', tags: ['Nhân sự'],
  permission: P.nsXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/nang-suat/:id' }, mcp: false, ai: 'deny' },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfFund(tx, i.id)),
  handler: async (ctx, i) => chiTietNangSuat(ctx, i.id),
});
