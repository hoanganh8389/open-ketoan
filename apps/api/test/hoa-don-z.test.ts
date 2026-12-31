// [2026-12-11 Nguyễn Văn Thủy] HOADONZ — ô Hoá đơn của phiếu nhập: Kèm bảng kê (bắt đính kèm tệp mới duyệt), Z (không hoá đơn) và Nhận hoá đơn
//   sau mang số đuôi Z dải riêng; đánh dấu đã nhận hoá đơn / bảng kê → số cấp lại nối tiếp dải chính; dòng sổ kho mang cờ hoá đơn của phiếu;
//   chuyển kho Z số đuôi Z, dòng hai đầu cờ không hoá đơn; tồn theo cờ hoá đơn (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let tid = '';
const NCC = 'NCC-HZ';
beforeAll(async () => {
  t = await setupTenant();
  const s = await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#' });
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  await call(t, 'PUT', '/api/v1/catalog/products/HZ1?new=1', { name: 'Sữa thử hoá đơn Z', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — hàng không hoá đơn dùng mã đuôi Z (docs/nghiep-vu/72) (đóng góp)
  await call(t, 'PUT', '/api/v1/catalog/products/HZ1Z?new=1', { name: 'Sữa thử không hoá đơn', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC hoá đơn Z', kind: 'supplier', taxCode: '0109000071' });
  tid = (await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${t.tenantCode}`.execute(db)).rows[0]!.id;
}, 90_000);
afterAll(async () => { await t.app.close(); });

type Doc = { id: string; docNo: string; status: string; invoicePlan?: { mode: string }; links: { eventId: string }[] };
const phieuNhap = async (o: Record<string, unknown> = {}, sku = 'HZ1') => {
  const r = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', outsideOrder: { reason: 'Phép thử' }, docDate: '2026-10-20', branchCode: 'CN-NA', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {},
    lines: [{ lineKey: 'a', sku, name: 'x', unit: 'Hộp', qty: 10, price: 100_000, taxCode: 'KKKN', lineType: 'buy' }], ...o });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data as Doc;
};
const duyet = async (id: string) => { const a = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`); expect(a.status, JSON.stringify(a.body)).toBe(200); return a.body.data as Doc; };
/** Cờ hoá đơn các dòng sổ kho của phiếu (mọi chứng từ kế toán đang hiệu lực của phiếu). */
const coKho = async (d: Doc) => (await sql<{ hoa_don: string }>`SELECT DISTINCT m.hoa_don FROM inventory_movements m JOIN accounting_events e ON e.id = m.event_id
  WHERE m.tenant_id = ${tid} AND e.doc_no = ${d.docNo}`.execute(db)).rows.map((x) => x.hoa_don);
const so = (no: string) => Number(no.replace(/\D/g, '').slice(4));

describe('Phiếu nhập — số phiếu Z và đánh dấu hoá đơn', () => {
  it('Z (không hoá đơn) → số đuôi Z, dòng kho cờ khong_hoa_don; đánh dấu đã nhận hoá đơn → số mới nối tiếp dải chính, cờ có hoá đơn', async () => {
    const chinh1 = await duyet((await phieuNhap()).id);
    expect(chinh1.docNo).not.toMatch(/Z$/);
    expect(await coKho(chinh1)).toEqual(['co_hoa_don']);
    // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — phiếu Z dùng mã đuôi Z; phiếu Z mã thường bị chặn duyệt; đánh dấu đã nhận hoá đơn cho phiếu Z (mã Z) không còn được — phiếu có hoá đơn không chứa mã Z (đóng góp)
    const sai = await phieuNhap({ invoicePlan: { mode: 'none' } });
    const chan = await call(t, 'POST', `/api/v1/purchase/documents/${sai.id}/approve`);
    expect(chan.status).toBe(409); expect(JSON.stringify(chan.body)).toContain('tax_path_z');
    const z = await duyet((await phieuNhap({ invoicePlan: { mode: 'none' } }, 'HZ1Z')).id);
    expect(z.docNo).toMatch(/Z$/);
    expect(await coKho(z)).toEqual(['khong_hoa_don']);
    const m = await call(t, 'POST', `/api/v1/purchase/documents/${z.id}/mark-invoice`, { mode: 'with_goods' });
    expect(m.status).not.toBe(200);
    expect(await coKho(z)).toEqual(['khong_hoa_don']);
  });

  it('Nhận hoá đơn sau → số Z, cờ cho_hoa_don; gắn hoá đơn MH22 → thành có hoá đơn, số dải chính', async () => {
    const pn = await duyet((await phieuNhap({ invoicePlan: { mode: 'later' }, docDate: '2026-10-21' })).id);
    expect(pn.docNo).toMatch(/Z$/);
    expect(await coKho(pn)).toEqual(['cho_hoa_don']);
    const hd = await call(t, 'POST', '/api/v1/purchase/invoices', { partnerCode: NCC, form: '1', series: 'C26THZ', no: '0000901', date: '2026-10-25', sellerTaxCode: '0109000071',
      totalBeforeTax: 1_000_000, totalTax: 0, total: 1_000_000, source: 'excel', lines: [{ nccName: 'Sữa thử', nccUnit: 'Hộp', qty: 10, price: 100_000, amount: 1_000_000, taxRate: 0, taxAmount: 0, sku: 'HZ1', unit: 'Hộp' }] });
    expect(hd.status, JSON.stringify(hd.body)).toBe(201);
    const g = await call(t, 'POST', `/api/v1/purchase/documents/${pn.id}/attach-invoice`, { invoiceId: hd.body.data.id });
    expect(g.status, JSON.stringify(g.body)).toBe(200);
    const sau = g.body.data as Doc;
    expect(sau.docNo).not.toMatch(/Z$/);
    expect(sau.invoicePlan?.mode ?? 'with_goods').toBe('with_goods');
    expect(await coKho(sau)).toEqual(['co_hoa_don']);
  });

  it('Kèm bảng kê: chưa đính kèm tệp thì không duyệt được; có tệp → duyệt, số dải chính, cờ bang_ke', async () => {
    const pn = await phieuNhap({ invoicePlan: { mode: 'list' }, docDate: '2026-10-22' });
    expect(pn.docNo).not.toMatch(/Z$/);
    const chan = await call(t, 'POST', `/api/v1/purchase/documents/${pn.id}/approve`);
    expect(chan.status).not.toBe(200);
    expect(JSON.stringify(chan.body)).toContain('bảng kê');
    const tep = await call(t, 'POST', '/api/v1/purchase/attachments', { ownerType: 'document', ownerId: pn.id, kind: 'khac', fileName: 'bang-ke.pdf', mime: 'application/pdf', dataBase64: Buffer.from('%PDF-1.4 bang ke').toString('base64') });
    expect(tep.status, JSON.stringify(tep.body)).toBeLessThan(300);
    const ok = await duyet(pn.id);
    expect(await coKho(ok)).toEqual(['bang_ke']);
  });
});

describe('Chuyển kho Z và tồn theo cờ hoá đơn', () => {
  it('chuyển kho Z: số đuôi Z, dòng hai đầu cờ không hoá đơn; tồn có hoá đơn / tồn Z cộng đúng', async () => {
    expect((await call(t, 'POST', '/api/v1/warehouses', { code: 'NA-Z2', branchCode: 'CN-NA', name: 'Kho phụ thử Z' })).status).toBeLessThan(300);
    const truoc = (await call(t, 'GET', '/api/v1/kho/ton-theo-hoa-don?branchCodes=CN-NA&skus=HZ1,HZ1Z&date=2026-12-31')).body.data as { warehouseCode: string; tonCoHoaDon: number; tonZ: number; ton: number }[];
    const tongTruoc = truoc.reduce((s, x) => s + x.ton, 0);
    const ck = await call<{ data: { id: string; docNo: string } }>(t, 'POST', '/api/v1/kho/transfers', { docDate: '2026-11-06', fromBranchCode: 'CN-NA', toBranchCode: 'CN-NA', toWarehouse: 'NA-Z2',
      reasonCode: 'KHONG-HD', lines: [{ lineKey: 'a', sku: 'HZ1Z', name: 'Sữa thử hoá đơn Z', unit: 'Hộp', qty: 3 }], receiveNow: true });
    expect(ck.status, JSON.stringify(ck.body)).toBeLessThan(300);
    expect(ck.body.data.docNo).toMatch(/^CK\d+Z$/);
    const co = (await sql<{ hoa_don: string; qty: string }>`SELECT m.hoa_don, m.qty::text FROM inventory_movements m JOIN accounting_events e ON e.id = m.event_id
      WHERE m.tenant_id = ${tid} AND e.doc_no = ${ck.body.data.docNo}`.execute(db)).rows;
    expect(co.length).toBe(2);
    expect(new Set(co.map((x) => x.hoa_don))).toEqual(new Set(['khong_hoa_don']));
    const sau = (await call(t, 'GET', '/api/v1/kho/ton-theo-hoa-don?branchCodes=CN-NA&skus=HZ1,HZ1Z&date=2026-12-31')).body.data as { warehouseCode: string; tonCoHoaDon: number; tonZ: number; ton: number }[];
    expect(sau.reduce((s, x) => s + x.ton, 0)).toBe(tongTruoc); // chuyển trong chi nhánh: tổng tồn giữ nguyên
    const z2 = sau.find((x) => x.warehouseCode === 'NA-Z2')!;
    expect(z2).toMatchObject({ tonZ: 3, ton: 3 });
    for (const x of sau) expect(x.tonCoHoaDon + x.tonZ).toBe(x.ton);
  });
});

// [2026-12-11 Nguyễn Văn Thủy] HOADONZ — Cài đặt mua hàng: đơn vị không chờ hoá đơn nhận sau / không dùng bảng kê thì phiếu nhập không chọn được (đóng góp)
describe('Cài đặt hoá đơn đầu vào (MH12)', () => {
  it('tắt "Có chờ hoá đơn nhận sau" và "Có dùng bảng kê" → phiếu nhập chọn hai lựa chọn đó bị chặn duyệt; bật lại → duyệt được', async () => {
    const cu = (await call(t, 'GET', '/api/v1/purchase/settings')).body.data;
    expect(cu).toMatchObject({ invoiceLater: true, invoiceList: true, transferEInvoice: false });
    const tat = await call(t, 'PUT', '/api/v1/purchase/settings', { holidays: [], warnDays: 3, invoiceLater: false, invoiceList: false, transferEInvoice: true });
    expect(tat.status, JSON.stringify(tat.body)).toBe(200);
    expect((await call(t, 'GET', '/api/v1/purchase/settings')).body.data).toMatchObject({ invoiceLater: false, invoiceList: false, transferEInvoice: true });
    const sau = await phieuNhap({ invoicePlan: { mode: 'later', days: 7 }, docDate: '2026-10-26' });
    const chan = await call(t, 'POST', `/api/v1/purchase/documents/${sau.id}/approve`);
    expect(chan.status).not.toBe(200);
    expect(JSON.stringify(chan.body)).toContain('Nhận hoá đơn sau');
    const bk = await phieuNhap({ invoicePlan: { mode: 'list' }, docDate: '2026-10-26' });
    expect(JSON.stringify((await call(t, 'POST', `/api/v1/purchase/documents/${bk.id}/approve`)).body)).toContain('bảng kê');
    expect((await call(t, 'PUT', '/api/v1/purchase/settings', { holidays: [], warnDays: 3 })).status).toBe(200);
    await duyet(sau.id);
  });
});
