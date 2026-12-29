/** GET /api/v1/m/nhan-su/nhan-vien/:id/tai-khoan-wp — trạng thái tài khoản POS của hồ sơ và yêu cầu gần nhất (không có mật khẩu / bản băm). */
// [2026-12-24 01:45 PM khanhtd] PHASE-044 — B12 (S044-38): xem trạng thái tài khoản POS (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { trangThaiTaiKhoanWp } from '../tai-khoan-wp.js';
import { P, branchOfEmployee } from '../service.js';

export default defineAction({
  id: 'nhan-su.nhan-vien.tai-khoan-wp-get', title: 'Trạng thái tài khoản POS của hồ sơ', tags: ['Nhân sự'],
  permission: P.nvXem, effect: 'read', idempotency: 'none',
  errors: ['NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/nhan-vien/:id/tai-khoan-wp' }, mcp: false, ai: 'deny' },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEmployee(tx, i.id)),
  handler: async (ctx, i) => trangThaiTaiKhoanWp(ctx, i.id),
});
