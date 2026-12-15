/** POST /api/v1/m/nhan-su/thuong — lập đợt thưởng nháp (loại, căn cứ, loại miễn thuế, năm hưởng). Lương tháng 13 gợi ý số theo lương cơ bản các tháng có hợp đồng / 12. */
// [2026-12-11 02:40 PM khanhtd] PHASE-044 — B8 (S044-10): lập đợt thưởng (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { lapDotThuong } from '../thuong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.thuong.lap', title: 'Lập đợt thưởng', tags: ['Nhân sự'],
  permission: P.thLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ period: z.string().trim(), branchCode: z.string().trim().min(1).max(32), bonusKind: z.enum(['13th', 'tet', 'other']), title: z.string().trim().min(1).max(200), basis: z.string().trim().max(500), exemptCategory: z.enum(['state_title', 'emulation', 'national_award', 'invention', 'violation_report']).nullable().optional(), accrualYear: z.coerce.number().int().min(2000).max(2100).nullable().optional(), note: z.string().trim().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/thuong' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => `${i.branchCode}:${i.period}` },
  branchOf: async (ctx, i) => i.branchCode,
  handler: async (ctx, i) => lapDotThuong(ctx, i),
});
