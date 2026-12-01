// [2026-12-01 11:36 AM kiennt] NT-MH-038 — hoá đơn bị thay thế trên cổng thuế: không sửa / huỷ được (đóng góp)
/**
 *   - hoá đơn có data.gdt.tthai = 4 (cầu nối ghi): PUT sửa → 409 INVOICE_REPLACED; huỷ → 409; hoá đơn giữ nguyên;
 *   - hoá đơn gốc (tthai 1) vẫn sửa được như cũ.
 * Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let tenantId = '';
const NCC = 'NCC-038';
const line = { nccSku: 'X1', nccName: 'Hàng thử', nccUnit: 'Hộp', qty: 1, price: 100_000, amount: 100_000, taxRate: 8, taxAmount: 8_000 };
const inv = (no: string, tthai: number) => ({ partnerCode: NCC, form: '1', series: 'C26TYY', no, date: '2026-11-23', sellerTaxCode: '0110117032', totalBeforeTax: 100_000, totalTax: 8_000, total: 108_000, source: 'excel', lines: [line], data: { gdt: { tthai } } });

beforeAll(async () => {
  t = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC 038', kind: 'supplier' });
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('NT-MH-038 — hoá đơn bị thay thế', () => {
  it('bị thay thế: sửa / huỷ → 409, hoá đơn giữ nguyên', async () => {
    const c = await call(t, 'POST', '/api/v1/purchase/invoices', inv('10711', 4));
    expect(c.status, JSON.stringify(c.body).slice(0, 300)).toBeLessThan(300);
    const id = String(c.body.data.id);
    const s = await call(t, 'PUT', `/api/v1/purchase/invoices/${id}`, { ...inv('10711', 4), note: 'sửa thử' });
    expect(s.status).toBe(409);
    expect(JSON.stringify(s.body)).toMatch(/C26TYY-10711 có trạng thái là Hoá đơn bị thay thế/);
    const h = await call(t, 'POST', `/api/v1/purchase/invoices/${id}/cancel`, { reason: 'Huỷ thử' });
    expect(h.status).toBe(409);
    const row = (await sql<{ status: string; note: string }>`SELECT status, note FROM supplier_invoices WHERE tenant_id = ${tenantId} AND id = ${id}`.execute(db)).rows[0]!;
    expect(row.status).not.toBe('cancelled');
    expect(row.note).not.toBe('sửa thử');
  });

  it('hoá đơn gốc vẫn sửa / huỷ được', async () => {
    const c = await call(t, 'POST', '/api/v1/purchase/invoices', inv('10717', 1));
    const id = String(c.body.data.id);
    expect((await call(t, 'PUT', `/api/v1/purchase/invoices/${id}`, { ...inv('10717', 1), note: 'sửa thử' })).status).toBeLessThan(300);
    expect((await call(t, 'POST', `/api/v1/purchase/invoices/${id}/cancel`, { reason: 'Huỷ thử' })).status).toBeLessThan(300);
  });
});
