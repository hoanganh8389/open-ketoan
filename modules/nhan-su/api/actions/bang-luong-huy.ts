/** POST /api/v1/m/nhan-su/bang-luong/:id/huy — huỷ bảng lương nháp (giữ lại, không xoá). Lý do bắt buộc. */
// [2026-12-09 11:15 AM khanhtd] PHASE-044 — B2 (S044-4): huỷ bảng lương nháp (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfRun, huyBangLuong } from '../bang-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-luong.huy', title: 'Huỷ bảng lương', tags: ['Nhân sự'],
  permission: P.blHuy, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), reason: z.string().trim().min(1, 'Nhập lý do').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-luong/:id/huy' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRun(tx, i.id)),
  handler: async (ctx, i) => huyBangLuong(ctx, i),
});
