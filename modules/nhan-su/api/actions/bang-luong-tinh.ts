/**
 * POST /api/v1/m/nhan-su/bang-luong/:id/tinh — ghi đầu vào kỳ (công, làm thêm, khoản khoán, tạm ứng…) và tính lại cả bảng nháp với
 * tham số thư viện + hồ sơ / hợp đồng hiện hành. Dòng nào có lỗi chặn thì không ghi gì (lỗi trỏ `lines[k].<ô>`). Idempotency-Key bắt buộc.
 */
// [2026-12-09 11:15 AM khanhtd] PHASE-044 — B2 (S044-4): tính lại bảng lương nháp (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfRun, tinhBangLuong } from '../bang-luong.js';
import { P } from '../service.js';
import { lineSchema, policySchema } from '../bang-luong-schema.js';

export default defineAction({
  id: 'nhan-su.bang-luong.tinh', title: 'Tính lại bảng lương', tags: ['Nhân sự'],
  permission: P.blLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({
    id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), standardDays: z.coerce.number().finite(), policy: policySchema,
    note: z.string().trim().max(2000).optional(), lines: z.array(lineSchema).max(2000).default([]),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-luong/:id/tinh' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRun(tx, i.id)),
  handler: async (ctx, i) => tinhBangLuong(ctx, i),
});
