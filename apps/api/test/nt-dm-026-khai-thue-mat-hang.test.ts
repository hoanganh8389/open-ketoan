// [2026-12-14 10:53 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: ô Khai thuế trên mặt hàng (tích = khai thuế, bỏ tích = không khai thuế) (đóng góp)
/**
 *   - mặc định: mặt hàng mới / dữ liệu cũ là Khai thuế (cột NOT NULL DEFAULT true);
 *   - form DM10 tích / bỏ tích, không gửi thì giữ nguyên; lưới DM10 và luồng kéo danh mục mang declareTax;
 *   - mã đuôi Z (Nội bộ, không gửi thuế) luôn Không khai thuế; đổi mã Z → mã thường thì trở lại Khai thuế;
 *   - bỏ tích Khai thuế KHÔNG đổi send_to_tax (máy bán, hoá đơn giữ hành vi cũ ở bước này);
 *   - nhập Excel cột Khai thuế: Có / Không, trống giữ nguyên, chữ lạ báo lỗi, mã Z ghi Có báo lỗi.
 * Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let tenantId = '';
const us = [{ unit: 'Hộp', ratio: 1, isDefault: true }];
const ack = { warnAck: { reason: 'thử ô khai thuế', codes: ['ITEM-HINT-001', 'ITEM-HINT-003'] } };
const putProduct = (sku: string, body: Record<string, unknown>, isNew = false) =>
  call(t, 'PUT', `/api/v1/catalog/products/${sku}${isNew ? '?new=1' : ''}`, { ...ack, ...body });
const detail = async (sku: string) => (await call(t, 'GET', `/api/v1/catalog/products/${sku}`)).body.data as { declareTax: boolean; sendToTax: boolean };
const cot = async (sku: string) => (await sql<{ d: boolean; s: boolean }>`SELECT declare_tax AS d, send_to_tax AS s FROM products WHERE tenant_id = ${tenantId} AND sku = ${sku}`.execute(db)).rows[0];

beforeAll(async () => {
  t = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
  for (const sku of ['KT-01', 'KT-02', 'KT-03']) {
    const p = await putProduct(sku, { name: `Hàng khai thuế ${sku}`, unit: 'Hộp', taxOutCode: 'R08', taxInCode: 'V08', units: us }, true);
    expect(p.status, JSON.stringify(p.body)).toBe(200);
  }
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('NT-DM-026 — mặc định giữ hành vi cũ', () => {
  it('cột products.declare_tax NOT NULL mặc định true; mặt hàng mới không gửi ô thì là Khai thuế', async () => {
    const c = await sql<{ is_nullable: string; column_default: string }>`
      SELECT is_nullable, column_default FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'declare_tax'`.execute(db);
    expect(c.rows[0]).toEqual({ is_nullable: 'NO', column_default: 'true' });
    expect(await detail('KT-01')).toMatchObject({ declareTax: true, sendToTax: true });
    // Mặt hàng ghi thẳng vào CSDL (như dữ liệu cũ / nguồn khác) cũng là Khai thuế
    await sql`INSERT INTO products (tenant_id, sku, name, unit) VALUES (${tenantId}, 'KT-CU', 'Hàng cũ', 'Hộp')`.execute(db);
    expect(await cot('KT-CU')).toEqual({ d: true, s: true });
  });
});

describe('NT-DM-026 — tích / bỏ tích ở form DM10', () => {
  it('bỏ tích → Không khai thuế; không gửi ô → giữ nguyên; tích lại → Khai thuế; send_to_tax không đổi', async () => {
    expect((await putProduct('KT-02', { declareTax: false })).status).toBe(200);
    expect(await detail('KT-02')).toMatchObject({ declareTax: false, sendToTax: true });
    // Sửa ô khác, không gửi declareTax → giữ Không khai thuế
    expect((await putProduct('KT-02', { name: 'Hàng khai thuế KT-02 sửa tên' })).status).toBe(200);
    expect((await detail('KT-02')).declareTax).toBe(false);
    // Lưới DM10 và luồng kéo danh mục mang ô này
    const ds = await call(t, 'GET', '/api/v1/products?search=KT-&pageSize=50');
    const luoi = Object.fromEntries((ds.body.data as { sku: string; declareTax: boolean }[]).map((x) => [x.sku, x.declareTax]));
    expect(luoi).toMatchObject({ 'KT-01': true, 'KT-02': false, 'KT-03': true });
    const feed = await call(t, 'GET', '/api/v1/catalog/feed/products?limit=5000');
    const f = Object.fromEntries((feed.body.data.items as { sku: string; declareTax: boolean; sendToTax: boolean }[]).map((x) => [x.sku, [x.declareTax, x.sendToTax]]));
    expect(f['KT-02']).toEqual([false, true]);
    expect(f['KT-01']).toEqual([true, true]);
    // Tích lại
    expect((await putProduct('KT-02', { declareTax: true })).status).toBe(200);
    expect((await detail('KT-02')).declareTax).toBe(true);
    // Sai kiểu → 400
    expect((await putProduct('KT-02', { declareTax: 'co' })).status).toBe(400);
  });

  it('nhật ký sửa mặt hàng ghi ô Khai thuế', async () => {
    await putProduct('KT-03', { declareTax: false });
    const a = await sql<{ after_data: { input?: { declareTax?: boolean } } }>`
      SELECT after_data FROM audit_logs WHERE tenant_id = ${tenantId} AND object_type = 'catalog_product' AND object_id = 'KT-03' ORDER BY id DESC LIMIT 1`.execute(db);
    expect(a.rows[0]?.after_data.input?.declareTax, JSON.stringify(a.rows)).toBe(false);
    await putProduct('KT-03', { declareTax: true });
  });
});

describe('NT-DM-026 — mã đuôi Z (Nội bộ) luôn Không khai thuế', () => {
  it('tạo mã Z gửi Khai thuế vẫn là Không; đổi mã Z → mã thường trở lại Khai thuế; mã thường → Z thành Không', async () => {
    expect((await putProduct('KT-09Z', { name: 'Quà nội bộ KT', unit: 'Hộp', taxOutCode: 'R08', units: us, declareTax: true }, true)).status).toBe(200);
    expect(await cot('KT-09Z')).toEqual({ d: false, s: false });
    expect((await putProduct('KT-09Z', { declareTax: true })).status).toBe(200);
    expect((await detail('KT-09Z')).declareTax).toBe(false);
    // Z → mã thường
    expect((await call(t, 'POST', '/api/v1/items/rename-code', { sku: 'KT-09Z', newSku: 'KT-09', reason: 'thử bỏ đuôi Z' })).status).toBe(200);
    expect(await cot('KT-09')).toEqual({ d: true, s: true });
    // mã thường → Z
    // (mã cũ đã bỏ không dùng lại được: đổi sang mã Z mới)
    const z = await call(t, 'POST', '/api/v1/items/rename-code', { sku: 'KT-09', newSku: 'KT-08Z', reason: 'thử thêm đuôi Z' });
    expect(z.status, JSON.stringify(z.body)).toBe(200);
    expect(await cot('KT-08Z')).toEqual({ d: false, s: false });
    // CSDL ép kể cả ghi thẳng
    await sql`UPDATE products SET declare_tax = true WHERE tenant_id = ${tenantId} AND sku = 'KT-08Z'`.execute(db);
    expect((await cot('KT-08Z'))?.d).toBe(false);
  });
});
