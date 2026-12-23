/**
 * POST /api/v1/m/nhan-su/nhan-vien/:id/khoa-tai-khoan — ghi đã thu hồi mọi vai và khoá người dùng ở lõi (hồ sơ nghỉ việc / ngừng dùng). Mã nhân viên, user_id giữ nguyên.
 * Chỉ người có users:write (kiểm trong handler) — đúng người vừa gọi được lệnh thu hồi vai / khoá người dùng của lõi.
 */
// [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: nghỉ việc → thu hồi quyền, khoá tài khoản (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { ghiKhoaTaiKhoan } from '../chuc-vu.js';
import { P, branchOfEmployee } from '../service.js';

export default defineAction({
  id: 'nhan-su.nhan-vien.khoa-tai-khoan', title: 'Ghi đã thu hồi quyền, khoá tài khoản của hồ sơ', tags: ['Nhân sự'],
  permission: P.nvXem, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), userId: z.string().regex(/^\d{1,18}$/) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nhan-vien/:id/khoa-tai-khoan' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.employee', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEmployee(tx, i.id)),
  handler: async (ctx, i) => ghiKhoaTaiKhoan(ctx, i),
});
