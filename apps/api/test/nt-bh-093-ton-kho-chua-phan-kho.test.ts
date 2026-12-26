/**
 * NT-BH-093 — Xuất điều chỉnh kiểm tồn như màn bán (tính cả tồn trước khi có phân kho) + đề nghị điều chuyển không trả tồn shop gửi cho shop khác.
 * Dữ liệu theo §1 / §3 của phiếu: CN02 nhập 6 hộp mã 100021001 khi CHƯA có kho (dòng sổ kho không mã kho), sau đó khai kho bán CN02-K1 (mặc định)
 * + kho quà CN02-KKM, nhập 164 vào CN02-K1 và 47 vào CN02-KKM → kho bán 170, kho quà 47. CN01 là cấp trên (chi nhánh nhận đề nghị).
 * T2: CN03 có hai kho đều không mặc định (kho quà đứng đầu theo mã) → không có kho bán, dòng không mã kho không cộng vào kho nào;
 * CN04 chỉ một kho đang dùng, không cờ mặc định → kho đó là kho bán (như module pos).
 */
// [2026-12-04 05:17 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-093 (đóng góp)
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
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const XDC_DIR = fileURLToPath(new URL('../../../modules/xuat-dieu-chinh/', import.meta.url));
const DNDC_DIR = fileURLToPath(new URL('../../../modules/de-nghi-dieu-chuyen/', import.meta.url));
const HAS = existsSync(path.join(XDC_DIR, 'bizcity.module.json')) && existsSync(path.join(DNDC_DIR, 'bizcity.module.json'));
const XDC_READS = ['bizcity_read.branches', 'bizcity_read.warehouses', 'bizcity_read.products', 'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand',
  'bizcity_read.tax_codes', 'bizcity_read.partners', 'bizcity_read.monthly_unit_costs'];
const DNDC_READS = ['bizcity_read.branches', 'bizcity_read.warehouses', 'bizcity_read.products', 'bizcity_read.stock_on_hand', 'bizcity_read.partners'];
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const SKU = '100021001';
const XDC = '/api/v1/m/xuat-dieu-chinh';
const DNDC = '/api/v1/m/de-nghi-dieu-chuyen';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = { status: number; body: any };
type DnLine = { sku: string; qty: number; stock?: number };
type Dn = { id: string; docNo: string; branchCode: string; toBranchCode: string; lines: DnLine[] };

describe.skipIf(!HAS)('NT-BH-093 — tồn kho chưa phân kho (xuất điều chỉnh) + tồn shop gửi (đề nghị điều chuyển)', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const tok: Record<string, string> = {};
  const bid: Record<string, string> = {};
  // [2026-12-06 10:59 PM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.3.0 — B-4: dòng bật branch_scope gọi PUT nhưng kiểu method thiếu 'PUT' (typecheck đỏ)
  const req = async (who: string | null, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown): Promise<R> => {
    const r = await app.inject({
      method, url, ...(payload ? { payload: payload as never } : {}),
      headers: { authorization: `Bearer ${who ? tok[who] : ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-093-${++k}-${Date.now()}` }) },
    });
    let body: unknown = r.body;
    try { body = r.json(); } catch { /* nuot-loi: thân không phải JSON (lỗi khung) — giữ chuỗi để in */ }
    return { status: r.statusCode, body };
  };
  const ok = (r: R) => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data; };
  const findingCodes = (r: R) => ((r.body?.error?.details?.findings ?? []) as { code: string }[]).map((f) => f.code);
  const ledgerStock = async (branch: string, wh: string | null) => Number((await sql<{ q: string | null }>`
    SELECT SUM(qty) AS q FROM bizcity_read.stock_on_hand WHERE tenant_id = ${tenantId} AND branch_code = ${branch} AND sku = ${SKU}
       AND ${wh === null ? sql`coalesce(warehouse_code, '') = ''` : sql`warehouse_code = ${wh}`}`.execute(db)).rows[0]?.q ?? 0);
  const user = async (key: string, baseRole: string, perms: string[], branch?: string) => {
    const email = `${key}@nt093.local`;
    const u = ok(await req(null, 'POST', '/api/v1/users', { email, fullName: key, role: baseRole, password: 'Nt093@12345' }));
    const r = ok(await req(null, 'POST', '/api/v1/roles', { code: key, label: key, kind: 'job', baseRole, reason: 'NT-BH-093' }));
    for (const permission of perms) ok(await req(null, 'POST', `/api/v1/roles/${r.id}/rules`, { permission, effect: 'allow', reason: 'NT-BH-093' }));
    ok(await req(null, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: r.id, reason: 'NT-BH-093', ...(branch ? { scopeType: 'branch', scopeId: bid[branch] } : {}) }));
    tok[key] = (await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Nt093@12345' } })).json().data.token;
  };
  const wh = async (code: string, branchCode: string, extra: Record<string, unknown> = {}) =>
    expect((await call(ctx, 'POST', '/api/v1/warehouses', { code, branchCode, name: code, ...extra })).status).toBe(201);
  const xdcBase = (over: Record<string, unknown> = {}) => ({
    mode: 'post', branchCode: 'CN02', warehouseCode: 'CN02-K1', docDate: TODAY, reasonCode: 'XSD1', priced: false, description: 'NT-BH-093', ...over,
  });
  const hang = async (branch: string, warehouse: string) =>
    (ok(await req(null, 'GET', `${XDC}/hang?branchCode=${branch}&warehouseCode=${warehouse}&skus=${SKU}`)).items as { sku: string; stock: number }[])[0]!.stock;

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('xuat-dieu-chinh', path.join(XDC_DIR, 'migrations'), { reads: XDC_READS });
    await runModuleMigrations('de-nghi-dieu-chuyen', path.join(DNDC_DIR, 'migrations'), { reads: DNDC_READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-093', trx as never); });
    app = await buildApp();
    for (const code of ['CN02', 'CN03', 'CN04']) expect((await call(ctx, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}` })).status).toBe(201);
    for (const b of ok(await req(null, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
    // CN02 dưới CN01 theo cơ cấu DM16 → CN01 là chi nhánh nhận của đề nghị.
    await sql`UPDATE branches SET unit_parent_id = (SELECT id FROM branches WHERE tenant_id = ${tenantId} AND code = 'CN01'), level = 'shop'
               WHERE tenant_id = ${tenantId} AND code = 'CN02'`.execute(db);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: SKU, name: 'Sữa 100021001', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', `/api/v1/products/${SKU}`, { taxOutCode: '8' })).status).toBe(200);
    await khaiGia(tenantId, [[SKU, 'Hộp', 330_000]]);
    // Trước khi có phân kho: chứng từ ghi sổ không mã kho (6 hộp ở mỗi chi nhánh).
    for (const b of ['CN02', 'CN03', 'CN04']) await nhapTon(ctx, b, [[SKU, 6, 'Hộp']], '2026-10-01', `NHAP-093-${b}-CU`);
    await wh('CN01-K1', 'CN01', { isDefault: true });
    await wh('CN02-K1', 'CN02', { isDefault: true });
    await wh('CN02-KKM', 'CN02', { isPromo: true, typeCode: 'KKM' });
    await wh('CN03-K1', 'CN03');
    // mã đứng trước CN03-K1: "kho đầu tiên" là kho quà
    // [2026-12-26 10:15 AM Võ Hoàng] NGHIEM-THU — NT-BH-149: DM12 không còn cho lưu chi nhánh 2 kho đang dùng mà không có kho mặc định → dữ liệu cũ dựng thẳng (tệp nhường tạm từ HT12-CHUAN + KHUNG-ERP) (đóng góp)
    await sql`INSERT INTO warehouses (tenant_id, code, branch_id, name, type_code, is_promo)
               SELECT ${tenantId}, 'CN03-AKM', id, 'CN03-AKM', 'KKM', true FROM branches WHERE tenant_id = ${tenantId} AND code = 'CN03'`.execute(db);
    await wh('CN04-K1', 'CN04');
    await nhapTon(ctx, 'CN02', [[SKU, 164, 'Hộp']], '2026-10-02', 'NHAP-093-CN02-K1', 'CN02-K1');
    await nhapTon(ctx, 'CN02', [[SKU, 47, 'Hộp']], '2026-10-02', 'NHAP-093-CN02-KKM', 'CN02-KKM');
    await nhapTon(ctx, 'CN03', [[SKU, 5, 'Hộp']], '2026-10-02', 'NHAP-093-CN03-K1', 'CN03-K1');
    await nhapTon(ctx, 'CN04', [[SKU, 4, 'Hộp']], '2026-10-02', 'NHAP-093-CN04-K1', 'CN04-K1');
    await sql`INSERT INTO stock_purposes (tenant_id, code, name, direction, account_code) VALUES (${tenantId}, 'DUNG-BH', 'Dùng cho bộ phận bán hàng', 'decrease', '64128')
      ON CONFLICT DO NOTHING`.execute(db);
    await user('tn_cn02', 'viewer', ['de-nghi-dieu-chuyen:request-read', 'de-nghi-dieu-chuyen:request-create'], 'CN02');
    await user('tn_cn01', 'viewer', ['de-nghi-dieu-chuyen:request-read'], 'CN01');
    ok(await req(null, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'NT-BH-093' }));
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('dữ liệu: CN02 có 6 dòng sổ không mã kho + 164 ở kho bán CN02-K1 + 47 ở kho quà CN02-KKM; CN03 / CN04 kho không cờ mặc định', async () => {
    expect([await ledgerStock('CN02', null), await ledgerStock('CN02', 'CN02-K1'), await ledgerStock('CN02', 'CN02-KKM')]).toEqual([6, 164, 47]);
    const ws = (await sql<{ code: string; is_default: boolean }>`SELECT code, is_default FROM bizcity_read.warehouses WHERE tenant_id = ${tenantId}
      AND branch_code IN ('CN03', 'CN04') ORDER BY code`.execute(db)).rows;
    expect(ws).toEqual([{ code: 'CN03-AKM', is_default: false }, { code: 'CN03-K1', is_default: false }, { code: 'CN04-K1', is_default: false }]);
  });

  // ── T3: đề nghị điều chuyển (chạy trước phần xuất để tồn lúc tạo = 170) ──────────────────────────────────────────────────
  let dn: Dn;
  it('T3: người chi nhánh gửi CN02 lập đề nghị → tồn lúc tạo 170 (kho bán + dòng không mã kho), thấy lại khi mở / ở danh sách', async () => {
    dn = ok(await req('tn_cn02', 'POST', `${DNDC}/phieu`, { branchCode: 'CN02', toBranchCode: 'CN01', source: 'pos', lines: [{ sku: SKU, qty: 4 }] }));
    expect(dn.lines[0]).toMatchObject({ sku: SKU, qty: 4, stock: 170 });
    expect((ok(await req('tn_cn02', 'GET', `${DNDC}/phieu/${dn.id}?branchCode=CN02`)) as Dn).lines[0]).toMatchObject({ stock: 170 });
    const list = ok(await req('tn_cn02', 'GET', `${DNDC}/phieu?side=both`)) as { items: Dn[] };
    expect(list.items.find((x) => x.id === dn.id)!.lines[0]).toMatchObject({ stock: 170 });
  });

  it('T3: người của chi nhánh nhận CN01 mở đề nghị / danh sách (side both, to) → không có trường tồn của chi nhánh gửi', async () => {
    const one = ok(await req('tn_cn01', 'GET', `${DNDC}/phieu/${dn.id}?branchCode=CN01`)) as Dn;
    expect(one).toMatchObject({ docNo: dn.docNo, branchCode: 'CN02', toBranchCode: 'CN01' });
    expect(one.lines).toEqual([expect.objectContaining({ sku: SKU, qty: 4 })]);
    expect(one.lines.every((l) => !('stock' in l))).toBe(true);
    for (const side of ['both', 'to']) {
      const list = ok(await req('tn_cn01', 'GET', `${DNDC}/phieu?side=${side}`)) as { items: Dn[] };
      const it1 = list.items.find((x) => x.id === dn.id)!;
      expect(it1.lines.map((l) => l.qty)).toEqual([4]);
      expect(it1.lines.every((l) => !('stock' in l))).toBe(true);
    }
  });

  it('T3: kế toán / chủ đơn vị không giới hạn chi nhánh vẫn thấy tồn lúc tạo', async () => {
    expect((ok(await req(null, 'GET', `${DNDC}/phieu/${dn.id}`)) as Dn).lines[0]).toMatchObject({ stock: 170 });
    const list = ok(await req(null, 'GET', `${DNDC}/phieu?side=both`)) as { items: Dn[] };
    expect(list.items.find((x) => x.id === dn.id)!.lines[0]).toMatchObject({ stock: 170 });
  });

  // ── T1 / T2: xuất điều chỉnh ─────────────────────────────────────────────────────────────────────────────────────────────
  it('T1: ô tìm hàng xuất điều chỉnh — kho bán CN02-K1 hiện 170 (164 + 6 không mã kho); kho quà CN02-KKM 47 (không cộng)', async () => {
    expect(await hang('CN02', 'CN02-K1')).toBe(170);
    expect(await hang('CN02', 'CN02-KKM')).toBe(47);
  });

  it('T2: CN03 nhiều kho, không kho mặc định → không có kho bán: dòng không mã kho không cộng vào kho nào; CN04 một kho → kho đó là kho bán', async () => {
    expect(await hang('CN03', 'CN03-K1')).toBe(5);
    expect(await hang('CN03', 'CN03-AKM')).toBe(0);
    expect(await hang('CN04', 'CN04-K1')).toBe(10);
  });

  it('T1: kho quà 47 — xuất 48 từ kho quà báo vượt tồn (dòng không mã kho không cộng vào kho quà)', async () => {
    const r = await req(null, 'POST', `${XDC}/phieu`, xdcBase({ warehouseCode: 'CN02-KKM', lines: [{ sku: SKU, unitQty: 48 }] }));
    expect(r.status).toBe(400);
    expect(findingCodes(r)).toEqual(['XDC_OVER_STOCK']);
  });

  it('T1: kho bán — xuất 171 báo vượt tồn (CN02-K1 chỉ còn 170); xuất 170 lưu được (ghi sổ)', async () => {
    const over = await req(null, 'POST', `${XDC}/phieu`, xdcBase({ lines: [{ sku: SKU, unitQty: 171 }] }));
    expect(over.status).toBe(400);
    expect(findingCodes(over)).toEqual(['XDC_OVER_STOCK']);
    expect(JSON.stringify(over.body)).toContain('CN02-K1 chỉ còn 170 Hộp 100021001, phiếu cần 171');
    const p = ok(await req(null, 'POST', `${XDC}/phieu`, xdcBase({ lines: [{ sku: SKU, unitQty: 170 }] })));
    expect(p).toMatchObject({ status: 'posted', warehouseCode: 'CN02-K1' });
    expect(await hang('CN02', 'CN02-K1')).toBe(0);
    expect(await hang('CN02', 'CN02-KKM')).toBe(47);
    const again = await req(null, 'POST', `${XDC}/phieu`, xdcBase({ lines: [{ sku: SKU, unitQty: 1 }] }));
    expect(findingCodes(again)).toEqual(['XDC_OVER_STOCK']);
  });
});
