/** POST /api/v1/m/nhan-su/bang-cong — lập bảng công một kỳ × một chi nhánh: ngày công mặc định theo lịch (X / N / L), ghi đơn đã duyệt. Mỗi kỳ × chi nhánh một bảng chưa huỷ (NS_CC_EXISTS). */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): lập bảng công (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { lapBangCong } from '../cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-cong.lap', title: 'Lập bảng công', tags: ['Nhân sự'],
  permission: P.ccLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ period: z.string().trim().max(7), branchCode: z.string().trim().min(1, 'Chưa chọn chi nhánh').max(32), standardDays: z.coerce.number().finite().optional(), weeklyOff: z.array(z.coerce.number().int()).max(7).optional(), holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(31).optional(), note: z.string().trim().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-cong' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.timesheet', objectId: (i) => `${i.period}/${i.branchCode}` },
  branchOf: async (ctx, i) => i.branchCode,
  handler: async (ctx, i) => lapBangCong(ctx, i),
});
