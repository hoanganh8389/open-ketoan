// [2026-12-13 Nguyễn Văn Thủy] MH — BỎ GHI SỔ chứng từ mua: Nháp ⇄ Ghi sổ / Bỏ ghi sổ (đảo bút toán + tồn, về nháp), ghi sổ lại cùng chứng từ (đóng góp)
/**
 * Tình huống người kiểm thử:
 *   Ghi sổ phiếu nhập 5 thùng → Bỏ ghi sổ: bút toán + tồn đảo hết (số âm), phiếu về Nháp, công nợ về 0 → sửa 6 thùng → Ghi sổ lại:
 *   sổ chỉ còn 6 thùng, công nợ đúng bản mới; ngày hạch toán đổi thì bút toán / tồn theo ngày mới; lịch sử ghi lần bỏ ghi sổ.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx, khaiKho } from './helpers.js';

let t: TestCtx;
let tid = '';
const NCC = 'NCC-BGS';
const SKU = 'BGS1';
const body = (qty: number, docDate = '2026-11-10') => ({
  kind: 'receipt', outsideOrder: { reason: 'Phép thử bỏ ghi sổ' }, docDate, branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {},
  lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng thử', unit: 'Thùng', qty, price: 480_000, taxCode: 'V08', lineType: 'buy' }],
});
const ton = async () => Number((await sql<{ q: string }>`SELECT coalesce(sum(qty),0)::text AS q FROM inventory_movements WHERE tenant_id = ${tid} AND sku = ${SKU}`.execute(db)).rows[0]!.q);
const tonTheoNgay = async () => (await sql<{ d: string; q: string }>`SELECT to_char(doc_date,'YYYY-MM-DD') AS d, sum(qty)::int::text AS q FROM inventory_movements WHERE tenant_id = ${tid} AND sku = ${SKU} GROUP BY 1 HAVING sum(qty) <> 0 ORDER BY 1`.execute(db)).rows;

beforeAll(async () => {
  t = await setupTenant();
  await khaiKho(t);
  tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC bỏ ghi sổ', kind: 'supplier' });
  await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=true`, { name: 'Hàng thử', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }, { unit: 'Thùng', ratio: 48, isPurchaseDefault: true }] });
}, 90_000);
afterAll(async () => { await t.app.close(); });

describe('Bỏ ghi sổ phiếu nhập mua', () => {
  it('ghi sổ → bỏ ghi sổ (đảo) → sửa → ghi sổ lại', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', body(5));
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(201);
    const id = r.body.data.id;
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
    expect(ap.status, JSON.stringify(ap.body).slice(0, 600)).toBe(200);
    expect(await ton()).toBe(240);
    const eventId = ap.body.data.links[0].eventId;

    const un = await call(t, 'POST', `/api/v1/purchase/documents/${id}/unapprove`, {});
    expect(un.status, JSON.stringify(un.body).slice(0, 600)).toBe(200);
    expect(un.body.data.status).toBe('draft');
    expect(await ton()).toBe(0);

    expect((await call(t, 'PUT', `/api/v1/purchase/documents/${id}`, body(6, '2026-11-12'))).status).toBe(200);
    const ap2 = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
    expect(ap2.status, JSON.stringify(ap2.body).slice(0, 900)).toBe(200);
    expect(await ton()).toBe(288);
    expect(await tonTheoNgay()).toEqual([{ d: '2026-11-12', q: '288' }]);
    expect(eventId).toBeTruthy();
    const xem = (await call(t, 'GET', `/api/v1/purchase/documents/${id}`)).body.data.doc;
    expect(xem.boGhiSo).toHaveLength(1);
    expect(xem.boGhiSo[0]).toMatchObject({ docNos: [ap.body.data.links[0].docNo], ban: { docDate: '2026-11-10' } });
    expect(xem.boGhiSo[0].ban.lines[0]).toMatchObject({ qty: 5 });
  });

  it('sửa giảm SL sau khi hàng đã xuất → tồn sau khi ghi âm: cảnh báo, vẫn ghi sổ được', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', { ...body(10, '2026-11-20') });
    const id = r.body.data.id;
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {})).status).toBe(200);
    // Hàng đã bán 576 hộp ngày 25/11 (dòng xuất kho giả lập cùng kho của phiếu nhập)
    const mv = (await sql<{ event_id: string; branch_id: string; warehouse_code: string }>`SELECT event_id::text, branch_id::text, warehouse_code FROM inventory_movements WHERE tenant_id = ${tid} AND sku = ${SKU} LIMIT 1`.execute(db)).rows[0]!;
    await sql`INSERT INTO inventory_movements (tenant_id, event_id, branch_id, doc_type, doc_date, line_no, kind, sku, unit, warehouse_code, qty)
      VALUES (${tid}, ${mv.event_id}, ${mv.branch_id}, 'sale', '2026-11-25', 1, 'sale', ${SKU}, 'Hộp', ${mv.warehouse_code}, -576)`.execute(db);
    expect(await ton()).toBe(288 + 480 - 576);
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${id}/unapprove`, { reason: 'NCC xuất HĐ thay thế, thực giao 2 thùng' })).status).toBe(200);
    const doc2 = { ...body(2, '2026-11-20'), id };
    const ts = await call<{ data: { rows: { sku: string; truoc: number; phieu: number; sau: number; thapNhat: number; ngayThapNhat: string; am: boolean }[] } }>(t, 'POST', '/api/v1/purchase/ton-sau-ghi', doc2);
    expect(ts.status, JSON.stringify(ts.body).slice(0, 400)).toBe(200);
    // không kể phiếu này: 288 − 576 = −288; phiếu +96 → −192, thấp nhất từ 20/11 là −192 ngày 25/11
    expect(ts.body.data.rows[0]).toMatchObject({ sku: SKU, truoc: -288, phieu: 96, sau: -192, thapNhat: -192, ngayThapNhat: '2026-11-25', am: true });
    expect((await call(t, 'PUT', `/api/v1/purchase/documents/${id}`, body(2, '2026-11-20'))).status).toBe(200);
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {})).status).toBe(200);
    expect(await ton()).toBe(-192);
  });

  it('cảnh báo vượt hạn mức / ngoài đơn không còn chặn Ghi sổ (bỏ duyệt ngoại lệ)', async () => {
    await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC bỏ ghi sổ', kind: 'supplier', creditLimit: 1000 });
    const r = await call(t, 'POST', '/api/v1/purchase/documents', body(1, '2026-11-26'));
    const ap = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`, {});
    expect(ap.status, JSON.stringify(ap.body).slice(0, 600)).toBe(200);
  });
});
