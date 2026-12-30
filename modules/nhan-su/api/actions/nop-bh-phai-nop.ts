/** GET /api/v1/m/nhan-su/nop-bh/phai-nop — BHXH / BHYT / BHTN phải nộp theo đơn vị BHXH × kỳ, hạn nộp, chi nhánh chưa thuộc đơn vị. */
// [2026-12-16 03:19 PM khanhtd] PHASE-044 — G04 / G05 (S044-17, S044-18): đơn vị BHXH, nộp BH theo đơn vị × tháng, D02-LT (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { phaiNopBh } from '../bao-hiem.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.nop-bh.phai-nop', title: 'BH phải nộp theo đơn vị', tags: ['Nhân sự'],
  permission: P.chiXem, effect: 'read', idempotency: 'none',
  errors: ['FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(), unitId: z.string().regex(/^\d{1,18}$/).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/nop-bh/phai-nop' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => phaiNopBh(ctx, i),
});
