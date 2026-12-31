// [2026-12-12 08:00 AM Nguyễn Văn Thủy] RA25 — rà 25 tình huống motamuahang theo LUỒNG MUA HIỆN TẠI (12/12): chỉ lập đơn đặt · mua hàng (một
//   chứng từ, ô Mục đích, ô Hoá đơn có / sau / bảng kê / Z) · trả lại · giảm giá · trả tiền NCC; đã bỏ "quà ngoài HĐ", "đổi hàng", "mua dịch vụ" riêng.
//   Giá mua chuẩn = đơn giá TRƯỚC VAT, TRƯỚC CK. Các ca số liệu không đổi luồng xem mua-hang-25-tinh-huong.test.ts (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let tid = '';
type Doc = { id: string; docNo: string; kind: string; status: string; totals: { beforeTax: number; tax: number; total: number }; links: { eventId: string; role: string }[] };
const NCC = 'NCC-TRUNGHAU';
const NCC_Z = 'NCC-TACHZ-25'; // NCC riêng cho ca tách Z — không cộng vào hạn mức Trung Hậu
const goc = { docDate: '2026-10-20', branchCode: 'CN-NA', partnerCode: NCC, outsideOrder: { reason: 'Phép thử luồng hiện tại' } };
const dong = (o: Record<string, unknown>) => ({ lineKey: Math.random().toString(36).slice(2, 8), name: 'x', unit: 'Lon', taxCode: 'V08', lineType: 'buy', lotNo: 'LT1', expDate: '2028-06-30', ...o });
const luu = async (b: Record<string, unknown>) => { const r = await call(t, 'POST', '/api/v1/purchase/documents', b); expect(r.status, JSON.stringify(r.body)).toBe(201); return r.body.data as Doc; };
const duyet = async (id: string) => { const r = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`); expect(r.status, JSON.stringify(r.body)).toBe(200); return r.body.data as Doc; };
const phanTich = async (b: Record<string, unknown>) => (await call(t, 'POST', '/api/v1/purchase/analyze', b)).body.data as { calc: { payable: number; beforeTax: number; lines: { sku: string; realUnitCost: number; gross: number; price: number }[] }; priceHistory: Record<string, { unitPrice: number; includesVat: boolean; discountPct?: number }[]> };
const coKho = async (d: Doc) => (await sql<{ hoa_don: string; qty: string }>`SELECT m.hoa_don, sum(m.qty)::text AS qty FROM inventory_movements m JOIN accounting_events e ON e.id = m.event_id
  WHERE m.tenant_id = ${tid} AND e.doc_no = ${d.docNo} GROUP BY m.hoa_don`.execute(db)).rows;
const no = async () => (await call(t, 'GET', `/api/v1/debt-items?partnerCode=${NCC}&status=all`)).body.data as { docNo: string; amount: number; remaining: number }[];

beforeAll(async () => {
  t = await setupTenant();
  const s = await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#' });
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  await call(t, 'PUT', `/api/v1/partners/${NCC_Z}`, { name: 'NCC thử tách Z', kind: 'supplier', taxCode: '0109000073' });
  tid = (await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${t.tenantCode}`.execute(db)).rows[0]!.id;
}, 120_000);
afterAll(async () => { await t.app.close(); });

describe('25 tình huống — luồng mua hiện tại', () => {
  it('TH1 chuẩn giá: nhập đơn giá TRƯỚC VAT, TRƯỚC CK (528.000 gồm VAT = 488.888,89) ra cùng tiền hàng, giá vốn với cách gõ gồm VAT; lịch sử giá ghi giá trước CK', async () => {
    const lines = (inc: boolean) => [dong({ sku: '110154035', qty: 60, price: inc ? 528000 : 488888.89 }), dong({ sku: '110154036', qty: 24, price: inc ? 431000 : 399074.07 })];
    const gom = await phanTich({ kind: 'receipt', ...goc, priceIncludesVat: true, orderDiscount: { pct: 7 }, lines: lines(true) });
    const chua = await phanTich({ kind: 'receipt', ...goc, priceIncludesVat: false, orderDiscount: { pct: 7 }, lines: lines(false) });
    expect(Math.abs(gom.calc.payable - 39082320)).toBeLessThanOrEqual(2);
    expect(Math.abs(chua.calc.payable - 39082320)).toBeLessThanOrEqual(2);
    expect(Math.abs(chua.calc.lines[0]!.realUnitCost - gom.calc.lines[0]!.realUnitCost)).toBeLessThan(1);
    // giá vốn 1 lon = 488.888,89 × (1 − 7%) ≈ 454.667 (sau CK, chưa VAT)
    expect(Math.round(chua.calc.lines[0]!.realUnitCost)).toBe(454667);
    const p = await luu({ kind: 'receipt', ...goc, priceIncludesVat: false, orderDiscount: { pct: 7 }, invoice: { no: '93181', date: '2026-10-20' }, lines: lines(false) });
    await duyet(p.id);
    const sau = await phanTich({ kind: 'receipt', ...goc, docDate: '2026-10-21', priceIncludesVat: false, lines: [dong({ sku: '110154035', qty: 1, price: 0 })] });
    const h = sau.priceHistory['110154035']![0]!;
    expect([h.unitPrice, h.includesVat, h.discountPct]).toEqual([488888.89, false, 7]);
  });

  it('TH2 quà 5 thùng không hoá đơn: lập Mua hàng, ô Hoá đơn = Z → số đuôi Z, không công nợ, sổ kho cờ không hoá đơn, tồn tăng 5', async () => {
    const q = await luu({ kind: 'receipt', ...goc, priceIncludesVat: false, orderDiscount: {}, invoicePlan: { mode: 'none' },
      lines: [dong({ sku: 'QT-THUNG-SUAZ', unit: 'Thùng', qty: 5, price: 480000, taxCode: 'KKKN', lineType: 'gift_consumer', lotNo: undefined, expDate: undefined })] });
    const d = await duyet(q.id);
    expect(d.docNo).toMatch(/Z$/);
    expect(d.totals.total).toBe(0);
    expect((await coKho(d)).map((x) => [x.hoa_don, Number(x.qty)])).toEqual([['khong_hoa_don', 5]]);
    expect((await no()).some((x) => x.docNo === d.docNo)).toBe(false);
    // Có 711 theo giá trị hợp lý 5 × 480.000 = 2.400.000
    const led = JSON.stringify((await call(t, 'GET', `/api/v1/documents/${d.links[0]!.eventId}`)).body.data.entries);
    expect(led).toMatch(/711/); expect(led).toMatch(/2400000/);
  });

  it('TH2 phiếu chỉ có quà mà ô Hoá đơn khác Z → vẫn chặn, nhắc chọn Z', async () => {
    const q = await luu({ kind: 'receipt', ...goc, priceIncludesVat: false, orderDiscount: {}, lines: [dong({ sku: 'QT-THUNG-SUAZ', unit: 'Thùng', qty: 1, price: 480000, taxCode: 'KKKN', lineType: 'gift_consumer', lotNo: undefined, expDate: undefined })] });
    const a = await call(t, 'POST', `/api/v1/purchase/documents/${q.id}/approve`);
    expect(a.status).toBe(409); expect(a.body.error.message).toMatch(/Hoá đơn = Z/);
  });

  // [2026-12-12 Nguyễn Văn Thủy] TACHZ — cùng tình huống nhưng lập MỘT phiếu: hàng có HĐ + dòng quà tích cột Z → tách phiếu Z
  it('TH2 một phiếu: 80 + 20 lon HĐ 3182 + 5 thùng quà tích Z (thuế giữ 8%) → tách: phiếu chính có công nợ, phiếu Z không công nợ, sổ kho đúng cờ', async () => {
    const p = await luu({ kind: 'receipt', ...goc, partnerCode: NCC_Z, docDate: '2026-10-03', priceIncludesVat: false, orderDiscount: {}, invoice: { no: '3182', date: '2026-10-03' },
      lines: [dong({ sku: '110154035', qty: 80, price: 488888.89 }), dong({ sku: '110154036', qty: 20, price: 399074.07 }),
        dong({ sku: 'QT-THUNG-SUAZ', unit: 'Thùng', qty: 5, price: 0, lineType: 'gift_consumer', xuatVat: false, lotNo: undefined, expDate: undefined })] });
    const r = await call(t, 'POST', `/api/v1/purchase/documents/${p.id}/split-z`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const main = await duyet(r.body.data.main.id); const z = await duyet(r.body.data.z.id);
    expect(z.docNo).toBe(`${main.docNo}Z`);
    expect((await coKho(main)).map((x) => [x.hoa_don, Number(x.qty)])).toEqual([['co_hoa_don', 100]]);
    expect((await coKho(z)).map((x) => [x.hoa_don, Number(x.qty)])).toEqual([['khong_hoa_don', 5]]);
    const ds = (await call(t, 'GET', `/api/v1/debt-items?partnerCode=${NCC_Z}&status=all`)).body.data as { docNo: string }[];
    expect(ds.some((x) => x.docNo === main.docNo)).toBe(true);
    expect(ds.some((x) => x.docNo === z.docNo)).toBe(false);
  });

  it('TH20 quà TGS tự mua 50 bộ có VAT + 30 bộ không VAT trong một phiếu: 30 bộ tích Z → tách; tồn có HĐ 50 / Z 30', async () => {
    await call(t, 'PUT', '/api/v1/catalog/products/QT-BO-QUA?new=1', { name: 'Bộ quà tặng khách', unit: 'Bộ', taxInCode: 'V08', units: [{ unit: 'Bộ', ratio: 1, isDefault: true }] });
    // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — 30 bộ không VAT dùng mã đuôi Z QT-BO-QUAZ (docs/nghiep-vu/72) (đóng góp)
    await call(t, 'PUT', '/api/v1/catalog/products/QT-BO-QUAZ?new=1', { name: 'Bộ quà tặng khách (không hoá đơn)', unit: 'Bộ', taxInCode: 'V08', units: [{ unit: 'Bộ', ratio: 1, isDefault: true }] });
    const p = await luu({ kind: 'receipt', ...goc, partnerCode: NCC_Z, docDate: '2026-10-21', priceIncludesVat: false, orderDiscount: {}, invoice: { no: '5520', date: '2026-10-21' },
      lines: [dong({ sku: 'QT-BO-QUA', unit: 'Bộ', qty: 50, price: 100000, lotNo: undefined, expDate: undefined }),
        dong({ sku: 'QT-BO-QUAZ', unit: 'Bộ', qty: 30, price: 90000, xuatVat: false, lotNo: undefined, expDate: undefined })] });
    const r = await call(t, 'POST', `/api/v1/purchase/documents/${p.id}/split-z`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const main = await duyet(r.body.data.main.id); const z = await duyet(r.body.data.z.id);
    expect((await coKho(main)).map((x) => [x.hoa_don, Number(x.qty)])).toEqual([['co_hoa_don', 50]]);
    expect((await coKho(z)).map((x) => [x.hoa_don, Number(x.qty)])).toEqual([['khong_hoa_don', 30]]);
    expect(main.totals.total).toBe(5400000);
  });

  it('TH23.1 đổi cùng mã (không còn phiếu đổi): Trả lại 3 lon gắn phiếu gốc + Mua hàng 3 lon cùng giá → công nợ không đổi', async () => {
    const goc1 = await duyet((await luu({ kind: 'receipt', ...goc, priceIncludesVat: false, orderDiscount: {}, invoice: { no: '93190', date: '2026-10-20' }, lines: [dong({ sku: '110154035', qty: 10, price: 488888.89 })] })).id);
    const truoc = (await no()).reduce((s, x) => s + x.remaining, 0);
    const tra = await duyet((await luu({ kind: 'return', ...goc, docDate: '2026-10-22', refIds: [goc1.id], priceIncludesVat: false, orderDiscount: {}, lines: [dong({ sku: '110154035', qty: 3, price: 488888.89 })] })).id);
    const moi = await duyet((await luu({ kind: 'receipt', ...goc, docDate: '2026-10-22', priceIncludesVat: false, orderDiscount: {}, invoice: { no: '93191', date: '2026-10-22' }, lines: [dong({ sku: '110154035', qty: 3, price: 488888.89, lotNo: 'LT2' })] })).id);
    expect(tra.totals.total).toBe(moi.totals.total);
    expect(Math.abs((await no()).reduce((s, x) => s + x.remaining, 0) - truoc)).toBeLessThanOrEqual(1);
  });

  it('TH23.3 đổi khác mã khác giá trị: trả A 5.000.000 + mua B 6.000.000 (chưa VAT) → phải trả thêm 1.080.000 gồm VAT', async () => {
    const g = await duyet((await luu({ kind: 'receipt', ...goc, priceIncludesVat: false, orderDiscount: {}, invoice: { no: '93192', date: '2026-10-20' }, lines: [dong({ sku: '110154036', qty: 20, price: 500000 })] })).id);
    const truoc = (await no()).reduce((s, x) => s + x.remaining, 0);
    await duyet((await luu({ kind: 'return', ...goc, docDate: '2026-10-23', refIds: [g.id], priceIncludesVat: false, orderDiscount: {}, lines: [dong({ sku: '110154036', qty: 10, price: 500000 })] })).id);
    await duyet((await luu({ kind: 'receipt', ...goc, docDate: '2026-10-23', priceIncludesVat: false, orderDiscount: {}, invoice: { no: '93193', date: '2026-10-23' }, lines: [dong({ sku: '110154035', qty: 12, price: 500000 })] })).id);
    expect((await no()).reduce((s, x) => s + x.remaining, 0) - truoc).toBe(1080000);
  });

  it('TH23.4 trả hàng quá số đã nhập của phiếu gốc bị chặn', async () => {
    const g = await duyet((await luu({ kind: 'receipt', ...goc, priceIncludesVat: false, orderDiscount: {}, invoice: { no: '93194', date: '2026-10-20' }, lines: [dong({ sku: '110154036', qty: 5, price: 400000 })] })).id);
    const r = await luu({ kind: 'return', ...goc, docDate: '2026-10-23', refIds: [g.id], priceIncludesVat: false, orderDiscount: {}, lines: [dong({ sku: '110154036', qty: 6, price: 400000 })] });
    const a = await call(t, 'POST', `/api/v1/purchase/documents/${r.id}/approve`);
    expect(a.status).toBe(409);
  });

  it('Nhận hoá đơn sau: số đuôi Z, cờ chờ hoá đơn, vẫn ghi công nợ; đánh dấu đã nhận hoá đơn → số dải chính, cờ có hoá đơn', async () => {
    const p = await duyet((await luu({ kind: 'receipt', ...goc, priceIncludesVat: false, orderDiscount: {}, invoicePlan: { mode: 'later', days: 7 }, lines: [dong({ sku: '110154035', qty: 2, price: 488888.89 })] })).id);
    expect(p.docNo).toMatch(/Z$/);
    expect((await coKho(p)).map((x) => x.hoa_don)).toEqual(['cho_hoa_don']);
    expect((await no()).some((x) => x.docNo === p.docNo)).toBe(true);
    const m = await call(t, 'POST', `/api/v1/purchase/documents/${p.id}/mark-invoice`, { mode: 'with_goods' });
    expect(m.status, JSON.stringify(m.body)).toBeLessThan(300);
    // luật 16/12: phiếu đã ghi sổ → phiếu điều chỉnh số mới (dải chính); phiếu cũ Đã được điều chỉnh (đã đảo)
    const sau = m.body.data as Doc;
    expect(sau.id).not.toBe(p.id);
    expect(sau.status).toBe('approved');
    expect(sau.docNo).not.toMatch(/Z$/);
    const cu = (await call(t, 'GET', `/api/v1/purchase/documents/${p.id}`)).body.data.doc as Doc & { adjustedBy?: { docNo: string } };
    expect([cu.status, cu.adjustedBy?.docNo]).toEqual(['cancelled', sau.docNo]);
    expect((await coKho(cu)).reduce((s, x) => s + Number(x.qty), 0)).toBe(0);
    expect((await no()).filter((x) => x.docNo === p.docNo).every((x) => x.remaining === 0)).toBe(true);
    expect((await coKho(sau)).map((x) => x.hoa_don)).toEqual(['co_hoa_don']);
  });
});
