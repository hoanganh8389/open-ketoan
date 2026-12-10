/** GET /api/v1/m/pos/customers/:id/debt — khách còn nợ bao nhiêu (số dư 131 trên sổ) + các đơn máy bán còn nợ (NT-BH-108). */
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: xem nợ của khách ở máy bán (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { customerDebt } from '../debt.js';

export default defineAction({
  id: 'pos.customer.debt', title: 'Công nợ của khách (máy bán)', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ id: z.string().trim().min(1).max(64) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/customers/:id/debt' }, mcp: false, ai: 'read' },
  handler: async (ctx, { id }) => customerDebt(ctx, id),
});
