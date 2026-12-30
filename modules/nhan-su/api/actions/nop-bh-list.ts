/** GET /api/v1/m/nhan-su/nop-bh — phiếu nộp BH theo đơn vị (lọc kỳ, đơn vị; all = cả phiếu đã huỷ). */
// [2026-12-16 03:19 PM khanhtd] PHASE-044 — G04 / G05 (S044-17, S044-18): đơn vị BHXH, nộp BH theo đơn vị × tháng, D02-LT (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsNopBh } from '../bao-hiem.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.nop-bh.list', title: 'Phiếu nộp BH theo đơn vị', tags: ['Nhân sự'],
  permission: P.chiXem, effect: 'read', idempotency: 'none',
  errors: ['FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(), unitId: z.string().regex(/^\d{1,18}$/).optional(), all: z.coerce.boolean().optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/nop-bh' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsNopBh(ctx, i),
});
