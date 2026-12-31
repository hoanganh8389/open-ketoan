// [2026-12-23 02:23 PM kiennt] NT-KHO-020 — nút Lấy số tồn của biên bản kiểm kê (KHO02) trừ đơn máy bán chờ chốt ngày (đóng góp)
/**
 * Action đọc `pos.stock.pending` — phân hệ Kho gọi chéo (callAction) khi lấy số tồn cho biên bản kiểm kê: từng chứng từ bán / trả của cửa hàng
 * còn chờ chốt ngày đến hết ngày kiểm, theo đúng thứ tự sẽ nộp sổ. Kho tự phân lô theo luật ghi sổ. KHÔNG mở HTTP / MCP / AI; nơi gọi đã kiểm
 * quyền xem biên bản kiểm kê (người kiểm kho có thể không có quyền máy bán) nên ở đây chỉ cần đăng nhập.
 */
import { defineAction, z } from '@bizcity/module-sdk';
import { hangChoTheoChungTu } from '../ghi-so.js';

const line = z.object({ sku: z.string(), itemId: z.string(), name: z.string(), unit: z.string(), warehouse: z.string(), lotNo: z.string(), expDate: z.string().nullable(), qty: z.number() });

export default defineAction({
  id: 'pos.stock.pending', title: 'Hàng của đơn máy bán chờ chốt ngày (module khác gọi)', tags: ['Máy bán POS'],
  permission: 'core:signed-in', effect: 'read', idempotency: 'none',
  input: z.object({ branch: z.string().trim().min(1).max(32), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  output: z.object({ docs: z.array(z.object({ docKey: z.string(), docType: z.enum(['sale', 'sale_return']), date: z.string(), originalDocKey: z.string(), lines: z.array(line) })) }),
  expose: { mcp: false, ai: 'deny' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => ({ docs: await hangChoTheoChungTu(tx, i.branch, i.to) })),
});
