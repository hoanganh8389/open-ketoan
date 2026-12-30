// [2026-12-23 01:44 PM kiennt] NT-KHO-020 — kiểm kê hỏi tồn sổ đã trừ đơn máy bán chờ chốt ngày (đóng góp)
/**
 * Action đọc `pos.stock.book` — module kiem-ke-ksnb gọi chéo (ctx.actions.call) lúc chụp tồn sổ của mã vừa đếm: tồn sổ + đơn bán / trả ở
 * máy bán đang chờ chốt ngày. KHÔNG mở HTTP / MCP / AI: người đếm không được thấy tồn sổ (kiểm kê mù), chỉ máy chủ dùng số này. Quyền chỉ cần
 * đăng nhập vì người đếm có thể không có quyền máy bán; module gọi tự kiểm nhiệm vụ và phạm vi chi nhánh trước khi hỏi.
 */
import { defineAction, z } from '@bizcity/module-sdk';
import { saleWarehouseOf } from '../catalog.js';
import { tonGomCho } from '../ghi-so.js';

export default defineAction({
  id: 'pos.stock.book', title: 'Tồn sổ gồm đơn máy bán chờ chốt ngày (module khác gọi)', tags: ['Máy bán POS'],
  permission: 'core:signed-in', effect: 'read', idempotency: 'none',
  input: z.object({ branch: z.string().trim().min(1).max(32), warehouse: z.string().trim().max(32).default(''), skus: z.array(z.string().trim().min(1).max(64)).max(500) }),
  output: z.object({ items: z.array(z.object({ sku: z.string(), qty: z.number(), pending: z.number() })) }),
  expose: { mcp: false, ai: 'deny' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => ({ items: await tonGomCho(tx, i.branch, i.warehouse, i.warehouse ? await saleWarehouseOf(tx, i.branch) : '', i.skus) })),
});
