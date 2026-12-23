/**
 * POST /api/v1/m/nhan-su/nhan-vien/:id/tai-khoan — ghi kết quả cấp của lõi: người dùng đã tạo, vai + nơi làm việc đã gán, id các lần gán.
 * Chỉ người có users:write (kiểm trong handler) — đúng người vừa gọi được lệnh tạo người dùng / gán vai của lõi.
 */
// [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: chức vụ, chức vụ / nơi làm việc / tài khoản của hồ sơ (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { ghiCapTaiKhoan } from '../chuc-vu.js';
import { P, branchOfEmployee } from '../service.js';

export default defineAction({
  id: 'nhan-su.nhan-vien.tai-khoan', title: 'Ghi tài khoản đã cấp cho hồ sơ', tags: ['Nhân sự'],
  permission: P.nvXem, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({
    id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(),
    userId: z.string().regex(/^\d{1,18}$/), accountRole: z.string().regex(/^[a-z][a-z0-9_-]{1,59}$/).nullable(),
    accountScope: z.array(z.string().trim().max(64)).max(200).default([]), assignmentIds: z.array(z.string().regex(/^\d{1,18}$/)).max(200).default([]),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nhan-vien/:id/tai-khoan' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.employee', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEmployee(tx, i.id)),
  handler: async (ctx, i) => ghiCapTaiKhoan(ctx, i),
});
