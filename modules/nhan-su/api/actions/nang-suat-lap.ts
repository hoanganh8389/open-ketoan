/** POST /api/v1/m/nhan-su/nang-suat — lập quỹ năng suất kỳ × cửa hàng: doanh thu thuần, chỉ tiêu, tỷ lệ, ngưỡng, trần, hệ số điều chỉnh, nguồn số liệu; dòng gợi ý từ bảng công đã chốt. Mỗi kỳ × cửa hàng một quỹ chưa huỷ (NS_NSU_EXISTS). */
// [2026-12-14 05:40 PM khanhtd] PHASE-044 — B11 (S044-13): lập quỹ năng suất (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { lapNangSuat } from '../nang-suat.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.nang-suat.lap', title: 'Lập quỹ năng suất', tags: ['Nhân sự'],
  permission: P.nsLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ period: z.string().trim().max(7), branchCode: z.string().trim().min(1, 'Chưa chọn cửa hàng').max(32), revenue: z.coerce.number().finite(), target: z.coerce.number().finite(), ratePct: z.coerce.number().finite(), thresholdPct: z.coerce.number().finite().optional(), capPct: z.coerce.number().finite().optional(), shrinkAdjPct: z.coerce.number().finite().optional(), mysteryAdjPct: z.coerce.number().finite().optional(), source: z.string().trim().max(500), note: z.string().trim().max(2000).optional(), lines: z.array(z.object({ employeeId: z.string().regex(/^\d{1,18}$/), role: z.enum(['manager', 'deputy', 'staff', 'part_time']), workDays: z.coerce.number().finite(), supportHours: z.coerce.number().finite(), note: z.string().trim().max(500).optional() })).max(500).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nang-suat' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.productivity-fund', objectId: (i) => `${i.period}/${i.branchCode}` },
  branchOf: async (ctx, i) => i.branchCode,
  handler: async (ctx, i) => lapNangSuat(ctx, i),
});
