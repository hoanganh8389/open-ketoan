/** GET /api/v1/m/nhan-su/cai-dat — giá trị các khoá bizcity.nhan_su.* (ghi qua PUT /api/v1/settings/values/:key, quyền settings:write). */
// [2026-12-11 11:00 AM khanhtd] PHASE-044 — B4 (S044-6): đọc cài đặt module (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { allSettings } from '../cai-dat.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.cai-dat.get', title: 'Cài đặt nhân sự – lương', tags: ['Nhân sự'],
  permission: P.blXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/cai-dat' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => allSettings(ctx),
});
