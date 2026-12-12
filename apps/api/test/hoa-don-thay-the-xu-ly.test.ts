// [2026-12-13 Nguyễn Văn Thủy] MH22 — kiểm: hoá đơn thay thế / điều chỉnh đưa về đúng phiếu nhập cũ (bỏ ghi sổ, thay hoá đơn, ngày hạch toán giữ) (đóng góp)
/**
 * Tình huống người kiểm thử:
 *   HĐ gốc 200 (01/11, 10 hộp) → lập phiếu nhập, ghi sổ (tồn 10). NCC xuất HĐ THAY THẾ 201 (05/12, 8 hộp) → MH22 báo "chưa xử lý", chỉ ra phiếu nhập
 *   giữ HĐ 200 → Xử lý: phiếu bỏ ghi sổ (tồn về 0), tab Hoá đơn thay 200 bằng 201 (ngày HĐ 05/12), ngày hạch toán giữ 03/11, gợi ý lệch SL 10 ≠ 8
 *   → kế toán sửa SL 8, Ghi sổ: tồn 8 ở ngày 03/11 → báo cáo "đã xử lý". Rồi HĐ ĐIỀU CHỈNH 202 cho 201: thêm vào phiếu, giữ 201.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx, khaiKho } from './helpers.js';

let t: TestCtx;
let tid = '';
const BAN = '0105666777';
const SKU = 'TTX1';
const URL_XML = '/api/v1/purchase/invoices/ingest-xml';
const lq = (o: { no: string; kind?: string }) =>
  `<TTHDLQuan><TCHDon>${o.kind ?? '1'}</TCHDon><KHMSHDCLQuan>1</KHMSHDCLQuan><KHHDCLQuan>C26TTX</KHHDCLQuan><SHDCLQuan>${o.no}</SHDCLQuan><NLHDCLQuan>2026-11-01</NLHDCLQuan></TTHDLQuan>`;
const xml = (o: { no: string; date: string; qty: number; them?: string }) => `<?xml version="1.0" encoding="UTF-8"?>
<HDon><DLHDon><TTChung><KHMSHDon>1</KHMSHDon><KHHDon>C26TTX</KHHDon><SHDon>${o.no}</SHDon><NLap>${o.date}</NLap><DVTTe>VND</DVTTe>${o.them ?? ''}</TTChung>
<NDHDon><NBan><Ten>Công ty Thay Thế</Ten><MST>${BAN}</MST><DChi>Hà Nội</DChi></NBan><NMua><Ten>Đơn vị mua</Ten><MST>0106933743</MST></NMua>
<DSHHDVu><HHDVu><TChat>1</TChat><MHHDVu>${SKU}</MHHDVu><THHDVu>Hàng thay thế</THHDVu><DVTinh>Hộp</DVTinh><SLuong>${o.qty}</SLuong><DGia>100000</DGia><ThTien>${o.qty * 100000}</ThTien><TSuat>8%</TSuat></HHDVu></DSHHDVu>
<TToan><TgTCThue>${o.qty * 100000}</TgTCThue><TgTThue>${o.qty * 8000}</TgTThue><TgTTTBSo>${o.qty * 108000}</TgTTTBSo></TToan></NDHDon></DLHDon><MCCQT>00TX</MCCQT></HDon>`;
const gui = async (x: string, tthai: number) => { const r = await call(t, 'POST', URL_XML, { fileName: 'hd.xml', xmlBase64: Buffer.from(x, 'utf8').toString('base64'), gdt: { tthai } }); expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200); return r.body.data as { invoiceId: string }; };
const ton = async () => (await sql<{ d: string; q: string }>`SELECT to_char(doc_date,'YYYY-MM-DD') AS d, sum(qty)::int::text AS q FROM inventory_movements WHERE tenant_id = ${tid} AND sku = ${SKU} GROUP BY 1 HAVING sum(qty) <> 0 ORDER BY 1`.execute(db)).rows;
type Dong = { id: string; label: string; quanHe: string; trangThai: string; goc: { label: string }; phieuGoc: { id: string; docNo: string }[]; phieuMoi: { id: string }[] };
const ds = async () => (await call<{ data: Dong[] }>(t, 'GET', '/api/v1/purchase/invoices/thay-the')).body.data;
let ncc = '';
let phieu = '';

beforeAll(async () => {
  t = await setupTenant();
  await khaiKho(t);
  tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
  await db.updateTable('tenants').set({ tax_code: '0106933743' }).where('code', '=', t.tenantCode).execute();
  await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=true`, { name: 'Hàng thay thế', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }] });
}, 90_000);
afterAll(async () => { await t.app.close(); });

describe('Hoá đơn thay thế / điều chỉnh → phiếu nhập cũ', () => {
  it('HĐ gốc → phiếu nhập ghi sổ; HĐ thay thế → chưa xử lý, chỉ ra phiếu', async () => {
    const goc = await gui(xml({ no: '200', date: '2026-11-01', qty: 10 }), 4);
    const inv = (await call(t, 'GET', `/api/v1/purchase/invoices/${goc.invoiceId}`)).body.data.invoice;
    ncc = inv.partnerCode;
    expect(ncc).toBeTruthy();
    const r = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', outsideOrder: { reason: 'Nhập theo hoá đơn' }, docDate: '2026-11-03', branchCode: 'CN01', partnerCode: ncc, priceIncludesVat: false, orderDiscount: {},
      invoices: [{ no: '200', serial: 'C26TTX', date: '2026-11-01', supplierInvoiceId: String(goc.invoiceId) }],
      lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng thay thế', unit: 'Hộp', qty: 10, price: 100000, taxCode: 'V08', lineType: 'buy' }] });
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(201);
    phieu = r.body.data.id;
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${phieu}/approve`, {});
    expect(ap.status, JSON.stringify(ap.body).slice(0, 500)).toBe(200);
    expect(await ton()).toEqual([{ d: '2026-11-03', q: '10' }]);

    await gui(xml({ no: '201', date: '2026-12-05', qty: 8, them: lq({ no: '200' }) }), 2);
    const x = (await ds()).find((d) => d.label === 'C26TTX-201')!;
    expect(x).toMatchObject({ quanHe: 'thay_the', trangThai: 'chua_xu_ly', goc: { label: 'C26TTX-200' } });
    expect(x.phieuGoc.map((p) => p.id)).toEqual([phieu]);
  });

  it('Xử lý: bỏ ghi sổ phiếu, thay hoá đơn, ngày hạch toán giữ, gợi ý lệch SL; sửa + ghi sổ lại', async () => {
    const x = (await ds()).find((d) => d.label === 'C26TTX-201')!;
    const r = await call<{ data: { doc: { status: string; docDate: string; invoices: { no: string; date: string; note?: string }[]; boGhiSo: unknown[] }; goiY: { ok: boolean; issues: string[] } } }>(t, 'POST', `/api/v1/purchase/invoices/${x.id}/xu-ly-thay-the`, { receiptId: phieu });
    expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBe(200);
    const d = r.body.data.doc;
    expect(d).toMatchObject({ status: 'draft', docDate: '2026-11-03' });
    expect(d.invoices.map((h) => [h.no, h.date])).toEqual([['201', '2026-12-05']]);
    expect(d.invoices[0]!.note).toContain('Thay thế cho HĐ C26TTX-200');
    expect(d.boGhiSo).toHaveLength(1);
    expect(r.body.data.goiY.ok).toBe(false);
    expect(await ton()).toEqual([]);
    const cur = (await call(t, 'GET', `/api/v1/purchase/documents/${phieu}`)).body.data.doc;
    expect((await call(t, 'PUT', `/api/v1/purchase/documents/${phieu}`, { ...cur, lines: cur.lines.map((l: Record<string, unknown>) => ({ ...l, qty: 8 })) })).status).toBe(200);
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${phieu}/approve`, {});
    expect(ap.status, JSON.stringify(ap.body).slice(0, 500)).toBe(200);
    expect(await ton()).toEqual([{ d: '2026-11-03', q: '8' }]);
    expect((await ds()).find((y) => y.label === 'C26TTX-201')).toMatchObject({ trangThai: 'da_xu_ly' });
  });

  it('HĐ điều chỉnh cho HĐ thay thế: thêm vào phiếu (adjusts), giữ HĐ 201', async () => {
    await gui(xml({ no: '202', date: '2026-12-10', qty: 1, them: lq({ no: '201', kind: '2' }) }), 3);
    const x = (await ds()).find((d) => d.label === 'C26TTX-202')!;
    expect(x).toMatchObject({ quanHe: 'dieu_chinh', trangThai: 'chua_xu_ly' });
    const r = await call<{ data: { doc: { status: string; docDate: string; invoices: { no: string; adjusts?: string }[] } } }>(t, 'POST', `/api/v1/purchase/invoices/${x.id}/xu-ly-thay-the`, { receiptId: phieu });
    expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBe(200);
    expect(r.body.data.doc.invoices.map((h) => [h.no, h.adjusts ?? ''])).toEqual([['201', ''], ['202', 'C26TTX-201']]);
    expect(r.body.data.doc).toMatchObject({ status: 'draft', docDate: '2026-11-03' });
  });
});
