/** GET /api/v1/m/nhan-su/nghi-viec/:id — hồ sơ nghỉ việc kèm danh sách kiểm, lương tháng nghỉ, gợi ý quyết toán, bảng quyết toán. */
// [2026-12-14 01:10 PM khanhtd] PHASE-044 — B10 (S044-12): xem hồ sơ nghỉ việc (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { chiTietNghiViec } from '../nghi-viec.js';
import { P } from '../service.js';
import { branchOfTermination } from '../store-nv.js';

export default defineAction({
  id: 'nhan-su.nghi-viec.get', title: 'Xem hồ sơ nghỉ việc', tags: ['Nhân sự'],
  permission: P.nvViecXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/nghi-viec/:id' }, mcp: false, ai: 'deny' },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTermination(tx, i.id)),
  handler: async (ctx, i) => chiTietNghiViec(ctx, i.id),
});
