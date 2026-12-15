/** GET /api/v1/m/nhan-su/nhan-vien/:id — một hồ sơ kèm người phụ thuộc và hợp đồng. Có dữ liệu cá nhân: không mở cho AI / MCP (R-LOG-4). */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): chi tiết hồ sơ nhân viên (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { P, branchOfEmployee, chiTietNhanVien } from '../service.js';

export default defineAction({
  id: 'nhan-su.nhan-vien.get', title: 'Chi tiết hồ sơ nhân viên', tags: ['Nhân sự'],
  permission: P.nvXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/nhan-vien/:id' }, mcp: false, ai: 'deny' },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEmployee(tx, i.id)),
  handler: async (ctx, i) => chiTietNhanVien(ctx, i.id),
});
