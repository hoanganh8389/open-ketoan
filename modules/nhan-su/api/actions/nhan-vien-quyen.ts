/**
 * POST /api/v1/m/nhan-su/nhan-vien/:id/quyen — ghi chức vụ, nơi làm việc theo chức vụ, email đăng nhập (nháp) của hồ sơ; tính trạng thái tài khoản.
 * Không tạo người dùng, không gán vai (lệnh của lõi). Quyền thêm hoặc sửa hồ sơ (kiểm trong handler).
 */
// [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: chức vụ, chức vụ / nơi làm việc / tài khoản của hồ sơ (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { luuQuyenNhanVien } from '../chuc-vu.js';
import { P, branchOfEmployee } from '../service.js';

export default defineAction({
  id: 'nhan-su.nhan-vien.quyen', title: 'Chức vụ, nơi làm việc, tài khoản của hồ sơ', tags: ['Nhân sự'],
  permission: P.nvXem, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({
    id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(),
    positionId: z.string().regex(/^\d{1,18}$/).nullable(), scopeCodes: z.array(z.string().trim().max(64)).max(200).default([]),
    loginEmail: z.string().trim().max(254).nullable(),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nhan-vien/:id/quyen' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.employee', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEmployee(tx, i.id)),
  handler: async (ctx, i) => luuQuyenNhanVien(ctx, i),
});
