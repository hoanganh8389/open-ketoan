/**
 * GET /api/v1/m/pos/reports/stock-card?sku&from&to&branch — Thẻ kho chi tiết máy POS (phiếu NT-BH-053): tồn đầu kỳ, từng chứng từ
 * nhập / xuất của một mã, tồn lũy kế, tồn cuối kỳ — mọi kho của chi nhánh, cùng phạm vi MH24. Chỉ số lượng (máy bán không thấy giá
 * vốn). Thiếu `sku` → thẻ rỗng. Chỉ `pos:sell` → chỉ chi nhánh của máy (allowedBranch, như báo cáo bán hàng NT-BH-043).
 */
// [2026-11-28 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-053: action đọc thẻ kho máy POS (đóng góp)
import { Errors, defineAction, z } from '@bizcity/module-sdk';
import { cardRangeProblem } from '../domain/stock-card.js';
import { todayVn } from '../read.js';
import { allowedBranch } from '../sales-report.js';
import { stockCard } from '../stock-card.js';

const day = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải có dạng YYYY-MM-DD');

export default defineAction({
  id: 'pos.report.stock-card', title: 'Thẻ kho chi tiết máy POS (chỉ số lượng)', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({
    sku: z.string().trim().max(64).optional(), from: day.optional(), to: day.optional(), branch: z.string().trim().max(32).optional(),
  }),
  output: z.object({
    from: z.string(), to: z.string(), branch: z.string(),
    product: z.object({ sku: z.string(), ten: z.string(), dvt: z.string() }).nullable(),
    ton_dau: z.number(), ton_cuoi: z.number(),
    rows: z.array(z.object({
      ngay: z.string(), phieu: z.string(), docKey: z.string(), docType: z.string(), loai: z.string(), dien_giai: z.string(),
      nhap: z.number(), xuat: z.number(), ton_luy_ke: z.number(),
    })),
  }),
  expose: { http: { method: 'GET', path: '/reports/stock-card' }, mcp: false, ai: 'read' },
  branchOf: async (_ctx, i) => i.branch || null,
  handler: async (ctx, i) => {
    const today = todayVn();
    const to = i.to ?? today;
    const from = i.from ?? to;
    const bad = cardRangeProblem(from, to);
    if (bad) throw Errors.validation(bad, { field: 'from', fields: { from: bad } });
    return ctx.data.module(async (tx) => {
      const branch = await allowedBranch(ctx, tx, i.branch || undefined);
      // Chưa chọn mã (màn mới mở): thẻ rỗng, không đọc sổ kho.
      if (!i.sku) return { from, to, branch, product: null, ton_dau: 0, ton_cuoi: 0, rows: [] };
      return stockCard(tx, { branch, sku: i.sku, from, to });
    });
  },
});
