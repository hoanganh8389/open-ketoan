// [2026-12-07 Nguyễn Văn Thủy] tài liệu 44 — phiếu nhập kho / phiếu xuất kho là chứng từ ở sổ chứng từ chung, dữ liệu gốc là dòng sổ kho (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let tid = '';
const NCC = 'NCC-PK';
beforeAll(async () => {
  t = await setupTenant();
  const s = await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#' });
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  await call(t, 'PUT', '/api/v1/catalog/products/PK1?new=1', { name: 'Sữa thử phiếu kho', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC phiếu kho', kind: 'supplier', taxCode: '0109000011' });
  tid = (await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${t.tenantCode}`.execute(db)).rows[0]!.id;
  await sql`INSERT INTO stock_purposes (tenant_id, code, name, direction, account_code, is_active) VALUES (${tid}, 'NK-THUA', 'Nhập hàng thừa ghi thu nhập khác', 'increase', '7118', true)
    ON CONFLICT DO NOTHING`.execute(db);
}, 400_000);
afterAll(async () => { await t.app.close(); });

const ton = async (sku: string) => Number((await sql<{ q: string }>`SELECT COALESCE(SUM(qty), 0)::text AS q FROM inventory_movements WHERE tenant_id = ${tid} AND sku = ${sku}`.execute(db)).rows[0]!.q);
const bd = async (ref: string) => (await sql<{ doc_type: string; status: string; doc_no: string }>`SELECT doc_type, status, doc_no FROM business_documents WHERE tenant_id = ${tid} AND doc_ref = ${ref}`.execute(db)).rows[0];
const links = async (from: string) => (await sql<{ role: string; to_ref: string }>`SELECT role, to_ref FROM document_links WHERE tenant_id = ${tid} AND from_ref = ${from} ORDER BY role, to_ref`.execute(db)).rows;

describe('Mua hàng nhập kho → Phiếu nhập kho ở HT18 (không nhân bản dòng)', () => {
  it('ghi sổ phiếu mua: sinh kho.nhap:<docKey> stock.receipt, nối source về chứng từ mua, ledger về bút toán; dòng phiếu = dòng sổ kho', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', outsideOrder: { reason: 'Phép thử' }, docDate: '2026-10-20', branchCode: 'CN-NA', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {},
      lines: [{ lineKey: 'a', sku: 'PK1', name: 'x', unit: 'Hộp', qty: 12, price: 50_000, taxCode: 'V08', lineType: 'buy' }] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`)).status).toBe(200);
    const parent = `mua-hang.document:${r.body.data.id}`;
    const nhap = (await sql<{ from_ref: string }>`SELECT from_ref FROM document_links WHERE tenant_id = ${tid} AND to_ref = ${parent} AND role = 'source' AND from_ref LIKE 'kho.nhap:%'`.execute(db)).rows;
    expect(nhap).toHaveLength(1);
    expect(await bd(nhap[0]!.from_ref)).toMatchObject({ doc_type: 'stock.receipt', status: 'done' });
    expect((await links(nhap[0]!.from_ref)).map((l) => l.role)).toEqual(['ledger', 'source']);
    const ct = await call(t, 'GET', `/api/v1/kho/phieu/chi-tiet?ref=${encodeURIComponent(nhap[0]!.from_ref)}`);
    expect(ct.status, JSON.stringify(ct.body)).toBe(200);
    expect(ct.body.data.lines.map((l: { sku: string; qty: number }) => [l.sku, l.qty])).toEqual([['PK1', 12]]);
    expect(ct.body.data.parents.map((p: { ref: string }) => p.ref)).toEqual([parent]);
    // 0215: số riêng NK, số chứng từ mua ở meta.parentNo; dựng lại (sửa / ghi lại / chạy lại migration) không đổi số, không sinh trùng.
    const bdRow = (await sql<{ doc_no: string; meta: { parentNo: string } }>`SELECT doc_no, meta FROM business_documents WHERE tenant_id = ${tid} AND doc_ref = ${nhap[0]!.from_ref}`.execute(db)).rows[0]!;
    expect(bdRow.doc_no).toMatch(/^NK26\d{5}$/);
    expect(bdRow.meta.parentNo).toBe(r.body.data.docNo);
    const ev = (await sql<{ id: string }>`SELECT id FROM accounting_events WHERE tenant_id = ${tid} AND doc_key = ${nhap[0]!.from_ref.slice('kho.nhap:'.length)}`.execute(db)).rows[0]!.id;
    await sql`SELECT bizcity_doc_put_stock(${tid}::bigint, ${ev}::bigint)`.execute(db);
    await sql`SELECT bizcity_doc_put_stock(${tid}::bigint, ${ev}::bigint)`.execute(db);
    const lai = (await sql<{ doc_no: string; n: string }>`SELECT min(doc_no) AS doc_no, count(*)::text AS n FROM business_documents WHERE tenant_id = ${tid} AND doc_ref LIKE ${`kho.%:${nhap[0]!.from_ref.slice('kho.nhap:'.length)}`}`.execute(db)).rows[0]!;
    expect([lai.doc_no, Number(lai.n)]).toEqual([bdRow.doc_no, 1]);
    // HT18 tra theo mặt hàng: thấy phiếu nhập kho VÀ chứng từ mua (dòng của chứng từ), danh sách lẫn hành trình.
    const tra = await call(t, 'GET', '/api/v1/business-documents?item=PK1&from=2026-01-01&to=2026-12-31');
    expect(tra.status, JSON.stringify(tra.body)).toBe(200);
    const refs = tra.body.data.items.map((x: { docRef: string }) => x.docRef);
    expect(refs).toEqual(expect.arrayContaining([nhap[0]!.from_ref, parent]));
    expect(tra.body.data.itemSkus).toEqual(['PK1']);
    const traHt = await call(t, 'GET', '/api/v1/business-documents/journey?item=PK1&from=2026-01-01&to=2026-12-31');
    expect(traHt.body.data.seeds).toEqual(expect.arrayContaining([nhap[0]!.from_ref, parent]));
    // Mã không có chứng từ nào → rỗng (không tự gán).
    expect((await call(t, 'GET', '/api/v1/business-documents?item=KHONG-CO-MA&from=2026-01-01&to=2026-12-31')).body.data.items).toEqual([]);
    // Hành trình HT18 từ chứng từ mua thấy phiếu nhập kho.
    const j = await call(t, 'GET', `/api/v1/business-documents/journey?docRef=${encodeURIComponent(parent)}`);
    expect(j.status, JSON.stringify(j.body)).toBe(200);
    expect(JSON.stringify(j.body.data)).toContain('stock.receipt');
    // Danh sách Nhập kho có phiếu sinh từ mua hàng.
    const ds = await call(t, 'GET', '/api/v1/kho/phieu?huong=nhap');
    expect(ds.body.data.find((x: { ref: string }) => x.ref === nhap[0]!.from_ref)).toMatchObject({ reason: 'Mua hàng', direct: false });
  });
});

describe('Phiếu nhập kho khác lập ở Kho (lý do theo danh mục Mục đích nhập xuất)', () => {
  const key = 'thu-nk-0001-abcdef';
  it('ghi sổ: tồn tăng, Nợ 156 / Có TK của lý do, phiếu ở HT18; gửi lại cùng khoá không ghi lần hai; huỷ thì gỡ tồn và phiếu huỷ', async () => {
    const truoc = await ton('PK1');
    const body = { key, docDate: '2026-10-21', branchCode: 'CN-NA', purposeCode: 'NK-THUA', lines: [{ lineKey: '1', sku: 'PK1', name: 'Sữa thử phiếu kho', unit: 'Hộp', qty: 3, price: 40_000, lotNo: 'LOT-PK', expDate: '2027-06-30' }] };
    const r = await call(t, 'POST', '/api/v1/kho/phieu-nhap', body);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.duplicate).toBe(false);
    expect(await ton('PK1') - truoc).toBe(3);
    const ref = r.body.data.ref as string;
    expect(await bd(ref)).toMatchObject({ doc_type: 'stock.receipt', status: 'done', doc_no: r.body.data.docNo });
    const but = (await sql<{ a: string; d: string; c: string }>`SELECT l.account_code AS a, SUM(l.debit)::text AS d, SUM(l.credit)::text AS c FROM ledger_lines l JOIN ledger_entries le ON le.id = l.entry_id AND NOT le.is_reversal JOIN accounting_events e ON e.id = le.event_id
      WHERE e.tenant_id = ${tid} AND e.doc_key = ${r.body.data.docKey} GROUP BY 1 ORDER BY 1`.execute(db)).rows.map((x) => [x.a.slice(0, 3), Number(x.d), Number(x.c)]);
    expect(but).toEqual([['156', 120_000, 0], ['711', 0, 120_000]]);
    // Gửi lại cùng khoá (bấm Ghi hai lần, mạng chập chờn): không ghi lần hai.
    const lai = await call(t, 'POST', '/api/v1/kho/phieu-nhap', body);
    expect(lai.status, JSON.stringify(lai.body)).toBe(200);
    expect(lai.body.data.duplicate).toBe(true);
    expect(await ton('PK1') - truoc).toBe(3);
    // Danh sách: lý do là tên mục đích, phiếu lập ở Kho.
    const ds = await call(t, 'GET', '/api/v1/kho/phieu?huong=nhap');
    expect(ds.body.data.find((x: { ref: string }) => x.ref === ref)).toMatchObject({ reason: 'Nhập hàng thừa ghi thu nhập khác', direct: true, total: 120_000 });
    // Truy vết dòng theo lô: lô có số → thấy lần nhập này.
    const ct = await call(t, 'GET', `/api/v1/kho/phieu/chi-tiet?ref=${encodeURIComponent(ref)}`);
    expect(ct.body.data.lines[0].lots).toEqual([{ lotNo: 'LOT-PK', expDate: '2027-06-30', qty: 3 }]);
    const tv = await call(t, 'GET', `/api/v1/kho/truy-vet?movementId=${ct.body.data.lines[0].movementId}`);
    expect(tv.body.data[0]).toMatchObject({ lotNo: 'LOT-PK', traceable: true });
    expect(tv.body.data[0].moves.map((m: { qty: number; ref: string }) => [m.qty, m.ref])).toEqual([[3, ref]]);
    // HT18 tra theo lô: chỉ phiếu có lô đó.
    const theoLo = await call(t, 'GET', '/api/v1/business-documents?lot=LOT-PK&from=2026-01-01&to=2026-12-31');
    expect(theoLo.body.data.items.map((x: { docRef: string }) => x.docRef)).toEqual([ref]);
    // Huỷ.
    const h = await call(t, 'POST', '/api/v1/kho/phieu-nhap/huy', { docKey: r.body.data.docKey, reason: 'Lập nhầm' });
    expect(h.status, JSON.stringify(h.body)).toBe(200);
    expect(await ton('PK1') - truoc).toBe(0);
    expect((await bd(ref))!.status).toBe('cancelled');
  });

  it('phiếu nhập chưa có giá: ghi được, đánh dấu Chưa định giá (không coi 0 là giá nhập)', async () => {
    const r = await call(t, 'POST', '/api/v1/kho/phieu-nhap', { key: 'thu-nk-0004-abcdef', docDate: '2026-10-22', branchCode: 'CN-NA', purposeCode: 'NK-THUA', lines: [{ lineKey: '1', sku: 'PK1', qty: 2 }] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const ds = await call(t, 'GET', '/api/v1/kho/phieu?huong=nhap');
    expect(ds.body.data.find((x: { ref: string }) => x.ref === r.body.data.ref)).toMatchObject({ unpriced: 1, docNo: r.body.data.docNo });
  });

  it('chặn: lý do xuất dùng cho phiếu nhập, lý do không có trong danh mục', async () => {
    await sql`INSERT INTO stock_purposes (tenant_id, code, name, direction, account_code, is_active) VALUES (${tid}, 'XK-HUY', 'Huỷ hàng', 'decrease', '6328', true) ON CONFLICT DO NOTHING`.execute(db);
    const a = await call(t, 'POST', '/api/v1/kho/phieu-nhap', { key: 'thu-nk-0002-abcdef', docDate: '2026-10-21', branchCode: 'CN-NA', purposeCode: 'XK-HUY', lines: [{ lineKey: '1', sku: 'PK1', qty: 1 }] });
    expect(a.status).toBe(400);
    const b = await call(t, 'POST', '/api/v1/kho/phieu-nhap', { key: 'thu-nk-0003-abcdef', docDate: '2026-10-21', branchCode: 'CN-NA', purposeCode: 'KHONG-CO', lines: [{ lineKey: '1', sku: 'PK1', qty: 1 }] });
    expect(b.status).toBe(400);
  });
});
