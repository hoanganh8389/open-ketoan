/** POST /api/v1/m/nhan-su/thuong/:id/bo-ghi-so — đảo chứng từ đợt thưởng và hoàn nhập, đưa đợt về nháp (chưa có phiếu chi / nộp). */
// [2026-12-11 02:40 PM khanhtd] PHASE-044 — B8 (S044-10): bỏ ghi sổ đợt thưởng (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfBonus, chiTietDotThuong } from '../thuong.js';
import { boGhiSo } from '../duyet-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.thuong.bo-ghi-so', title: 'Bỏ ghi sổ đợt thưởng', tags: ['Nhân sự'],
  permission: P.thDuyet, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), reason: z.string().trim().min(1, 'Nhập lý do').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/thuong/:id/bo-ghi-so' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfBonus(tx, i.id)),
  handler: async (ctx, i) => boGhiSo(ctx, { ...i, kind: 'bonus' }).then(() => chiTietDotThuong(ctx, i.id)),
});
