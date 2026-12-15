/** GET /api/v1/m/nhan-su/chi-luong — phiếu tạm ứng, chi lương, nộp BH / KPCĐ / thuế (lọc theo bảng, kỳ, loại, nhân viên). */
// [2026-12-11 11:00 AM khanhtd] PHASE-044 — B5 (S044-7): danh sách phiếu chi (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsPhieuChi } from '../chi-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.chi-luong.list', title: 'Danh sách phiếu chi lương / nộp', tags: ['Nhân sự'],
  permission: P.chiXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ runId: z.string().regex(/^\d{1,18}$/).optional(), period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(), kind: z.enum(['advance', 'salary', 'bhxh', 'bhyt', 'bhtn', 'kpcd', 'pit']).optional(), employeeId: z.string().regex(/^\d{1,18}$/).optional(), all: z.coerce.boolean().optional(), branchCodes: z.string().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/chi-luong' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsPhieuChi(ctx, i),
});
