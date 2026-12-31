/** POST /api/v1/m/nhan-su/bang-cong/:id/ngay — sửa tay mã công, nửa ngày, ca, giờ làm thêm, giờ đêm của các ngày trong bảng công đang mở. Lỗi trỏ days[k]. */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): sửa ngày công (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfTimesheet, ngayCong } from '../cham-cong.js';
import { DAY_CODES, HALF_CODES } from '../domain/cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-cong.ngay', title: 'Sửa ngày công', tags: ['Nhân sự'],
  permission: P.ccLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), days: z.array(z.object({ employeeId: z.string().regex(/^\d{1,18}$/), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), code: z.enum(DAY_CODES), halfCode: z.enum(HALF_CODES).nullable().optional(), shiftCode: z.string().trim().max(32).nullable().optional(), otHours: z.coerce.number().finite().min(0).max(24).default(0), nightHours: z.coerce.number().finite().min(0).max(24).optional(), otNightHours: z.coerce.number().finite().min(0).max(24).default(0), note: z.string().trim().max(500).optional(), supportBranch: z.string().trim().max(32).nullable().optional(), workHours: z.coerce.number().finite().min(0).max(24).optional() })).min(1).max(5000) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-cong/:id/ngay' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.timesheet', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTimesheet(tx, i.id)),
  handler: async (ctx, i) => ngayCong(ctx, i),
});
