/**
 * S047-49 lát 4 — NT-BH-136 Q1 (chủ duyệt 29/12): phiếu bán tách ngày chứng từ khỏi ngày hạch toán như MH11.
 * Ngày chứng từ quyết khuyến mại / chính sách / voucher; ngày hạch toán quyết kỳ ghi sổ, số phiếu. Chạy trên Postgres thật, sổ thật.
 *
 * Phép thử sổ trước / sau (checklist S047-49): cùng phiếu, có và không có ngày chứng từ → bút toán, số dư từng tài khoản, ngày chứng từ / ngày ghi
 * sổ của bút toán giống hệt; phiếu không có ngày chứng từ lưu y như trước (không thêm ô).
 */
// [2026-12-29 03:31 PM Johnny Chu - Chu Hoàng Anh] S047-49 — test NT-BH-136 Q1 qua API thật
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
import { call, setupTenant, type TestCtx } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/phieu-ban/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const M = '/api/v1/m/phieu-ban';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners', 'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = vnDate();
const TRUOC = vnDate(-5);
type Ref = { key: string; version: number; hash: string };

/** Phiếu bán 2 hộp SUA49 giá trước thuế 300.000 (thuế 8 %) = 648.000, ghi nợ khách KH049. */
const sale = (over: Record<string, unknown> = {}) => ({
  docType: 'sale', docDate: TODAY, branchCode: 'CN01', partner: { code: 'KH049' },
  lines: [{ lineKey: 'L1', sku: 'SUA49', qty: 2, unitPrice: 300_000 }], payments: [], ...over,
});

describe.skipIf(!HAS)('S047-49 lát 4 — NT-BH-136 Q1: ngày chứng từ của phiếu bán', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url: `${M}${url}`, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `s047-49-${++k}-${Date.now()}` }) },
  });
  /** Số dư Nợ − Có theo tài khoản của mọi bút toán của một chứng từ. */
  const net = async (docKey: string) => {
    const rows = (await sql<{ account: string; n: string }>`
      SELECT l.account_code AS account, SUM(l.debit - l.credit) AS n
        FROM accounting_events a JOIN ledger_entries e ON e.event_id = a.id JOIN ledger_lines l ON l.entry_id = e.id
       WHERE a.tenant_id = ${tenantId} AND a.doc_key = ${docKey}
       GROUP BY l.account_code ORDER BY l.account_code`.execute(db)).rows;
    return Object.fromEntries(rows.map((r) => [r.account, Number(r.n)] as const).filter(([, n]) => n !== 0));
  };
  /** Ngày chứng từ / ngày ghi sổ / kỳ của các bút toán của một chứng từ. */
  const ngaySo = async (docKey: string) => (await sql<{ doc_date: string; posting_date: string; period_id: string }>`
    SELECT e.doc_date::text, e.posting_date::text, e.period_id::text
      FROM accounting_events a JOIN ledger_entries e ON e.event_id = a.id
     WHERE a.tenant_id = ${tenantId} AND a.doc_key = ${docKey} ORDER BY e.id`.execute(db)).rows;

  let refs: Ref[] = [];
  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('phieu-ban', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:s047-49', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA49', name: 'Sữa 49', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUA49', { taxOutCode: 'R08' })).status).toBe(200);
    expect((await call(ctx, 'POST', '/api/v1/partners', { code: 'KH049', name: 'Đại lý 49' })).status).toBeLessThan(300);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    // Chương trình chỉ cho đơn bán sỉ, hiệu lực từ hôm qua: có hiệu lực ở ngày hạch toán (hôm nay), CHƯA có ở ngày chứng từ (5 ngày trước).
    const p = await call(ctx, 'POST', '/api/v1/policies', {
      key: 'KM49-SI', ruleContract: 'sale.promo.price_lines@2', effectiveFrom: vnDate(-1), reason: 'S047-49 NT-BH-136 Q1',
      params: { basis: 'qty', conditions: { orderTypes: ['wholesale'] }, lines: [{ sku: 'SUA49', pct: 10 }] },
    });
    expect([200, 201], JSON.stringify(p.body)).toContain(p.status);
    const ev = await call<{ data: { policyRefs: Ref[] } }>(ctx, 'POST', '/api/v1/policies/evaluate', {
      docDate: TODAY, branchCode: 'CN01', lines: [{ lineKey: 'L1', sku: 'SUA49', qty: 2, price: 324_000 }], orderType: 'wholesale',
    });
    expect(ev.status, JSON.stringify(ev.body)).toBe(200);
    refs = ev.body.data.policyRefs.map(({ key, version, hash }) => ({ key, version, hash }));
    expect(refs.map((r) => r.key)).toEqual(['KM49-SI']);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('ngày chứng từ sau ngày hạch toán → chặn Ghi (như MH11), không lưu', async () => {
    const r = await req('POST', '/docs', sale({ ngayChungTu: vnDate(1) }));
    expect(r.statusCode, r.body).toBe(400);
    expect(r.json().error.message).toContain('sau ngày hạch toán');
  });

  it('ngày chứng từ lưu và trả lại; bằng ngày hạch toán hoặc trống thì không lưu ô (phiếu như trước)', async () => {
    const a = await req('POST', '/docs', sale({ ngayChungTu: TRUOC }));
    expect(a.statusCode, a.body).toBe(200);
    expect(a.json().data).toMatchObject({ docDate: TODAY, ngayChungTu: TRUOC });
    const xem = await req('GET', `/docs/${a.json().data.id}`);
    expect(xem.json().data).toMatchObject({ docDate: TODAY, ngayChungTu: TRUOC });
    for (const over of [{ ngayChungTu: TODAY }, { ngayChungTu: '' }, {}]) {
      const b = await req('POST', '/docs', sale(over));
      expect(b.statusCode, b.body).toBe(200);
      expect(b.json().data.ngayChungTu).toBeUndefined();
      const body = (await sql<{ body: Record<string, unknown> }>`SELECT body FROM mod_phieu_ban.docs WHERE doc_id = ${b.json().data.id}::uuid`.execute(db)).rows[0]!.body;
      expect(Object.keys(body)).not.toContain('ngayChungTu');
    }
  });

  it('khuyến mại xét theo ngày chứng từ: chương trình chỉ bán sỉ hiệu lực từ hôm qua — không ngày chứng từ thì chặn (lệch loại bán), ngày chứng từ 5 ngày trước thì chương trình chưa hiệu lực, không chặn', async () => {
    console.log('DEBUG-TRUOC', JSON.stringify((await call(ctx, 'GET', `/api/v1/policies?at=${TRUOC}&domain=sale`)).body).slice(0, 600));
    console.log('DEBUG-TODAY', JSON.stringify((await call(ctx, 'GET', `/api/v1/policies?at=${TODAY}&domain=sale`)).body).slice(0, 600));
    const lines = [{ lineKey: 'L1', sku: 'SUA49', qty: 2, unitPrice: 300_000, discount: 60_000, policyRef: { key: 'KM49-SI', version: 1, line: 'discount' } }];
    const khongCT = await req('POST', '/docs', sale({ lines, policyRefs: refs }));
    expect(khongCT.statusCode, khongCT.body).toBe(400);
    expect(khongCT.json().error.details?.field ?? khongCT.json().error.field ?? khongCT.body).toContain('saleType');
    const coCT = await req('POST', '/docs', sale({ lines, policyRefs: refs, ngayChungTu: TRUOC }));
    expect(coCT.statusCode, coCT.body).toBe(200);
    expect(coCT.json().data.ngayChungTu).toBe(TRUOC);
  });

  it('phép thử sổ trước / sau: cùng phiếu có và không có ngày chứng từ → số dư từng tài khoản, ngày chứng từ / ngày ghi sổ / kỳ của bút toán giống hệt (theo ngày hạch toán)', async () => {
    const ids: string[] = [];
    for (const over of [{}, { ngayChungTu: TRUOC }]) {
      const c = await req('POST', '/docs', sale(over));
      expect(c.statusCode, c.body).toBe(200);
      const id = c.json().data.id as string;
      const a = await req('POST', `/docs/${id}/approve`);
      expect(a.statusCode, a.body).toBe(200);
      expect(a.json().data).toMatchObject({ status: 'approved', ledgerStatus: 'posted' });
      ids.push(id);
    }
    const [truoc, sau] = await Promise.all(ids.map((id) => net(`phieu-ban:${id}`)));
    expect(Object.keys(truoc!).length).toBeGreaterThan(1);
    expect(sau).toEqual(truoc);
    expect(Object.entries(truoc!).find(([a]) => a.startsWith('131'))?.[1]).toBe(648_000);
    const [n1, n2] = await Promise.all(ids.map((id) => ngaySo(`phieu-ban:${id}`)));
    expect(n1!.length).toBeGreaterThan(0);
    expect(n2).toEqual(n1);
    expect(n1!.every((e) => e.doc_date === TODAY && e.posting_date === TODAY)).toBe(true);
  });
});
