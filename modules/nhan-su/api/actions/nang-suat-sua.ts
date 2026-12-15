/** POST /api/v1/m/nhan-su/nang-suat/:id — sửa quỹ năng suất nháp (số liệu, hệ số, dòng chia) — tính lại quỹ và số chia. */
// [2026-12-14 05:40 PM khanhtd] PHASE-044 — B11 (S044-13): sửa quỹ năng suất (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { suaNangSuat } from '../nang-suat.js';
import { P } from '../service.js';
import { branchOfFund } from '../store-ns.js';

export default defineAction({
  id: 'nhan-su.nang-suat.sua', title: 'Sửa quỹ năng suất', tags: ['Nhân sự'],
  permission: P.nsLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), revenue: z.coerce.number().finite(), target: z.coerce.number().finite(), ratePct: z.coerce.number().finite(), thresholdPct: z.coerce.number().finite().optional(), capPct: z.coerce.number().finite().optional(), shrinkAdjPct: z.coerce.number().finite().optional(), mysteryAdjPct: z.coerce.number().finite().optional(), source: z.string().trim().max(500), note: z.string().trim().max(2000).optional(), lines: z.array(z.object({ employeeId: z.string().regex(/^\d{1,18}$/), role: z.enum(['manager', 'deputy', 'staff', 'part_time']), workDays: z.coerce.number().finite(), supportHours: z.coerce.number().finite(), note: z.string().trim().max(500).optional() })).max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nang-suat/:id' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.productivity-fund', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfFund(tx, i.id)),
  handler: async (ctx, i) => suaNangSuat(ctx, i),
});
