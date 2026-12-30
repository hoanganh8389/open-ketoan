/** POST /api/v1/m/nhan-su/cham-cong-pos/luot — cầu nối POS gửi lô lượt chấm công (tối đa 500). Idempotent theo (site, recordId); bản cũ hơn bỏ qua. */
// [2026-12-24 10:30 AM khanhtd] PHASE-044 — B12 / NT-NS-018: chấm công POS — nhận lượt, danh sách, ghép tay (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { coGhe } from '../service.js';
import { MAX_BATCH, nhanLuotCham } from '../cham-cong-pos.js';

const ts = z.string().datetime({ offset: true });
const mins = z.coerce.number().int().min(0).max(24 * 60 * 3).default(0);
const punch = z.object({
  site: z.string().regex(/^[A-Za-z0-9_.:-]{1,64}$/), recordId: z.coerce.number().int().positive(),
  wpSub: z.string().regex(/^wp:[0-9]{1,18}$/), email: z.string().trim().max(254).default(''), name: z.string().trim().max(200).default(''),
  branchCode: z.string().trim().min(1).max(32), workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  shiftCode: z.string().trim().max(30).default(''), shiftName: z.string().trim().max(100).default(''),
  checkInAt: ts.nullable().default(null), checkOutAt: ts.nullable().default(null),
  leaveType: z.enum(['', 'co_phep', 'khong_phep']).default(''), status: z.string().trim().max(30).default(''),
  lateMinutes: mins, earlyMinutes: mins, overtimeMinutes: mins, workedMinutes: mins,
  workValue: z.coerce.number().min(0).max(3).default(0),
  inSource: z.string().trim().max(20).default(''), outSource: z.string().trim().max(20).default(''),
  deleted: z.boolean().default(false), updatedAt: ts,
});

export default defineAction({
  id: 'nhan-su.cham-cong-pos.nhan', title: 'Nhận lượt chấm công từ POS', tags: ['Nhân sự'],
  permission: 'documents:write', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({ punches: z.array(punch).min(1).max(MAX_BATCH) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/cham-cong-pos/luot' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => { await coGhe(ctx, 'documents:write'); return nhanLuotCham(ctx, i); },
});
