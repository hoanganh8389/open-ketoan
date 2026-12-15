/**
 * GET /api/v1/m/phieu-ban/quote?branch=&warehouse=&skus=a,b — giá bán theo cửa hàng (bizcity_read.branch_prices: giá đã áp luật
 * bảng giá cửa hàng → chi nhánh → công ty, như máy bán) và tồn theo sổ kế toán (bizcity_read.stock_on_hand, ĐVT nhỏ nhất) cho form
 * phiếu bán nhập tay (NT-BH-015 bước 2). Chỉ đọc. Mã không bán / không có → không có trong kết quả.
 */
// [2026-11-14 03:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-015 bước 2: giá theo cửa hàng + tồn cho form phiếu bán (đóng góp)
import { defineAction, sql, z } from '@bizcity/module-sdk';

export default defineAction({
  id: 'phieu-ban.quote.get', title: 'Giá theo cửa hàng và tồn kho cho phiếu bán nhập tay', tags: ['Phiếu bán nhập tay'],
  permission: 'phieu-ban:read', effect: 'read', idempotency: 'none',
  input: z.object({
    branch: z.string().trim().max(32).default(''), warehouse: z.string().trim().max(64).optional(),
    skus: z.string().trim().max(4000).default(''),
  }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/quote' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const skus = [...new Set(i.skus.split(',').map((s) => s.trim()).filter(Boolean))].slice(0, 200);
    if (!i.branch || !skus.length) return [];
    // [2026-12-15 01:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: kèm ô Khai thuế (declareTax) — màn hiện mặc định Xuất VAT của dòng mới (đóng góp)
    const prices = (await sql<{ sku: string; name: string; unit: string | null; ratio: string | null; price: string | null; price_source: string | null; tax_code: string | null; declare_tax: boolean | null }>`
      SELECT p.sku, p.name, bp.unit, bp.ratio, bp.price, bp.price_source, p.tax_out_code AS tax_code, p.declare_tax
        FROM bizcity_read.products p
        LEFT JOIN bizcity_read.branch_prices bp ON bp.branch_code = ${i.branch} AND bp.sku = p.sku AND bp.is_default_unit
       WHERE p.sku IN (${sql.join(skus)}) AND p.is_active IS NOT FALSE AND p.no_sale IS NOT TRUE`.execute(tx)).rows;
    // [2026-12-12 Nguyễn Văn Thủy] TACHZ — kèm tồn không hoá đơn (stockZ, 0235): dòng Z xem tồn Z, dòng thường xem tồn có hoá đơn (đóng góp)
    const rowsZ = (await sql<{ sku: string; qty: string; z: string }>`
      SELECT sku, SUM(qty)::text AS qty, SUM(qty_z)::text AS z FROM bizcity_read.stock_on_hand_z
       WHERE branch_code = ${i.branch} AND sku IN (${sql.join(skus)}) ${i.warehouse ? sql`AND warehouse_code = ${i.warehouse}` : sql``}
       GROUP BY sku`.execute(tx)).rows;
    const stock = new Map(rowsZ.map((r) => [r.sku, Number(r.qty)]));
    const stockZ = new Map(rowsZ.map((r) => [r.sku, Number(r.z)]));
    return prices.map((p) => ({
      sku: p.sku, name: p.name, unit: p.unit ?? '', ratio: p.ratio === null ? 1 : Number(p.ratio),
      price: p.price === null ? null : Number(p.price), priceSource: p.price_source, taxCode: p.tax_code, declareTax: p.declare_tax !== false, stock: stock.get(p.sku) ?? 0, stockZ: stockZ.get(p.sku) ?? 0,
    }));
  }),
});
