/**
 * GET /api/v1/m/pos/gift-warehouse?branch= — kho bán / kho quà (KKM) của cửa hàng theo Cài đặt bán hàng (khoá bizcity.pos.gift_warehouses,
 * phiếu NT-BH-028). Module phieu-ban gọi (ctx.actions.call) để dòng quà của phiếu bán BH10 tự vào kho quà — một khoá dùng chung cho máy
 * bán và BH10. giftWarehouse null = cửa hàng chưa khai (quà trừ kho bán như cũ) hoặc khai sai (issue nêu lý do).
 * NT-BH-149: thêm kho KTL nhận hàng trả lỗi (khoá bizcity.pos.return_bad_warehouses, qua đúng các bước kiểm của phiếu trả — badWarehouseOf)
 * để máy bán local (website ghi đơn) kéo trước; null + badWarehouseIssue khi chưa khai / khai sai, không báo lỗi. saleWarehouseIssue cảnh báo
 * chi nhánh từ 2 kho đang dùng mà chưa có kho mặc định. Chỉ thêm trường, trường cũ giữ nguyên.
 */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-028: action đọc kho quà của cửa hàng cho phieu-ban (đóng góp)
// [2026-12-26 09:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-149: trả thêm kho KTL (badWarehouse) + cảnh báo thiếu kho mặc định (đóng góp)
import { defineAction, sql, z } from '@bizcity/module-sdk';
import { warehousesFor } from '../catalog.js';
import { BAD_WAREHOUSE_NOT_SET, saleWarehouseIssue, type BranchWarehouseRow } from '../domain/kho-chi-nhanh.js';
import { resolveBranch } from '../read.js';
import { badWarehouseOf } from '../return-service.js';
import { giftWarehouses, returnBadWarehouses } from '../settings.js';

export default defineAction({
  id: 'pos.gift-warehouse.get', title: 'Kho quà (KKM) của cửa hàng', tags: ['Máy bán POS'],
  permission: 'catalog:read', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ branch: z.string().trim().max(32).optional() }),
  output: z.object({
    branch: z.string(), saleWarehouse: z.string(), giftWarehouse: z.string().nullable(), issue: z.string().nullable(),
    badWarehouse: z.string().nullable().optional(), badWarehouseIssue: z.string().nullable().optional(), saleWarehouseIssue: z.string().nullable().optional(),
  }),
  expose: { http: { method: 'GET', path: '/gift-warehouse' }, mcp: false, ai: 'read' },
  handler: async (ctx, input) => {
    const [map, badMap] = await Promise.all([giftWarehouses(ctx), returnBadWarehouses(ctx)]);
    return ctx.data.module(async (tx) => {
      const b = await resolveBranch(tx, input.branch || undefined);
      const w = await warehousesFor(tx, b.code, map);
      const bad = await badWarehouseOf(tx, badMap, b.code);
      const rows = (await sql<BranchWarehouseRow>`
        SELECT code, is_default, is_active FROM bizcity_read.warehouses WHERE branch_code = ${b.code}`.execute(tx)).rows;
      return {
        branch: b.code, saleWarehouse: w.sale, giftWarehouse: w.gift, issue: w.issue ?? null,
        badWarehouse: bad.code, badWarehouseIssue: bad.code ? null : (bad.issue ?? BAD_WAREHOUSE_NOT_SET),
        saleWarehouseIssue: saleWarehouseIssue(rows),
      };
    });
  },
});
