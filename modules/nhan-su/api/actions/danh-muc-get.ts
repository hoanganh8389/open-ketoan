/** GET /api/v1/m/nhan-su/danh-muc — chi nhánh trong phạm vi người gọi, hôm nay, quyền từng nút cho màn NSU02 / NSU03. */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): danh mục cho màn nhân sự (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { P, danhMuc } from '../service.js';

export default defineAction({
  id: 'nhan-su.danh-muc.get', title: 'Danh mục cho màn nhân sự', tags: ['Nhân sự'],
  permission: P.nvXem, effect: 'read', idempotency: 'none',
  input: z.object({}),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/danh-muc' }, mcp: false, ai: 'read' },
  handler: async (ctx) => danhMuc(ctx),
});
