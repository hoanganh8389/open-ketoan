// [2026-12-23 01:44 PM kiennt] NT-KHO-020 — kiểm kê hỏi tồn sổ đã trừ đơn máy bán chờ chốt ngày (đóng góp)
/**
 * Action đọc `pos.stock.book` — module kiem-ke-ksnb gọi chéo (ctx.actions.call) lúc chụp tồn sổ của mã vừa đếm: tồn sổ + đơn bán / trả ở
 * máy bán đang chờ chốt ngày. KHÔNG mở HTTP / MCP / AI: người đếm không được thấy tồn sổ (kiểm kê mù), chỉ máy chủ dùng số này. Quyền chỉ cần
 * đăng nhập vì người đếm có thể không có quyền máy bán; module gọi tự kiểm nhiệm vụ và phạm vi chi nhánh trước khi hỏi.
 */
import { defineAction, z } from '@bizcity/module-sdk';
import { saleWarehouseOf } from '../catalog.js';
import { phatSinhSau, tonGomCho } from '../ghi-so.js';

export default defineAction({
  id: 'pos.stock.book', title: 'Tồn sổ gồm đơn máy bán chờ chốt ngày (module khác gọi)', tags: ['Máy bán POS'],
  permission: 'core:signed-in', effect: 'read', idempotency: 'none',
  input: z.object({ branch: z.string().trim().min(1).max(32), warehouse: z.string().trim().max(32).default(''), skus: z.array(z.string().trim().min(1).max(64)).max(500),
    /** Mã → lúc đếm (số đếm gửi muộn vì mất mạng): trả tồn ở đúng lúc đó. Không có = tồn hiện tại. */
    at: z.record(z.string(), z.string().datetime({ offset: true })).optional() }),
  output: z.object({ items: z.array(z.object({ sku: z.string(), qty: z.number(), pending: z.number() })) }),
  expose: { mcp: false, ai: 'deny' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const khoBan = i.warehouse ? await saleWarehouseOf(tx, i.branch) : '';
    const items = new Map((await tonGomCho(tx, i.branch, i.warehouse, khoBan, i.skus)).map((x) => [x.sku, x]));
    for (const [sku, at] of Object.entries(i.at ?? {})) {
      const cur = items.get(sku) ?? { sku, qty: 0, pending: 0 };
      items.set(sku, { ...cur, qty: cur.qty - (await phatSinhSau(tx, i.branch, i.warehouse, khoBan, sku, at)) });
    }
    return { items: [...items.values()] };
  }),
});
