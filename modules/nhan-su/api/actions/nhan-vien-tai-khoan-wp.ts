/**
 * POST /api/v1/m/nhan-su/nhan-vien/:id/tai-khoan-wp — gửi yêu cầu tạo / cập nhật (tao), đặt lại mật khẩu (dat-lai), khoá (khoa) tài khoản WordPress (POS)
 * của hồ sơ; cầu nối kéo về làm. Trả mật khẩu tạm MỘT LẦN (tao lần đầu, dat-lai). Chỉ người có users:write (kiểm trong handler).
 */
// [2026-12-24 01:45 PM khanhtd] PHASE-044 — B12 (S044-38): action tài khoản POS của hồ sơ (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { yeuCauTaiKhoanWp } from '../tai-khoan-wp.js';
import { P, branchOfEmployee, coGhe } from '../service.js';

export default defineAction({
  id: 'nhan-su.nhan-vien.tai-khoan-wp', title: 'Tài khoản POS (WordPress) của hồ sơ', tags: ['Nhân sự'],
  permission: P.nvXem, effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), kind: z.enum(['tao', 'dat-lai', 'khoa']) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nhan-vien/:id/tai-khoan-wp' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.employee', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEmployee(tx, i.id)),
  handler: async (ctx, i) => { await coGhe(ctx, P.nvXem); return yeuCauTaiKhoanWp(ctx, i); },
});
