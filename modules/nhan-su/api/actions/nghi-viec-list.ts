/** GET /api/v1/m/nhan-su/nghi-viec — hồ sơ nghỉ việc (lọc trạng thái, ngày làm việc cuối, chi nhánh, tìm mã / tên), số ngày làm việc còn lại tới hạn thanh toán. */
// [2026-12-14 01:10 PM khanhtd] PHASE-044 — B10 (S044-12): danh sách hồ sơ nghỉ việc (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsNghiViec } from '../nghi-viec.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.nghi-viec.list', title: 'Danh sách hồ sơ nghỉ việc', tags: ['Nhân sự'],
  permission: P.nvViecXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ status: z.enum(['draft', 'approved', 'closed', 'cancelled']).optional(), from: z.string().trim().optional(), to: z.string().trim().optional(), q: z.string().trim().max(100).optional(), branchCodes: z.string().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/nghi-viec' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsNghiViec(ctx, i),
});
