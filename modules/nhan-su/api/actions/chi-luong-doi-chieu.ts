/** GET /api/v1/m/nhan-su/bang-luong/:id/doi-chieu — còn phải trả từng người theo module, so với số dư sổ theo chiều nhân viên của tài khoản người dùng chọn (account). */
// [2026-12-11 11:00 AM khanhtd] PHASE-044 — B5 (S044-7): đối chiếu 334 theo nhân viên (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { doiChieu334 } from '../chi-luong.js';
import { branchOfRun } from '../bang-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.chi-luong.doi-chieu', title: 'Đối chiếu phải trả người lao động', tags: ['Nhân sự'],
  permission: P.chiXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), account: z.string().regex(/^\d{1,10}$/).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/bang-luong/:id/doi-chieu' }, mcp: false, ai: 'deny' },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRun(tx, i.id)),
  handler: async (ctx, i) => doiChieu334(ctx, { runId: i.id, account: i.account }),
});
