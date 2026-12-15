/** POST /api/v1/m/nhan-su/thuong/:id/ghi-so — gửi chứng từ payroll của đợt thưởng (không BH) và chứng từ hoàn nhập trích trước 335 vào sổ. */
// [2026-12-11 02:40 PM khanhtd] PHASE-044 — B8 (S044-10): ghi sổ đợt thưởng (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfBonus, chiTietDotThuong } from '../thuong.js';
import { ghiSo } from '../duyet-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.thuong.ghi-so', title: 'Ghi sổ đợt thưởng', tags: ['Nhân sự'],
  permission: P.thDuyet, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/thuong/:id/ghi-so' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfBonus(tx, i.id)),
  handler: async (ctx, i) => ghiSo(ctx, { ...i, kind: 'bonus' }).then(() => chiTietDotThuong(ctx, i.id)),
});
