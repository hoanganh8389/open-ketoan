// [2026-12-20 09:57 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-8 đợt 2: chứng từ máy bán mang số bản phiếu nguồn
/**
 * PHASE-048 S048-8 đợt 2 (21-THIET-KE-S048-8). Dữ liệu giả; dựng như NT-BH-019.
 *   T-a  đơn bán mới: sự việc mang bản 1 (đơn chưa lưu lúc nộp sổ; bản 1 là nội dung sinh bút toán)
 *   T-b  chuyển dòng sang bill Z: chứng từ ghi lại mang số bản đang có của đơn, không chép số cũ
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const M = '/api/v1/m/pos';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];

const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = vnDate();
const ID1 = '0193a1b2-0000-7000-8000-000000019001';
const ID2 = '0193a1b2-0000-7000-8000-000000019002';
const SKU = '100021001';
const QUA = '11005100103Z';

const order = (over: Record<string, unknown> = {}) => ({
  id: ID1,
  branchCode: 'CN01',
  businessDate: TODAY,
  shiftId: `ngay-${TODAY}`,
  exportReasonCode: 'XBA',
  customer: { phone: '0901 234 567', name: 'Chị Lan' },
  lines: [
    { lineId: 'l1', sku: SKU, unitName: 'Lon', unitQty: 1, clientUnitPrice: 325_000 },
    { lineId: 'l2', sku: QUA, unitName: 'Cái', unitQty: 1, clientUnitPrice: 0 },
  ],
  promotionSelections: [],
  payment: { mode: 'cash', cashGiven: 500_000 },
  clientTotal: 325_000,
  coreVersion: '0.1.0',
  promotionsVersion: '',
  ...over,
});

describe.skipIf(!HAS)('PHASE-048 S048-8 — chứng từ máy bán mang số bản phiếu nguồn', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const post = (url: string, payload: unknown, key = `s048-8-pos-${++k}-${Date.now()}`) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': key } });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: { authorization: `Bearer ${ctx.token}` } });

  /** Số phát sinh theo tài khoản của chứng từ: { tk: [Nợ, Có] } (bút toán đang hiệu lực, không tính đảo). */
  const byAccount = async (docKey: string) => {
    const rows = (await sql<{ account: string; d: string; c: string }>`
      SELECT l.account_code AS account, SUM(l.debit) AS d, SUM(l.credit) AS c
        FROM accounting_events a JOIN ledger_entries e ON e.event_id = a.id JOIN ledger_lines l ON l.entry_id = e.id
       WHERE a.tenant_id = ${tenantId} AND a.doc_key = ${docKey} AND e.status = 'posted' AND NOT e.is_reversal
       GROUP BY l.account_code ORDER BY l.account_code`.execute(db)).rows;
    return Object.fromEntries(rows.map((r) => [r.account, [Number(r.d), Number(r.c)]]));
  };
  const payload = async (docKey: string) => (await sql<{ p: { partner?: { code: string; name: string }; lines: { sku: string; isGift?: boolean; amountBeforeTax: number; taxAmount: number }[] } }>`
    SELECT payload AS p FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${docKey}`.execute(db)).rows[0]!.p;

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:s048-8-pos', trx as never); });
    app = await buildApp();
    const put = await app.inject({
      method: 'PUT', url: '/api/v1/products', headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `s048-8-pos-sp-${Date.now()}` },
      payload: { products: [{ sku: SKU, name: 'Sữa bột Biomil Plus 1 400g', unit: 'Lon', taxOutCode: 'R08' }] },
    });
    expect(put.statusCode, put.body).toBeLessThan(300);
    const tax = await app.inject({ method: 'PUT', url: `/api/v1/products/${SKU}`, headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `s048-8-pos-tax-${Date.now()}` }, payload: { taxOutCode: 'R08' } });
    expect(tax.statusCode, tax.body).toBe(200);
    // Quà mã không gửi thuế (Nội bộ, 0đ) — như dữ liệu mẫu của NT-BH-004.
    await sql`INSERT INTO products (tenant_id, sku, name, unit, tax_out_code, variant_code) VALUES
      (${tenantId}, ${QUA}, 'Bình sữa quà tặng (không gửi thuế)', 'Cái', 'R08', 'internal')`.execute(db);
    // [2026-11-16 07:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-021: máy bán chặn bán quá tồn → nhập tồn trước khi bán (đóng góp)
    await nhapTon(ctx, 'CN01', [[SKU, 1000, 'Lon'], [QUA, 1000, 'Cái']]);
    // [2026-11-17 Võ Hoàng] NGHIEM-THU — NT-BH-022: máy bán chỉ bán đúng bảng giá → khai giá bằng đúng giá máy gửi (đóng góp)
    await khaiGia(tenantId, [[SKU, 'Lon', 325_000]]);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  const docVersion = async (ref: string) => Number((await sql<{ version: number }>`
    SELECT version FROM business_documents WHERE tenant_id = ${tenantId} AND doc_ref = ${ref}`.execute(db)).rows[0]?.version);
  const sourceRef = async (docKey: string) => (await sql<{ r: { type: string; id: string; version?: number } | null }>`
    SELECT payload->'sourceRef' AS r FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${docKey}`.execute(db)).rows[0]?.r;

  it('T-a đơn bán mới mang bản 1, khớp bản đầu trong sổ chứng từ chung', async () => {
    const r = await post('/orders', order());
    expect(r.statusCode, r.body).toBe(201);
    expect(await sourceRef(`pos:CN01:sale:${ID1}`)).toMatchObject({ type: 'pos.order', id: ID1, version: 1 });
    expect(await docVersion(`pos.order:${ID1}`)).toBe(1);
  });

  it('T-b chuyển dòng sang bill Z: chứng từ ghi lại mang số bản đang có của đơn', async () => {
    const ID3 = '0193a1b2-0000-7000-8000-000000019005';
    // Dòng 0đ của mã CÓ gửi thuế ở bill chính — POS cũ cho chuyển sang bill Z để không lên hoá đơn.
    // [2026-11-17 Võ Hoàng] NGHIEM-THU — NT-BH-022: thu ngân không giảm tay (Q6) → dòng 0đ trước tạo bằng giảm tay 100% nay là dòng
    // quà của chương trình khuyến mại "mua 1 tặng 1" (cùng mã có gửi thuế), có căn cứ policyRef + policyRefs băm như NT-BH-003 (đóng góp)
    // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — bill Z chỉ chứa mã đuôi Z (docs/nghiep-vu/72): quà mã Z vào bill Z ngay lúc bán; chuyển lại không ghi lại chứng từ, sổ giữ số bản đang có (đóng góp)
    const r = await post('/orders', order({ id: ID3, customer: { retail: true }, lines: [
      { lineId: 'l1', sku: SKU, unitName: 'Lon', unitQty: 1, clientUnitPrice: 325_000 },
      { lineId: 'l2', sku: QUA, unitName: 'Cái', unitQty: 1, clientUnitPrice: 0 },
    ] }));
    expect(r.statusCode, r.body).toBe(201);
    const o = r.json().data.order;
    expect(o.zBill?.lines).toEqual([expect.objectContaining({ lineId: 'l2', sku: QUA })]);
    const truoc = await docVersion(`pos.order:${ID3}`);
    const m = await post(`/orders/${ID3}/lines/l2/move-to-z`, {});
    expect(m.statusCode, m.body).toBe(200);
    expect(await sourceRef(`pos:CN01:sale:${ID3}`)).toMatchObject({ type: 'pos.order', id: ID3, version: truoc });
  });
});
