/** POST /api/v1/m/nhan-su/thuong/:id/tra-lai — trả đợt thưởng chờ duyệt / đã duyệt về nháp kèm lý do. */
// [2026-12-11 02:40 PM khanhtd] PHASE-044 — B8 (S044-10): trả lại đợt thưởng (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfBonus, chiTietDotThuong } from '../thuong.js';
import { traLai } from '../duyet-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.thuong.tra-lai', title: 'Trả lại đợt thưởng', tags: ['Nhân sự'],
  permission: P.thDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), reason: z.string().trim().min(1, 'Nhập lý do').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/thuong/:id/tra-lai' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfBonus(tx, i.id)),
  handler: async (ctx, i) => traLai(ctx, { ...i, kind: 'bonus' }).then(() => chiTietDotThuong(ctx, i.id)),
});
