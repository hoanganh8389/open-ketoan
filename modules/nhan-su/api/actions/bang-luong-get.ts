/** GET /api/v1/m/nhan-su/bang-luong/:id — một bảng lương kèm từng dòng (đầu vào kỳ, kết quả tính). Lương cá nhân: không mở cho AI / MCP. */
// [2026-12-09 11:15 AM khanhtd] PHASE-044 — B2 (S044-4): chi tiết bảng lương (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfRun, chiTietBangLuong } from '../bang-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-luong.get', title: 'Chi tiết bảng lương', tags: ['Nhân sự'],
  permission: P.blXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/bang-luong/:id' }, mcp: false, ai: 'deny' },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRun(tx, i.id)),
  handler: async (ctx, i) => chiTietBangLuong(ctx, i.id),
});
