// [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước G — tình huống motamuahang theo LUỒNG MỚI (đi đúng lối người dùng, mỗi lối kiểm chứng từ con,
//   bút toán, công nợ). Mua dịch vụ có hoá đơn theo dòng, trả lại Thu tiền: xem mua-dich-vu.test.ts (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let tid = '';
const NCC = 'NCC-LM', XE = 'NCC-XE';
beforeAll(async () => {
  t = await setupTenant();
  const s = await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#' });
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  await call(t, 'PUT', '/api/v1/catalog/products/LM1?new=1', { name: 'Sữa thử luồng mới', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC luồng mới', kind: 'supplier', taxCode: '0109000001' });
  await call(t, 'PUT', `/api/v1/partners/${XE}`, { name: 'Nhà xe thử', kind: 'supplier', taxCode: '0109000002' });
  tid = (await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${t.tenantCode}`.execute(db)).rows[0]!.id;
}, 90_000);
afterAll(async () => { await t.app.close(); });

const phieuNhap = async (o: Record<string, unknown> = {}) => {
  const r = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', outsideOrder: { reason: 'Phép thử' }, docDate: '2026-10-20', branchCode: 'CN-NA', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {},
    lines: [{ lineKey: 'a', sku: 'LM1', name: 'x', unit: 'Hộp', qty: 10, price: 100_000, taxCode: 'V08', lineType: 'buy' }], ...o });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data as { id: string; docNo: string };
};
const duyet = async (id: string) => { const a = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`); expect(a.status, JSON.stringify(a.body)).toBe(200); return a.body.data; };
const dv = (o: Record<string, unknown>) => ({ lineKey: String(Math.random()), sku: '', unit: '', qty: 1, lineType: 'buy', ...o });
/** Giá trị kho (Nợ 156*) của mã LM1 theo các chứng từ kế toán của tenant. */
const giaTriKho = async () => Number((await sql<{ v: string }>`SELECT COALESCE(SUM(l.debit - l.credit), 0)::text AS v FROM ledger_lines l
  WHERE l.tenant_id = ${tid} AND l.account_code LIKE '156%'`.execute(db)).rows[0]!.v);

describe('Luồng mới — hàng về trước, hoá đơn về sau (Nhận hoá đơn ở hoá đơn đầu vào)', () => {
  it('phiếu nhập Nhận hoá đơn sau đã ghi sổ → hoá đơn về → Nhận hoá đơn: phiếu có phiên bản mới mang hoá đơn, sổ hoá đơn có hoá đơn, MH22 Đã lập', async () => {
    const pn = await phieuNhap({ invoicePlan: { mode: 'later' } });
    await duyet(pn.id);
    const hd = await call(t, 'POST', '/api/v1/purchase/invoices', { partnerCode: NCC, form: '1', series: 'C26TLM', no: '0000777', date: '2026-10-28', sellerTaxCode: '0109000001',
      totalBeforeTax: 1_000_000, totalTax: 80_000, total: 1_080_000, source: 'excel', lines: [{ nccName: 'Sữa thử', nccUnit: 'Hộp', qty: 10, price: 100_000, amount: 1_000_000, taxRate: 8, taxAmount: 80_000, sku: 'LM1', unit: 'Hộp' }] });
    expect(hd.status, JSON.stringify(hd.body)).toBe(201);
    const truoc = (await call(t, 'GET', `/api/v1/purchase/invoices?partnerCode=${NCC}`)).body.data.find((x: { no: string }) => x.no === '0000777');
    expect(truoc.daLap).toBe(false);
    const g = await call(t, 'POST', `/api/v1/purchase/documents/${pn.id}/attach-invoice`, { invoiceId: hd.body.data.id });
    expect(g.status, JSON.stringify(g.body)).toBe(200);
    expect(g.body.data.status).toBe('approved');
    expect(g.body.data.revision).toBeGreaterThan(1);
    expect((g.body.data.invoices ?? []).map((i: { no: string }) => i.no)).toEqual(['0000777']);
    const so = (await sql<{ n: string }>`SELECT count(*)::text AS n FROM tax_invoices WHERE tenant_id = ${tid} AND direction = 'input' AND ltrim(invoice_no, '0') = '777'`.execute(db)).rows[0]!.n;
    expect(Number(so)).toBe(1);
    const sau = (await call(t, 'GET', `/api/v1/purchase/invoices?partnerCode=${NCC}`)).body.data.find((x: { no: string }) => x.no === '0000777');
    expect(sau.daLap).toBe(true);
    expect(sau.receipts.map((x: { id: string }) => x.id)).toEqual([pn.id]);
  });
});

describe('Luồng mới — TH21 cước vận chuyển: ba lối, cùng một chứng từ Mua dịch vụ ☑ Là chi phí mua hàng', () => {
  it('(a, b) từ phiếu nhập "+ Thêm chi phí mua hàng": NCC nhà xe khác NCC hàng; ghi sổ cộng đúng cước vào giá kho', async () => {
    const pn = await phieuNhap();
    await duyet(pn.id);
    const truoc = await giaTriKho();
    const cp = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'cost', docDate: '2026-10-21', branchCode: 'CN-NA', partnerCode: XE, priceIncludesVat: false, purchaseCost: true, refIds: [pn.id],
      lines: [dv({ name: 'Cước vận chuyển', price: 150_000, taxCode: 'V08', invoice: { no: '55', serial: 'C26TXE', date: '2026-10-21' } })] });
    expect(cp.status, JSON.stringify(cp.body)).toBe(201);
    await duyet(cp.body.data.id);
    expect(await giaTriKho() - truoc).toBe(150_000);
    // Công nợ cước ghi cho nhà xe, không lẫn vào NCC hàng.
    const no = (await sql<{ code: string; v: string }>`SELECT p.code, SUM(i.amount)::text AS v FROM debt_items i JOIN partners p ON p.id = i.partner_id JOIN accounting_events e ON e.id = i.event_id
      WHERE i.tenant_id = ${tid} AND e.doc_no = ${cp.body.data.docNo} AND i.side = 'credit' GROUP BY p.code`.execute(db)).rows;
    expect(no.map((x) => [x.code, Number(x.v)])).toEqual([[XE, 162_000]]);
  });

  // [2026-12-14 04:00 PM Nguyễn Văn Thủy] UXMH — theo luồng chốt 13/12: chứng từ chi phí GHI SỔ ĐỘC LẬP (vào TK chi phí); hàng về thì từ phiếu nhập chọn chứng từ chi phí:
  //   bỏ ghi sổ → gắn phiếu nhập (loại cũ: refIds) → ghi sổ lại, chi phí chuyển vào giá nhập (như ChiPhiMuaHang.ganNhieu) (đóng góp)
  it('(c) hoá đơn cước về trước: chi phí ghi sổ độc lập → hàng về, bỏ ghi, gắn phiếu nhập, ghi lại → vào giá nhập', async () => {
    const cp = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'cost', docDate: '2026-10-22', branchCode: 'CN-NA', partnerCode: XE, priceIncludesVat: false, purchaseCost: true,
      lines: [dv({ name: 'Cước vận chuyển lô sau', price: 90_000, taxCode: 'V08' })] });
    expect(cp.status, JSON.stringify(cp.body)).toBe(201);
    await duyet(cp.body.data.id);
    const pn = await phieuNhap({ docDate: '2026-10-23' });
    await duyet(pn.id);
    const truoc = await giaTriKho();
    const bo = await call(t, 'POST', `/api/v1/purchase/documents/${cp.body.data.id}/unapprove`, { reason: 'Phân bổ vào phiếu nhập' });
    expect(bo.status, JSON.stringify(bo.body)).toBe(200);
    const cur = (await call(t, 'GET', `/api/v1/purchase/documents/${cp.body.data.id}`)).body.data.doc;
    const gan = await call(t, 'PUT', `/api/v1/purchase/documents/${cp.body.data.id}`, { ...cur, status: 'draft', refIds: [pn.id] });
    expect(gan.status, JSON.stringify(gan.body)).toBe(200);
    await duyet(cp.body.data.id);
    expect(await giaTriKho() - truoc).toBe(90_000);
  });
});
