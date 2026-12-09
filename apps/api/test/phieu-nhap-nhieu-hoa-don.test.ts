// [2026-11-21 Nguyễn Văn Thủy] Phiếu nhập nhiều hoá đơn + đơn giao nhiều chi nhánh (docs/nghiep-vu/27) — qua API thật (đóng góp)
/**
 * 1. (07/12/2026) Một phiếu một hoá đơn gốc: 2 hoá đơn gốc trên một phiếu bị chặn (invoice_one); tách 2 phiếu thì mỗi phiếu ghi đúng hoá đơn thuế của nó.
 * 2. Hoá đơn chỉ 9 Thùng → lệch SL thực nhận ↔ hoá đơn: chặn duyệt (inv_qty_diff), Duyệt ngoại lệ được.
 * 3. Hoá đơn thứ hai chưa có ở MH22 → chặn (inv_split_unknown), không cho duyệt ngoại lệ.
 * 4. (07/12/2026) Đơn đặt một chi nhánh nhận: phiếu nhập vượt SL còn lại của đơn thì báo.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx, khaiKho } from './helpers.js';

let t: TestCtx;
let tid: string;
type Check = { code: string; level: string; text: string; blocking?: boolean };
const NCC = 'NCC-NHD';
const SKU = 'NHD-A';
const U = [{ unit: 'Lon', ratio: 1, isDefault: true }, { unit: 'Thùng', ratio: 24, isPurchaseDefault: true }];
const hd = (no: string, thung: number) => ({
  partnerCode: NCC, form: '1', series: 'C26TNH', no, date: '2026-11-10', sellerTaxCode: '0109999999', totalBeforeTax: thung * 100_000, totalTax: thung * 8_000, total: thung * 108_000, source: 'excel',
  lines: [{ nccSku: 'A', nccName: 'Hang A', nccUnit: 'THUNG', qty: thung, price: 100_000, amount: thung * 100_000, taxRate: 8, taxAmount: thung * 8_000, sku: SKU, unit: 'Thùng', matchSource: 'manual' }],
});
const phieu = (invoices: { no: string }[], qty = 10, extra: Record<string, unknown> = {}) => ({
  kind: 'receipt', outsideOrder: { reason: 'Phép thử nhiều hoá đơn' }, docDate: '2026-11-10', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false,
  invoices: invoices.map((i) => ({ no: i.no, serial: 'C26TNH', date: '2026-11-10' })),
  lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng A', unit: 'Thùng', qty, price: 100_000, taxCode: 'V08', lineType: 'buy' }], ...extra,
});

beforeAll(async () => {
  t = await setupTenant();
  await khaiKho(t); // hàng hoá bắt buộc phân kho (09/12)
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC nhiều hoá đơn', kind: 'supplier' });
  await call(t, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 02' });
  await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=true`, { name: 'Hàng A', unit: 'Lon', taxInCode: 'V08', units: U });
  for (const [no, n] of [['N1', 6], ['N2', 4], ['N3', 5], ['N4', 4]] as const) expect((await call(t, 'POST', '/api/v1/purchase/invoices', hd(no, n))).status).toBe(201);
}, 90_000);
afterAll(async () => { await t.app.close(); });

// [2026-12-07 11:40 PM Nguyễn Văn Thủy] VD — đổi quy tắc: MỘT phiếu nhập MỘT hoá đơn gốc (hoá đơn = chứng từ con của phiếu ở HT18).
// NCC tách hoá đơn → tách phiếu nhập; hoá đơn thứ hai chỉ được khi là hoá đơn điều chỉnh (adjusts) (đóng góp)
describe('Phiếu nhập — một hoá đơn', () => {
  it('2 hoá đơn gốc trên một phiếu: chặn invoice_one; tách 2 phiếu mỗi phiếu một hoá đơn thì duyệt được', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/analyze', phieu([{ no: 'N1' }, { no: 'N2' }]));
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect((r.body.data.checks as Check[]).find((c) => c.code === 'invoice_one')?.blocking).toBe(true);
    for (const [no, n] of [['N1', 6], ['N2', 4]] as const) {
      const p = await call(t, 'POST', '/api/v1/purchase/documents', phieu([{ no }], n));
      expect(p.status, JSON.stringify(p.body)).toBe(201);
      expect((p.body.data.checks as Check[]).some((c) => c.code === 'inv_qty_match')).toBe(true);
      const ap = await call(t, 'POST', `/api/v1/purchase/documents/${p.body.data.id}/approve`, {});
      expect(ap.status, JSON.stringify(ap.body).slice(0, 400)).toBe(200);
    }
    const tax = (await sql<{ invoice_no: string; amount: string }>`SELECT i.invoice_no, SUM(l.amount_before_tax)::text AS amount FROM tax_invoices i JOIN tax_invoice_lines l ON l.tax_invoice_id = i.id
      WHERE i.tenant_id = ${tid} AND i.invoice_no IN ('N1', 'N2') GROUP BY i.invoice_no ORDER BY i.invoice_no`.execute(db)).rows;
    expect(tax.map((x) => [x.invoice_no, Number(x.amount)])).toEqual([['N1', 600_000], ['N2', 400_000]]);
  });

  it('lệch SL thực nhận ↔ hoá đơn: chặn duyệt, Duyệt ngoại lệ được', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', phieu([{ no: 'N3' }], 6));
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const c = (r.body.data.checks as Check[]).find((x) => x.code === 'inv_qty_diff');
    expect(c?.blocking).toBe(true);
    expect(c?.text).toContain('thực nhận 144, hoá đơn 120');
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`, {})).status).toBe(409);
    const ov = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/override`, { reason: 'NCC giao bù hoá đơn 1 Thùng sau' });
    expect(ov.status, JSON.stringify(ov.body)).toBe(200);
    expect(ov.body.data.status).toBe('approved');
  });

  it('hoá đơn thứ hai là hoá đơn điều chỉnh (adjusts) thì không bị chặn invoice_one', async () => {
    const body = phieu([{ no: 'N4' }], 4);
    const r = await call(t, 'POST', '/api/v1/purchase/analyze', { ...body, invoices: [...(body.invoices as object[]), { no: 'N9', serial: 'C26TNH', date: '2026-11-12', adjusts: 'C26TNH-N4' }] });
    expect(((r.body.data.checks ?? []) as Check[]).some((c) => c.code === 'invoice_one')).toBe(false);
  });

  it('ghi hai lần cùng một hoá đơn trên phiếu bị từ chối', async () => {
    expect((await call(t, 'POST', '/api/v1/purchase/documents', phieu([{ no: 'N1' }, { no: 'N1' }]))).status).toBe(400);
  });
});

// [2026-12-07 11:55 PM Nguyễn Văn Thủy] VD — đơn đặt chỉ MỘT chi nhánh nhận (b40cbed4): bỏ đơn giao nhiều chi nhánh từng dòng; phiếu nhập đối chiếu SL còn
// lại của đơn ở chi nhánh nhận của đơn (đóng góp)
describe('Đơn đặt một chi nhánh nhận — phiếu nhập đối chiếu SL còn lại', () => {
  it('đơn chi nhánh CN02 đặt 3 Thùng: phiếu nhập 5 Thùng báo vượt (còn 3), nhập 3 Thùng thì hết báo; dòng gửi chi nhánh riêng bị bỏ', async () => {
    const order = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'order', docDate: '2026-11-10', branchCode: 'CN02', partnerCode: NCC, priceIncludesVat: false, invoicePlan: { mode: 'later', days: 5, from: 'order' },
      lines: [{ lineKey: 'b', sku: SKU, name: 'Hàng A', unit: 'Thùng', qty: 3, price: 100_000, taxCode: 'V08', lineType: 'buy', branchCode: 'CN01' }],
    });
    expect(order.status, JSON.stringify(order.body)).toBe(201);
    expect(order.body.data.invoicePlan).toEqual({ mode: 'later', days: 5, from: 'order' });
    expect(order.body.data.lines[0].branchCode).toBeUndefined();
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${order.body.data.id}/approve`, {})).status).toBe(200);
    const rec = { kind: 'receipt', docDate: '2026-11-11', branchCode: 'CN02', partnerCode: NCC, priceIncludesVat: false, refIds: [order.body.data.id],
      lines: [{ lineKey: 'r', sku: SKU, name: 'Hàng A', unit: 'Thùng', qty: 5, price: 100_000, taxCode: 'V08', lineType: 'buy' }] };
    const checks = (await call(t, 'POST', '/api/v1/purchase/analyze', rec)).body.data.checks as Check[];
    expect(checks.find((c) => c.code === 'po_over')?.text, JSON.stringify(checks.map((c) => c.code))).toContain('còn 3 Thùng');
    const ok = (await call(t, 'POST', '/api/v1/purchase/analyze', { ...rec, lines: [{ ...rec.lines[0], qty: 3 }] })).body.data.checks as Check[];
    expect(ok.some((c) => c.code === 'po_over')).toBe(false);
  });

  it('đơn đã có phiếu nhập: không mở lại đơn được, báo rõ phiếu nhập nào', async () => {
    const order = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'order', docDate: '2026-11-10', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false,
      lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng A', unit: 'Thùng', qty: 2, price: 100_000, taxCode: 'V08', lineType: 'buy' }],
    });
    const id = order.body.data.id;
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {})).status).toBe(200);
    const pn = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', docDate: '2026-11-11', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, refIds: [id],
      lines: [{ lineKey: 'r', sku: SKU, name: 'Hàng A', unit: 'Thùng', qty: 2, price: 100_000, taxCode: 'V08', lineType: 'buy' }] });
    expect(pn.status, JSON.stringify(pn.body)).toBe(201);
    const r = await call(t, 'POST', `/api/v1/purchase/documents/${id}/unapprove`, { reason: 'Mở lại đơn: thử' });
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain('không mở lại đơn');
    expect(JSON.stringify(r.body)).toContain(pn.body.data.docNo);
  });
});
