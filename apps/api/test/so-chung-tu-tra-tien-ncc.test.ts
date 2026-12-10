/**
 * [2026-12-07 10:40 PM Nguyễn Văn Thủy] VD — sổ chứng từ (HT18): phiếu trả tiền NCC nối "Thanh toán cho" đúng phiếu nhập được trả (đóng góp)
 *   - Chọn phiếu nhập → vai settles (không phải "Lập từ").
 *   - Không chọn ("trừ theo hạn sớm trước") → khi duyệt nối vào phiếu nhập có khoản nợ bị trừ.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let tid = '';
const NCC = 'NCC-TT18';
const SKU = 'TT18-SP01';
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
  // [2026-12-09] hàng hoá bắt buộc phân kho: khai kho cho CN01
  { const cn01 = await db.selectFrom('branches').select('id').where('tenant_id', '=', tid).where('code', '=', 'CN01').executeTakeFirstOrThrow();
    await db.insertInto('warehouses').values({ tenant_id: tid, code: 'KHO-CN01', branch_id: cn01.id, name: 'Kho CN01', is_default: true }).onConflict((oc) => oc.doNothing()).execute(); }
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thử sổ chứng từ', kind: 'supplier' });
  const p = await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=1`, { name: 'Hàng thử', unit: 'Hộp', taxInCode: 'V08', taxOutCode: 'R08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }], ...ack });
  expect(p.status, JSON.stringify(p.body)).toBe(200);
  await call(t, 'GET', '/api/v1/posting/purposes'); // gieo mục đích mua mặc định
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('HT18 — phiếu trả tiền NCC "Thanh toán cho" phiếu nhập', () => {
  it('chọn phiếu nhập → vai settles, không còn "Lập từ"', async () => {
    const n1 = await nhapDuyet('TT18-01', '2026-10-01');
    const tra = await traDuyet({ amount: 500_000, refIds: [n1] });
    expect(await lienKet(tra)).toEqual([{ to_ref: `mua-hang.document:${n1}`, role: 'settles' }]);
  }, 90_000);

  it('trừ theo hạn sớm trước → nối vào các phiếu nhập bị trừ nợ', async () => {
    const n2 = await nhapDuyet('TT18-02', '2026-10-02');
    // còn nợ: phiếu 1 = 1.080.000 − 500.000 = 580.000 (hạn sớm), phiếu 2 = 1.080.000 → trả 1.000.000 trừ cả hai
    const tra = await traDuyet({ amount: 1_000_000 });
    const ls = await lienKet(tra);
    expect(ls.every((x) => x.role === 'settles')).toBe(true);
    expect(ls.map((x) => x.to_ref)).toContain(`mua-hang.document:${n2}`);
    expect(ls.length).toBe(2);
  }, 90_000);

  it('TH2 — quà không hoá đơn chọn phiếu nhập đi kèm → "Lập từ" phiếu nhập', async () => {
    const n3 = await nhapDuyet('TT18-03', '2026-10-03');
    const s = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'gift_in', docDate: '2026-10-03', branchCode: 'CN01', partnerCode: NCC, refIds: [n3], gift: { source: 'ncc_extra', hasVat: false },
      lines: [{ lineKey: 'q', sku: SKU, name: 'Quà', unit: 'Hộp', qty: 5, price: 0, taxCode: 'KKKN', lineType: 'buy' }],
    });
    expect(s.status, JSON.stringify(s.body)).toBe(201);
    expect(await lienKet(String(s.body.data.id))).toEqual([{ to_ref: `mua-hang.document:${n3}`, role: 'source' }]);
  }, 90_000);

  it('hỗ trợ NCC không gắn hàng (trưng bày, marketing) → Nợ 331 / Có 711, không cần phiếu nhập', async () => {
    const tong = async (p: string, cot: 'debit' | 'credit') => Number((await sql<{ v: string | null }>`SELECT SUM(${sql.ref(cot)}) AS v FROM ledger_balances_daily
      WHERE tenant_id = ${tid}::bigint AND account_code LIKE ${p + '%'}`.execute(db)).rows[0]?.v ?? 0);
    const truoc711 = await tong('711', 'credit');
    const truoc331 = await tong('331', 'debit');
    const s = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'rebate', rebateAs: 'other_income', docDate: '2026-10-26', branchCode: 'CN01', partnerCode: NCC, amount: 3_000_000, lines: [] });
    expect(s.status, JSON.stringify(s.body)).toBe(201);
    const id = String(s.body.data.id);
    await call(t, 'POST', `/api/v1/purchase/documents/${id}/submit`, {});
    const a = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
    expect(a.status, JSON.stringify(a.body).slice(0, 600)).toBe(200);
    expect(await tong('711', 'credit') - truoc711).toBe(3_000_000);
    expect(await tong('331', 'debit') - truoc331).toBe(3_000_000);
  }, 90_000);
});
