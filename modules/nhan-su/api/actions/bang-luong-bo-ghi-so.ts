/** POST /api/v1/m/nhan-su/bang-luong/:id/bo-ghi-so — huỷ chứng từ bảng lương trong sổ (đảo bút toán) khi chưa có phiếu chi / nộp; bảng về nháp. */
// [2026-12-11 11:00 AM khanhtd] PHASE-044 — B4 (S044-6): bỏ ghi sổ bảng lương (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { boGhiSo } from '../duyet-luong.js';
import { branchOfRun } from '../bang-luong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bang-luong.bo-ghi-so', title: 'Bỏ ghi sổ bảng lương', tags: ['Nhân sự'],
  permission: P.blBoDuyet, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), reason: z.string().trim().min(1, 'Nhập lý do').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-luong/:id/bo-ghi-so' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRun(tx, i.id)),
  handler: async (ctx, i) => boGhiSo(ctx, i),
});
