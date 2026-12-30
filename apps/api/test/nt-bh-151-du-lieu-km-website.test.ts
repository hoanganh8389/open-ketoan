// [2026-12-30 02:00 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-151 dữ liệu khuyến mại cho website shop local (đóng góp)
/**
 * NT-BH-151 — website shop local tự tính khuyến mại BH18 cần thêm dữ liệu của kế toán, đọc bằng quyền vé thu ngân đã mang (catalog:read):
 * - `GET /api/v1/m/pos/promo/quota?phone=` → `customer`: lượt theo khách (hạn mức `@khach`) tra theo SĐT; nhiều khách cùng SĐT → khách chính
 *   như máy bán tra SĐT (mã = SĐT trước, rồi mã nhỏ nhất), đếm lượt của khách chính (đúng như máy chủ chặn lúc nhận đơn);
 * - `GET /api/v1/m/pos/promo/quota?lots=1&lotSkus=` → `lots`: lô còn tồn ở kho mặc định của chi nhánh, hạn sớm trước — cùng kho và thứ tự với
 *   Core dự phân lô (đối chiếu GET /api/v1/lots/suggest của Core);
 * - không gửi hai tham số trên → kết quả như cũ (không có khoá customer / lots).
 * Nhóm hàng / nhãn hàng / mã → nhóm, nhãn: dùng lại GET /api/v1/item-classes/:kind và GET /api/v1/products (catalog:read) — ca T8.
 */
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
import { loginWithWpTicket } from '../src/modules/auth/wp-sso.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds', 'bizcity_read.lot_on_hand'];
const M = '/api/v1/m/pos';
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const plus = (d: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);
const PHONE = '0901111222';
const SECRET = 'kiem-thu-nt-bh-151';
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');
const ticket = (claims: Record<string, unknown>) => {
  const now = Math.floor(Date.now() / 1000);
  const body = b64(JSON.stringify({ iat: now, exp: now + 60, ...claims }));
  return `${body}.${b64(createHmac('sha256', SECRET).update(body).digest())}`;
};

type QItem = { key: string; quota: number; used: number; left: number };
type Lot = { sku: string; itemId: string | null; lotNo: string; expDate: string | null; qty: number };
type Quota = { branch: string; items: QItem[]; limits: unknown[]; customer?: { phone: string; code: string | null; partners: string[]; items: QItem[] }; lots?: { warehouseCode: string; items: Lot[] } };

describe.skipIf(!HAS)('NT-BH-151 — dữ liệu khuyến mại cho website shop local', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tid = '';
  const get = (who: TestCtx, url: string) => app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${who.token}` } });
  const quota = async (q: string, who: TestCtx = ctx) => {
    const r = await get(who, `${M}/promo/quota?${q}`);
    expect(r.statusCode, r.body).toBe(200);
    return r.json().data as Quota;
  };
  const use = (key: string, ref: string, customer: string, released = false) => sql`INSERT INTO mod_pos.promo_uses (tenant_id, policy_key, branch_code, source, ref_id, ref_code, business_date, customer_ref, released_at)
    VALUES (${tid}, ${key}, 'CN01', 'pos', ${ref}, ${ref}, ${TODAY}::date, ${customer}, ${released ? sql`now()` : null})`.execute(db);
  const lotLine = (i: number, sku: string, qty: number, lotNo: string, expDate: string | null, warehouseCode: string) => ({
    lineKey: `l${i}`, sku, name: sku, unit: 'Cái', qty, warehouseCode, ...(lotNo ? { lotNo } : {}), ...(expDate ? { expDate } : {}), taxCode: 'V08', taxAmount: 0, amountBeforeTax: qty * 1000,
  });

  beforeAll(async () => {
    ctx = await setupTenant();
    tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-151', trx as never); });
    app = await buildApp();
    // Khách: hai mã cùng SĐT (KH151-B ô Di động, KH151-A ô Điện thoại có dấu cách) — mã nhỏ hơn là khách chính.
    for (const p of [{ code: 'KH151-B', mobile: '0901.111.222' }, { code: 'KH151-A', phone: '0901 111 222' }]) {
      expect((await call(ctx, 'PUT', `/api/v1/partners/${p.code}`, { name: `Khách ${p.code}`, kind: 'customer', ...p })).status).toBeLessThan(300);
    }
    // Hạn mức: KM151-K1 2 lượt / khách, KM151-K2 1 lượt / khách, KM151-CH 5 lượt / cửa hàng (không theo khách).
    await sql`INSERT INTO mod_pos.promo_quotas (tenant_id, policy_key, branch_code, quota) VALUES
      (${tid}, 'KM151-K1', '@khach', 2), (${tid}, 'KM151-K2', '@khach', 1), (${tid}, 'KM151-CH', '*', 5)`.execute(db);
    await use('KM151-K1', 'o1', 'KH151-A');
    await use('KM151-K1', 'o2', 'KH151-A', true); // đã trả lượt (huỷ / trả cả đơn) → không đếm
    await use('KM151-K1', 'o3', 'KH151-B'); // khách khác cùng SĐT → không đếm cho khách chính
    await use('KM151-K2', 'o4', 'KH151-A');
    // Lô: chi nhánh N151 hai kho, kho bán mặc định.
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'N151', name: 'Cửa hàng N151' })).status).toBeLessThan(300);
    for (const w of [{ code: 'N151-BAN', name: 'Kho bán', isDefault: true }, { code: 'N151-PHU', name: 'Kho phụ' }]) {
      expect((await call(ctx, 'POST', '/api/v1/warehouses', { ...w, branchCode: 'N151' })).status).toBeLessThan(300);
    }
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: ['SUA151', 'KEO151'].map((sku) => ({ sku, name: `Hàng ${sku}`, unit: 'Cái' })) })).status).toBeLessThan(300);
    const lines = [
      lotLine(1, 'SUA151', 5, 'S-XA', plus(30), 'N151-BAN'), lotLine(2, 'SUA151', 4, 'S-GAN', plus(10), 'N151-BAN'), lotLine(3, 'SUA151', 2, '', null, 'N151-BAN'),
      lotLine(4, 'SUA151', 9, 'S-PHU', plus(5), 'N151-PHU'), lotLine(5, 'KEO151', 7, 'K-1', plus(60), 'N151-BAN'),
    ];
    const total = lines.reduce((s, l) => s + l.amountBeforeTax, 0);
    const r = await call(ctx, 'POST', '/api/v1/documents', {
      docType: 'purchase', docKey: 'NM-151', branchCode: 'N151', docNo: 'NM-151', docDate: plus(-3), partner: { code: 'NCC-151', name: 'NCC 151' },
      lines, totals: { beforeTax: total, tax: 0, total },
    });
    expect(r.body?.data?.status, JSON.stringify(r.body)).toBe('posted');
  }, 300_000);
  afterAll(async () => { await app?.close(); });

  it('T1 — không gửi phone / lots: kết quả như cũ (không có khoá customer / lots)', async () => {
    const r = await quota('branch=CN01&keys=KM151-CH');
    expect(r).toEqual({ branch: 'CN01', items: [{ key: 'KM151-CH', quota: 5, used: 0, left: 5 }], limits: [] });
  });

  it('T2 — SĐT hai khách: khách chính KH151-A (mã nhỏ hơn), đếm lượt của khách chính, lượt đã trả không đếm; keys rỗng = mọi chương trình theo khách', async () => {
    const r = await quota(`branch=CN01&phone=${encodeURIComponent('0901 111 222')}`);
    expect(r.items).toEqual([]);
    expect(r.customer).toEqual({ phone: PHONE, code: 'KH151-A', partners: ['KH151-A', 'KH151-B'], items: [
      { key: 'KM151-K1', quota: 2, used: 1, left: 1 }, { key: 'KM151-K2', quota: 1, used: 1, left: 0 },
    ] });
    // máy bán tra cùng SĐT ra đúng khách chính
    const lk = await get(ctx, `${M}/customers/lookup?phone=${PHONE}`);
    expect(lk.statusCode, lk.body).toBe(200);
    expect(lk.json().data.id).toBe('KH151-A');
  });

  it('T3 — keys lọc chương trình; exclude bỏ lượt của đơn đang xét; chương trình hạn mức cửa hàng không lẫn vào customer', async () => {
    const r = await quota(`branch=CN01&keys=KM151-K1,KM151-CH&phone=${PHONE}&exclude=o1`);
    expect(r.items).toEqual([{ key: 'KM151-CH', quota: 5, used: 0, left: 5 }]);
    expect(r.customer!.items).toEqual([{ key: 'KM151-K1', quota: 2, used: 0, left: 2 }]);
  });

  it('T4 — khách có mã = SĐT đứng đầu; SĐT chưa có khách → code null, đủ lượt; SĐT dưới 9 chữ số → 400', async () => {
    expect((await call(ctx, 'PUT', `/api/v1/partners/${PHONE}`, { name: 'Khách mã SĐT', kind: 'customer' })).status).toBeLessThan(300);
    const r = await quota(`branch=CN01&phone=${PHONE}`);
    expect(r.customer).toMatchObject({ code: PHONE, partners: [PHONE, 'KH151-A', 'KH151-B'] });
    expect(r.customer!.items.map((i) => i.used)).toEqual([0, 0]);
    const moi = await quota('branch=CN01&phone=0987654321');
    expect(moi.customer).toEqual({ phone: '0987654321', code: null, partners: [], items: [
      { key: 'KM151-K1', quota: 2, used: 0, left: 2 }, { key: 'KM151-K2', quota: 1, used: 0, left: 1 },
    ] });
    expect((await get(ctx, `${M}/promo/quota?branch=CN01&phone=12345`)).statusCode).toBe(400);
  });

  it('T5 — lô ở kho mặc định, hạn sớm trước, không hạn sau cùng, không lấy kho phụ; cùng thứ tự Core dự phân lô (lots/suggest)', async () => {
    const r = await quota('branch=N151&lots=1');
    expect(r.lots!.warehouseCode).toBe('N151-BAN');
    expect(r.lots!.items.map((l) => [l.sku, l.lotNo, l.expDate, l.qty])).toEqual([
      ['KEO151', 'K-1', plus(60), 7], ['SUA151', 'S-GAN', plus(10), 4], ['SUA151', 'S-XA', plus(30), 5], ['SUA151', '', null, 2],
    ]);
    expect(r.lots!.items.every((l) => typeof l.itemId === 'string' && l.itemId.length > 0)).toBe(true);
    const core = await call(ctx, 'GET', '/api/v1/lots/suggest?branchCode=N151&warehouse=&items=SUA151*11');
    expect(core.status, JSON.stringify(core.body)).toBe(200);
    const mine = r.lots!.items.filter((l) => l.sku === 'SUA151');
    expect(core.body.data[0].lots.map((l: { lotNo: string; expDate: string | null; available: number }) => [l.lotNo, l.expDate, l.available])).toEqual(mine.map((l) => [l.lotNo, l.expDate, l.qty]));
  });

  it('T6 — lotSkus lọc mã; chi nhánh không có lô → mảng rỗng', async () => {
    const r = await quota('branch=N151&lots=1&lotSkus=KEO151');
    expect(r.lots!.items.map((l) => l.lotNo)).toEqual(['K-1']);
    const cn01 = await quota('branch=CN01&lots=1&lotSkus=SUA151');
    expect(cn01.lots!.items).toEqual([]);
  });

  it('T7 — vé thu ngân catalog:read đọc được customer + lots; vé không có catalog:read → 403', async () => {
    const old = env.WP_SSO_SECRET;
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = SECRET;
    try {
      const co = await loginWithWpTicket(ticket({ email: 'thu-ngan-151@example.test', name: 'Thu ngân 151', tenant: ctx.tenantCode, branch_code: 'N151', perms: ['pos:sell', 'catalog:read'] }));
      const r = await quota(`branch=N151&phone=${PHONE}&lots=1`, { ...ctx, token: co.token });
      expect(r.customer!.code).toBe(PHONE);
      expect(r.lots!.items.length).toBe(4);
      const khong = await loginWithWpTicket(ticket({ email: 'thu-ngan-151b@example.test', name: 'Thu ngân 151b', tenant: ctx.tenantCode, branch_code: 'N151', perms: ['pos:return'] }));
      expect((await get({ ...ctx, token: khong.token }, `${M}/promo/quota?branch=N151&phone=${PHONE}`)).statusCode).toBe(403);
    } finally {
      (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = old;
    }
  });

  it('T8 — nhóm / nhãn dùng lại đường Core có sẵn (catalog:read): cây nhóm có nhóm cha, mặt hàng mang groupCode + brandCode', async () => {
    const okW = (r: { status: number; body: unknown }) => expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
    for (const [code, body] of [['SUA-151', { name: 'Sữa', skuCode: '76' }], ['SUA-BOT-151', { name: 'Sữa bột', parentCode: 'SUA-151', skuCode: '761' }]] as const) {
      okW(await call(ctx, 'PUT', `/api/v1/item-classes/group/${code}?new=1`, body));
    }
    okW(await call(ctx, 'PUT', '/api/v1/item-classes/brand/VNM-151?new=1', { name: 'Nhãn 151' }));
    okW(await call(ctx, 'PUT', '/api/v1/catalog/products/SUA151', { groupCode: 'SUA-BOT-151', brandCode: 'VNM-151' }));
    const groups = (await call(ctx, 'GET', '/api/v1/item-classes/group')).body.data as { code: string; parentCode: string | null; name: string }[];
    expect(groups.find((g) => g.code === 'SUA-BOT-151')).toMatchObject({ parentCode: 'SUA-151', name: 'Sữa bột' });
    const brands = (await call(ctx, 'GET', '/api/v1/item-classes/brand')).body.data as { code: string }[];
    expect(brands.some((b) => b.code === 'VNM-151')).toBe(true);
    const prods = (await call(ctx, 'GET', '/api/v1/products?skus=SUA151')).body.data as { sku: string; groupCode: string; brandCode: string }[];
    expect(prods[0]).toMatchObject({ sku: 'SUA151', groupCode: 'SUA-BOT-151', brandCode: 'VNM-151' });
  });
});
