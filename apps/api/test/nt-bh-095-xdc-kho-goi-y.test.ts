// [2026-12-07 09:05 AM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-095: ô kho gợi ý khi mở form xuất điều chỉnh theo quy tắc kho bán (đóng góp)
/**
 * NT-BH-095 §3 — `GET /api/v1/m/xuat-dieu-chinh/danh-muc?branchCode=` trả `defaultWarehouse` theo `saleWarehouse` (như kiểm tồn NT-BH-093):
 *   CN02: kho mặc định CN02-K1 + kho quà CN02-KKM → CN02-K1.
 *   CN03: hai kho không mặc định (kho quà CN03-AKM xếp trước) → null, danh sách vẫn đủ hai kho.
 *   CN04: một kho, không cờ mặc định → CN04-K1.
 *   CN05: chưa có kho → null.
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

const XDC_DIR = fileURLToPath(new URL('../../../modules/xuat-dieu-chinh/', import.meta.url));
const HAS = existsSync(path.join(XDC_DIR, 'bizcity.module.json'));
const XDC_READS = ['bizcity_read.branches', 'bizcity_read.warehouses', 'bizcity_read.products', 'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand',
  'bizcity_read.tax_codes', 'bizcity_read.partners', 'bizcity_read.monthly_unit_costs'];
const XDC = '/api/v1/m/xuat-dieu-chinh';

type DanhMuc = { warehouses: { code: string; isDefault: boolean; isPromo: boolean }[]; defaultWarehouse: string | null };

describe.skipIf(!HAS)('NT-BH-095 — xuất điều chỉnh: ô kho gợi ý theo quy tắc kho bán', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  const wh = async (code: string, branchCode: string, extra: Record<string, unknown> = {}) =>
    expect((await call(ctx, 'POST', '/api/v1/warehouses', { code, branchCode, name: code, ...extra })).status).toBe(201);
  const danhMuc = async (branch: string): Promise<DanhMuc> => {
    const r = await app.inject({ method: 'GET', url: `${XDC}/danh-muc?branchCode=${branch}`, headers: { authorization: `Bearer ${ctx.token}` } });
    expect(r.statusCode, r.body.slice(0, 600)).toBe(200);
    return r.json().data as DanhMuc;
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('xuat-dieu-chinh', path.join(XDC_DIR, 'migrations'), { reads: XDC_READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-095', trx as never); });
    app = await buildApp();
    for (const code of ['CN02', 'CN03', 'CN04', 'CN05']) expect((await call(ctx, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}` })).status).toBe(201);
    await wh('CN02-K1', 'CN02', { isDefault: true });
    await wh('CN02-KKM', 'CN02', { isPromo: true, typeCode: 'KKM' });
    await wh('CN03-K1', 'CN03');
    // [2026-12-26 10:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-149: DM12 không còn cho lưu chi nhánh 2 kho đang dùng mà không có kho mặc định → dữ liệu cũ dựng thẳng (đóng góp)
    await sql`INSERT INTO warehouses (tenant_id, code, branch_id, name, type_code, is_promo)
               SELECT b.tenant_id, 'CN03-AKM', b.id, 'CN03-AKM', 'KKM', true FROM branches b JOIN tenants t ON t.id = b.tenant_id
                WHERE t.code = ${ctx.tenantCode} AND b.code = 'CN03'`.execute(db);
    await wh('CN04-K1', 'CN04');
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('§3.1 chi nhánh có kho mặc định → gợi ý kho mặc định (không phải kho quà)', async () => {
    expect((await danhMuc('CN02')).defaultWarehouse).toBe('CN02-K1');
  });

  it('§3.2 nhiều kho, không kho mặc định, kho quà xếp đầu → ô kho trống; danh sách vẫn đủ hai kho', async () => {
    const d = await danhMuc('CN03');
    expect(d.warehouses[0]).toMatchObject({ code: 'CN03-AKM', isPromo: true }); // bản cũ lấy kho này
    expect(d.warehouses.map((w) => w.code).sort()).toEqual(['CN03-AKM', 'CN03-K1']);
    expect(d.defaultWarehouse).toBeNull();
  });

  it('§3.3 một kho, không cờ mặc định → gợi ý kho đó', async () => {
    expect((await danhMuc('CN04')).defaultWarehouse).toBe('CN04-K1');
  });

  it('§3.4 chi nhánh chưa có kho → ô kho trống', async () => {
    const d = await danhMuc('CN05');
    expect(d).toMatchObject({ warehouses: [], defaultWarehouse: null });
  });
});
