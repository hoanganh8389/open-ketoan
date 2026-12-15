/** POST /api/v1/m/nhan-su/nhan-vien/:id/ngung — ngừng dùng / dùng lại hồ sơ (thay cho xoá — ECP-13). */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): ngừng dùng hồ sơ nhân viên (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { P, branchOfEmployee, ngungNhanVien } from '../service.js';

export default defineAction({
  id: 'nhan-su.nhan-vien.ngung', title: 'Ngừng dùng / dùng lại hồ sơ nhân viên', tags: ['Nhân sự'],
  permission: P.nvSua, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), active: z.boolean() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nhan-vien/:id/ngung' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.employee', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEmployee(tx, i.id)),
  handler: async (ctx, i) => ngungNhanVien(ctx, i),
});
