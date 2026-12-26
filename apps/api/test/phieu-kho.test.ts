// [2026-12-07 Nguyễn Văn Thủy] tài liệu 44 — phiếu nhập kho / phiếu xuất kho là chứng từ ở sổ chứng từ chung, dữ liệu gốc là dòng sổ kho (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';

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
  kt = await nguoiViTri(t);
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

// [2026-12-09 03:00 PM Nguyễn Văn Thủy] KHO — 0227: chứng từ mua KIÊM NHẬP KHO — không sinh phiếu nhập kho con (trước 0214 sinh kho.nhap:<docKey>) (đóng góp)
describe('Mua hàng kiêm nhập kho (0227): không phiếu nhập kho con, tồn từ dòng của chính chứng từ mua', () => {
  it('ghi sổ phiếu mua: tồn tăng, không có kho.nhap ở sổ chứng từ / KHO08; HT18 tra theo mặt hàng ra chứng từ mua; thẻ kho ghi "Mua hàng (kiêm nhập kho)"', async () => {
    const truoc = await ton('PK1');
    const r = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', outsideOrder: { reason: 'Phép thử' }, docDate: '2026-10-20', branchCode: 'CN-NA', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {},
      lines: [{ lineKey: 'a', sku: 'PK1', name: 'x', unit: 'Hộp', qty: 12, price: 50_000, taxCode: 'V08', lineType: 'buy' }] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`)).status).toBe(200);
    const parent = `mua-hang.document:${r.body.data.id}`;
    expect(await ton('PK1') - truoc).toBe(12);
    const con = (await sql<{ from_ref: string }>`SELECT from_ref FROM document_links WHERE tenant_id = ${tid} AND to_ref = ${parent} AND (from_ref LIKE 'kho.nhap:%' OR from_ref LIKE 'kho.xuat:%')`.execute(db)).rows;
    expect(con).toEqual([]);
    const tra = await call(t, 'GET', '/api/v1/business-documents?item=PK1&from=2026-01-01&to=2026-12-31');
    expect(tra.status, JSON.stringify(tra.body)).toBe(200);
    const refs = tra.body.data.items.map((x: { docRef: string }) => x.docRef);
    expect(refs).toContain(parent);
    expect(refs.filter((x: string) => x.startsWith('kho.nhap:') && !x.startsWith('kho.nhap:kho:nk:'))).toEqual([]);
    expect((await call(t, 'GET', '/api/v1/business-documents?item=KHONG-CO-MA&from=2026-01-01&to=2026-12-31')).body.data.items).toEqual([]);
    // [2026-12-16 04:00 PM kiennt] NT-KHO-016 — KHO08 hiện chứng từ mua kiêm phiếu nhập (dòng chỉ xem, chứng từ nguồn = phiếu mua); sổ chứng từ vẫn không có phiếu con (đóng góp)
    const ds = await call(t, 'GET', '/api/v1/kho/phieu?huong=nhap&from=2026-10-20&to=2026-10-20');
    const kiem = ds.body.data.filter((x: { direct: boolean }) => !x.direct);
    expect(kiem.every((x: { kiem: boolean }) => x.kiem)).toBe(true);
    const dongMua = kiem.find((x: { docNo: string }) => x.docNo === r.body.data.docNo);
    expect(dongMua).toMatchObject({ status: 'done', source: 'purchase', reason: 'Mua hàng', branchCode: 'CN-NA', lines: 1, total: 600_000 });
    expect(dongMua.parents.map((x: { ref: string }) => x.ref)).toEqual([parent]);
    const ct = await call(t, 'GET', `/api/v1/kho/phieu/chi-tiet?ref=${encodeURIComponent(dongMua.ref)}`);
    expect(ct.status, JSON.stringify(ct.body)).toBe(200);
    expect(ct.body.data.lines.map((x: { sku: string; qty: number }) => [x.sku, x.qty])).toEqual([['PK1', 12]]);
    // phiếu xuất (KHO09) không nhận dòng kiêm; lọc theo chi nhánh khác không ra
    expect((await call(t, 'GET', '/api/v1/kho/phieu?huong=xuat&from=2026-10-20&to=2026-10-20')).body.data.some((x: { kiem: boolean }) => x.kiem)).toBe(false);
    expect((await call(t, 'GET', '/api/v1/kho/phieu?huong=nhap&from=2026-10-20&to=2026-10-20&branchCodes=KHONG-CO')).body.data).toEqual([]);
    const the = await call(t, 'GET', '/api/v1/inventory/item-ledger?sku=PK1&from=2026-10-01&to=2026-10-31');
    expect(the.status, JSON.stringify(the.body)).toBe(200);
    expect(the.body.data.rows.find((x: { docNo: string }) => x.docNo === r.body.data.docNo)).toMatchObject({ kindLabel: 'Mua hàng (kiêm nhập kho)', inQty: 12 });
  });
});

describe('Phiếu nhập kho khác lập ở Kho (lý do theo danh mục Mục đích nhập xuất)', () => {
  const key = 'thu-nk-0001-abcdef';
  it('Ghi = chờ duyệt (tồn, sổ chưa đổi), sửa khi chờ, chỉ người có quyền duyệt mới duyệt; Duyệt: tồn tăng, Nợ 156 / Có TK của lý do; đã ghi sổ: Lập điều chỉnh 2 lần (tồn chỉ phiếu cuối), Huỷ = đảo; huỷ phiếu chờ', async () => {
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
    const xem = await nguoiViTri(t, 'vitri-kiem-soat-noi-bo');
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
    // [2026-12-17 Nguyễn Văn Thủy] DIEUCHINH — luật 16/12: đã ghi sổ không sửa / không bỏ ghi; sửa = Lập điều chỉnh (phiếu mới, số mới) — ghi sổ thì
    //   phiếu trước đảo hết, tồn chỉ tính phiếu cuối; Huỷ = đảo (đóng góp)
    expect((await call(t, 'POST', '/api/v1/kho/phieu-nhap', { ...body, sua: true })).status).toBe(409);
    const bo = await call(kt, 'POST', '/api/v1/kho/phieu-nhap/bo-duyet', { docKey: r.body.data.docKey, reason: 'Kiểm lại' });
    expect(bo.status).toBe(409);
    expect(JSON.stringify(bo.body)).toContain('Lập điều chỉnh');
    const dc1 = await call(t, 'POST', '/api/v1/kho/phieu-nhap', { ...body, key: 'thu-nk-0001-dc-01', adjustOf: { docKey: r.body.data.docKey, reason: 'Kiểm lại thực nhận 4 hộp' }, lines: [{ ...body.lines[0], qty: 4 }] });
    expect(dc1.status, JSON.stringify(dc1.body)).toBe(200);
    expect(dc1.body.data.docNo).not.toBe(r.body.data.docNo);
    expect(await ton('PK1') - truoc).toBe(3); // chờ duyệt: phiếu cũ còn hiệu lực
    await duyet('nhap', dc1.body.data.docKey);
    expect(await ton('PK1') - truoc).toBe(4); // phiếu cũ đảo hết, chỉ phiếu điều chỉnh
    expect(await butToan([r.body.data.docKey])).toEqual([]);
    expect(await butToan([dc1.body.data.docKey])).toEqual([['156', 160_000], ['711', -160_000]]);
    // điều chỉnh lần 2 từ phiếu cuối: 4 → 1
    const dc2 = await call(t, 'POST', '/api/v1/kho/phieu-nhap', { ...body, key: 'thu-nk-0001-dc-02', adjustOf: { docKey: dc1.body.data.docKey, reason: 'Trả lại NCC 3 hộp hỏng' }, lines: [{ ...body.lines[0], qty: 1 }] });
    expect(dc2.status, JSON.stringify(dc2.body)).toBe(200);
    await duyet('nhap', dc2.body.data.docKey);
    expect(await ton('PK1') - truoc).toBe(1);
    expect(await butToan([r.body.data.docKey, dc1.body.data.docKey])).toEqual([]);
    const ls = await call(t, 'GET', `/api/v1/kho/phieu/lich-su-dieu-chinh?docKey=${encodeURIComponent(dc2.body.data.docKey)}`);
    expect(ls.status, JSON.stringify(ls.body)).toBe(200);
    expect(JSON.stringify(ls.body.data)).toContain(r.body.data.docNo);
    // Huỷ phiếu cuối đã ghi sổ = đảo: tồn về như trước khi nhập
    const h = await call(t, 'POST', '/api/v1/kho/phieu-nhap/huy', { docKey: dc2.body.data.docKey, reason: 'Lập nhầm' });
    expect(h.status, JSON.stringify(h.body)).toBe(200);
    expect(await ton('PK1') - truoc).toBe(0);
    expect(await butToan([dc2.body.data.docKey])).toEqual([]);
    // Huỷ phiếu chờ: không đụng tồn, không duyệt lại được
    const cho = await call(t, 'POST', '/api/v1/kho/phieu-nhap', { ...body, key: 'thu-nk-0001-cho-01' });
    const hc = await call(t, 'POST', '/api/v1/kho/phieu-nhap/huy', { docKey: cho.body.data.docKey, reason: 'Lập nhầm' });
    expect(hc.status, JSON.stringify(hc.body)).toBe(200);
    expect(await ton('PK1') - truoc).toBe(0);
    expect((await bd(cho.body.data.ref))!.status).toBe('cancelled');
    expect((await call(kt, 'POST', '/api/v1/kho/phieu-nhap/duyet', { docKey: cho.body.data.docKey })).status).toBe(409);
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
  it('phiếu nhập chờ chứng từ (có NCC, giá tạm tính) → chứng từ mua lấy từ phiếu nhập: tồn không đổi, giá kho = giá mua, 33888 về 0, phải trả đủ thuế; huỷ chứng từ mua trả giá tạm tính', async () => {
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
    // luật 16/12: Huỷ chứng từ mua (đảo): hàng vẫn trong kho, phiếu nhập về giá tạm tính, công nợ đảo.
    const bo = await call(t, 'POST', `/api/v1/purchase/documents/${mua.body.data.id}/cancel`, { reason: 'Sai hoá đơn' });
    expect(bo.status, JSON.stringify(bo.body)).toBe(200);
    expect(await ton('PK1') - truoc).toBe(10);
    expect(await tienKho(nkKey)).toBe(400_000);
    expect(await butToan([nkKey])).toEqual([['156', 400_000], ['338', -400_000]]);
  });
});

describe('Phiếu xuất kho khác lập ngay tại Kho (KHO09)', () => {
  it('ghi sổ: tồn giảm theo phân kho, số XK riêng, giá vốn lõi tính; quá tồn chặn; gửi lại cùng khoá không ghi hai lần; điều chỉnh / huỷ (đảo) trả tồn', async () => {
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
    // luật 16/12: không bỏ ghi; Lập điều chỉnh xuất 2 → 1 (tồn chỉ tính phiếu cuối), Huỷ phiếu cuối = đảo trả tồn
    expect((await call(kt, 'POST', '/api/v1/kho/phieu-xuat/bo-duyet', { docKey: r.body.data.docKey, reason: 'Lập nhầm' })).status).toBe(409);
    const dcx = await call(t, 'POST', '/api/v1/kho/phieu-xuat', { ...body, key: 'thu-xk-0001-dc-01', adjustOf: { docKey: r.body.data.docKey, reason: 'Huỷ thực tế 1 hộp' }, lines: [{ ...body.lines[0], qty: 1 }] });
    expect(dcx.status, JSON.stringify(dcx.body)).toBe(200);
    if (dcx.body.data.status === 'pending') await duyet('xuat', dcx.body.data.docKey);
    expect(truoc - await ton('PK1')).toBe(1);
    expect((await call(t, 'POST', '/api/v1/kho/phieu-xuat/huy', { docKey: dcx.body.data.docKey, reason: 'Lập nhầm' })).status).toBe(200);
    expect(await ton('PK1')).toBe(truoc);
    // Duyệt kiểm tồn lại: phiếu chờ xuất hết tồn, trước lúc duyệt tồn đã bị xuất → chặn.
    const ton0 = await ton('PK1');
    const a = await call(t, 'POST', '/api/v1/kho/phieu-xuat', { key: 'thu-xk-0009-abcdef', docDate: '2026-11-03', branchCode: 'CN-NA', purposeCode: 'XK-HUY', lines: [{ lineKey: '1', sku: 'PK1', qty: ton0 }] });
    expect(a.status, JSON.stringify(a.body)).toBe(200);
    await lapDuyet('xuat', { key: 'thu-xk-0010-abcdef', docDate: '2026-11-03', branchCode: 'CN-NA', purposeCode: 'XK-HUY', lines: [{ lineKey: '1', sku: 'PK1', qty: 1 }] });
    const qua2 = await call(kt, 'POST', '/api/v1/kho/phieu-xuat/duyet', { docKey: a.body.data.docKey });
    expect(qua2.status).toBe(400);
    expect(JSON.stringify(qua2.body)).toContain('Xuất quá tồn');
    expect((await call(t, 'POST', '/api/v1/kho/phieu-xuat/huy', { docKey: 'kho:xk:thu-xk-0010-abcdef', reason: 'trả lại' })).status).toBe(200);
    expect((await call(t, 'POST', '/api/v1/kho/phieu-xuat/huy', { docKey: a.body.data.docKey, reason: 'thử' })).status).toBe(200);
    expect(await ton('PK1')).toBe(ton0);
  });

  it('chuyển kho không hoá đơn (tự nhận ra, không chọn lý do): hàng nhập trước chưa hoá đơn xuống cửa hàng — KHO10 theo dõi, không còn lý do xuất bán', async () => {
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
    // 0227: chuyển kho tự kiêm xuất / nhập — KHO08 / KHO09 không còn đầu nhận / đầu xuất của phiếu chuyển (theo dõi ở KHO10 + chính phiếu chuyển)
    // [2026-12-16 04:00 PM kiennt] NT-KHO-016 — đầu nhận của phiếu chuyển hiện ở KHO08 dạng dòng kiêm phiếu nhập (chỉ xem); KHO09 vẫn không (đóng góp)
    const nhanCk = (await call(t, 'GET', '/api/v1/kho/phieu?huong=nhap&branchCodes=SHOP-PK')).body.data.filter((x: { direct: boolean }) => !x.direct);
    expect(nhanCk.map((x: { kiem: boolean; source: string; branchCode: string; lines: number }) => [x.kiem, x.source, x.branchCode, x.lines])).toEqual([[true, 'transfer', 'SHOP-PK', 1]]);
    expect((await call(t, 'GET', '/api/v1/kho/phieu?huong=xuat&branchCodes=CN-NA')).body.data.filter((x: { direct: boolean }) => !x.direct)).toEqual([]);
    expect((await call(t, 'GET', '/api/v1/purchase/orders-open')).status).toBe(200);
  });

  it('thanh lý CCDC / tài sản: phiếu xuất kho lý do THANH-LY, không bắt đối tượng, hiện trong danh sách lý do', async () => {
    const ly = await call(t, 'GET', '/api/v1/kho/phieu/ly-do?huong=xuat');
    expect(ly.body.data.find((x: { code: string }) => x.code === 'THANH-LY')).toMatchObject({ name: 'Thanh lý CCDC / tài sản', doiTuong: null, loaiDoiTuong: null });
    // [2026-12-14 11:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: mã loại đối tượng luôn đi cùng chữ
    const nhap = (await call(t, 'GET', '/api/v1/kho/phieu/ly-do?huong=nhap')).body.data as { code: string; doiTuong: string | null; loaiDoiTuong: string | null }[];
    expect(nhap.find((x) => x.code === 'NHAP-CHO-MUA')).toMatchObject({ doiTuong: 'nhà cung cấp', loaiDoiTuong: 'supplier' });
    for (const x of [...nhap, ...ly.body.data]) expect(Boolean(x.loaiDoiTuong), x.code).toBe(Boolean(x.doiTuong));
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
