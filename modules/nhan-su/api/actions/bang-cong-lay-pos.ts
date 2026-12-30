/** POST /api/v1/m/nhan-su/bang-cong/:id/lay-pos — "Lấy công từ POS": điền ngày công chưa ai sửa của bảng công đang mở từ lượt chấm POS đã ghép hồ sơ. */
// [2026-12-24 11:40 AM khanhtd] PHASE-044 — B12 (S044-38): action Lấy công từ POS (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfTimesheet, layCongPos } from '../cham-cong.js';
import { P, coGhe } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-cong.lay-pos', title: 'Lấy công từ POS', tags: ['Nhân sự'],
  permission: P.ccLap, effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-cong/:id/lay-pos' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.timesheet', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTimesheet(tx, i.id)),
  handler: async (ctx, i) => { await coGhe(ctx, P.ccLap); return layCongPos(ctx, i); },
});
