// [2026-12-26 09:30 AM Võ Hoàng] NGHIEM-THU — test phiếu NT-BH-149: kho KTL qua /m/pos/gift-warehouse + chi nhánh từ 2 kho đang dùng phải có kho mặc định (đóng góp)
/**
 * NT-BH-149 (Võ Hoàng chốt 26/12/2026). Số theo docs/nghiem-thu/ban-hang/NT-BH-149-kho-ktl-kho-mac-dinh.md §3.
 *  - `/m/pos/gift-warehouse` trả thêm badWarehouse / badWarehouseIssue (qua đúng bước kiểm của phiếu trả) và saleWarehouseIssue; trường cũ giữ nguyên.
 *  - Danh mục kho: thêm / sửa (Mặc định, Theo dõi, chi nhánh) / xoá / tạo nhanh không để chi nhánh ≥ 2 kho đang dùng mà không có kho mặc định.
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
import { call, setupTenant, type TestCtx } from './helpers.js';
import giftWarehouseGet from '../../../modules/pos/api/actions/gift-warehouse-get.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const BAD_KEY = 'bizcity.pos.return_bad_warehouses';
const NO_DEFAULT = 'không có kho mặc định';

describe.skipIf(!HAS)('NT-BH-149 — kho KTL cho máy bán local + kho mặc định khi chi nhánh nhiều kho', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  const wh = (body: Record<string, unknown>) => call(ctx, 'POST', '/api/v1/warehouses', body);
  const patch = (code: string, body: Record<string, unknown>) => call(ctx, 'PATCH', `/api/v1/warehouses/${code}`, body);
  const setBad = (value: string[]) => call(ctx, 'PUT', `/api/v1/settings/values/${BAD_KEY}`, { key: BAD_KEY, value });
  const gift = async (branch: string, headers: Record<string, string> = { authorization: `Bearer ${ctx.token}` }) =>
    app.inject({ method: 'GET', url: `/api/v1/m/pos/gift-warehouse?branch=${branch}`, headers });
  const list = async (branch: string) => ((await call(ctx, 'GET', `/api/v1/warehouses?branchCodes=${branch}`)).body.data as { code: string; isActive: boolean; isDefault: boolean }[]);

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-149', trx as never); });
    app = await buildApp();
    for (const code of ['14900', '14901', '14902', '14903', '14904', '14905', '14906']) {
      expect((await call(ctx, 'POST', '/api/v1/branches', { code, name: `Cửa hàng ${code}` })).status).toBe(201);
    }
    // 14900: kho bán mặc định + kho KTL; 14901: một kho (để thử khoá trỏ kho chi nhánh khác)
    expect((await wh({ code: '149-BAN', branchCode: '14900', name: 'Kho bán 14900', isDefault: true })).status).toBe(201);
    expect((await wh({ code: '149-KTL', branchCode: '14900', name: 'Kho hàng trả lại 14900', typeCode: 'KTL' })).status).toBe(201);
    expect((await wh({ code: '1491-BAN', branchCode: '14901', name: 'Kho bán 14901', isDefault: true })).status).toBe(201);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('§3 #1: kho KTL hợp lệ → badWarehouse, không cảnh báo; trường cũ giữ nguyên', async () => {
    expect((await setBad(['14900=149-KTL'])).status).toBe(200);
    const r = await gift('14900');
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toEqual({
      branch: '14900', saleWarehouse: '149-BAN', giftWarehouse: null, issue: null,
      badWarehouse: '149-KTL', badWarehouseIssue: null, saleWarehouseIssue: null,
    });
  });

  it('§3 #2–#5: chưa khai / khác chi nhánh / ngừng dùng / là kho bán mặc định → null + lý do, không lỗi', async () => {
    expect((await setBad(['14901=1491-BAN'])).status).toBe(200);
    let d = (await gift('14900')).json().data;
    expect(d).toMatchObject({ badWarehouse: null, badWarehouseIssue: expect.stringContaining('chưa khai kho KTL') });

    expect((await setBad(['14900=1491-BAN'])).status).toBe(200);
    d = (await gift('14900')).json().data;
    expect(d).toMatchObject({ badWarehouse: null, badWarehouseIssue: 'kho 1491-BAN không thuộc cửa hàng' });

    expect((await setBad(['14901=1491-BAN'])).status).toBe(200);
    d = (await gift('14901')).json().data;
    expect(d).toMatchObject({ badWarehouse: null, badWarehouseIssue: 'kho 1491-BAN là kho bán mặc định' });

    expect((await setBad(['14900=149-KTL'])).status).toBe(200);
    expect((await patch('149-KTL', { isActive: false })).status).toBe(200); // còn 1 kho đang dùng → không bắt buộc mặc định
    d = (await gift('14900')).json().data;
    expect(d).toMatchObject({ badWarehouse: null, badWarehouseIssue: 'kho 149-KTL đã ngừng dùng', saleWarehouse: '149-BAN' });
    expect((await patch('149-KTL', { isActive: true })).status).toBe(200);
    expect((await gift('14900')).json().data.badWarehouse).toBe('149-KTL');
  });

  it('§3 #6: quyền như cũ (catalog:read, không mở thêm); khoá cầu nối website (documents:write) đọc được kho KTL', async () => {
    expect(giftWarehouseGet.permission).toBe('catalog:read');
    expect(giftWarehouseGet.effect).toBe('read');
    const newKey = async (scopes: string[]) => {
      const r = await call(ctx, 'POST', '/api/v1/api-keys', { name: `NT-BH-149 ${scopes.join('+')}`, scopes });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      return r.body.data.key as string;
    };
    expect((await gift('14900', {})).statusCode).toBe(401);
    const bridge = await gift('14900', { 'x-api-key': await newKey(['documents:write']) });
    expect(bridge.statusCode, bridge.body).toBe(200);
    expect(bridge.json().data.badWarehouse).toBe('149-KTL');
  });

  it('§3 #7–#8: thêm kho thứ 2 khi chi nhánh chưa có kho mặc định → chặn; tích Mặc định → được', async () => {
    expect((await wh({ code: '1492-A', branchCode: '14902', name: 'Kho A' })).status).toBe(201); // 1 kho: không bắt buộc
    const bad = await wh({ code: '1492-B', branchCode: '14902', name: 'Kho B', typeCode: 'KTL' });
    expect(bad.status, JSON.stringify(bad.body)).toBe(400);
    expect(bad.body.error.message).toContain('Chi nhánh 14902 sẽ có 2 kho đang dùng (1492-A, 1492-B)');
    expect(bad.body.error.message).toContain('tích "Mặc định"');
    expect((await list('14902')).map((w) => w.code)).toEqual(['1492-A']);
    expect((await wh({ code: '1492-B', branchCode: '14902', name: 'Kho B', isActive: false })).status).toBe(201); // ngừng dùng: không đổi số kho đang dùng
    expect((await wh({ code: '1492-C', branchCode: '14902', name: 'Kho C', isDefault: true })).status).toBe(201);
  });

  it('§3 #9–#12: bỏ Mặc định / ngừng dùng / chuyển chi nhánh / xoá kho mặc định → chặn; còn 1 kho → được', async () => {
    expect((await wh({ code: '1493-BAN', branchCode: '14903', name: 'Kho bán', isDefault: true })).status).toBe(201);
    expect((await wh({ code: '1493-KM', branchCode: '14903', name: 'Kho KM', typeCode: 'KKM' })).status).toBe(201);
    expect((await wh({ code: '1493-KTL', branchCode: '14903', name: 'Kho KTL', typeCode: 'KTL' })).status).toBe(201);
    for (const body of [{ isDefault: false }, { isActive: false }, { branchCode: '14904' }]) {
      const r = await patch('1493-BAN', body);
      expect(r.status, JSON.stringify(body)).toBe(400);
      expect(r.body.error.message).toContain(`Chi nhánh 14903 sẽ có ${'isActive' in body || 'branchCode' in body ? 2 : 3} kho đang dùng`);
    }
    const del = await call(ctx, 'DELETE', '/api/v1/warehouses/1493-BAN');
    expect(del.status).toBe(400);
    expect(del.body.error.message).toContain(NO_DEFAULT);
    expect((await list('14903')).find((w) => w.code === '1493-BAN')).toMatchObject({ isActive: true, isDefault: true });
    // ngừng dùng kho không mặc định: còn 2 kho đang dùng, có mặc định → được; còn 1 kho thì bỏ mặc định cũng được
    expect((await patch('1493-KM', { isActive: false })).status).toBe(200);
    expect((await patch('1493-KTL', { isActive: false })).status).toBe(200);
    expect((await patch('1493-BAN', { isDefault: false })).status).toBe(200);
  });

  it('§3 #13: dữ liệu cũ sai (ghi thẳng) → sửa tên vẫn được; gift-warehouse cảnh báo saleWarehouseIssue', async () => {
    const b = await db.selectFrom('branches').select('id').where('tenant_id', '=', tenantId).where('code', '=', '14904').executeTakeFirstOrThrow();
    await db.insertInto('warehouses').values([
      { tenant_id: tenantId, code: '1494-A', branch_id: b.id, name: 'Kho A cũ' },
      { tenant_id: tenantId, code: '1494-B', branch_id: b.id, name: 'Kho B cũ', type_code: 'KTL' },
    ]).execute();
    expect((await patch('1494-A', { name: 'Kho A đổi tên' })).status).toBe(200);
    const d = (await gift('14904')).json().data;
    expect(d.saleWarehouse).toBe('');
    expect(d.saleWarehouseIssue).toContain('chi nhánh có 2 kho đang dùng (1494-A, 1494-B) nhưng chưa có kho mặc định');
    expect((await patch('1494-A', { isDefault: true })).status).toBe(200);
    expect((await gift('14904')).json().data).toMatchObject({ saleWarehouse: '1494-A', saleWarehouseIssue: null });
  });

  it('§3 #14: tạo nhanh KHH + KKM + KTL cho chi nhánh chưa có kho → kho KHH vừa tạo là kho mặc định', async () => {
    const q = await call(ctx, 'POST', '/api/v1/warehouses/quick', { branchCode: '14905', typeCodes: ['KHH', 'KKM', 'KTL'] });
    expect(q.status, JSON.stringify(q.body)).toBe(200);
    expect(q.body.data).toMatchObject({ created: ['14905-KHH', '14905-KKM', '14905-KTL'], defaultCode: '14905-KHH' });
    const ws = await list('14905');
    expect(ws.filter((w) => w.isDefault).map((w) => w.code)).toEqual(['14905-KHH']);
  });

  it('§3 #15: tạo nhanh KKM + KTL khi chi nhánh có 1 kho KHH không mặc định → chặn, không tạo kho nào', async () => {
    expect((await wh({ code: '1496-BAN', branchCode: '14906', name: 'Kho bán 14906' })).status).toBe(201);
    const q = await call(ctx, 'POST', '/api/v1/warehouses/quick', { branchCode: '14906', typeCodes: ['KKM', 'KTL'] });
    expect(q.status, JSON.stringify(q.body)).toBe(400);
    expect(q.body.error.message).toContain('Chi nhánh 14906 sẽ có 3 kho đang dùng');
    expect((await list('14906')).map((w) => w.code)).toEqual(['1496-BAN']);
  });
});
