/**
 * GET /api/v1/m/pos/stock/others?skus=a,b&branch= — tồn các cửa hàng CÙNG chi nhánh / vùng (cùng cấp cha trong danh mục chi nhánh)
 * với cửa hàng của máy bán, theo mã (kho bán mặc định của từng cửa hàng, ĐVT nhỏ nhất). Chỉ số lượng, không giá vốn.
 * Chỉ chạy khi BH17 bật tính năng "Xem tồn cửa hàng cùng chi nhánh / vùng" (khoá bizcity.pos.feature_stock_others, mặc định tắt —
 * máy bán chỉ thấy tồn shop mình như NT-BH-055). Cửa hàng không có cấp cha → không có cửa hàng cùng vùng (danh sách rỗng).
 */
// [2026-12-08 09:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-106 T4: tồn cửa hàng cùng chi nhánh / vùng cho máy bán (đóng góp)
import { Errors, defineAction, sql, z } from '@bizcity/module-sdk';
import { stockOf } from '../catalog.js';
import { resolveBranch } from '../read.js';
import { posFeatures } from '../settings.js';

const row = z.object({ branch: z.string(), branchName: z.string(), stock: z.array(z.object({ sku: z.string(), available: z.number() })) });

export default defineAction({
  id: 'pos.stock.others', title: 'Tồn các cửa hàng cùng chi nhánh / vùng cho máy POS', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  // [2026-12-10 11:50 PM Johnny Chu - Chu Hoàng Anh] POS-SKUS — skus bắt buộc, không rỗng ngay ở khuôn input (trước đây mặc định '' — hợp đồng
  // công bố là tuỳ chọn trong khi handler luôn từ chối khi trống). Thiếu / rỗng ⇒ 400 VALIDATION_ERROR chuẩn của lõi ("skus: thiếu",
  // "skus: không được để trống"); handler vẫn chặn chuỗi chỉ có dấu phẩy bằng câu "Chọn mã hàng để xem tồn".
  input: z.object({ skus: z.string().trim().min(1).max(4000), branch: z.string().trim().max(32).optional() }),
  output: z.object({ region: z.string().nullable(), shops: z.array(row) }),
  expose: { http: { method: 'GET', path: '/stock/others' }, mcp: false, ai: 'read' },
  handler: async (ctx, { skus, branch }) => {
    if (!(await posFeatures(ctx)).stockOthers) throw Errors.forbidden('Tính năng xem tồn cửa hàng khác đang tắt (BH17 Cài đặt bán hàng)');
    const list = skus.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 50);
    if (!list.length) throw Errors.validation('Chọn mã hàng để xem tồn', { field: 'skus' });
    return ctx.data.module(async (tx) => {
      const me = (await resolveBranch(tx, branch || undefined)).code;
      const sibs = (await sql<{ code: string; name: string; region: string | null }>`
        WITH me AS (SELECT coalesce(nullif(unit_parent_code, ''), nullif(parent_code, '')) AS region FROM bizcity_read.branches WHERE code = ${me})
        SELECT b.code, b.name, me.region FROM bizcity_read.branches b, me
         WHERE me.region IS NOT NULL AND b.code <> ${me} AND b.is_active IS NOT FALSE
           AND coalesce(nullif(b.unit_parent_code, ''), nullif(b.parent_code, '')) = me.region
         ORDER BY b.code`.execute(tx)).rows;
      const shops = [];
      for (const s of sibs) shops.push({ branch: s.code, branchName: s.name, stock: (await stockOf(tx, s.code, list)).map((x) => ({ sku: x.sku, available: x.available })) });
      return { region: sibs[0]?.region ?? null, shops };
    });
  },
});
