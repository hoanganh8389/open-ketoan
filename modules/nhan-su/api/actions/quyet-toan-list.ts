/** GET /api/v1/m/nhan-su/quyet-toan — các bản quyết toán thuế TNCN năm (all=true gồm bản đã huỷ). */
// [2026-12-13 06:00 PM khanhtd] PHASE-044 — B9 (S044-11): danh sách quyết toán (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsQuyetToan } from '../thue-tncn.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.quyet-toan.list', title: 'Danh sách quyết toán thuế năm', tags: ['Nhân sự'],
  permission: P.tncnXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ all: z.enum(['true', 'false']).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/quyet-toan' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsQuyetToan(ctx, { all: i.all === 'true' }),
});
