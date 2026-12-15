/** POST /api/v1/m/nhan-su/thuong/:id/huy — huỷ đợt thưởng nháp (lý do bắt buộc). */
// [2026-12-11 02:40 PM khanhtd] PHASE-044 — B8 (S044-10): huỷ đợt thưởng (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfBonus } from '../thuong.js';
import { huyBangLuong } from '../bang-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.thuong.huy', title: 'Huỷ đợt thưởng', tags: ['Nhân sự'],
  permission: P.thLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), reason: z.string().trim().min(1, 'Nhập lý do').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/thuong/:id/huy' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfBonus(tx, i.id)),
  handler: async (ctx, i) => huyBangLuong(ctx, { ...i, kind: 'bonus' }),
});
