/**
 * [2026-12-04 07:55 PM Nguyễn Văn Thủy] HD — hàng NCC chưa ghép mã nhập kho ngay, không tạo mặt hàng DM10 (0204, docs/nghiep-vu/39 § 6) (đóng góp)
 *   1. Hoá đơn 2 dòng chưa ghép → mã tạm; phiếu nhập duyệt được; DM10 không thêm dòng; sổ kho gắn định danh; sổ cái đủ tiền.
 *   2. Hoá đơn sau cùng NCC, cùng mã hàng NCC (cùng ĐVT) → cùng mã tạm; khác ĐVT → mã tạm khác.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let tid = '';
const NCC = 'NCC-TAM';
const line = (o: Record<string, unknown> = {}) => ({ nccSku: 'VD-CB800', nccName: 'Sữa bột Colosbaby Gold 800g', nccUnit: 'Thùng', qty: 2, price: 4_000_000, amount: 8_000_000, taxRate: 8, taxAmount: 640_000, ...o });
const inv = (no: string, lines: Record<string, unknown>[]) => {
  const before = lines.reduce((s, l) => s + Number(l.amount ?? 0), 0), tax = lines.reduce((s, l) => s + Number(l.taxAmount ?? 0), 0);
  return { partnerCode: NCC, form: '1', series: 'C26TAM', no, date: '2026-10-20', sellerTaxCode: '0109999999', totalBeforeTax: before, totalTax: tax, total: before + tax, source: 'excel', lines };
};
const ghiHoaDon = async (no: string, lines: Record<string, unknown>[]) => {
  const r = await call(t, 'POST', '/api/v1/purchase/invoices', inv(no, lines));
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return String(r.body.data.id);
};
const maTam = async (id: string) => {
  const r = await call(t, 'POST', `/api/v1/purchase/invoices/${id}/ma-tam`, {});
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data as Record<string, string>;
};
const soMatHang = async () => Number((await sql<{ n: string }>`SELECT count(*)::text AS n FROM products WHERE tenant_id = ${tid}::bigint`.execute(db)).rows[0]!.n);

beforeAll(async () => {
  t = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thử hàng chưa ghép', kind: 'supplier' });
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('Hàng NCC chưa ghép mã', () => {
  it('nhập kho theo mã tạm: duyệt ghi sổ được, không tạo mặt hàng DM10', async () => {
    const truoc = await soMatHang();
    const id = await ghiHoaDon('501', [line(), line({ nccSku: '', nccName: '  Sữa  nước   Vinamilk 180ml ', nccUnit: 'Thùng', qty: 1, price: 300_000, amount: 300_000, taxAmount: 24_000 })]);
    const m = await maTam(id);
    expect(Object.values(m)).toHaveLength(2);
    for (const c of Object.values(m)) expect(c).toMatch(/^~\d{6}$/);
    const lines = [
      { lineKey: 'a', sku: m['1'], name: 'Sữa bột Colosbaby Gold 800g', unit: 'Thùng', qty: 2, price: 4_000_000, taxCode: '8', lineType: 'buy' },
      { lineKey: 'b', sku: m['2'], name: 'Sữa nước Vinamilk 180ml', unit: 'Thùng', qty: 1, price: 300_000, taxCode: '8', lineType: 'buy' },
    ];
    const s = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'receipt', docDate: '2026-10-20', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {},
      invoice: { no: '501', date: '2026-10-20' }, outsideOrder: { reason: 'Nhập theo hoá đơn NCC số 501' }, lines,
    });
    expect(s.status, JSON.stringify(s.body)).toBe(201);
    const docId = String(s.body.data.id);
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${docId}/submit`, {})).status).toBe(200);
    const a = await call(t, 'POST', `/api/v1/purchase/documents/${docId}/approve`, {});
    expect(a.status, JSON.stringify(a.body).slice(0, 800)).toBe(200);

    expect(await soMatHang()).toBe(truoc);
    const mv = await sql<{ sku: string; qty: string; item_id: string | null }>`SELECT sku, qty::text, item_id FROM inventory_movements WHERE tenant_id = ${tid}::bigint AND sku LIKE '~%' ORDER BY sku`.execute(db);
    expect(mv.rows.map((r) => [r.sku, Number(r.qty)])).toEqual([[m['1'], 2], [m['2'], 1]]);
    expect(mv.rows.every((r) => r.item_id)).toBe(true);
    const so = await sql<{ debit: string; credit: string }>`SELECT sum(l.debit)::text AS debit, sum(l.credit)::text AS credit FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
      WHERE e.tenant_id = ${tid}::bigint AND e.doc_no = ${String(s.body.data.docNo)}`.execute(db);
    expect(Number(so.rows[0]!.debit)).toBe(8_300_000 + 664_000);
    expect(Number(so.rows[0]!.credit)).toBe(8_300_000 + 664_000);
  }, 60_000);

  it('cùng NCC, cùng mã hàng NCC + ĐVT → cùng mã tạm; tên chuẩn hoá; khác ĐVT → mã khác', async () => {
    const a = await maTam(await ghiHoaDon('502', [line()]));
    const b = await maTam(await ghiHoaDon('503', [line({ nccName: 'tên khác vẫn cùng mã NCC' })]));
    const c = await maTam(await ghiHoaDon('504', [line({ nccSku: '', nccName: 'sữa nước vinamilk 180ml', nccUnit: 'thùng', qty: 1, price: 300_000, amount: 300_000, taxAmount: 24_000 })]));
    const d = await maTam(await ghiHoaDon('505', [line({ nccUnit: 'Lon', qty: 24, price: 160_000, amount: 3_840_000, taxAmount: 307_200 })]));
    expect(a['1']).toBe(b['1']);
    const truoc = await sql<{ code: string }>`SELECT code FROM supplier_items WHERE tenant_id = ${tid}::bigint AND ncc_sku = '' `.execute(db);
    expect(truoc.rows.map((r) => r.code)).toEqual([c['1']]);
    expect(d['1']).not.toBe(a['1']);
  }, 60_000);
});
