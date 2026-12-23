/** GET /api/v1/m/de-nghi-dieu-chuyen/lo?branchCode=&skus= — lô đang còn tồn ở kho xuất của chi nhánh, theo mã, hạn gần trước (nút Chọn lô). */
// [2026-12-17 09:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-131: lô tự lấy hạn gần trước + Chọn lô, không gõ tay (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { loHang } from '../service.js';

const lot = z.object({ lotNo: z.string(), expDate: z.string().nullable(), qty: z.number() });
export default defineAction({
  id: 'de-nghi-dieu-chuyen.lo.get', title: 'Lô còn tồn cho đề nghị điều chuyển', tags: ['Đề nghị điều chuyển'],
  permission: 'de-nghi-dieu-chuyen:request-read', effect: 'read', idempotency: 'none',
  input: z.object({ branchCode: z.string().trim().max(32).default(''), skus: z.string().trim().max(5000).default('') }),
  output: z.object({ warehouseCode: z.string(), items: z.array(z.object({ sku: z.string(), lots: z.array(lot) })) }),
  expose: { http: { method: 'GET', path: '/lo' }, mcp: false, ai: 'read' },
  branchOf: async (_ctx, i) => i.branchCode || null,
  handler: async (ctx, i) => loHang(ctx, i.branchCode, i.skus.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 200)),
});
