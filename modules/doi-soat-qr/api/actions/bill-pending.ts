// [2026-12-20 09:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-23: danh sách bill còn chờ tiền về
import { defineAction, z } from '@bizcity/module-sdk';
import { pendingBills } from '../store.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export default defineAction({
  id: 'doi-soat-qr.bill.pending', title: 'Bill QR còn chờ tiền về', tags: ['Đối soát bill QR'],
  permission: 'doi-soat-qr:reconcile-read', effect: 'read', idempotency: 'none',
  input: z.object({ branchCode: z.string().trim().max(32).optional(), from: day.optional(), to: day.optional() }),
  output: z.object({ items: z.array(z.record(z.string(), z.unknown())), count: z.number() }),
  expose: { http: { method: 'GET', path: '/bill' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const scope = ctx.branchScope;
    const asked = i.branchCode ? [i.branchCode] : null;
    const branches = scope ? (asked ? asked.filter((b) => scope.includes(b)) : [...scope]) : asked;
    const items = await pendingBills(tx, { branches, from: i.from, to: i.to });
    return { items, count: items.length };
  }),
});
