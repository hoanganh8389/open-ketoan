// [2026-12-07 Nguyễn Văn Thủy] tài liệu 44 — phiếu nhập kho / phiếu xuất kho là chứng từ ở sổ chứng từ chung, dữ liệu gốc là dòng sổ kho (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, nguoiDuyet, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let kt: TestCtx; // NT-KHO-010: người duyệt (khác người lập)
let tid = '';
const NCC = 'NCC-PK';
beforeAll(async () => {
  t = await setupTenant();
  const s = await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#' });
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  await call(t, 'PUT', '/api/v1/catalog/products/PK1?new=1', { name: 'Sữa thử phiếu kho', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC phiếu kho', kind: 'supplier', taxCode: '0109000011' });
  kt = await nguoiDuyet(t);
  tid = (await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${t.tenantCode}`.execute(db)).rows[0]!.id;
  await sql`INSERT INTO stock_purposes (tenant_id, code, name, direction, account_code, is_active) VALUES (${tid}, 'NK-THUA', 'Nhập hàng thừa ghi thu nhập khác', 'increase', '7118', true)
    ON CONFLICT DO NOTHING`.execute(db);
}, 400_000);
afterAll(async () => { await t.app.close(); });

const ton = async (sku: string) => Number((await sql<{ q: string }>`SELECT COALESCE(SUM(qty), 0)::text AS q FROM inventory_movements WHERE tenant_id = ${tid} AND sku = ${sku}`.execute(db)).rows[0]!.q);
const bd = async (ref: string) => (await sql<{ doc_type: string; status: string; doc_no: string }>`SELECT doc_type, status, doc_no FROM business_documents WHERE tenant_id = ${tid} AND doc_ref = ${ref}`.execute(db)).rows[0];
// NT-KHO-010: phiếu lập ở Kho chờ duyệt — kế toán (người khác) duyệt mới ghi sổ
const duyet = async (huong: 'nhap' | 'xuat', docKey: string) => {
  const r = await call(kt, 'POST', `/api/v1/kho/phieu-${huong}/duyet`, { docKey });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r;
};
const lapDuyet = async (huong: 'nhap' | 'xuat', body: Record<string, unknown>) => {
  const r = await call(t, 'POST', `/api/v1/kho/phieu-${huong}`, body);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  await duyet(huong, r.body.data.docKey);
  return r;
};
const links_ = async (from: string) => links(from);
const links = async (from: string) => (await sql<{ role: string; to_ref: string }>`SELECT role, to_ref FROM document_links WHERE tenant_id = ${tid} AND from_ref = ${from} ORDER BY role, to_ref`.execute(db)).rows;

// [2026-12-07 Nguyễn Văn Thủy] tài liệu 44 §4 — nhập trước, mua sau: chứng từ mua hoàn thiện phiếu nhập có sẵn, KHÔNG ghi kho lần hai (đóng góp)
const butToan = async (docKeys: string[]) => (await sql<{ a: string; d: string; c: string }>`SELECT l.account_code AS a, SUM(l.debit)::text AS d, SUM(l.credit)::text AS c
  FROM ledger_lines l JOIN ledger_entries le ON le.id = l.entry_id JOIN accounting_events e ON e.id = le.event_id
  WHERE e.tenant_id = ${tid} AND e.doc_key = ANY(${docKeys}::text[]) GROUP BY 1 ORDER BY 1`.execute(db)).rows
  .map((x) => [x.a.slice(0, 3), Number(x.d) - Number(x.c)] as [string, number]).filter(([, n]) => Math.abs(n) > 0.001);
const tienKho = async (docKey: string) => Number((await sql<{ t: string }>`SELECT COALESCE(SUM(m.amount), 0)::text AS t FROM inventory_movements m JOIN accounting_events e ON e.id = m.event_id
  WHERE e.tenant_id = ${tid} AND e.doc_key = ${docKey}`.execute(db)).rows[0]!.t);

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
  it('Ghi = chờ duyệt (tồn, sổ chưa đổi), sửa khi chờ, chỉ người có quyền duyệt mới duyệt; Duyệt: tồn tăng, Nợ 156 / Có TK của lý do; huỷ đã ghi sổ chặn; bỏ duyệt về chờ; huỷ phiếu chờ', async () => {
    const truoc = await ton('PK1');
    const body = { key, docDate: '2026-10-21', branchCode: 'CN-NA', purposeCode: 'NK-THUA', lines: [{ lineKey: '1', sku: 'PK1', name: 'Sữa thử phiếu kho', unit: 'Hộp', qty: 2, price: 40_000, lotNo: 'LOT-PK', expDate: '2027-06-30' }] };
    const r = await call(t, 'POST', '/api/v1/kho/phieu-nhap', body);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data).toMatchObject({ duplicate: false, status: 'pending' });
    const ref = r.body.data.ref as string;
    // Chờ duyệt: tồn không đổi, chưa bút toán; phiếu ở sổ chứng từ chung trạng thái chờ, dòng đọc từ nội dung phiếu.
    expect(await ton('PK1') - truoc).toBe(0);
    expect(await butToan([r.body.data.docKey])).toEqual([]);
    expect(await bd(ref)).toMatchObject({ doc_type: 'stock.receipt', status: 'pending', doc_no: r.body.data.docNo });
    let ctCho = await call(t, 'GET', `/api/v1/kho/phieu/chi-tiet?ref=${encodeURIComponent(ref)}`);
    expect(ctCho.status, JSON.stringify(ctCho.body)).toBe(200);
    expect(ctCho.body.data).toMatchObject({ eventStatus: 'pending', noiDung: { purposeCode: 'NK-THUA', lines: [{ sku: 'PK1', qty: 2, price: 40_000, lotNo: 'LOT-PK' }] } });
    expect(ctCho.body.data.lines.map((l: { sku: string; qty: number }) => [l.sku, l.qty])).toEqual([['PK1', 2]]);
    // Sửa khi chờ: SL 2 → 3, cùng số phiếu.
    const sua = await call(t, 'POST', '/api/v1/kho/phieu-nhap', { ...body, sua: true, lines: [{ ...body.lines[0], qty: 3 }] });
    expect(sua.status, JSON.stringify(sua.body)).toBe(200);
    expect(sua.body.data.docNo).toBe(r.body.data.docNo);
    ctCho = await call(t, 'GET', `/api/v1/kho/phieu/chi-tiet?ref=${encodeURIComponent(ref)}`);
    expect(ctCho.body.data.lines.map((l: { qty: number }) => l.qty)).toEqual([3]);
    expect((await bd(ref))!.status).toBe('pending');
    // Không được cấp quyền duyệt → chặn.
    const xem = await nguoiDuyet(t, 'viewer');
    const khongQuyen = await call(xem, 'POST', '/api/v1/kho/phieu-nhap/duyet', { docKey: r.body.data.docKey });
    expect(khongQuyen.status, JSON.stringify(khongQuyen.body)).toBe(403);
    expect(await ton('PK1') - truoc).toBe(0);
    await duyet('nhap', r.body.data.docKey);
    expect(await ton('PK1') - truoc).toBe(3);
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
    // Đã ghi sổ: huỷ / sửa chặn — bỏ duyệt trước.
    expect((await call(t, 'POST', '/api/v1/kho/phieu-nhap/huy', { docKey: r.body.data.docKey, reason: 'Lập nhầm' })).status).toBe(409);
    expect((await call(t, 'POST', '/api/v1/kho/phieu-nhap', { ...body, sua: true })).status).toBe(409);
    // Bỏ duyệt: phải có lý do; đảo bút toán, gỡ tồn, về chờ duyệt.
    expect((await call(kt, 'POST', '/api/v1/kho/phieu-nhap/bo-duyet', { docKey: r.body.data.docKey, reason: '' })).status).toBe(400);
    const bo = await call(kt, 'POST', '/api/v1/kho/phieu-nhap/bo-duyet', { docKey: r.body.data.docKey, reason: 'Kiểm lại' });
    expect(bo.status, JSON.stringify(bo.body)).toBe(200);
    expect(await ton('PK1') - truoc).toBe(0);
    expect(await butToan([r.body.data.docKey])).toEqual([]);
    expect(await bd(ref)).toMatchObject({ status: 'pending', doc_no: r.body.data.docNo });
    // Huỷ phiếu chờ.
    const h = await call(t, 'POST', '/api/v1/kho/phieu-nhap/huy', { docKey: r.body.data.docKey, reason: 'Lập nhầm' });
    expect(h.status, JSON.stringify(h.body)).toBe(200);
    expect(await ton('PK1') - truoc).toBe(0);
    expect((await bd(ref))!.status).toBe('cancelled');
    expect((await call(kt, 'POST', '/api/v1/kho/phieu-nhap/duyet', { docKey: r.body.data.docKey })).status).toBe(409);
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

describe('Nhập trước, hoàn thiện mua sau (NHAP-CHO-MUA)', () => {
  it('phiếu nhập chờ chứng từ (có NCC, giá tạm tính) → chứng từ mua lấy từ phiếu nhập: tồn không đổi, giá kho = giá mua, 33888 về 0, phải trả đủ thuế; bỏ duyệt trả giá tạm tính', async () => {
    // Thiếu NCC → chặn.
    const thieu = await call(t, 'POST', '/api/v1/kho/phieu-nhap', { key: 'thu-nkcm-0000-abcd', docDate: '2026-10-25', branchCode: 'CN-NA', purposeCode: 'NHAP-CHO-MUA', lines: [{ lineKey: '1', sku: 'PK1', qty: 1 }] });
    expect(thieu.status).toBe(400);
    const truoc = await ton('PK1');
    const nk = await call(t, 'POST', '/api/v1/kho/phieu-nhap', { key: 'thu-nkcm-0001-abcd', docDate: '2026-10-25', branchCode: 'CN-NA', purposeCode: 'NHAP-CHO-MUA', partnerCode: NCC,
      lines: [{ lineKey: '1', sku: 'PK1', name: 'Sữa thử phiếu kho', unit: 'Hộp', qty: 6, price: 40_000, lotNo: 'LOT-CM1', expDate: '2027-08-31' }, { lineKey: '2', sku: 'PK1', name: 'Sữa thử phiếu kho', unit: 'Hộp', qty: 4, price: 40_000, lotNo: 'LOT-CM2', expDate: '2027-09-30' }] });
    expect(nk.status, JSON.stringify(nk.body)).toBe(200);
    const nkKey = nk.body.data.docKey as string;
    // Chưa duyệt: chưa vào danh sách chờ chứng từ mua; chứng từ mua lấy từ phiếu chờ bị chặn.
    expect((await call(t, 'GET', `/api/v1/purchase/stock-receipts-pending?branchCode=CN-NA&partnerCode=${NCC}`)).body.data.map((x: { docKey: string }) => x.docKey)).not.toContain(nkKey);
    const som = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', stockReceiptKey: nkKey, outsideOrder: { reason: 'Hàng về trước chứng từ' }, docDate: '2026-10-28', branchCode: 'CN-NA', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {},
      lines: [{ lineKey: 'a', sku: 'PK1', name: 'Sữa thử phiếu kho', unit: 'Hộp', qty: 10, price: 45_000, taxCode: 'V08', lineType: 'buy' }] });
    expect(som.status, JSON.stringify(som.body)).toBe(400);
    expect(JSON.stringify(som.body)).toContain('chưa duyệt');
    await duyet('nhap', nkKey);
    expect(await ton('PK1') - truoc).toBe(10);
    expect(await butToan([nkKey])).toEqual([['156', 400_000], ['338', -400_000]]);
    // Chờ chứng từ mua.
    const cho = await call(t, 'GET', `/api/v1/purchase/stock-receipts-pending?branchCode=CN-NA&partnerCode=${NCC}`);
    expect(cho.status, JSON.stringify(cho.body)).toBe(200);
    expect(cho.body.data.map((x: { docKey: string }) => x.docKey)).toContain(nkKey);
    // Chứng từ mua: sai SL → không duyệt được; đúng SL → duyệt.
    const tao = (qty: number) => call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', stockReceiptKey: nkKey, outsideOrder: { reason: 'Hàng về trước chứng từ' }, docDate: '2026-10-28', branchCode: 'CN-NA', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {},
      invoice: { no: '0001234', serial: 'C26TAA', date: '2026-10-28' },
      lines: [{ lineKey: 'a', sku: 'PK1', name: 'Sữa thử phiếu kho', unit: 'Hộp', qty, price: 45_000, taxCode: 'V08', lineType: 'buy' }] });
    const sai = await tao(9);
    expect(sai.status, JSON.stringify(sai.body)).toBe(201);
    const duyetSai = await call(t, 'POST', `/api/v1/purchase/documents/${sai.body.data.id}/approve`);
    expect(duyetSai.status, JSON.stringify(duyetSai.body)).toBe(400);
    expect(JSON.stringify(duyetSai.body)).toContain('chứng từ mua 9, phiếu nhập 10');
    // Một phiếu nhập một chứng từ mua: phiếu thứ hai chặn khi lưu.
    expect((await tao(10)).status).toBe(409);
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${sai.body.data.id}/cancel`)).status).toBe(200);
    const mua = await tao(10);
    expect(mua.status, JSON.stringify(mua.body)).toBe(201);
    const ok = await call(t, 'POST', `/api/v1/purchase/documents/${mua.body.data.id}/approve`);
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    // Kho: không ghi lần hai, giá trị = giá mua (theo lô, chia theo SL), cùng số phiếu nhập.
    expect(await ton('PK1') - truoc).toBe(10);
    expect(await tienKho(nkKey)).toBe(450_000);
    const links = ok.body.data.links as { docKey: string; role: string }[];
    expect(links.map((l) => l.docKey)).toContain(nkKey);
    const tatCa = links.map((l) => l.docKey);
    // Sổ: 156 = 450.000, 1331 = 36.000, 33888 về 0, phải trả NCC 486.000.
    expect(await butToan(tatCa)).toEqual([['133', 36_000], ['156', 450_000], ['331', -486_000]]);
    expect((await bd(`kho.nhap:${nkKey}`))!.doc_no).toBe(nk.body.data.docNo);
    // HT18: phiếu nhập kho có chứng từ cha là chứng từ mua.
    expect((await links_(`kho.nhap:${nkKey}`)).some((l) => l.role === 'source' && l.to_ref === `mua-hang.document:${mua.body.data.id}`)).toBe(true);
    // Không còn ở danh sách chờ; huỷ phiếu nhập bị chặn khi còn chứng từ mua.
    expect((await call(t, 'GET', '/api/v1/purchase/stock-receipts-pending?branchCode=CN-NA')).body.data.map((x: { docKey: string }) => x.docKey)).not.toContain(nkKey);
    expect((await call(t, 'POST', '/api/v1/kho/phieu-nhap/huy', { docKey: nkKey, reason: 'thử' })).status).toBe(409);
    const boNk = await call(kt, 'POST', '/api/v1/kho/phieu-nhap/bo-duyet', { docKey: nkKey, reason: 'thử' });
    expect(boNk.status, JSON.stringify(boNk.body)).toBe(409);
    expect(JSON.stringify(boNk.body)).toContain('chứng từ mua');
    // Bỏ duyệt chứng từ mua: hàng vẫn trong kho, phiếu nhập về giá tạm tính, công nợ đảo.
    const bo = await call(t, 'POST', `/api/v1/purchase/documents/${mua.body.data.id}/unapprove`, { reason: 'Sai hoá đơn' });
    expect(bo.status, JSON.stringify(bo.body)).toBe(200);
    expect(await ton('PK1') - truoc).toBe(10);
    expect(await tienKho(nkKey)).toBe(400_000);
    expect(await butToan([nkKey])).toEqual([['156', 400_000], ['338', -400_000]]);
  });
});

describe('Phiếu xuất kho khác lập ngay tại Kho (KHO09)', () => {
  it('ghi sổ: tồn giảm theo phân kho, số XK riêng, giá vốn lõi tính; quá tồn chặn; gửi lại cùng khoá không ghi hai lần; huỷ trả tồn', async () => {
    await sql`INSERT INTO stock_purposes (tenant_id, code, name, direction, account_code, is_active) VALUES (${tid}, 'XK-HUY', 'Huỷ hàng', 'decrease', '6328', true) ON CONFLICT DO NOTHING`.execute(db);
    const truoc = await ton('PK1');
    const qua = await call(t, 'POST', '/api/v1/kho/phieu-xuat', { key: 'thu-xk-0000-abcdef', docDate: '2026-11-02', branchCode: 'CN-NA', purposeCode: 'XK-HUY', lines: [{ lineKey: '1', sku: 'PK1', qty: truoc + 100 }] });
    expect(qua.status).toBe(400);
    expect(JSON.stringify(qua.body)).toContain('Xuất quá tồn');
    const body = { key: 'thu-xk-0001-abcdef', docDate: '2026-11-02', branchCode: 'CN-NA', purposeCode: 'XK-HUY', receiverName: 'Kho huỷ', lines: [{ lineKey: '1', sku: 'PK1', name: 'Sữa thử phiếu kho', unit: 'Hộp', qty: 2 }] };
    const r = await call(t, 'POST', '/api/v1/kho/phieu-xuat', body);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.docNo).toMatch(/^XK26\d{5}$/);
    expect(truoc - await ton('PK1')).toBe(0); // chờ duyệt
    await duyet('xuat', r.body.data.docKey);
    expect(truoc - await ton('PK1')).toBe(2);
    const ref = r.body.data.ref as string;
    expect(await bd(ref)).toMatchObject({ doc_type: 'stock.issue', status: 'done', doc_no: r.body.data.docNo });
    // Phiếu xuất 0 đ: lõi ghi giá vốn khi tính giá vốn cuối kỳ (bình quân) — chưa có bút toán, phiếu đánh dấu chưa định giá.
    expect(await butToan([r.body.data.docKey])).toEqual([]);
    expect((await call(t, 'POST', '/api/v1/kho/phieu-xuat', body)).body.data.duplicate).toBe(true);
    expect(truoc - await ton('PK1')).toBe(2);
    const ds = await call(t, 'GET', '/api/v1/kho/phieu?huong=xuat');
    expect(ds.body.data.find((x: { ref: string }) => x.ref === ref)).toMatchObject({ reason: 'Huỷ hàng', direct: true });
    expect((await call(t, 'POST', '/api/v1/kho/phieu-xuat/huy', { docKey: r.body.data.docKey, reason: 'Lập nhầm' })).status).toBe(409);
    expect((await call(kt, 'POST', '/api/v1/kho/phieu-xuat/bo-duyet', { docKey: r.body.data.docKey, reason: 'Lập nhầm' })).status).toBe(200);
    expect(await ton('PK1')).toBe(truoc);
    expect((await call(t, 'POST', '/api/v1/kho/phieu-xuat/huy', { docKey: r.body.data.docKey, reason: 'Lập nhầm' })).status).toBe(200);
    expect(await ton('PK1')).toBe(truoc);
    // Duyệt kiểm tồn lại: phiếu chờ xuất hết tồn, trước lúc duyệt tồn đã bị xuất → chặn.
    const ton0 = await ton('PK1');
    const a = await call(t, 'POST', '/api/v1/kho/phieu-xuat', { key: 'thu-xk-0009-abcdef', docDate: '2026-11-03', branchCode: 'CN-NA', purposeCode: 'XK-HUY', lines: [{ lineKey: '1', sku: 'PK1', qty: ton0 }] });
    expect(a.status, JSON.stringify(a.body)).toBe(200);
    await lapDuyet('xuat', { key: 'thu-xk-0010-abcdef', docDate: '2026-11-03', branchCode: 'CN-NA', purposeCode: 'XK-HUY', lines: [{ lineKey: '1', sku: 'PK1', qty: 1 }] });
    const qua2 = await call(kt, 'POST', '/api/v1/kho/phieu-xuat/duyet', { docKey: a.body.data.docKey });
    expect(qua2.status).toBe(400);
    expect(JSON.stringify(qua2.body)).toContain('Xuất quá tồn');
    expect((await call(kt, 'POST', '/api/v1/kho/phieu-xuat/bo-duyet', { docKey: 'kho:xk:thu-xk-0010-abcdef', reason: 'trả lại' })).status).toBe(200);
    expect((await call(t, 'POST', '/api/v1/kho/phieu-xuat/huy', { docKey: a.body.data.docKey, reason: 'thử' })).status).toBe(200);
    expect(await ton('PK1')).toBe(ton0);
  });

  it('chuyển kho không hoá đơn (tự nhận ra, không chọn lý do): hàng nhập trước chưa hoá đơn xuống cửa hàng — KHO10 theo dõi, đầu nhận ghi Nhận kho không hoá đơn; không còn lý do xuất bán', async () => {
    const ly = await call(t, 'GET', '/api/v1/kho/phieu/ly-do?huong=xuat');
    expect(ly.body.data.find((x: { code: string }) => x.code === 'XUAT-CHO-BAN')).toBeUndefined();
    expect((await call(t, 'POST', '/api/v1/branches', { code: 'SHOP-PK', name: 'Cửa hàng phiếu kho' })).status).toBeLessThan(300);
    expect((await call(t, 'POST', '/api/v1/warehouses', { code: 'SPK', branchCode: 'SHOP-PK', name: 'Kho cửa hàng', isDefault: true })).status).toBeLessThan(300);
    await lapDuyet('nhap', { key: 'thu-nkhd-0001-abcd', docDate: '2026-11-05', branchCode: 'CN-NA', purposeCode: 'NHAP-CHO-MUA', partnerCode: NCC,
      lines: [{ lineKey: '1', sku: 'PK1', name: 'Sữa thử phiếu kho', unit: 'Hộp', qty: 5, price: 40_000 }] });
    const ck = await call<{ data: { id: string; docNo: string } }>(t, 'POST', '/api/v1/kho/transfers', { docDate: '2026-11-06', fromBranchCode: 'CN-NA', toBranchCode: 'SHOP-PK',
      lines: [{ lineKey: 'a', sku: 'PK1', name: 'Sữa thử phiếu kho', unit: 'Hộp', qty: 2 }], receiveNow: true });
    expect(ck.status, JSON.stringify(ck.body)).toBeLessThan(300);
    // không chọn lý do: phần mềm tự nhận ra hàng chưa hoá đơn theo phiếu nhập trước
    expect((await call(t, 'GET', `/api/v1/kho/transfers/${ck.body.data.id}`)).body.data.reasonCode).toBe('KHONG-HD');
    const cho = await call(t, 'GET', '/api/v1/kho/phieu/chuyen-khong-hoa-don?branchCode=SHOP-PK');
    expect(cho.body.data.find((x: { id: string }) => x.id === ck.body.data.id)).toMatchObject({ toBranchCode: 'SHOP-PK', lines: [{ sku: 'PK1', qty: 2, choHoaDon: true }] });
    const nhan = await call(t, 'GET', '/api/v1/kho/phieu?huong=nhap&branchCodes=SHOP-PK');
    expect(nhan.body.data.map((x: { reason: string }) => x.reason)).toContain('Nhận kho không hoá đơn');
    const xuat = await call(t, 'GET', '/api/v1/kho/phieu?huong=xuat&branchCodes=CN-NA');
    expect(xuat.body.data.map((x: { reason: string }) => x.reason)).toContain('Chuyển kho không hoá đơn');
    expect((await call(t, 'GET', '/api/v1/purchase/orders-open')).status).toBe(200);
  });

  it('thanh lý CCDC / tài sản: phiếu xuất kho lý do THANH-LY, không bắt đối tượng, hiện trong danh sách lý do', async () => {
    const ly = await call(t, 'GET', '/api/v1/kho/phieu/ly-do?huong=xuat');
    expect(ly.body.data.find((x: { code: string }) => x.code === 'THANH-LY')).toMatchObject({ name: 'Thanh lý CCDC / tài sản', doiTuong: null });
    const r = await call(t, 'POST', '/api/v1/kho/phieu-xuat', { key: 'thu-thly-001-abcd', docDate: '2026-11-04', branchCode: 'CN-NA', purposeCode: 'THANH-LY', lines: [{ lineKey: '1', sku: 'PK1', qty: 1 }] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    // Chủ sở hữu toàn quyền: tự lập, tự duyệt được.
    const tuDuyet = await call(t, 'POST', '/api/v1/kho/phieu-xuat/duyet', { docKey: r.body.data.docKey });
    expect(tuDuyet.status, JSON.stringify(tuDuyet.body)).toBe(200);
    expect(tuDuyet.body.data.status).toBe('posted');
  });
  // [2026-12-07 06:00 PM Nguyễn Văn Thủy] HT — tài liệu 45: kho không quyết định TK; TK ngầm định một nơi ACC41;
  // kế toán thấy và chọn TK đối ứng trên phiếu (đóng góp)
  it('TK Nợ / Có: gợi ý theo mục đích (ACC41), đổi mục đích đổi theo, TK đối ứng kế toán chọn trên phiếu thắng mục đích', async () => {
    const goiY = (body: Record<string, unknown>) => call<{ data: { counter: { code: string; source: string }; lines: { sku: string; debit: string; credit: string }[]; errors: string[] } }>(t, 'POST', '/api/v1/posting/goi-y-tai-khoan', body);
    // chưa khai gì ở mặt hàng: TK kho = Quy tắc hạch toán, đối ứng = mục đích
    let g = await goiY({ direction: 'decrease', purposeCode: 'THANH-LY', skus: ['PK1'] });
    expect(g.status, JSON.stringify(g.body)).toBe(200);
    expect(g.body.data.lines[0]).toMatchObject({ sku: 'PK1', debit: '8111', credit: '1561' });
    // đổi mục đích → đối ứng đổi theo
    g = await goiY({ direction: 'increase', purposeCode: 'NK-THUA', skus: ['PK1'] });
    expect(g.body.data.lines[0]).toMatchObject({ debit: '1561', credit: '7118' });
    // TK đối ứng không phải TK chi tiết → báo ngay trên phiếu
    g = await goiY({ direction: 'increase', purposeCode: 'NK-THUA', counterAccount: '338', skus: ['PK1'] });
    expect(g.body.data.errors.join(' ')).toContain('338');
    // phiếu nhập kho có giá: ghi sổ Nợ 1561 / Có TK kế toán chọn (3381) — không theo mục đích 7118
    g = await goiY({ direction: 'increase', purposeCode: 'NK-THUA', counterAccount: '3381', skus: ['PK1'] });
    expect(g.body.data.counter).toMatchObject({ code: '3381', source: 'Kế toán chọn' });
    await lapDuyet('nhap', { key: 'thu-tkdu-0001-abcd', docDate: '2026-11-07', branchCode: 'CN-NA', purposeCode: 'NK-THUA', counterAccount: '3381',
      lines: [{ lineKey: '1', sku: 'PK1', name: 'Sữa thử phiếu kho', unit: 'Hộp', qty: 2, price: 100_000 }] });
    const so = (await sql<{ account_code: string; debit: string; credit: string }>`
      SELECT l.account_code, l.debit::text, l.credit::text FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
       WHERE e.tenant_id = ${tid} AND e.status = 'posted' AND e.event_id IN (SELECT id FROM accounting_events WHERE tenant_id = ${tid} AND doc_key = 'kho:nk:thu-tkdu-0001-abcd')
       ORDER BY l.account_code`.execute(db)).rows;
    expect(so.map((r) => [r.account_code, Number(r.debit), Number(r.credit)])).toEqual([['1561', 200000, 0], ['3381', 0, 200000]]);
  });
});
