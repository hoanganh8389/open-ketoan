// [2026-12-24 05:04 AM Nguyễn Văn Thủy] BL-07 — POST ghi số thực nhận của phiếu nộp; phiếu cũ không mã ca thì nối vào ca; lệch thì lập hồ sơ ngoại lệ (đóng góp)
/** POST /api/v1/m/pos/admin/shifts/:id/thuc-nhan — ghi một lần, không sửa đè. Không ghi sổ (bút toán nơi nhận: xác nhận ở Q2). */
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfCa, ghiSoThucNhan } from '../doi-chieu-ca.js';

export default defineAction({
  id: 'pos.admin.shift-deposit-receive', title: 'Ghi số thực nhận phiếu nộp tiền của ca bán', tags: ['Quản trị bán lẻ'],
  permission: 'pos:shift-deposit-confirm', effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({
    id: z.string().trim().min(1).max(64),
    docKey: z.string().trim().min(1, 'Chọn phiếu nộp').max(160),
    amount: z.number().min(0, 'Số thực nhận không được âm').max(1e13),
    note: z.string().trim().max(500).default(''),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/admin/shifts/:id/thuc-nhan' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.shift', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfCa(tx, i.id)),
  handler: async (ctx, i) => ctx.data.module((tx) => ghiSoThucNhan(tx, i.id, i, ctx.actor.name || ctx.actor.id)),
});
