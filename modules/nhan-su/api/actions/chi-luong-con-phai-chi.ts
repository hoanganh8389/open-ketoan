/** GET /api/v1/m/nhan-su/bang-luong/:id/con-phai-chi — số còn phải chi lương từng người và phải nộp BH / KPCĐ / thuế của bảng lương, kèm các phiếu đã lập. */
// [2026-12-11 11:00 AM khanhtd] PHASE-044 — B5 (S044-7): còn phải chi (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { conPhaiChi } from '../chi-luong.js';
import { branchOfRun } from '../bang-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.chi-luong.con-phai-chi', title: 'Còn phải chi / nộp của bảng lương', tags: ['Nhân sự'],
  permission: P.chiXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/bang-luong/:id/con-phai-chi' }, mcp: false, ai: 'deny' },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRun(tx, i.id)),
  handler: async (ctx, i) => conPhaiChi(ctx, i.id),
});
