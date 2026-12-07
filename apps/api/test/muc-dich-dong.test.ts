/**
 * [2026-12-07 Nguyễn Văn Thủy] VD — mục đích từng dòng của phiếu nhập: dòng CCDC dùng ngay không vào kho, Nợ TK của mục đích (242…),
 * TK dòng chỉ được chọn trong nhóm của mục đích (đóng góp)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let tid = '';
const NCC = 'NCC-MDD';
const SKU = 'MDD-SP01';
const ack = { warnAck: { reason: 'thử sổ chứng từ', codes: ['ITEM-HINT-001', 'ITEM-HINT-003'] } };

const lienKet = async (id: string) => (await sql<{ to_ref: string; role: string }>`SELECT to_ref, role FROM document_links
  WHERE tenant_id = ${tid}::bigint AND from_ref = ${'mua-hang.document:' + id} AND role <> 'ledger' ORDER BY 1, 2`.execute(db)).rows;

const nhapDuyet = async (no: string, date: string) => {
  const s = await call(t, 'POST', '/api/v1/purchase/documents', {
    kind: 'receipt', docDate: date, branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, purposeCode: 'MUA-HH',
    invoice: { no, date }, outsideOrder: { reason: 'thử' },
    lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng thử', unit: 'Hộp', qty: 10, price: 100_000, taxCode: 'V08', lineType: 'buy' }],
  });
  expect(s.status, JSON.stringify(s.body)).toBe(201);
  const id = String(s.body.data.id);
  await call(t, 'POST', `/api/v1/purchase/documents/${id}/submit`, {});
  const a = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
  expect(a.status, JSON.stringify(a.body).slice(0, 600)).toBe(200);
  return id;
};
const traDuyet = async (body: Record<string, unknown>) => {
  const s = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'payment', docDate: '2026-10-25', branchCode: 'CN01', partnerCode: NCC, lines: [], ...body });
  expect(s.status, JSON.stringify(s.body)).toBe(201);
  const id = String(s.body.data.id);
  await call(t, 'POST', `/api/v1/purchase/documents/${id}/submit`, {});
  const a = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
  expect(a.status, JSON.stringify(a.body).slice(0, 600)).toBe(200);
  return id;
};

beforeAll(async () => {
  t = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thử mục đích dòng', kind: 'supplier' });
  const p = await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=1`, { name: 'Hàng thử', unit: 'Hộp', taxInCode: 'V08', taxOutCode: 'R08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }], ...ack });
  expect(p.status, JSON.stringify(p.body)).toBe(200);
  await call(t, 'GET', '/api/v1/posting/purposes'); // gieo mục đích mua mặc định
}, 60_000);
afterAll(async () => { await t.app.close(); });

const tong = async (p: string, cot: 'debit' | 'credit') => Number((await sql<{ v: string | null }>`SELECT SUM(${sql.ref(cot)}) AS v FROM ledger_balances_daily
  WHERE tenant_id = ${tid}::bigint AND account_code LIKE ${p + '%'}`.execute(db)).rows[0]?.v ?? 0);

describe('Phiếu nhập — mục đích từng dòng', () => {
  it('dòng CCDC dùng ngay → Nợ 242, dòng hàng hoá → kho; tồn kho chỉ tăng phần hàng hoá', async () => {
    const md = (await call(t, 'GET', '/api/v1/posting/purposes')).body.data as { code: string; accountCode: string | null; toStock?: boolean }[];
    const ccdc = md.find((m) => m.code === 'MUA-CCDC');
    expect(ccdc?.accountCode, JSON.stringify(md.map((m) => m.code))).toBeTruthy();
    const k242 = await tong('242', 'debit'), k156 = await tong('156', 'debit');
    const s = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'receipt', docDate: '2026-10-05', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, invoice: { no: 'MDD-01', date: '2026-10-05' }, outsideOrder: { reason: 'thử' },
      lines: [
        { lineKey: 'a', sku: SKU, name: 'Hàng thử', unit: 'Hộp', qty: 10, price: 100_000, taxCode: 'V08', lineType: 'buy' },
        { lineKey: 'b', sku: SKU, name: 'Kệ trưng bày', unit: 'Hộp', qty: 1, price: 2_000_000, taxCode: 'V08', lineType: 'buy', purposeCode: 'MUA-CCDC' },
      ],
    });
    expect(s.status, JSON.stringify(s.body)).toBe(201);
    const id = String(s.body.data.id);
    await call(t, 'POST', `/api/v1/purchase/documents/${id}/submit`, {});
    const a = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
    expect(a.status, JSON.stringify(a.body).slice(0, 800)).toBe(200);
    expect(await tong('242', 'debit') - k242).toBe(2_000_000);
    expect(await tong('156', 'debit') - k156).toBe(1_000_000);
    const ton = await sql<{ q: string }>`SELECT COALESCE(SUM(qty), 0)::text AS q FROM inventory_movements WHERE tenant_id = ${tid}::bigint AND sku = ${SKU}`.execute(db);
    expect(Number(ton.rows[0]!.q)).toBe(10);
  }, 120_000);

  it('TK dòng ngoài nhóm của mục đích bị bỏ, dùng TK của mục đích', async () => {
    const k242 = await tong('242', 'debit');
    const s = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'receipt', docDate: '2026-10-06', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, invoice: { no: 'MDD-02', date: '2026-10-06' }, outsideOrder: { reason: 'thử' },
      lines: [{ lineKey: 'b', sku: SKU, name: 'Kệ', unit: 'Hộp', qty: 1, price: 500_000, taxCode: 'V08', lineType: 'buy', purposeCode: 'MUA-CCDC', account: '6427' }],
    });
    expect(s.status, JSON.stringify(s.body)).toBe(201);
    const id = String(s.body.data.id);
    await call(t, 'POST', `/api/v1/purchase/documents/${id}/submit`, {});
    const a = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
    expect(a.status, JSON.stringify(a.body).slice(0, 800)).toBe(200);
    expect(await tong('242', 'debit') - k242).toBe(500_000);
  }, 120_000);

  it('hoá đơn toàn dịch vụ / CCDC dùng ngay vẫn là PHIẾU NHẬP MUA: không vào kho, Nợ TK mục đích + 1331, Có 331 đủ tiền gồm thuế', async () => {
    const k6427 = await tong('6427', 'debit'), k242 = await tong('242', 'debit'), k331 = await tong('331', 'credit'), k133 = await tong('133', 'debit');
    const ton0 = Number((await sql<{ q: string }>`SELECT COALESCE(SUM(qty), 0)::text AS q FROM inventory_movements WHERE tenant_id = ${tid}::bigint AND sku = ${SKU}`.execute(db)).rows[0]!.q);
    const s = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'receipt', docDate: '2026-10-07', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, invoice: { no: 'MDD-03', date: '2026-10-07' }, outsideOrder: { reason: 'thử' },
      lines: [
        { lineKey: 'a', sku: SKU, name: 'Phí vận chuyển', unit: 'Hộp', qty: 1, price: 1_000_000, taxCode: 'V08', lineType: 'buy', purposeCode: 'MUA-DV-QL' },
        { lineKey: 'b', sku: SKU, name: 'Bàn làm việc', unit: 'Hộp', qty: 2, price: 1_500_000, taxCode: 'V08', lineType: 'buy', purposeCode: 'MUA-CCDC' },
      ],
    });
    expect(s.status, JSON.stringify(s.body)).toBe(201);
    const id = String(s.body.data.id);
    await call(t, 'POST', `/api/v1/purchase/documents/${id}/submit`, {});
    const a = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
    expect(a.status, JSON.stringify(a.body).slice(0, 800)).toBe(200);
    expect(await tong('6427', 'debit') - k6427).toBe(1_000_000);
    expect(await tong('242', 'debit') - k242).toBe(3_000_000);
    expect(await tong('133', 'debit') - k133).toBe(320_000);
    expect(await tong('331', 'credit') - k331).toBe(4_320_000);
    const ton1 = Number((await sql<{ q: string }>`SELECT COALESCE(SUM(qty), 0)::text AS q FROM inventory_movements WHERE tenant_id = ${tid}::bigint AND sku = ${SKU}`.execute(db)).rows[0]!.q);
    expect(ton1).toBe(ton0);
  }, 120_000);
});
