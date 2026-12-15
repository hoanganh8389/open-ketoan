/** POST /api/v1/m/nhan-su/bang-luong/:id/duyet — duyệt bảng chờ duyệt (1 hoặc 2 cấp theo cài đặt). Người tính / người gửi không được duyệt (NS_BL_SOD). */
// [2026-12-11 11:00 AM khanhtd] PHASE-044 — B4 (S044-6): duyệt bảng lương có phân tách nhiệm vụ (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { duyetBangLuong } from '../duyet-luong.js';
import { branchOfRun } from '../bang-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-luong.duyet', title: 'Duyệt bảng lương', tags: ['Nhân sự'],
  permission: P.blDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-luong/:id/duyet' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRun(tx, i.id)),
  handler: async (ctx, i) => duyetBangLuong(ctx, i),
});
