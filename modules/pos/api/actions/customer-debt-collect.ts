/**
 * POST /api/v1/m/pos/customers/:id/debt/collect — thu nợ tại quầy (NT-BH-108): một phiếu thu tiền khách đối trừ đơn còn nợ, cũ trước;
 * không thu quá số dư 131 trên sổ. `collectionId` do máy sinh (UUID) — gửi lại không ghi hai lần. Chốt ca cộng vào "Thu nợ".
 */
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: thu nợ tại quầy máy bán (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { collectDebt } from '../debt.js';

export default defineAction({
  id: 'pos.customer.debt-collect', title: 'Thu nợ khách tại máy bán', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'PERIOD_LOCKED'],
  input: z.object({
    id: z.string().trim().min(1).max(64),
    collectionId: z.string().trim().uuid(),
    branchCode: z.string().trim().min(1).max(32),
    name: z.string().trim().max(200).optional(),
    amount: z.number().int().positive(),
    method: z.string().trim().min(1).max(32),
    // [2026-12-11 Võ Hoàng] NGHIEM-THU — NT-BH-119: thu nợ của MỘT đơn (đối trừ đúng phiếu bán của đơn, không quá nợ còn lại) (đóng góp)
    orderId: z.string().trim().min(1).max(64).optional(),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/customers/:id/debt/collect' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.customer', objectId: (i) => i.id },
  branchOf: async (_ctx, i) => i.branchCode,
  handler: async (ctx, i) => collectDebt(ctx, { id: i.collectionId, branchCode: i.branchCode, partnerCode: i.id, ...(i.name ? { partnerName: i.name } : {}), amount: i.amount, method: i.method, ...(i.orderId ? { orderId: i.orderId } : {}) }),
});
