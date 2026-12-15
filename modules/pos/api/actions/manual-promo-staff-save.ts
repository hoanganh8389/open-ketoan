/**
 * PUT /api/v1/m/pos/manual-promo/staff — lưu cả danh sách nhân viên máy bán được tặng quà / giảm ngoài chương trình khuyến mại (phiếu NT-BH-087 C2):
 * `userIds` thay danh sách cũ; chỉ chọn trong người dùng máy bán. Quyền pos:manual-promo-grant (mặc định owner, kế toán trưởng). Không trần tiền (C4).
 */
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: lưu danh sách nhân viên quà tay / giảm tay (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { saveStaff } from '../manual-promo.js';

export default defineAction({
  id: 'pos.manual-promo.staff-save', title: 'Chọn nhân viên máy bán được tặng quà / giảm ngoài CTKM', tags: ['Chương trình khuyến mại'],
  permission: 'pos:manual-promo-grant', effect: 'write', sideEffects: ['settings'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({ userIds: z.array(z.string().trim().min(1).max(64)).max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'PUT', path: '/manual-promo/staff' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.manual-promo-staff', objectId: () => 'staff' },
  handler: async (ctx, { userIds }) => {
    const r = await ctx.data.module((tx) => saveStaff(tx, ctx, userIds));
    ctx.evidence.note('pos.manual-promo-staff', { added: r.added, removed: r.removed, count: r.staff.length });
    return r as unknown as Record<string, unknown>;
  },
});
