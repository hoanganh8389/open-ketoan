/** GET /api/v1/m/nhan-su/c12 — không unitId: trạng thái C12 mọi đơn vị của kỳ (mặc định tháng này); có unitId: số C12-TS của đơn vị BHXH × kỳ, đối chiếu với số trích trên bảng lương; số dư sổ khi người xem nhập tài khoản. */
// [2026-12-17 02:41 PM khanhtd] PHASE-044 — G11 / NT-NS-005: xem đối chiếu C12-TS (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { xemC12 } from '../c12.js';
import { P } from '../service.js';

// [2026-12-29 10:35 PM Nguyễn Văn Thủy] VFER-G3B — khai branchCodes: tầng chi nhánh ép về phạm vi người xem và cộng quyền tại đó (KTT vùng không còn 403) (đóng góp)
export default defineAction({
  id: 'nhan-su.c12.xem', title: 'Đối chiếu C12-TS', tags: ['Nhân sự'],
  permission: P.chiXem, effect: 'read', idempotency: 'none',
  errors: ['FORBIDDEN', 'VALIDATION_ERROR', 'NOT_FOUND'],
  input: z.object({
    unitId: z.string().regex(/^\d{1,18}$/).optional(), period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
    accounts: z.string().regex(/^\d{1,10}(,\d{1,10}){0,9}$/).optional(), branchCodes: z.string().max(2000).optional(),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/c12' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => xemC12(ctx, i),
});
