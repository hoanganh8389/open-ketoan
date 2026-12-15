/** POST /api/v1/m/nhan-su/thuong/:id/gui-duyet — khoá đợt thưởng nháp, chờ duyệt. Thuế tháng phải tính trên căn cứ còn đúng (NS_BL_TAX_STALE). */
// [2026-12-11 02:40 PM khanhtd] PHASE-044 — B8 (S044-10): gửi duyệt đợt thưởng (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfBonus, chiTietDotThuong } from '../thuong.js';
import { guiDuyet } from '../duyet-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.thuong.gui-duyet', title: 'Gửi duyệt đợt thưởng', tags: ['Nhân sự'],
  permission: P.thLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/thuong/:id/gui-duyet' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfBonus(tx, i.id)),
  handler: async (ctx, i) => guiDuyet(ctx, { ...i, kind: 'bonus' }).then(() => chiTietDotThuong(ctx, i.id)),
});
