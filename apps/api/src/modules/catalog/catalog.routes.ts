// @bizcity-layer M data/masterdata
// [2026-11-07 03:34 PM Johnny Chu - Chu Hoàng Anh] PHASE-027 — CK-3: mật khẩu công cụ qua checkToolPassword (không mặc định trong mã, SC-SEC-5)
/**
 * Danh mục hàng chuẩn — khai ở phần mềm kế toán, hệ thống bán hàng kéo về (xem catalog.service.ts).
 *
 *   GET    /api/v1/catalog/products/:sku              trọn một mặt hàng (thông tin, cờ, đơn vị tính, giá mọi bảng giá)
 *   PUT    /api/v1/catalog/products/:sku              lưu trọn (?new=1: thêm mới, báo trùng mã)
 *   DELETE /api/v1/catalog/products/:sku              xoá mặt hàng chưa có nhập xuất
 *   GET    /api/v1/catalog/next-sku?groupCode=        mã hàng kế tiếp theo nhóm hàng (quy tắc 3 cấp nhóm + số thứ tự)
 *   GET    /api/v1/catalog/name-check?name=&except=   tên mặt hàng đã có mã nào dùng chưa (tên không được trùng)
 *   POST   /api/v1/catalog/sku-codes/infer            suy mã SKU cho nhóm hàng chưa khai (apply=false: xem trước)
 *   GET    /api/v1/catalog/price-lists                bảng giá + chi nhánh áp dụng
 *   PUT    /api/v1/catalog/price-lists/:code          thêm / sửa bảng giá
 *   DELETE /api/v1/catalog/price-lists/:code
 *   PUT    /api/v1/catalog/price-lists/:code/branches gán chi nhánh
 *   GET    /api/v1/catalog/price-lists/:code/rows     lưới giá: mọi mặt hàng × ĐVT, giá bảng này + giá công ty
 *   PUT    /api/v1/catalog/price-lists/:code/prices   ghi nhiều ô giá (price null = bỏ giá)
 *   GET    /api/v1/catalog/price-lists/:code/history  lịch sử giá (NT-DM-031): giá cũ → giá mới từng ô, người làm, nguồn
 *   GET    /api/v1/catalog/price-lists/:code/cost-refs?skus= mốc giá nhập (NT-DM-032): giá vốn BQ kỳ gần nhất + giá mua lần cuối theo ĐVT, để cảnh báo giá bán thấp hơn
 *   GET    /api/v1/catalog/feed/meta?since=           luồng thay đổi: nhóm hàng, bảng giá, gán chi nhánh, mục đã xoá
 *   GET    /api/v1/catalog/feed/products?after=&limit= luồng thay đổi mặt hàng (kèm đơn vị tính)
 *   GET    /api/v1/catalog/feed/prices?after=&limit=   luồng thay đổi dòng giá
 *   POST   /api/v1/catalog/import                     nạp dữ liệu ban đầu từ hệ thống bán hàng
 *   POST   /api/v1/catalog/products/import            nhập Excel mặt hàng (DM10): dryRun=true kiểm tra từng dòng; ghi chỉ dòng đúng
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { lichSuGia } from './lich-su-gia.js'; // [2026-12-23 02:23 PM Võ Hoàng] NGHIEM-THU — NT-DM-031 (đóng góp)
import { mocGiaNhap } from './canh-bao-gia.js'; // [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 — mốc giá nhập cảnh báo giá bán (đóng góp)
import { db, type Db } from '../../db/client.js';
import { sql } from 'kysely';
import { authOf, requirePermission } from '../../core/auth.js';
import { ok, queryBool } from '../../core/http.js';
import { Errors } from '../../core/errors.js';
import { mountActions, defineAction, type AnyActionDef, sameTx } from '../../core/actions.js';
import { masterdataActions } from './masterdata.actions.js';
import { checkToolPassword } from '@bizcity/platform/core/security/tool-password';
import {
  deletePriceList, deleteProduct, feedMeta, feedPrices, feedProducts, getProduct, importCatalog, listPriceLists, listPriceRows, sameNameProduct, saveProduct, savePriceList, QUYEN_TAO_MA_Z, savePriceRows, setPriceListBranches,
} from './catalog.service.js';
import { codeRuleOf, inferSkuCodes, nextPrefixSku, nextSku, SKU_RULE, tienToNhom } from './sku-rule.js';
import { importProducts } from './catalog-import.js';
import { listMarkups, previewMarkupPrices, saveMarkups, giaVonApGia, markupInsight, capNhatGiaTuDong, datPhamViGia, giaGocMotMaTheoChiNhanh } from './gia-ty-le-lai.js'; // [2026-12-11 06:00 PM Nguyễn Văn Thủy] GIABAN (đóng góp)
import { itemHints } from '../products/item.hints.js';
import { recordWarnAck } from '@ketoan/legacy/catalog-warn';
import { ghiKiem } from '@bizcity/platform/core/nhat-ky-kiem';
import type { CatalogFinding } from '@ketoan/contracts';

const tags = ['Danh mục: Hàng hoá chuẩn'];
const code = z.string().trim().max(64);
const sku = z.string().trim().min(1).max(64);
const money = z.coerce.number().min(0).max(1e13);

const unitSchema = z.object({
  unit: z.string().trim().min(1).max(64),
  ratio: z.coerce.number().positive().max(1e9),
  isDefault: z.boolean().optional(),
  isPurchaseDefault: z.boolean().optional(),
  weightKg: z.coerce.number().min(0).nullish(),
  note: z.string().max(500).optional(),
});
const priceSchema = z.object({
  priceListCode: code.min(1),
  unit: z.string().trim().min(1).max(64),
  price: money.nullable(),
  isDefaultUnit: z.boolean().optional(),
  note: z.string().max(500).optional(),
});
const productSchema = z.object({
  name: z.string().trim().max(500).optional(), unit: z.string().trim().max(64).optional(), note: z.string().max(500).optional(),
  groupCode: code.nullish(), industryCode: code.nullish(), brandCode: code.nullish(), typeCode: code.nullish(),
  postingGroupCode: code.nullish(), taxOutCode: code.nullish(), taxInCode: code.nullish(), exciseRate: z.coerce.number().min(0).max(100).nullish(),
  isActive: z.boolean().optional(),
  barcode: z.string().trim().max(500).optional(), imageUrl: z.string().trim().max(1000).optional(), description: z.string().max(20000).optional(),
  weightKg: z.coerce.number().min(0).nullish(), origin: z.string().trim().max(255).optional(),
  warnAck: z.object({ reason: z.string().trim().min(5, 'Lý do ít nhất 5 ký tự').max(500), codes: z.array(z.string().max(32)).max(50).default([]) }).optional(), // [2026-11-03 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-28: ghi nhận cảnh báo mềm (D023-6)
  isMain: z.boolean().optional(), isUnder24m: z.boolean().optional(), noSale: z.boolean().optional(), exportAdjust: z.boolean().optional(),
  isKct: z.boolean().optional(), trackIdentifier: z.boolean().optional(),
  parentSku: z.string().trim().max(64).nullable().optional(),
  sendToTax: z.boolean().optional(), // nhận để không vỡ client cũ, bỏ qua: suy theo mã (0111)
  declareTax: z.boolean().optional(), // [2026-12-14 10:53 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: ô Khai thuế (0246); không gửi = giữ nguyên, mới = Khai thuế (đóng góp)
  variantCode: z.string().trim().min(1).max(32).optional(), // nhận để không vỡ client cũ, bỏ qua: suy theo mã (0111)
  // [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng; null = bỏ khai (đóng góp)
  saleMarkupPct: z.number().min(0, 'Tỷ lệ lãi không âm').max(1000, 'Tỷ lệ lãi tối đa 1.000%').nullish(), // [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN (0242) (đóng góp)
  shelfLife: z.object({ value: z.coerce.number().int().min(1).max(36500), unit: z.enum(['day', 'month', 'year']), basis: z.enum(['mfg', 'receipt']).default('mfg') }).nullish(),
  units: z.array(unitSchema).max(50).optional(),
  prices: z.array(priceSchema).max(2000).optional(),
});

// [2026-11-03 08:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 5 (SC-ACT-1): trợ giúp dời ra cấp tệp để action dùng chung
const cell = z.string().max(20000).optional();

export async function catalogRoutes(app: FastifyInstance): Promise<void> {
  // [2026-11-02 06:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.17: core.partner.upsert, core.product.upsert (seed[] của manifest, ctx.actions)
  mountActions(app, masterdataActions);
  const r = app.withTypeProvider<ZodTypeProvider>();

  r.get('/api/v1/catalog/products/:sku', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Trọn một mặt hàng: thông tin, cờ, đơn vị tính, giá ở mọi bảng giá', params: z.object({ sku }) },
    handler: async (req) => ok(await getProduct(db, authOf(req).tenantId, req.params.sku)),
  });

  r.get('/api/v1/catalog/next-sku', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Mã hàng kế tiếp theo nhóm hàng', querystring: z.object({ groupCode: code.min(1) }) },
    handler: async (req) => {
      const tenantId = authOf(req).tenantId;
      // [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — nhóm MÃ LINH ĐỘNG (Dịch vụ, TSCĐ, CCDC…): mã = ghép tiền tố các nhóm linh động + 6 số, không bắt tới cấp 3 (0222) (đóng góp)
      const tt = await tienToNhom(db, tenantId, req.query.groupCode);
      if (tt) return ok({ ...(await nextPrefixSku(db, tenantId, tt)), rule: SKU_RULE, flexible: true });
      // [2026-12-21 06:00 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018 D-MA-2: đơn vị giữ mã nguồn (code_rule = free) — không sinh mã 9 số, người dùng tự gõ mã (đóng góp)
      if ((await codeRuleOf(db, tenantId)) === 'free') return ok({ prefix: '', sku: '', next: 0, segments: [], industryCode: '', brandCode: '', rule: SKU_RULE, free: true });
      return ok({ ...(await db.transaction().execute((trx) => nextSku(trx, tenantId, req.query.groupCode))), rule: SKU_RULE });
    },
  });

  // [2026-12-21 06:00 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018 D-MA-2: form mặt hàng / màn nhập tồn đọc quy tắc mã của đơn vị (chỉ đọc; đổi ở Cài đặt, settings:write) (đóng góp)
  r.get('/api/v1/catalog/code-rule', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Quy tắc mã hàng của đơn vị: segmented (mã 9 số theo nhóm) hay free (giữ mã nguồn)' },
    handler: async (req) => ok({ rule: await codeRuleOf(db, authOf(req).tenantId) }),
  });

  // [2026-11-10 03:00 PM Nguyễn Văn Thủy] PHASE-026 — tên mặt hàng không trùng: form báo ngay khi gõ (đóng góp)
  r.get('/api/v1/catalog/name-check', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Tên mặt hàng đã có ai dùng chưa (trừ mã except)', querystring: z.object({ name: z.string().max(255), except: z.string().max(64).optional() }) },
    handler: async (req) => ok({ same: await sameNameProduct(db, authOf(req).tenantId, req.query.name, req.query.except ?? '') }),
  });

  r.get('/api/v1/catalog/price-lists', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Bảng giá và chi nhánh áp dụng' },
    handler: async (req) => ok(await listPriceLists(db, authOf(req).tenantId)),
  });

  r.get('/api/v1/catalog/price-lists/:code/rows', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Lưới giá của bảng giá: mọi mặt hàng × ĐVT (kể cả ô chưa khai), kèm giá bảng giá công ty', params: z.object({ code: code.min(1) }) },
    handler: async (req) => ok(await listPriceRows(db, authOf(req).tenantId, req.params.code)),
  });

  // [2026-12-23 02:23 PM Võ Hoàng] NGHIEM-THU — NT-DM-031 (chốt 23/12): lịch sử giá của bảng giá — đọc nhật ký bằng chứng của các lần Ghi giá (sửa tay / Excel) (đóng góp)
  r.get('/api/v1/catalog/price-lists/:code/history', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Lịch sử giá của bảng giá: mỗi ô đổi giá một dòng (thời gian, người làm, mã, ĐVT, giá cũ → giá mới, nguồn sửa tay / Excel); tối đa 500 lần ghi gần nhất',
      params: z.object({ code: code.min(1) }),
      querystring: z.object({ sku: sku.optional(), from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }) },
    handler: async (req) => ok(await lichSuGia(db, authOf(req).tenantId, req.params.code, req.query)),
  });

  // [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 — mốc giá nhập (giá vốn BQ + giá mua lần cuối) theo ĐVT để DM14 cảnh báo giá bán thấp hơn; chỉ đọc (đóng góp)
  r.get('/api/v1/catalog/price-lists/:code/cost-refs', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Mốc giá nhập của từng mã × ĐVT (chưa thuế, quy theo ĐVT): giá vốn bình quân kỳ đã tính gần nhất + giá mua lần cuối (ngày); null = chưa có. skus trống = mọi mã có mốc',
      params: z.object({ code: code.min(1) }),
      querystring: z.object({ skus: z.string().max(200_000).optional().transform((v) => (v === undefined ? undefined : v.split(',').map((x) => x.trim()).filter(Boolean))) }) },
    handler: async (req) => ok(await mocGiaNhap(db, authOf(req).tenantId, req.params.code, req.query.skus)),
  });

  // [2026-12-11 06:00 PM Nguyễn Văn Thủy] GIABAN — #20b tỷ lệ lãi theo nhóm hàng + xem trước giá đề xuất của một bảng giá (chỉ đọc) (đóng góp)
  r.get('/api/v1/catalog/sale-markups', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Tỷ lệ lãi (%) trên cây nhóm hàng: ngành / nhãn / nhóm' },
    handler: async (req) => ok(await listMarkups(db, authOf(req).tenantId)),
  });
  // [2026-12-11 08:30 PM Nguyễn Văn Thủy] GIABAN — giá vốn bình quân hiện tại của một mã (form khai mặt hàng, bước Bán hàng & giá gợi ý theo tỷ lệ lãi) (đóng góp)
  // [2026-12-11 10:00 PM Nguyễn Văn Thủy] GIABAN — lãi thực tế các mã của một ngành / nhãn / nhóm (biểu đồ khi khai tỷ lệ lãi) (đóng góp)
  r.get('/api/v1/catalog/sale-markups/insight', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Lãi thực tế (giá công ty chưa thuế ÷ giá vốn − 1) của các mã trong một ngành / nhãn / nhóm', querystring: z.object({ kind: z.enum(['industry', 'brand', 'group']), code: code.min(1) }) },
    handler: async (req) => ok(await markupInsight(db, authOf(req).tenantId, req.query.kind, req.query.code)),
  });
  r.get('/api/v1/catalog/sale-markups/cost', {
    preHandler: requirePermission('catalog:read'),
    // [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027: giá làm gốc = giá mua NCC cao nhất (mọi NCC, mọi chi nhánh), chưa có thì giá vốn bình quân; trả kèm nguồn (đóng góp)
    schema: { tags, summary: 'Giá làm gốc cho giá bán cố định của một mã (ĐVT gốc, chưa thuế): giá mua NCC cao nhất, chưa có thì giá vốn bình quân; kèm nguồn; null = chưa có', querystring: z.object({ sku: code.min(1) }) },
    handler: async (req) => {
      const v = (await giaVonApGia(db, authOf(req).tenantId, [req.query.sku])).get(req.query.sku);
      return ok(v ? { cost: v.cost, period: v.ky, from: v.from, source: v.source } : null);
    },
  });
  // [2026-12-16 10:15 AM Võ Hoàng] NGHIEM-THU — NT-DM-028 (góp ý 16/12): giá làm gốc một mã theo từng chi nhánh cho DM10 (đóng góp)
  r.get('/api/v1/catalog/sale-markups/cost-branches', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Giá làm gốc của một mã theo từng chi nhánh (giá theo chi nhánh): NCC chi nhánh → cấp trên → Công ty → giá vốn chi nhánh; một giá toàn quốc → rows rỗng', querystring: z.object({ sku: code.min(1) }) },
    handler: async (req) => ok(await giaGocMotMaTheoChiNhanh(db, authOf(req).tenantId, req.query.sku)),
  });
  r.get('/api/v1/catalog/price-lists/:code/markup-preview', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Giá đề xuất theo tỷ lệ lãi cho bảng giá: giá vốn bình quân × quy đổi × (1 + % lãi) × (1 + thuế), làm tròn lên 1.000 đ', params: z.object({ code: code.min(1) }) },
    handler: async (req) => ok(await previewMarkupPrices(db, authOf(req).tenantId, req.params.code)),
  });

  r.get('/api/v1/catalog/feed/meta', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Luồng thay đổi: nhóm hàng, bảng giá, gán chi nhánh, mục đã xoá sau since', querystring: z.object({ since: z.string().max(80).optional() }) },
    handler: async (req) => ok(await feedMeta(db, authOf(req).tenantId, req.query.since)),
  });

  r.get('/api/v1/catalog/feed/products', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Luồng thay đổi mặt hàng (kèm đơn vị tính) sau con trỏ', querystring: z.object({ after: z.string().max(80).optional(), limit: z.coerce.number().int().min(1).max(5000).default(1000) }) },
    handler: async (req) => ok(await feedProducts(db, authOf(req).tenantId, req.query.after, req.query.limit)),
  });

  r.get('/api/v1/catalog/feed/prices', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Luồng thay đổi dòng giá sau con trỏ', querystring: z.object({ after: z.string().max(80).optional(), limit: z.coerce.number().int().min(1).max(20000).default(5000) }) },
    handler: async (req) => ok(await feedPrices(db, authOf(req).tenantId, req.query.after, req.query.limit)),
  });
  mountActions(app, catalogWriteActions);
  mountActions(app, catalogMoreWriteActions);
  mountActions(app, catalogBatchActions);
}

// [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): route ghi qua defineAction — quyền, kiểm input, idempotency, giao dịch, bằng chứng do runtime; đường dẫn / thân yêu cầu / mã 201 như cũ.
// Mã cũ trong handler chạy trong giao dịch của action (sameTx); service tự mở giao dịch có bản *In.
const anyOut = z.custom<object | null>((v) => typeof v === 'object');

export const catalogWriteActions: AnyActionDef[] = [
  defineAction({
    id: 'core.catalog.product-delete', title: 'Xoá mặt hàng chưa có nhập xuất (kèm đơn vị tính, giá)', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ sku }), output: anyOut,
    expose: { http: { method: 'DELETE', path: '/api/v1/catalog/products/:sku' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'catalog', objectId: (i) => String(i.sku) },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      await sameTx(trx, (trx) => deleteProduct(trx, auth.tenantId, auth.actor, input.sku));
      return { sku: input.sku };
    },
  }),
  defineAction({
    id: 'core.catalog.sku-codes-infer', title: 'Suy mã SKU cho nhóm hàng chưa khai, từ mã hàng đang có', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ apply: z.boolean().default(false) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/catalog/sku-codes/infer' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'catalog' },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      const rows = await sameTx(trx, (trx) => inferSkuCodes(trx, auth.tenantId, input.apply));
      return { applied: input.apply, rows };
    },
  }),
  defineAction({
    id: 'core.catalog.price-list-upsert', title: 'Thêm / sửa bảng giá', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: (z.object({ name: z.string().trim().min(1).max(255), isCompany: z.boolean().optional(), isActive: z.boolean().optional(), note: z.string().max(500).optional() })).merge(z.object({ code: code.min(1) })), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/catalog/price-lists/:code' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'catalog', objectId: (i) => String(i.code) },
    handler: async (ctx, input) => {
      const { code: _code, ...reqBody } = input;
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      await sameTx(trx, (trx) => savePriceList(trx, auth.tenantId, auth.actor, input.code, reqBody));
      return { code: input.code };
    },
  }),
  defineAction({
    id: 'core.catalog.price-list-delete', title: 'Xoá bảng giá (không phải bảng giá công ty, chưa áp chi nhánh nào)', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ code: code.min(1) }), output: anyOut,
    expose: { http: { method: 'DELETE', path: '/api/v1/catalog/price-lists/:code' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'catalog', objectId: (i) => String(i.code) },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      await sameTx(trx, (trx) => deletePriceList(trx, auth.tenantId, auth.actor, input.code));
      return { code: input.code };
    },
  }),
  defineAction({
    id: 'core.catalog.price-lists-branches', title: 'Gán chi nhánh cho bảng giá', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: (z.object({ branchCodes: z.array(code.min(1)).max(2000) })).merge(z.object({ code: code.min(1) })), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/catalog/price-lists/:code/branches' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'catalog', objectId: (i) => String(i.code) },
    handler: async (ctx, input) => {
      const { code: _code, ...reqBody } = input;
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      await sameTx(trx, (trx) => setPriceListBranches(trx, auth.tenantId, auth.actor, input.code, reqBody.branchCodes));
      return { code: input.code };
    },
  }),
];

// [2026-11-03 08:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 5 (SC-ACT-1): route ghi qua defineAction — quyền, kiểm input, idempotency, giao dịch, bằng chứng do runtime; đường dẫn / thân yêu cầu / mã 201 như cũ.
// Mã cũ trong handler chạy trong giao dịch của action (sameTx); service tự mở giao dịch có bản *In.


export const catalogMoreWriteActions: AnyActionDef[] = [
  // [2026-12-11 06:00 PM Nguyễn Văn Thủy] GIABAN — ghi tỷ lệ lãi theo nhóm hàng (pct null = bỏ khai) (đóng góp)
  defineAction({
    id: 'core.catalog.sale-markups', title: 'Ghi tỷ lệ lãi theo nhóm hàng (giá bán theo công thức)', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ rows: z.array(z.object({ kind: z.enum(['industry', 'brand', 'group']), code: code.min(1), pct: z.number().min(0, 'Tỷ lệ lãi không âm').max(1000, 'Tỷ lệ lãi tối đa 1.000%').nullable() })).min(1).max(5000) }), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/catalog/sale-markups' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'catalog' },
    handler: async (ctx, input) => sameTx(ctx.data.tx, (trx) => saveMarkups(trx, ctx.legacyAuth.tenantId, ctx.legacyAuth.actor, input.rows)),
  }),
  // [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN — ghi lại cả bảng giá tự động (sau khi tính giá vốn kỳ mới) (đóng góp)
  defineAction({
    id: 'core.price-list.auto-refresh', title: 'Cập nhật bảng giá tự động theo tỷ lệ lãi × giá vốn', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    // [2026-12-14 11:55 AM Võ Hoàng] NGHIEM-THU — NT-DM-024: skus có thì chỉ ghi lại các mã đó (form mặt hàng mới gọi sau khi lưu giá mua NCC) (đóng góp)
    input: z.object({ skus: z.array(code.min(1)).min(1).max(500).optional() }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/catalog/price-lists/auto-refresh' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'price_list' },
    handler: async (ctx, input) => sameTx(ctx.data.tx, (trx) => capNhatGiaTuDong(trx, ctx.legacyAuth.tenantId, ctx.legacyAuth.actor, input.skus)),
  }),
  // [2026-12-15 03:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-028: cài đặt chung phạm vi giá bán tự động — một giá toàn quốc / theo chi nhánh (ô chọn ở DM14);
  // đổi xong ghi lại giá tự động ngay trong cùng giao dịch (đóng góp)
  defineAction({
    // [2026-12-23 10:36 AM Võ Hoàng] NGHIEM-THU — NT-DM-030: scope branch = theo đơn vị ở các cấp đã tích (levels: tên cấp DM16; không gửi = giữ cấp đang lưu) (đóng góp)
    id: 'core.price-list.auto-scope', title: 'Đổi phạm vi giá bán tự động: một giá toàn quốc / theo đơn vị ở các cấp tổ chức đã chọn', tags,
    permission: 'settings:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ scope: z.enum(['company', 'branch']), levels: z.array(z.string().trim().min(1).max(60)).max(20).optional() }), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/catalog/price-lists/auto-scope' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'price_list' },
    handler: async (ctx, input) => sameTx(ctx.data.tx, (trx) => datPhamViGia(trx, ctx.legacyAuth.tenantId, ctx.legacyAuth.actor, input.scope, input.levels)),
  }),
  defineAction({
    id: 'core.catalog-product.save', title: 'Lưu trọn một mặt hàng (units = thay cả bộ đơn vị tính; giá bán khai ở DM14, không ghi qua lệnh này)', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: (productSchema).merge(z.object({ new: queryBool })).merge(z.object({ sku })), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/catalog/products/:sku', query: z.object({ new: queryBool }) }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'catalog_product', objectId: (i) => String(i.sku) },
    handler: async (ctx, input) => {
      const { sku: _sku, new: _new, warnAck, ...reqBody } = input;
      // [2026-12-14 06:30 PM Võ Hoàng] NGHIEM-THU — NT-DM-025 (luồng khai giá DM14 14/12): giá bán khai một đầu mối ở DM14 — đóng đường ghi giá từ lệnh lưu
      // mặt hàng (form DM10 chỉ xem giá + nút Mở Bảng giá bán). Nạp dữ liệu ban đầu dùng core.catalog.import; giá tự động do capNhatGiaTuDong ghi (đóng góp)
      if (reqBody.prices?.length) throw Errors.validation('Giá bán khai ở DM14 Bảng giá bán (Sửa giá / Nhập Excel đơn giá) — lưu mặt hàng không ghi giá');
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      // [2026-11-03 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-28: saveProduct áp cổng danh mục (nháp / kích hoạt); trả khung Vì sao + ghi nhận cảnh báo mềm.
      // [2026-11-03 05:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — gộp main: gate / findings / held trả qua ctx.meta (action không còn tự dựng phản hồi)
      // [2026-11-19 Nguyễn Văn Thủy] mỗi lần lưu ghi nhật ký kiểm (JSONL): đạt / chặn, mã quy tắc chưa đạt, mã tra cứu (đóng góp)
      const pick = (f: CatalogFinding) => ({ code: f.code, level: f.level, title: f.title, ...(f.field ? { field: f.field } : {}) });
      // Lượt bị từ chối: bộ xử lý lỗi chung ghi (mọi danh mục); ở đây ghi lượt đạt / lưu nháp.
      await saveProduct(trx, auth.tenantId, auth.actor, input.sku, reqBody, { isNew: input.new, checkName: true, by: auth.actorName, taoMaZ: auth.permissions.has(QUYEN_TAO_MA_Z) }); // [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — mã đuôi Z chỉ quản trị danh mục tạo (đóng góp)
      // [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN — lưu mặt hàng thì ghi lại giá của mã ở bảng giá tự động (0242) rồi đọc lại (đóng góp)
      await capNhatGiaTuDong(trx, auth.tenantId, auth.actor, [input.sku]);
      const product = (await getProduct(trx, auth.tenantId, input.sku))!;
      const findings = await itemHints(trx, auth.tenantId, { sku: input.sku, unit: product.unit, taxOutCode: product.taxOutCode ?? null, barcode: product.barcode ?? '' });
      await ghiKiem(auth.tenantId, { entity: 'catalog/products', key: input.sku, action: input.new ? 'create' : 'update', ok: true, draft: Boolean(product.isDraft), failed: findings.map(pick), user: auth.actorName ?? auth.actor, requestId: ctx.requestId });
      await recordWarnAck(trx, auth, 'product', input.sku, findings, warnAck);
      Object.assign(ctx.meta, { gate: 'A', findings, ...(product.isDraft ? { held: { kind: 'draft', id: input.sku } } : {}) });
      return product;
    },
  }),
  defineAction({
    id: 'core.price-list.prices-save', title: 'Ghi nhiều ô giá của bảng giá (price null = bỏ giá ô đó)', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    // [2026-12-14 06:20 PM Võ Hoàng] NGHIEM-THU — NT-DM-025: expected (giá đã xem lúc kiểm tra) + source (sua-gia | excel) cho lịch sử; header Idempotency-Key → bấm lại / thử lại chỉ ghi một lần (đóng góp)
    input: (z.object({ rows: z.array(z.object({ sku, unit: z.string().trim().min(1).max(64), price: money.nullable(), expected: money.nullable().optional() })).max(50000), source: z.enum(['sua-gia', 'excel', 'khac']).optional() })).merge(z.object({ code: code.min(1) })), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/catalog/price-lists/:code/prices', bodyLimit: 20 * 1024 * 1024 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'price_list', objectId: (i) => String(i.code) },
    handler: async (ctx, input) => {
      const { code: _code, ...reqBody } = input;
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      return await sameTx(trx, (trx) => savePriceRows(trx, auth.tenantId, auth.actor, input.code, reqBody.rows, reqBody.source));
    },
  }),
  defineAction({
    id: 'core.catalog.import', title: 'Nạp dữ liệu ban đầu từ hệ thống bán hàng (mặt hàng, đơn vị tính, bảng giá, giá, gán chi nhánh, mã SKU nhóm)', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({
        products: z.array(productSchema.extend({ sku })).max(5000).optional(),
        priceLists: z.array(z.object({ code: code.min(1), name: z.string().trim().min(1).max(255), isCompany: z.boolean().optional(), isActive: z.boolean().optional(), note: z.string().max(500).optional() })).max(500).optional(),
        branches: z.array(z.object({ branchCode: code.min(1), priceListCode: code.min(1) })).max(5000).optional(),
        prices: z.array(priceSchema.extend({ sku })).max(50000).optional(),
        groupSkuCodes: z.array(z.object({ code: code.min(1), skuCode: z.string().trim().max(20) })).max(10000).optional(),
      }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/catalog/import', bodyLimit: 50 * 1024 * 1024 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'catalog' },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      return await sameTx(trx, (trx) => importCatalog(trx, auth.tenantId, auth.actor, input, { taoMaZ: auth.permissions.has(QUYEN_TAO_MA_Z) })); // [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z (đóng góp)
    },
  }),
];

// [2026-11-03 11:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 6 (action theo lô): route ghi qua defineAction — quyền, kiểm input, idempotency, giao dịch, bằng chứng do runtime; đường dẫn / thân yêu cầu / mã 201 như cũ.
// Mã cũ trong handler chạy trong giao dịch của action (sameTx); service tự mở giao dịch có bản *In.


export const catalogBatchActions: AnyActionDef[] = [
  defineAction({
    id: 'core.catalog.products-import', title: 'Nhập Excel mặt hàng: dryRun kiểm tra từng dòng (không ghi); không dryRun thì ghi các dòng đúng, bỏ qua dòng lỗi', tags,
    permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({
        dryRun: z.boolean().default(true),
        rows: z.array(z.object({
          row: z.number().int(), sku: z.string().max(200), name: cell, unit: cell, note: cell, groupCode: cell, industryCode: cell, brandCode: cell, typeCode: cell,
          postingGroupCode: cell, taxOutCode: cell, taxInCode: cell, vatRate: cell, isActive: cell,
          // [2026-11-20 kiennt] NT-DM-014 — mã hoá từng cấp nhóm hàng + barcode (đóng góp)
          industrySku: cell, brandSku: cell, groupSku: cell, barcode: cell,
          shelfLife: cell, shelfLifeBasis: cell, // [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng (đóng góp)
          declareTax: cell, // [2026-12-14 10:53 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: Khai thuế Có / Không (đóng góp)
          quyDoi: cell, // [2026-12-29 03:05 PM Nguyễn Văn Thủy] NHAP-DAU-KY — Quy đổi ĐVT "Thùng=24; Lốc=6" (đóng góp)
        })).min(1).max(5000),
      }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/catalog/products/import' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'catalog' },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx; const auth = ctx.legacyAuth; return await importProducts(trx, auth.tenantId, auth.actor, input.rows, input.dryRun, auth.actorName, { taoMaZ: auth.permissions.has(QUYEN_TAO_MA_Z) }); }, // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — nhập Excel tạo mã Z theo quyền (đóng góp)
  }),
];
