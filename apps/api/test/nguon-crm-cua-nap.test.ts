// [2027-01-02 01:21 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — CRM-01, 06, 07, 08 phần cửa nạp: cần các lời gọi cổng ở documents/document.service.ts
/**
 * Tách khỏi nguon-crm-cong.test.ts vì các ca này chỉ đạt khi cửa nạp gọi cổng của nguồn TRƯỚC bước tìm khách và TRƯỚC chế độ duyệt,
 * trả mã chờ trong kết quả và huỷ theo luật của nguồn.
 */
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '@bizcity/platform/db/client';
import { registerHeldSourceWindows } from '@ketoan/kernel/modules/store-day/sources';
import { lockDay } from '@ketoan/kernel/modules/store-day/gate';
import { readDay, saveDay } from '@ketoan/kernel/modules/store-day/day';
import { grantTransfer, runTransfer } from '@ketoan/kernel/modules/store-day/transfer';
import { db } from '../src/db/client.js';
import { call, saleDoc, setupTenant, type TestCtx } from './helpers.js';
import { chuanBi, ev, so, tenantIdOf } from './bl-30-khung.js';

const D5 = '2026-10-05';
const don = (ma: string, o: Record<string, unknown> = {}) => saleDoc({ sourceSystem: 'cake', docKey: `cake.order:${ma}`, docNo: `CO${ma}`, docDate: D5, invoice: undefined, payments: [],
  partner: { code: 'KHCAKE1', name: 'Khách đơn online' }, lines: [{ lineKey: 'l1', sku: 'SUA01', name: 'Sữa bột 900g', unit: 'Hộp', qty: 1, amountBeforeTax: 300000, taxCode: 'R08', taxAmount: 24000 }],
  totals: { beforeTax: 300000, tax: 24000, total: 324000 }, ...o });
const thu = (ma: string) => ({ docType: 'customer_payment', sourceSystem: 'cake', docKey: `cake.receipt:${ma}`, version: 1, branchCode: 'CN01', docNo: `CR${ma}`, docDate: D5, partner: { code: 'KHCAKE1', name: 'Khách đơn online' }, methodCode: 'TM',
  lines: [{ lineKey: 'l1', amount: 324000, invoiceDocKey: 'cake.order:A' }], totals: { total: 324000 } });
const nhan = (c: TestCtx, doc: unknown) => call(c, 'POST', '/api/v1/documents', doc);
const auth = (tenantId: string) => ({ tenantId, actor: 'user:dong-ngay', actorName: 'Người đóng ngày (test)', kind: 'user', role: null, roles: [], permissions: new Set() }) as never;
const dongChuyen = (t: string, cn: string) => db.transaction().execute(async (x) => {
  await sql`SELECT set_config('bizcity.tenant_id', ${t}, true)`.execute(x);
  const trx = x as unknown as Db;
  const row = await lockDay(trx, t, cn, D5, 'cake'); const rec = (await readDay(trx, t, cn, D5, 'cake'))!;
  await saveDay(trx, row.id, { state: 'da-dong', rev: row.rev + 1, needsReevaluation: false, checks: rec.checks, decisions: rec.decisions });
  return runTransfer(trx, auth(t), await grantTransfer(trx, auth(t), cn, D5, 'cake'));
});
const mode = async (c: TestCtx, m: string) => expect((await call(c, 'PUT', '/api/v1/settings/posting-modes', { sale: m, customer_payment: m, sale_return: m })).status).toBe(200);
/** Hệ thống nguồn báo huỷ bằng khoá API (không phải kế toán huỷ ở ACC14). */
const nguonHuy = async (c: TestCtx, docKey: string) => (await c.app.inject({ method: 'POST', url: '/api/v1/documents/cancel', payload: { docKey, reason: 'khách trả đơn' }, headers: { 'x-api-key': c.apiKey, 'idempotency-key': `huy-${docKey}-${Date.now()}` } })).json().data;

const bat = new Set<string>(); const mo: TestCtx[] = [];
async function donVi(): Promise<{ c: TestCtx; t: string; cn01: string }> {
  const c = await setupTenant(); mo.push(c);
  const t = await tenantIdOf(c); await chuanBi(c, t); bat.add(t);
  return { c, t, cn01: (await sql<{ id: string }>`SELECT id::text AS id FROM branches WHERE tenant_id = ${t} AND code = 'CN01'`.execute(db)).rows[0]!.id };
}
beforeAll(() => registerHeldSourceWindows('cake', async (_trx, t) => (bat.has(String(t)) ? [{ branchCode: 'CN01', from: '2026-10-01', until: null }] : null)));
afterAll(async () => { registerHeldSourceWindows('cake', undefined); for (const c of mo) await c.app.close(); });

describe('NGUON-CRM cửa nạp', () => {
  it('CRM-01 chế độ duyệt: cổng xét trước, đơn và phiếu thu mang SD-HOLD; kế toán bấm duyệt không ghi được; đóng ngày thì lần chuyển ghi', async () => {
    const { c, t, cn01 } = await donVi(); await mode(c, 'approve');
    for (const d of [don('A'), thu('T')]) expect((await nhan(c, d)).body.data).toMatchObject({ status: 'pending', error: { code: 'SD-HOLD', message: expect.stringContaining('chưa đóng') } });
    const e = await ev(t, 'cake.order:A'); expect(e).toMatchObject({ status: 'pending', error_code: 'SD-HOLD' });
    expect((await call(c, 'POST', '/api/v1/documents/post', { ids: [e.id] })).body.data).toMatchObject({ posted: 0 });
    expect((await so(t)).entries).toBe(0);
    expect(await dongChuyen(t, cn01)).toMatchObject({ status: 'da-ghi-du', posted: 2 });
  });

  it('CRM-06 gửi lại đúng bản đang chờ: unchanged kèm đúng mã chờ; đã ghi sổ rồi thì không kèm', async () => {
    const { c, t, cn01 } = await donVi();
    expect((await nhan(c, don('A'))).body.data.error.code).toBe('SD-HOLD');
    expect((await nhan(c, don('A'))).body.data).toMatchObject({ status: 'unchanged', error: { code: 'SD-HOLD' } });
    expect((await call(c, 'POST', '/api/v1/documents/batch', { documents: [don('A')] })).body.data[0]).toMatchObject({ status: 'unchanged', error: { code: 'SD-HOLD' } });
    await dongChuyen(t, cn01);
    expect((await nhan(c, don('A'))).body.data).toEqual({ docKey: 'cake.order:A', version: 1, status: 'unchanged' });
    expect((await nhan(c, don('B'))).body.data).toMatchObject({ status: 'pending', error: { code: 'SD-LATE' } });
    expect((await nhan(c, don('B'))).body.data).toMatchObject({ status: 'unchanged', error: { code: 'SD-LATE' } });
  });

  it('CRM-08 chưa bật, chế độ duyệt: vẫn 409, không lưu chứng từ, không tạo khách', async () => {
    const { c, t } = await donVi(); bat.delete(t); await mode(c, 'approve');
    const r = await nhan(c, don('A'));
    expect(r.status, JSON.stringify(r.body)).toBe(409);
    expect(r.body.error.details.retailSource).toMatchObject({ code: 'RETAIL_SOURCE_NOT_ACTIVE', reason: 'off' });
    const n = (await sql<{ d: string; p: string }>`SELECT (SELECT count(*) FROM accounting_events WHERE tenant_id = ${t})::text AS d, (SELECT count(*) FROM partners WHERE tenant_id = ${t} AND code = 'KHCAKE1')::text AS p`.execute(db)).rows[0];
    expect(n).toEqual({ d: '0', p: '0' });
    expect((await nhan(c, don('A', { docKey: 'cake.quote:1' }))).status).toBe(400);
  });

  it('nguồn huỷ: chưa từng ghi sổ thì huỷ luôn dù chế độ duyệt; đã ghi sổ thì vào Chờ huỷ dù chế độ tự động, sổ không đổi', async () => {
    const { c, t, cn01 } = await donVi(); await mode(c, 'approve');
    await nhan(c, don('A')); await nhan(c, don('B'));
    expect(await nguonHuy(c, 'cake.order:B')).toMatchObject({ cancelled: true, reversed: 0 });
    expect((await ev(t, 'cake.order:B')).status).toBe('cancelled');
    await dongChuyen(t, cn01); await mode(c, 'auto');
    const truoc = await so(t);
    const h = await nguonHuy(c, 'cake.order:A');
    expect(h).toMatchObject({ requested: true, reversed: 0 }); expect(h.cancelled).toBeUndefined();
    expect(await so(t)).toEqual(truoc);
  });
});
