// [2026-12-07 Nguyễn Văn Thủy] VD — Mua dịch vụ theo mẫu: dòng dịch vụ + TK chi phí; "Là chi phí mua hàng" phân bổ vào phiếu nhập; thanh toán ngay (docs/nghiep-vu/42 mục 6) (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
beforeAll(async () => {
  t = await setupTenant();
  const s = await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#' });
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  await call(t, 'PUT', '/api/v1/catalog/products/DV1?new=1', { name: 'Hàng thử dịch vụ', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  await call(t, 'PUT', '/api/v1/partners/NCC-DV', { name: 'Công ty điện thử', kind: 'supplier', taxCode: '0109876543' });
}, 90_000);
afterAll(async () => { await t.app.close(); });

const dong = (o: Record<string, unknown>) => ({ lineKey: String(Math.random()), sku: '', unit: 'Tháng', qty: 1, lineType: 'buy', ...o });
const conCua = async (id: string) => {
  const l = await call(t, 'GET', '/api/v1/purchase/documents?kind=payment&partnerCode=NCC-DV');
  return ((l.body.data.items ?? l.body.data) as { status: string; amount?: number; refIds?: string[] }[]).filter((x) => (x.refIds ?? []).includes(id));
};

describe('Mua dịch vụ theo dòng', () => {
  it('dịch vụ thường (điện, internet), thanh toán ngay: ghi sổ được, phiếu chi con đúng tổng gồm thuế', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'cost', docDate: '2026-10-20', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false, payNow: { method: 'cash' },
      lines: [dong({ name: 'Tiền điện tháng 10', price: 1_000_000, taxCode: 'V08' }), dong({ name: 'Internet tháng 10', price: 500_000, taxCode: 'V10' })],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data.amount).toBe(1_500_000);
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`);
    expect(ap.status, JSON.stringify(ap.body)).toBe(200);
    const con = await conCua(r.body.data.id);
    expect(con).toHaveLength(1);
    expect(con[0]!.amount).toBe(1_630_000);
  });

  it('không có dòng có tiền thì chặn ghi sổ', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'cost', docDate: '2026-10-21', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false, lines: [dong({ name: 'Cước', price: 0, taxCode: 'V08' })] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`);
    expect(ap.status).not.toBe(200);
  });

  it('là chi phí mua hàng: chưa chọn phiếu nhập vẫn ghi sổ (như chi phí); chọn rồi thì phân bổ vào mã hàng và ghi sổ được', async () => {
    const pn = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', outsideOrder: { reason: 'Phép thử' }, docDate: '2026-10-20', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false, orderDiscount: {},
      lines: [{ lineKey: 'a', sku: 'DV1', name: 'x', unit: 'Hộp', qty: 10, price: 10_000, taxCode: 'V08', lineType: 'buy' }] });
    expect(pn.status, JSON.stringify(pn.body)).toBe(201);
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${pn.body.data.id}/approve`)).status).toBe(200);
    const thieu = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'cost', docDate: '2026-10-22', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false, purchaseCost: true, lines: [dong({ name: 'Cước vận chuyển', price: 200_000, taxCode: 'V08' })] });
    // 13/12: chứng từ chi phí đứng độc lập — ghi sổ trước, phân bổ sau (không bắt chọn phiếu nhập)
    const apThieu = await call(t, 'POST', `/api/v1/purchase/documents/${thieu.body.data.id}/approve`);
    expect(apThieu.status, JSON.stringify(apThieu.body)).toBe(200);
    const r = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'cost', docDate: '2026-10-22', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false, purchaseCost: true, refIds: [pn.body.data.id], lines: [dong({ name: 'Cước vận chuyển', price: 200_000, taxCode: 'V08' })] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data.allocation).toEqual([{ sku: 'DV1', name: 'x', amount: 200_000 }]);
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`);
    expect(ap.status, JSON.stringify(ap.body)).toBe(200);
  });

  // [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước A — hoá đơn theo dòng (thẻ Thuế): hai hoá đơn trên một chứng từ → hai hoá đơn trên sổ hoá đơn (bảng kê);
  //   hoá đơn đầu vào (MH22) có số đó hiện "Đã lập" với số chứng từ mua, kể cả khi chứng từ còn nháp (đóng góp)
  it('hoá đơn theo dòng: hai hoá đơn lên sổ hoá đơn; MH22 nhận ra đã lập', async () => {
    const hd = await call(t, 'POST', '/api/v1/purchase/invoices', { partnerCode: 'NCC-DV', form: '1', series: 'C26TDV', no: '0000123', date: '2026-10-25', sellerTaxCode: '0109876543',
      totalBeforeTax: 1_000_000, totalTax: 80_000, total: 1_080_000, source: 'excel', lines: [{ nccName: 'Tiền điện tháng 10', nccUnit: 'Tháng', qty: 1, price: 1_000_000, amount: 1_000_000, taxRate: 8, taxAmount: 80_000 }] });
    expect(hd.status, JSON.stringify(hd.body)).toBe(201);
    const r = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'cost', docDate: '2026-10-26', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false,
      lines: [
        dong({ name: 'Tiền điện tháng 10', price: 1_000_000, taxCode: 'V08', account: '6424', invoice: { no: '123', serial: 'C26TDV', date: '2026-10-25' } }),
        dong({ name: 'Internet tháng 10', price: 500_000, taxCode: 'V10', invoice: { no: '456', serial: 'C26TNET', date: '2026-10-26' } }),
        dong({ name: 'Gửi xe', price: 50_000, taxCode: 'KCT', invoice: { no: '' } }),
      ],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data.lines[2].invoice).toBeUndefined();
    const ds = async () => ((await call(t, 'GET', '/api/v1/purchase/invoices?partnerCode=NCC-DV')).body.data as { no: string; daLap: boolean; receipts: { id: string }[] }[]).find((x) => x.no === '0000123');
    const nhap = await ds();
    expect(nhap?.daLap).toBe(true);
    expect(nhap?.receipts.map((x) => x.id)).toEqual([r.body.data.id]);
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`);
    expect(ap.status, JSON.stringify(ap.body)).toBe(200);
    const tid = (await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${t.tenantCode}`.execute(db)).rows[0]!.id;
    const so = (await sql<{ invoice_no: string; invoice_serial: string; invoice_date: string; total_before_tax: string; total_tax: string; buyer_tax_code: string }>`
      SELECT invoice_no, invoice_serial, invoice_date::text, total_before_tax::text, total_tax::text, buyer_tax_code FROM tax_invoices
       WHERE tenant_id = ${tid} AND direction = 'input' AND invoice_serial IN ('C26TDV', 'C26TNET') ORDER BY invoice_no`.execute(db)).rows;
    expect(so.map((x) => [x.invoice_no, x.invoice_serial, x.invoice_date, Number(x.total_before_tax), Number(x.total_tax), x.buyer_tax_code])).toEqual([
      ['123', 'C26TDV', '2026-10-25', 1_000_000, 80_000, '0109876543'], ['456', 'C26TNET', '2026-10-26', 500_000, 50_000, '0109876543']]);
    // Bút toán: Nợ TK chi phí từng dòng (dòng điện theo TK chọn 6424) + Nợ thuế / Có phải trả; tổng phải trả 1.680.000 (gồm gửi xe 50.000 không hoá đơn).
    const bt = (await sql<{ account: string; debit: string; credit: string }>`
      SELECT l.account_code AS account, SUM(l.debit)::text AS debit, SUM(l.credit)::text AS credit FROM ledger_lines l JOIN ledger_entries le ON le.id = l.entry_id JOIN accounting_events e ON e.id = le.event_id
       WHERE e.tenant_id = ${tid} AND e.doc_type = 'manual' AND e.payload->>'reference' = ${r.body.data.docNo} GROUP BY l.account_code ORDER BY 1`.execute(db)).rows;
    const so2 = Object.fromEntries(bt.map((x) => [x.account, Number(x.debit) - Number(x.credit)]));
    expect(so2['6424']).toBe(1_000_000);
    expect(Object.entries(so2).filter(([k]) => k.startsWith('331')).reduce((s, [, v]) => s + v, 0)).toBe(-1_680_000);
    expect(Object.entries(so2).filter(([k]) => k.startsWith('133')).reduce((s, [, v]) => s + v, 0)).toBe(130_000);
    // Sau ghi sổ vẫn chỉ một chứng từ (phiếu mua), không kể lại chứng từ kế toán do phiếu sinh ra.
    const sau = await call(t, 'GET', `/api/v1/purchase/invoices/${hd.body.data.id}`);
    expect(sau.body.data.receipts.map((x: { id: string }) => x.id)).toEqual([r.body.data.id]);
    expect(sau.body.data.chungTu).toEqual([]);
  });

  // [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước B — dòng Điều khoản TT · Số ngày được nợ · Hạn thanh toán (hạn vào sổ công nợ); thẻ Phiếu chi: người nhận, lý do chi (đóng góp)
  it('số ngày được nợ trên phiếu → hạn công nợ; thanh toán ngay mang người nhận, lý do chi xuống phiếu chi con', async () => {
    const tid = (await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${t.tenantCode}`.execute(db)).rows[0]!.id;
    const no = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'cost', docDate: '2026-10-27', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false,
      term: { basis: 'receipt_date', days: 15, workingDays: false, dayType: 'calendar' }, lines: [dong({ name: 'Bảo trì máy lạnh', price: 300_000, taxCode: 'V10' })] });
    expect(no.status, JSON.stringify(no.body)).toBe(201);
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${no.body.data.id}/approve`)).status).toBe(200);
    const han = (await sql<{ due: string }>`SELECT i.due_date::text AS due FROM debt_items i JOIN accounting_events e ON e.id = i.event_id
      WHERE i.tenant_id = ${tid} AND e.payload->>'reference' = ${no.body.data.docNo} AND i.side = 'credit'`.execute(db)).rows;
    expect(han.map((x) => x.due)).toEqual(['2026-11-11']);

    const r = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'cost', docDate: '2026-10-28', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false,
      payNow: { method: 'cash', receiver: 'Anh Nam (thu ngân điện lực)', reason: 'Chi tiền điện tháng 10 cho điện lực' }, lines: [dong({ name: 'Tiền điện', price: 100_000, taxCode: 'V08' })] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`)).status).toBe(200);
    const con = (await conCua(r.body.data.id)) as { docNo?: string; note?: string; receiver?: string }[];
    expect(con.map((x) => [x.receiver, x.note])).toEqual([['Anh Nam (thu ngân điện lực)', 'Chi tiền điện tháng 10 cho điện lực']]);
    const pc = (await sql<{ cp: string; ds: string }>`SELECT payload->>'counterparty' AS cp, payload->>'description' AS ds FROM accounting_events
      WHERE tenant_id = ${tid} AND doc_type = 'payment' AND payload->>'reference' = ${con[0]!.docNo}`.execute(db)).rows;
    expect(pc).toEqual([{ cp: 'Anh Nam (thu ngân điện lực)', ds: 'Chi tiền điện tháng 10 cho điện lực' }]);
  });
});

// [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước E — trả lại hàng mua: Thu tiền (NCC trả lại tiền) → phiếu thu trừ đúng khoản phải thu của hàng trả; nợ phiếu nhập gốc giữ nguyên (đóng góp)
describe('Mua hàng không qua kho — hoá đơn ở đầu chứng từ (như phiếu nhập)', () => {
  it('mục đích chi phí QLDN, hoá đơn ở thẻ Hoá đơn: TK Nợ theo dòng, lên sổ hoá đơn, MH22 Đã lập; không đòi phiếu nhập', async () => {
    const hd = await call(t, 'POST', '/api/v1/purchase/invoices', { partnerCode: 'NCC-DV', form: '1', series: 'C26TKQ', no: '0000901', date: '2026-10-26', sellerTaxCode: '0109876543',
      totalBeforeTax: 2_000_000, totalTax: 200_000, total: 2_200_000, source: 'excel', lines: [{ nccName: 'Văn phòng phẩm', nccUnit: 'Bộ', qty: 4, price: 500_000, amount: 2_000_000, taxRate: 10, taxAmount: 200_000 }] });
    expect(hd.status, JSON.stringify(hd.body)).toBe(201);
    const r = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'cost', docDate: '2026-10-26', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false, purposeCode: 'MUA-DV-QL',
      invoice: { no: '901', serial: 'C26TKQ', date: '2026-10-26', total: 2_200_000 },
      lines: [dong({ name: 'Văn phòng phẩm', unit: 'Bộ', qty: 4, price: 500_000, taxCode: 'V10', account: '6424' })],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`);
    expect(ap.status, JSON.stringify(ap.body)).toBe(200);
    const tid = (await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${t.tenantCode}`.execute(db)).rows[0]!.id;
    const so = (await sql<{ n: string }>`SELECT count(*)::text AS n FROM tax_invoices WHERE tenant_id = ${tid} AND direction = 'input' AND ltrim(invoice_no, '0') = '901'`.execute(db)).rows[0]!.n;
    expect(Number(so)).toBe(1);
    const no = (await sql<{ v: string }>`SELECT COALESCE(SUM(debit), 0)::text AS v FROM ledger_lines WHERE tenant_id = ${tid} AND account_code = '6424'`.execute(db)).rows[0]!.v;
    expect(Number(no)).toBeGreaterThanOrEqual(2_000_000);
    const ds = (await call(t, 'GET', '/api/v1/purchase/invoices?partnerCode=NCC-DV')).body.data.find((x: { no: string }) => x.no === '0000901');
    expect(ds.daLap).toBe(true);
  });
});

describe('Mua hàng không qua kho — TSCĐ rồi ghi tăng từ chứng từ', () => {
  it('dòng TK 2112 ghi sổ xong hiện ở Ghi tăng TSCĐ (lập thẻ từ chứng từ mua), dòng 6424 thì không', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'cost', buyMode: 'goods', docDate: '2026-10-27', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false,
      lines: [dong({ name: 'Máy photocopy thử', unit: 'Cái', qty: 1, price: 45_000_000, taxCode: 'V10', account: '2112' }), dong({ name: 'Giấy in', unit: 'Ram', qty: 10, price: 60_000, taxCode: 'V10', account: '6424' })],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data.buyMode).toBe('goods');
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`);
    expect(ap.status, JSON.stringify(ap.body)).toBe(200);
    const uv = await call(t, 'GET', '/api/v1/assets/from-purchases?kind=fixed_asset');
    expect(uv.status, JSON.stringify(uv.body)).toBe(200);
    // Số chứng từ ở hộp ghi tăng là số chứng từ kế toán do chứng từ mua sinh ra; lọc theo diễn giải dòng.
    const cua = (uv.body.data as { description: string; amount: number; account: string }[]).filter((x) => x.description === 'Máy photocopy thử' || x.description === 'Giấy in');
    expect(cua.map((x) => [x.account, x.amount])).toEqual([['2112', 45_000_000]]);
    // Ghi tăng từ chứng từ mua → sổ chứng từ: phiếu ghi tăng nối về chứng từ mua (Hành trình HT18)
    const uv1 = (uv.body.data as { eventId: string; lineNo: number; description: string }[]).find((x) => x.description === 'Máy photocopy thử')!;
    const the = await call(t, 'POST', '/api/v1/assets', { code: 'TS-PHOTO-01', name: 'Máy photocopy thử', kind: 'fixed_asset', branchCode: 'CN-NA', startDate: '2026-11-01',
      originalCost: 45_000_000, usefulLifeMonths: 60, assetAccount: '2112', depreciationAccount: '2141', expenseAccount: '6424', source: { eventId: uv1.eventId, lineNo: uv1.lineNo } });
    expect(the.status, JSON.stringify(the.body)).toBe(201);
    const ht = await call(t, 'GET', `/api/v1/business-documents/journey?q=${encodeURIComponent(r.body.data.docNo)}`);
    expect(ht.status, JSON.stringify(ht.body)).toBe(200);
    const tu = (ht.body.data.items as { docRef: string; docType: string }[]);
    const gt = tu.find((x) => x.docType === 'asset.increase');
    expect(gt, JSON.stringify(tu)).toBeTruthy();
    // phiếu ghi tăng nối về phiếu kế toán do chứng từ mua sinh ra → cùng một hành trình với chứng từ mua
    const ht2 = await call(t, 'GET', `/api/v1/business-documents/journey?docRef=${encodeURIComponent(gt!.docRef)}`);
    expect((ht2.body.data.items as { docType: string }[]).map((x) => x.docType)).toEqual(expect.arrayContaining(['asset.increase', 'accounting.journal', 'purchase.cost']));
  });
});

describe('Trả lại hàng mua — Thu tiền', () => {
  it('thu tiền: có phiếu thu Nợ 111 / Có 331, khoản hàng trả tất toán, phiếu nhập gốc vẫn còn nợ đủ', async () => {
    const tid = (await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${t.tenantCode}`.execute(db)).rows[0]!.id;
    const pn = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', outsideOrder: { reason: 'Phép thử' }, docDate: '2026-10-20', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false, orderDiscount: {},
      lines: [{ lineKey: 'a', sku: 'DV1', name: 'x', unit: 'Hộp', qty: 10, price: 10_000, taxCode: 'V08', lineType: 'buy' }] });
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${pn.body.data.id}/approve`)).status).toBe(200);
    const tl = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'return', docDate: '2026-10-25', branchCode: 'CN-NA', partnerCode: 'NCC-DV', priceIncludesVat: false, orderDiscount: {},
      refIds: [pn.body.data.id], settle: 'refund', method: 'cash', reason: 'Hàng lỗi',
      lines: [{ lineKey: 'a', sku: 'DV1', name: 'x', unit: 'Hộp', qty: 2, price: 10_000, taxCode: 'V08', lineType: 'buy' }] });
    expect(tl.status, JSON.stringify(tl.body)).toBe(201);
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${tl.body.data.id}/approve`);
    expect(ap.status, JSON.stringify(ap.body)).toBe(200);
    const thu = (await sql<{ doc_type: string; total: string }>`SELECT doc_type, total::text FROM accounting_events WHERE tenant_id = ${tid} AND doc_type IN ('receipt', 'bank_receipt') AND payload->>'reference' = ${tl.body.data.docNo}`.execute(db)).rows;
    expect(thu.map((x) => [x.doc_type, Number(x.total)])).toEqual([['receipt', 21_600]]);
    const no = (await sql<{ left: string }>`SELECT (i.amount - i.settled_amount)::text AS left FROM debt_items i JOIN accounting_events e ON e.id = i.event_id
      WHERE i.tenant_id = ${tid} AND e.doc_no = ${pn.body.data.docNo} AND i.side = 'credit'`.execute(db)).rows;
    expect(no.map((x) => Number(x.left))).toEqual([108_000]);
  });
});
