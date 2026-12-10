/** GET /api/v1/m/nhan-su/nhan-vien — danh sách hồ sơ (lọc chi nhánh trong phạm vi người gọi). Không trả CCCD / MST / tài khoản ngân hàng. */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): danh sách hồ sơ nhân viên (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { P, dsNhanVien } from '../service.js';

export default defineAction({
  id: 'nhan-su.nhan-vien.list', title: 'Danh sách hồ sơ nhân viên', tags: ['Nhân sự'],
  permission: P.nvXem, effect: 'read', idempotency: 'none',
  input: z.object({
    q: z.string().trim().max(100).optional(), branchCodes: z.string().max(2000).optional().describe('Mã chi nhánh cách dấu phẩy'),
    active: z.enum(['true', 'false', 'all']).default('true').describe('true = đang dùng · false = ngừng dùng · all = tất cả'),
  }),
  output: z.object({ items: z.array(z.record(z.string(), z.unknown())), count: z.number() }),
  expose: { http: { method: 'GET', path: '/nhan-vien' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsNhanVien(ctx, i),
});
