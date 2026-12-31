/** GET /api/v1/m/nhan-su/nop-bh/d02 — dữ liệu D02-LT (tăng / giảm / điều chỉnh mức đóng) của đơn vị BHXH × kỳ. */
// [2026-12-16 03:19 PM khanhtd] PHASE-044 — G04 / G05 (S044-17, S044-18): đơn vị BHXH, nộp BH theo đơn vị × tháng, D02-LT (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { d02 } from '../bao-hiem.js';
import { P } from '../service.js';

// [2026-12-29 10:35 PM Nguyễn Văn Thủy] VFER-G3B — khai branchCodes: tầng chi nhánh ép về phạm vi người xem và cộng quyền tại đó (KTT vùng không còn 403) (đóng góp)
export default defineAction({
  id: 'nhan-su.nop-bh.d02', title: 'Dữ liệu D02-LT', tags: ['Nhân sự'],
  permission: P.blXem, effect: 'read', idempotency: 'none',
  errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ unitId: z.string().regex(/^\d{1,18}$/).optional(), period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(), branchCodes: z.string().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/nop-bh/d02' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => d02(ctx, i),
});
