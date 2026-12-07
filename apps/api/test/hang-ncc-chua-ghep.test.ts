/**
 * [2026-12-04 07:55 PM Nguyễn Văn Thủy] HD — hàng NCC chưa ghép mã nhập kho ngay, không tạo mặt hàng DM10 (0204, docs/nghiep-vu/39 § 6) (đóng góp)
 *   1. Hoá đơn 2 dòng chưa ghép → mã tạm; phiếu nhập duyệt được; DM10 không thêm dòng; sổ kho gắn định danh; sổ cái đủ tiền.
 *   2. Hoá đơn sau cùng NCC, cùng mã hàng NCC (cùng ĐVT) → cùng mã tạm; khác ĐVT → mã tạm khác.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { readRunLog } from '@bizcity/platform/core/run-log';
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
  // [2026-12-04 11:30 PM Nguyễn Văn Thủy] HD — phiếu ghép mã (0207–0208): đề nghị → người khác duyệt → tồn mã tạm sang mã mình × tỉ lệ, sổ cái không đổi, hoá đơn sau tự nhận mã (đóng góp)
  it('ghép mã: gợi ý mã + giá gần nhất; duyệt chuyển tồn sang mã mình × tỉ lệ, cùng giá trị; vào sổ chứng từ chung', async () => {
    const ds = await call(t, 'GET', '/api/v1/purchase/provisional-items?status=cho_ghep');
    const h = (ds.body.data as Array<Record<string, any>>).find((x) => x.nccSku === 'VD-CB800' && x.nccUnit === 'Thùng')!;
    expect(h.ton).toBe(2);
    expect(Array.isArray(h.candidates)).toBe(true);
    expect(h.lastPrice).toBe(4_000_000);
    expect(h.taxRate).toBe(8);
    const ct = await call(t, 'PUT', '/api/v1/catalog/products/CB800?new=true', { name: 'Colosbaby Gold 800g', unit: 'Lon', taxInCode: 'V08', units: [{ unit: 'Lon', ratio: 1, isDefault: true }, { unit: 'Thùng', ratio: 24, isPurchaseDefault: true }] });
    expect(ct.status, JSON.stringify(ct.body).slice(0, 600)).toBeLessThan(300);
    const saiDvt = await call(t, 'POST', `/api/v1/purchase/provisional-items/${h.id}/propose`, { sku: 'CB800', unit: 'Kiện' });
    expect(saiDvt.status).toBe(400);
    const dn = await call(t, 'POST', `/api/v1/purchase/provisional-items/${h.id}/propose`, { sku: 'CB800', unit: 'Thùng' });
    expect(dn.status, JSON.stringify(dn.body)).toBe(200);
    expect(dn.body.data.ratio).toBe(24);
    

    expect((await call(t, 'POST', '/api/v1/users', { email: 'duyet@ketoan.local', fullName: 'Người duyệt', role: 'chief_accountant', password: 'Duyet@12345' })).status).toBeLessThan(300);
    const lg = await t.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: t.tenantCode, email: 'duyet@ketoan.local', password: 'Duyet@12345' } });
    const t2: TestCtx = { ...t, token: String(lg.json().data?.token ?? lg.json().token) };
    const soCai = async () => (await sql<{ n: string }>`SELECT coalesce(sum(l.debit - l.credit), 0)::text AS n FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id WHERE e.tenant_id = ${tid}::bigint AND l.account_code LIKE '156%'`.execute(db)).rows[0]!.n;
    const truoc = await soCai();
    const d = await call(t2, 'POST', `/api/v1/purchase/provisional-items/${h.id}/approve`, {});
    expect(d.status, JSON.stringify(d.body).slice(0, 800)).toBe(200);
    expect(await soCai()).toBe(truoc);
    const ton = await sql<{ sku: string; qty: string; amount: string }>`SELECT sku, sum(qty)::text AS qty, coalesce(sum(amount), 0)::text AS amount FROM inventory_movements WHERE tenant_id = ${tid}::bigint AND sku IN (${h.code}, 'CB800') GROUP BY sku ORDER BY sku`.execute(db);
    const by = Object.fromEntries(ton.rows.map((r) => [r.sku, r]));
    expect(Number(by[h.code]!.qty)).toBe(0);
    expect(Number(by.CB800!.qty)).toBe(48);
    const bd = await sql<{ status_raw: string; status: string; n: string }>`SELECT d.status_raw, d.status, (SELECT count(*) FROM document_links k WHERE k.tenant_id = d.tenant_id AND k.from_ref = d.doc_ref AND k.role = 'ledger')::text AS n
      FROM business_documents d WHERE d.tenant_id = ${tid}::bigint AND d.doc_ref = ${'mua-hang.item_mapping:' + h.id}`.execute(db);
    expect(bd.rows[0]).toMatchObject({ status_raw: 'da_ghep', status: 'done' });
    expect(Number(bd.rows[0]!.n)).toBeGreaterThan(0);

    // Hoá đơn sau cùng mã NCC → tự nhận CB800, không cấp mã tạm mới.
    const id = await ghiHoaDon('506', [line()]);
    const m = await maTam(id);
    expect(Object.keys(m)).toHaveLength(0);
    const hd = await call(t, 'GET', `/api/v1/purchase/invoices/${id}`);
    expect((hd.body.data.lines ?? hd.body.data.invoice?.lines)[0], JSON.stringify(hd.body).slice(0, 300)).toMatchObject({ sku: 'CB800', unit: 'Thùng' });
  }, 90_000);
  // [2026-12-05 12:35 AM Nguyễn Văn Thủy] HD — GĐ4: mã tạm không chuyển xuống cửa hàng (đóng góp)
  it('mã tạm không chuyển xuống cửa hàng', async () => {
    expect((await call(t, 'POST', '/api/v1/branches', { code: 'SHOP-T', name: 'Cửa hàng thử' })).status).toBeLessThan(300);
    await sql`UPDATE branches SET level = 'shop' WHERE tenant_id = ${tid}::bigint AND code = 'SHOP-T'`.execute(db);
    const tam = (await sql<{ code: string }>`SELECT code FROM supplier_items WHERE tenant_id = ${tid}::bigint AND status = 'cho_ghep' ORDER BY id LIMIT 1`.execute(db)).rows[0]!.code;
    const r = await call(t, 'POST', '/api/v1/kho/transfers', { docDate: '2026-10-21', fromBranchCode: 'CN01', toBranchCode: 'SHOP-T', lines: [{ lineKey: 'l1', sku: tam, name: 'Hàng NCC', unit: 'Thùng', qty: 1 }] });
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(400);
    expect(String(r.body.error.message)).toContain('chưa ghép mã');
  }, 60_000);
});

describe('Màn rà soát lập chứng từ (MH22) — ghép mã các dòng + gợi ý mục đích', () => {
  it('ghép dòng → phiếu ghép mã đã duyệt, dòng hoá đơn mang mã mình, hoá đơn sau tự nhận; gợi ý mục đích theo loại hàng', async () => {
    const SKU = 'RS-SP01';
    await call(t, 'GET', '/api/v1/posting/purposes'); // gieo mục đích mua mặc định
    const p = await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=1`, { name: 'Sữa rà soát', unit: 'Hộp', taxInCode: 'V08', taxOutCode: 'R08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }, { unit: 'Thùng', ratio: 48 }], warnAck: { reason: 'thử rà soát', codes: ['ITEM-HINT-001', 'ITEM-HINT-003'] } });
    expect(p.status, JSON.stringify(p.body)).toBe(200);
    const id = await ghiHoaDon('601', [line({ nccSku: 'RS-NCC-1', nccName: 'Sữa rà soát (NCC)' })]);
    const g = await call(t, 'POST', `/api/v1/purchase/invoices/${id}/ghep-dong`, { lines: [{ lineNo: 1, sku: SKU }] });
    expect(g.status, JSON.stringify(g.body)).toBe(200);
    expect(g.body.data.lines[0].phieu).toMatch(/^mua-hang.item_mapping:/);
    // ĐVT tự khớp theo tên ĐVT NCC (Thùng = 48 Hộp)
    const si = await sql<{ status: string; target_sku: string; ratio: string }>`SELECT status, target_sku, ratio::text FROM supplier_items WHERE tenant_id = ${tid}::bigint AND ncc_sku = 'RS-NCC-1'`.execute(db);
    expect(si.rows[0]).toMatchObject({ status: 'da_ghep', target_sku: SKU });
    expect(Number(si.rows[0]!.ratio)).toBe(48);
    const bd = await sql<{ status: string }>`SELECT status FROM business_documents WHERE tenant_id = ${tid}::bigint AND doc_ref LIKE 'mua-hang.item_mapping:%'`.execute(db).catch(() => ({ rows: [] as { status: string }[] }));
    expect(bd.rows.length).toBeGreaterThan(0);
    const d1 = await call(t, 'GET', `/api/v1/purchase/invoices/${id}`);
    expect(d1.body.data.invoice.lines[0].sku).toBe(SKU);
    expect(d1.body.data.goiYDong[0]).toMatchObject({ lineNo: 1, code: 'MUA-HH' });
    // hoá đơn sau cùng NCC, cùng mã hàng NCC → tự nhận mã mình
    const id2 = await ghiHoaDon('602', [line({ nccSku: 'RS-NCC-1', nccName: 'Sữa rà soát (NCC)' })]);
    const d2 = await call(t, 'GET', `/api/v1/purchase/invoices/${id2}`);
    expect(d2.body.data.invoice.lines[0].sku).toBe(SKU);
  }, 120_000);

  it('huấn luyện lại: hàng NCC đã học đổi sang mã khác → duyệt lại, hoá đơn sau nhận mã mới; mỗi lần ghi nhật ký JSONL', async () => {
    const SKU2 = 'RS-SP02';
    const p = await call(t, 'PUT', `/api/v1/catalog/products/${SKU2}?new=1`, { name: 'Sữa rà soát 2', unit: 'Thùng', taxInCode: 'V08', taxOutCode: 'R08', units: [{ unit: 'Thùng', ratio: 1, isDefault: true, isPurchaseDefault: true }], warnAck: { reason: 'thử rà soát', codes: ['ITEM-HINT-001', 'ITEM-HINT-003'] } });
    expect(p.status, JSON.stringify(p.body)).toBe(200);
    const id = await ghiHoaDon('603', [line({ nccSku: 'RS-NCC-1', nccName: 'Sữa rà soát (NCC)' })]);
    const truoc = await call(t, 'GET', `/api/v1/purchase/invoices/${id}`);
    expect(truoc.body.data.invoice.lines[0].sku).toBe('RS-SP01');
    expect(truoc.body.data.tenMinh['RS-SP01'].name).toBe('Sữa rà soát');
    const g = await call(t, 'POST', `/api/v1/purchase/invoices/${id}/ghep-dong`, { lines: [{ lineNo: 1, sku: SKU2 }] });
    expect(g.status, JSON.stringify(g.body)).toBe(200);
    const si = await sql<{ status: string; target_sku: string }>`SELECT status, target_sku FROM supplier_items WHERE tenant_id = ${tid}::bigint AND ncc_sku = 'RS-NCC-1'`.execute(db);
    expect(si.rows[0]).toMatchObject({ status: 'da_ghep', target_sku: SKU2 });
    const id2 = await ghiHoaDon('604', [line({ nccSku: 'RS-NCC-1', nccName: 'Sữa rà soát (NCC)' })]);
    expect((await call(t, 'GET', `/api/v1/purchase/invoices/${id2}`)).body.data.invoice.lines[0].sku).toBe(SKU2);
    const log = await readRunLog<{ viec: string; tu: string | null; sku: string }>('mua-hang-huan-luyen', { tenantId: tid });
    expect(log.map((e) => e.data.viec)).toEqual(expect.arrayContaining(['ghep', 'hoc_lai']));
    expect(log.find((e) => e.data.viec === 'hoc_lai')!.data).toMatchObject({ tu: 'RS-SP01', sku: SKU2 });
  }, 120_000);
});
