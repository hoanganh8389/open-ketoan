/** POST /api/v1/m/nhan-su/bang-cong/:id/sua — sửa công chuẩn, ngày nghỉ tuần, ngày lễ của bảng công đang mở; thêm / bỏ ngày công theo nhân viên và hợp đồng hiện hành. */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): sửa lịch, cập nhật nhân viên bảng công (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfTimesheet, suaBangCong } from '../cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-cong.sua', title: 'Sửa lịch, cập nhật nhân viên bảng công', tags: ['Nhân sự'],
  permission: P.ccLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), standardDays: z.coerce.number().finite(), weeklyOff: z.array(z.coerce.number().int()).max(7), holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(31), note: z.string().trim().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-cong/:id/sua' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.timesheet', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTimesheet(tx, i.id)),
  handler: async (ctx, i) => suaBangCong(ctx, i),
});
