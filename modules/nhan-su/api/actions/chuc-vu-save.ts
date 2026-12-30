/** POST /api/v1/m/nhan-su/chuc-vu — sửa cấp cơ cấu được chọn làm nơi làm việc, cách chọn, trạng thái dùng, ghi chú của một chức vụ. Tên, vai theo màn phân quyền. */
// [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: chức vụ, chức vụ / nơi làm việc / tài khoản của hồ sơ (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { luuChucVu } from '../chuc-vu.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.chuc-vu.save', title: 'Lưu chức vụ', tags: ['Nhân sự'],
  permission: P.cdSua, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({
    id: z.string().regex(/^\d{1,18}$/), rowVersion: z.coerce.number().int().positive(),
    scopeLevel: z.string().trim().max(100), scopeMode: z.enum(['one', 'many', 'subtree']), isActive: z.boolean(), note: z.string().trim().max(500).optional(),
    posRole: z.string().trim().regex(/^[a-z][a-z0-9_]{1,59}$/).optional(), // [2026-12-24 01:20 PM khanhtd] PHASE-044 — B12: vai trò POS (đóng góp)
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/chuc-vu' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.position', objectId: (i) => i.id },
  handler: async (ctx, i) => luuChucVu(ctx, i),
});
