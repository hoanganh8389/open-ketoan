/** GET /api/v1/m/nhan-su/ca — danh mục ca làm việc (giờ vào / ra, nghỉ giữa ca, giờ làm, giờ đêm). */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): danh sách ca làm việc (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsCa } from '../cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.ca.list', title: 'Danh sách ca làm việc', tags: ['Nhân sự'],
  permission: P.ccXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({}),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/ca' }, mcp: false, ai: 'deny' },
  handler: async (ctx) => dsCa(ctx),
});
