/**
 * NT-BH-142 — danh sách / chi tiết phiếu bán BH10 trả `ledgerVersion` (số bản sổ) cho cầu nối quét bù hằng đêm (G6b), và vé quét BH10
 * (`phieu-ban:read` + `branch_code` của shop, ký bởi WordPress cho tài khoản kỹ thuật của shop) đổi được phiên qua wp-sso, bị khoá ở chi
 * nhánh của vé.
 *
 * Phần khoá chi nhánh dựa vào SEC-08 (NT-BH-138, `quyen-chi-nhanh.ts`) — chạy trên bản có SEC-08 (dev).
 */
// [2026-12-24 04:50 PM Võ Hoàng] NGHIEM-THU — test phiếu NT-BH-142 (đóng góp)
import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { setupTenant, type TestCtx } from './helpers.js';

const PB = fileURLToPath(new URL('../../../modules/phieu-ban/', import.meta.url));
const HAS = existsSync(path.join(PB, 'bizcity.module.json'));
const PB_READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners', 'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const SKU = 'SUA142';
const KH = '0901420142';
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const SECRET = 'kiem-thu-nt-bh-142';
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');
const ticket = (claims: Record<string, unknown>) => {
  const now = Math.floor(Date.now() / 1000);
  const body = b64(JSON.stringify({ iat: now, exp: now + 60, nonce: Math.random().toString(36).slice(2), ...claims }));
  return `${body}.${b64(createHmac('sha256', SECRET).update(body).digest())}`;
};
const sale = (branchCode: string) => ({
  docType: 'sale', docDate: TODAY, branchCode, partner: { code: KH }, lines: [{ lineKey: 'L1', sku: SKU, qty: 1, unitPrice: 300_000 }], payments: [],
});

type Row = {
  doc_id: string; kind: string; status: string; doc_no: string | null; doc_date: string; branch_code: string; warehouse_code: string | null;
  body: Record<string, unknown>; ledger_status: string | null; ledger_version: number; created_at: Date; updated_at: Date; created_by: string;
  approved_at: Date | null; approved_by: string | null;
};

describe.skipIf(!HAS)('NT-BH-142 — phiếu bán BH10 trả ledgerVersion; vé quét BH10 qua wp-sso', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let oldSecret = '';
  let k = 0;
  const call = (method: 'GET' | 'POST', url: string, payload?: unknown, token = ctx.token) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${token}`, ...(method !== 'GET' ? { 'idempotency-key': `nt-bh-142-${++k}-${Date.now()}` } : {}) },
  });
  const raw = async (id: string) => (await sql<Row>`SELECT doc_id::text, kind, status, doc_no, doc_date::text, branch_code, warehouse_code, body,
    ledger_status, ledger_version, created_at, updated_at, created_by, approved_at, approved_by FROM mod_phieu_ban.docs WHERE doc_id = ${id}::uuid`.execute(db)).rows[0]!;
  /** Khuôn TradeDoc TRƯỚC NT-BH-142 (chép đúng toTradeDoc cũ, phiếu chưa xuất hoá đơn) — để thấy chỉ thêm một ô, không ô nào khác đổi. */
  const khuonCu = (r: Row) => JSON.parse(JSON.stringify({
    id: r.doc_id, docType: r.kind, status: r.status, docNo: r.doc_no, docDate: r.doc_date, branchCode: r.branch_code,
    ...r.body, warehouseCode: r.warehouse_code ?? undefined,
    ledgerStatus: r.ledger_status, createdAt: r.created_at.toISOString(), updatedAt: r.updated_at.toISOString(), createdBy: r.created_by,
    ...(r.approved_at ? { approvedAt: r.approved_at.toISOString(), approvedBy: r.approved_by } : {}),
  }));
  /** Phiên quét BH10: WordPress ký vé `perms: ['phieu-ban:read']` + `branch_code` cho tài khoản kỹ thuật của shop, đổi qua POST /auth/wp-sso. */
  const sweepLogin = async (branch: string, email = `quet-bh10-${branch.toLowerCase()}@example.test`) => {
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/wp-sso', payload: { ticket: ticket({ email, name: `Quét BH10 ${branch}`, tenant: ctx.tenantCode, perms: ['phieu-ban:read'], branch_code: branch }) } });
    expect(r.statusCode, r.body).toBe(200);
    return r.json().data as { token: string; user: { permissions: string[] } };
  };
  const outOfScope = (r: { statusCode: number; body: string }, what: string) => {
    expect(r.statusCode, `${what}: ${r.body}`).toBe(403);
    expect(r.body, what).toContain('BRANCH_OUT_OF_SCOPE');
  };

  const docs = { cn01: '', cn01Draft: '', cn02: '' };

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('phieu-ban', path.join(PB, 'migrations'), { reads: PB_READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-142', trx as never); });
    oldSecret = env.WP_SSO_SECRET;
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = SECRET;
    app = await buildApp();
    const tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await sql`INSERT INTO branches (tenant_id, code, name) VALUES (${tenantId}, 'CN02', 'Cửa hàng 02') ON CONFLICT DO NOTHING`.execute(db);
    const put = await app.inject({ method: 'PUT', url: '/api/v1/products', headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `nt-bh-142-sp-${Date.now()}` },
      payload: { products: [{ sku: SKU, name: 'Sữa bột 142', unit: 'Lon', taxOutCode: 'R08' }] } });
    expect(put.statusCode, put.body).toBeLessThan(300);
    const tax = await app.inject({ method: 'PUT', url: `/api/v1/products/${SKU}`, headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `nt-bh-142-tax-${Date.now()}` }, payload: { taxOutCode: 'R08' } });
    expect(tax.statusCode, tax.body).toBe(200);
    const kh = await app.inject({ method: 'POST', url: '/api/v1/partners', headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `nt-bh-142-kh-${Date.now()}` }, payload: { code: KH, name: 'Khách 142' } });
    expect(kh.statusCode, kh.body).toBeLessThan(300);
    for (const [key, branch] of [['cn01', 'CN01'], ['cn01Draft', 'CN01'], ['cn02', 'CN02']] as const) {
      const g = await call('POST', '/api/v1/m/phieu-ban/docs', sale(branch));
      expect(g.statusCode, g.body).toBe(200);
      docs[key] = g.json().data.id;
    }
    // Phiếu CN01 duyệt / bỏ duyệt / duyệt lại ở sổ thật đi qua nhiều luồng khác; ở đây đặt thẳng số bản sổ = 2 để thấy ô trả đúng cột.
    await sql`UPDATE mod_phieu_ban.docs SET ledger_version = 2 WHERE doc_id = ${docs.cn01}::uuid`.execute(db);
  });
  afterAll(async () => {
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = oldSecret;
    await app?.close();
    await ctx?.app.close();
  });

  it('R1: chi tiết trả ledgerVersion đúng cột ledger_version; mọi ô khác giữ như khuôn cũ', async () => {
    for (const [id, v] of [[docs.cn01, 2], [docs.cn01Draft, 0]] as const) {
      const r = await call('GET', `/api/v1/m/phieu-ban/docs/${id}`);
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json().data).toEqual({ ...khuonCu(await raw(id)), ledgerVersion: v });
    }
  });

  it('R1: danh sách trả ledgerVersion trên từng dòng; mọi ô khác giữ như khuôn cũ', async () => {
    const r = await call('GET', '/api/v1/m/phieu-ban/docs?docType=sale&pageSize=50');
    expect(r.statusCode, r.body).toBe(200);
    const rows = r.json().data as { id: string; ledgerVersion: number }[];
    expect(rows).toHaveLength(3);
    for (const d of rows) expect(d).toEqual({ ...khuonCu(await raw(d.id)), ledgerVersion: (await raw(d.id)).ledger_version });
    expect(rows.find((d) => d.id === docs.cn01)!.ledgerVersion).toBe(2);
    expect(rows.find((d) => d.id === docs.cn01Draft)!.ledgerVersion).toBe(0);
  });

  it('R2: vé quét BH10 (perms phieu-ban:read + branch_code) đổi được phiên; phiên chỉ có đúng quyền đó', async () => {
    const s = await sweepLogin('CN01');
    expect(s.user.permissions).toEqual(['phieu-ban:read']);
    const w = await call('POST', '/api/v1/m/phieu-ban/docs', sale('CN01'), s.token);
    expect(w.statusCode, w.body).toBe(403);
  });

  it('R3: phiên quét CN01 đọc danh sách CN01 → chỉ phiếu CN01, có ledgerVersion', async () => {
    const { token } = await sweepLogin('CN01', 'quet-bh10-cn01-r3@example.test');
    const r = await call('GET', '/api/v1/m/phieu-ban/docs?docType=sale&branchCodes=CN01', undefined, token);
    expect(r.statusCode, r.body).toBe(200);
    const rows = r.json().data as { id: string; branchCode: string; ledgerVersion: number }[];
    expect(rows.map((d) => d.branchCode)).toEqual(['CN01', 'CN01']);
    expect(rows.find((d) => d.id === docs.cn01)!.ledgerVersion).toBe(2);
  });

  it('R4: phiên quét CN01 nêu chi nhánh khác (branchCodes=CN02 / CN01,CN02) → 403 BRANCH_OUT_OF_SCOPE', async () => {
    const { token } = await sweepLogin('CN01', 'quet-bh10-cn01-r4@example.test');
    outOfScope(await call('GET', '/api/v1/m/phieu-ban/docs?docType=sale&branchCodes=CN02', undefined, token), 'branchCodes=CN02');
    outOfScope(await call('GET', '/api/v1/m/phieu-ban/docs?docType=sale&branchCodes=CN01,CN02', undefined, token), 'branchCodes=CN01,CN02');
  });

  it('R5: phiên quét CN01 KHÔNG nêu branchCodes → chỉ thấy phiếu CN01 (không phải cả đơn vị)', async () => {
    const { token } = await sweepLogin('CN01', 'quet-bh10-cn01-r5@example.test');
    const r = await call('GET', '/api/v1/m/phieu-ban/docs?docType=sale', undefined, token);
    expect(r.statusCode, r.body).toBe(200);
    expect((r.json().data as { branchCode: string }[]).map((d) => d.branchCode)).toEqual(['CN01', 'CN01']);
  });

  // Khoảng hở ghi ở phiếu NT-BH-142 §4 (chờ Võ Hoàng quyết, không tự sửa): GET /docs/:id chưa có trong bảng tra chi nhánh theo bản ghi
  // (`soBanGhi` ở quyen-chi-nhanh.ts) nên phiên khoá CN01 vẫn mở được chi tiết phiếu CN02. Cầu nối quét chỉ dùng danh sách.
  it.todo('R6: phiên quét CN01 mở chi tiết phiếu CN02 → 403 BRANCH_OUT_OF_SCOPE (chờ thêm phiếu BH10 vào bảng tra chi nhánh theo bản ghi)');
});
