/** POST /api/v1/m/nhan-su/nghi-viec/:id/ban-giao — đánh dấu mục bàn giao / thu hồi đã xong, ghi chú (số biên bản kiểm quỹ, phiếu thu hồi quyền…). */
// [2026-12-14 01:10 PM khanhtd] PHASE-044 — B10 (S044-12): cập nhật danh sách kiểm bàn giao (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { banGiaoNghiViec } from '../nghi-viec.js';
import { P } from '../service.js';
import { branchOfTermination } from '../store-nv.js';

export default defineAction({
  id: 'nhan-su.nghi-viec.ban-giao', title: 'Cập nhật bàn giao nghỉ việc', tags: ['Nhân sự'],
  permission: P.nvViecLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), items: z.array(z.object({ key: z.string().trim().min(1).max(40), done: z.boolean(), note: z.string().trim().max(500).optional() })).max(50) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nghi-viec/:id/ban-giao' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.termination', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTermination(tx, i.id)),
  handler: async (ctx, i) => banGiaoNghiViec(ctx, i),
});
