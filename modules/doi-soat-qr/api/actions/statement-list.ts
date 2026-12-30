// [2026-12-24 05:06 AM Nguyễn Văn Thủy] BL-18 — danh sách dòng sao kê: chờ ghép / đã ghép (dòng chưa ghép nằm nguyên trong danh sách chờ) (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { statementLines } from '../store.js';

export default defineAction({
  id: 'doi-soat-qr.statement.list', title: 'Dòng sao kê ngân hàng', tags: ['Đối soát bill QR'],
  permission: 'doi-soat-qr:reconcile-read', effect: 'read', idempotency: 'none',
  input: z.object({ bankCode: z.string().trim().max(32).optional(), status: z.enum(['cho', 'da-ghep']).optional() }),
  output: z.object({ items: z.array(z.record(z.string(), z.unknown())), count: z.number() }),
  expose: { http: { method: 'GET', path: '/sao-ke' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const items = await statementLines(tx, { bankCode: i.bankCode, status: i.status });
    return { items, count: items.length };
  }),
});
