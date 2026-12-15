/** POST /api/v1/m/nhan-su/ca — thêm / sửa ca làm việc; giờ làm tự tính = (ra − vào) − nghỉ giữa ca, ca qua đêm cộng 24h. Mã ca không đổi. */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): thêm / sửa ca làm việc (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { luuCa } from '../cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.ca.save', title: 'Lưu ca làm việc', tags: ['Nhân sự'],
  permission: P.ccLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/).optional(), version: z.coerce.number().int().optional(), code: z.string().trim().regex(/^[A-Za-z0-9._-]{1,32}$/, 'Mã ca: chữ, số, . _ -'), name: z.string().trim().min(1, 'Nhập tên ca').max(120), startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ dạng HH:MM'), endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ dạng HH:MM'), breakMinutes: z.coerce.number().int().min(0).max(719).default(0), nightHours: z.coerce.number().finite().min(0).max(24).default(0), isActive: z.boolean().default(true) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/ca' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.shift', objectId: (i) => i.id ?? i.code },
  handler: async (ctx, i) => luuCa(ctx, i),
});
