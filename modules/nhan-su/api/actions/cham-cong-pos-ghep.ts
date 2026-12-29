/** POST /api/v1/m/nhan-su/cham-cong-pos/ghep — ghép tài khoản WordPress của lượt chấm với hồ sơ nhân viên (một lần, các lượt sau tự ghép). */
// [2026-12-24 10:30 AM khanhtd] PHASE-044 — B12 / NT-NS-018: chấm công POS — nhận lượt, danh sách, ghép tay (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { ghepLuotCham } from '../cham-cong-pos.js';
import { P, coGhe } from '../service.js';

export default defineAction({
  id: 'nhan-su.cham-cong-pos.ghep', title: 'Ghép lượt chấm công POS với hồ sơ', tags: ['Nhân sự'],
  permission: P.nvSua, effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ wpSub: z.string().regex(/^wp:[0-9]{1,18}$/), employeeId: z.string().regex(/^\d{1,18}$/) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/cham-cong-pos/ghep' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.employee', objectId: (i) => i.employeeId },
  handler: async (ctx, i) => { await coGhe(ctx, P.nvSua); return ghepLuotCham(ctx, i); },
});
