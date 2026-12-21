/** GET /api/v1/m/nhan-su/thue-tncn/quyet-toan-qtt/phu-luc — phụ lục 05-1, 05-2, 05-3/BK-QTT-TNCN của năm (mặc định năm trước); declarationId = bản lưu lúc nộp. */
// [2026-12-21 10:34 AM khanhtd] PHASE-044 — G18 / NT-NS-012: phụ lục tờ khai quyết toán năm (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { xemPhuLucQtt } from '../phu-luc-qtt.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.to-khai-qtt.phu-luc', title: 'Xem phụ lục 05-1, 05-2, 05-3/BK-QTT-TNCN', tags: ['Nhân sự'],
  permission: P.tncnXem, effect: 'read', idempotency: 'none', errors: ['VALIDATION_ERROR', 'FORBIDDEN', 'NOT_FOUND'],
  input: z.object({ year: z.coerce.number().int().min(2000).max(2100).optional(), declarationId: z.string().regex(/^\d{1,18}$/).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/thue-tncn/quyet-toan-qtt/phu-luc' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => xemPhuLucQtt(ctx, i),
});
