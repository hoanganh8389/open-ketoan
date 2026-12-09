/**
 * [2026-12-09 kiennt] NT-MH-053 — mua TSCĐ / CCDC theo cách "Chờ ghi tăng" (đóng góp):
 *   - Phiếu mua Chờ ghi tăng: Nợ 2411 / Có 331, duyệt được khi chưa khai thẻ; CCDC thì thuế vào 1331 (không phải 1332 của TSCĐ).
 *   - Dòng 2411 hiện ở danh sách lập thẻ từ chứng từ với số còn lại; mỗi thẻ ghi Nợ TK nguyên giá / Có 2411; lập dần đến hết thì dòng biến mất.
 *   - Chặn: thẻ vượt số còn lại, ngày ghi tăng trước ngày phiếu mua, sửa nguyên giá thẻ đã ghi tăng, bỏ duyệt phiếu mua đã có thẻ, TK dòng ngoài 2411.
 *   - Xoá thẻ: đảo bút toán ghi tăng, dòng quay lại danh sách. Báo cáo số dư chờ ghi tăng = số dư 2411 trên Sổ cái.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let tid = '';
const NCC = 'NCC-CGT';
const SKU = 'CGT-SP01';
const ack = { warnAck: { reason: 'thử chờ ghi tăng', codes: ['ITEM-HINT-001', 'ITEM-HINT-003'] } };
interface UngVien { eventId: string; lineNo: number; docNo: string; account: string; amount: number; lineAmount: number; choGhiTang: boolean }

const tong = async (p: string, cot: 'debit' | 'credit') => Number((await sql<{ v: string | null }>`SELECT SUM(${sql.ref(cot)}) AS v FROM ledger_balances_daily
  WHERE tenant_id = ${tid}::bigint AND account_code LIKE ${p + '%'}`.execute(db)).rows[0]?.v ?? 0);
const du = async (p: string) => (await tong(p, 'debit')) - (await tong(p, 'credit'));

const lap = async (body: Record<string, unknown>) => {
  const s = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, outsideOrder: { reason: 'thử' }, ...body });
  expect(s.status, JSON.stringify(s.body)).toBe(201);
  const id = String(s.body.data.id);
  await call(t, 'POST', `/api/v1/purchase/documents/${id}/submit`, {});
  return { id, duyet: await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {}) };
};
const choGhiTang = async (kind: string) => ((await call(t, 'GET', `/api/v1/assets/from-purchases?kind=${kind}`)).body.data as UngVien[]).filter((u) => u.choGhiTang);
const theTs = (code: string, uv: UngVien, cost: number, ngay = '2026-12-10') => ({
  code, name: 'Máy tính xách tay', kind: 'fixed_asset', branchCode: 'CN01', unit: 'Chiếc', quantity: 1, acquiredDate: ngay, startDate: ngay, originalCost: cost,
  usefulLifeMonths: 36, assetAccount: '2112', depreciationAccount: '2141', expenseAccount: '6424', source: { eventId: uv.eventId, lineNo: uv.lineNo },
});

beforeAll(async () => {
  t = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thử chờ ghi tăng', kind: 'supplier' });
  const p = await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=1`, { name: 'Thiết bị thử', unit: 'Chiếc', taxInCode: 'V10', taxOutCode: 'R10', units: [{ unit: 'Chiếc', ratio: 1, isDefault: true, isPurchaseDefault: true }], ...ack });
  expect(p.status, JSON.stringify(p.body)).toBe(200);
  await call(t, 'GET', '/api/v1/posting/purposes'); // gieo mục đích mua mặc định
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('Chờ ghi tăng: phiếu mua Nợ 2411, lập thẻ sau Nợ 211 / 242 / Có 2411', () => {
  let idA = '';
  let uvA: UngVien;

  it('TK dòng ngoài đầu 2411 khi Chờ ghi tăng → không duyệt', async () => {
    const r = await lap({ docDate: '2026-12-04', invoice: { no: 'CGT-00', date: '2026-12-04' }, purposeCode: 'MUA-TSCD', cachGhiTang: 'cho',
      lines: [{ lineKey: 'a', sku: SKU, name: 'Máy in', unit: 'Chiếc', qty: 1, price: 9_000_000, taxCode: 'V10', lineType: 'buy', account: '2112' }] });
    expect(r.duyet.status).not.toBe(200);
    expect(JSON.stringify(r.duyet.body)).toContain('2411');
  }, 120_000);

  it('Ca A — TSCĐ chờ ghi tăng: duyệt không cần thẻ, Nợ 2411 36tr + thuế 3,6tr / Có 331', async () => {
    const d2411 = await du('2411'), c331 = await tong('331', 'credit'), n133 = await tong('133', 'debit');
    const r = await lap({ docDate: '2026-12-05', invoice: { no: 'CGT-01', date: '2026-12-05' }, purposeCode: 'MUA-TSCD', cachGhiTang: 'cho',
      lines: [{ lineKey: 'a', sku: SKU, name: 'Máy tính xách tay', unit: 'Chiếc', qty: 2, price: 18_000_000, taxCode: 'V10', lineType: 'buy' }] });
    expect(r.duyet.status, JSON.stringify(r.duyet.body).slice(0, 800)).toBe(200);
    idA = r.id;
    expect(await du('2411') - d2411).toBe(36_000_000);
    expect(await tong('133', 'debit') - n133).toBe(3_600_000); // TK thuế theo mã thuế / Quy tắc hạch toán, như Ghi tăng ngay
    expect(await tong('331', 'credit') - c331).toBe(39_600_000);
    const ds = await choGhiTang('fixed_asset');
    expect(ds).toHaveLength(1);
    uvA = ds[0]!;
    expect([uvA.amount, uvA.lineAmount]).toEqual([36_000_000, 36_000_000]);
    // dòng 2411 hiện cả ở danh sách CCDC / chờ phân bổ (người quản lý tài sản chọn loại thẻ)
    expect((await choGhiTang('tool')).map((u) => u.eventId)).toEqual([uvA.eventId]);
  }, 120_000);

  it('lập thẻ dần: mỗi thẻ Nợ 2112 / Có 2411; vượt số còn lại, ngày trước phiếu mua bị chặn; hết thì dòng biến mất', async () => {
    const n2112 = await tong('2112', 'debit'), d2411 = await du('2411');
    const c1 = await call(t, 'POST', '/api/v1/assets', theTs('TS-A1', uvA, 18_000_000));
    expect(c1.status, JSON.stringify(c1.body)).toBe(201);
    expect(await tong('2112', 'debit') - n2112).toBe(18_000_000);
    expect(await du('2411') - d2411).toBe(-18_000_000);
    expect((await choGhiTang('fixed_asset'))[0]!.amount).toBe(18_000_000);

    const vuot = await call(t, 'POST', '/api/v1/assets', theTs('TS-A9', uvA, 20_000_000));
    expect(vuot.status).toBe(400);
    expect(JSON.stringify(vuot.body)).toContain('chờ ghi tăng');
    const som = await call(t, 'POST', '/api/v1/assets', theTs('TS-A8', uvA, 18_000_000, '2026-12-01'));
    expect(som.status).toBe(400);
    expect(JSON.stringify(som.body)).toContain('Ngày ghi tăng');

    const c2 = await call(t, 'POST', '/api/v1/assets', theTs('TS-A2', uvA, 18_000_000));
    expect(c2.status, JSON.stringify(c2.body)).toBe(201);
    expect(await du('2411') - d2411).toBe(-36_000_000);
    expect(await choGhiTang('fixed_asset')).toEqual([]);
    const so = (await call(t, 'GET', '/api/v1/assets?kind=fixed_asset&code=TS-A1')).body.data as { code: string; nguyenGiaSo: number | null }[];
    expect(so[0]!.nguyenGiaSo).toBeNull(); // thẻ từ dòng chờ ghi tăng không so nguyên giá với dòng nguồn (một dòng nhiều thẻ)
  }, 120_000);

  it('thẻ đã ghi tăng không sửa nguyên giá; phiếu mua có thẻ không bỏ duyệt; xoá thẻ thì đảo bút toán, dòng quay lại', async () => {
    const a1 = ((await call(t, 'GET', '/api/v1/assets?kind=fixed_asset&code=TS-A1')).body.data as Record<string, unknown>[])[0]!;
    const sua = await call(t, 'PUT', '/api/v1/assets/TS-A1', { ...theTs('TS-A1', uvA, 17_000_000), source: undefined, status: a1.status });
    expect(sua.status, JSON.stringify(sua.body)).toBe(409);

    const bo = await call(t, 'POST', `/api/v1/purchase/documents/${idA}/unapprove`, {});
    expect(bo.status).toBe(409);
    expect(JSON.stringify(bo.body)).toContain('TS-A1');

    const d2411 = await du('2411');
    expect((await call(t, 'DELETE', '/api/v1/assets/TS-A2')).status).toBe(200);
    expect(await du('2411') - d2411).toBe(18_000_000);
    const ds = await choGhiTang('fixed_asset');
    expect(ds.map((u) => u.amount)).toEqual([18_000_000]);
  }, 120_000);

  it('Ca B — CCDC chờ ghi tăng: thuế vào 1331; thẻ CCDC ghi Nợ 24218 / Có 2411', async () => {
    const n1331 = await tong('1331', 'debit'), n1332 = await tong('1332', 'debit'), n242 = await tong('24218', 'debit');
    const r = await lap({ docDate: '2026-12-06', invoice: { no: 'CGT-02', date: '2026-12-06' }, purposeCode: 'MUA-CCDC', cachGhiTang: 'cho',
      lines: [{ lineKey: 'a', sku: SKU, name: 'Bàn làm việc', unit: 'Chiếc', qty: 3, price: 5_000_000, taxCode: 'V10', lineType: 'buy' }] });
    expect(r.duyet.status, JSON.stringify(r.duyet.body).slice(0, 800)).toBe(200);
    expect(await tong('1331', 'debit') - n1331).toBe(1_500_000);
    expect(await tong('1332', 'debit') - n1332).toBe(0);
    const uv = (await choGhiTang('tool')).find((u) => u.lineAmount === 15_000_000)!;
    const c = await call(t, 'POST', '/api/v1/assets', { code: 'CC-B1', name: 'Bàn làm việc', kind: 'tool', branchCode: 'CN01', unit: 'Cái', quantity: 1, acquiredDate: '2026-12-12', startDate: '2026-12-12',
      originalCost: 5_000_000, usefulLifeMonths: 12, depreciationAccount: '24218', expenseAccount: '64278', source: { eventId: uv.eventId, lineNo: uv.lineNo } });
    expect(c.status, JSON.stringify(c.body)).toBe(201);
    expect(await tong('24218', 'debit') - n242).toBe(5_000_000);
  }, 120_000);

  it('báo cáo số dư chờ ghi tăng: tổng còn lại = số dư 2411 trên Sổ cái; lọc theo ngày', async () => {
    const r = (await call(t, 'GET', '/api/v1/assets/pending-increase?to=2026-12-31')).body.data as { rows: { remaining: number }[]; total: number; ledgerBalance: number };
    expect(r.rows.map((x) => x.remaining).sort()).toEqual([10_000_000, 18_000_000]);
    expect(r.total).toBe(28_000_000);
    expect(r.ledgerBalance).toBe(28_000_000);
    // ngày 09/12: thẻ CC-B1 (12/12) chưa ghi tăng → còn đủ 15tr; TS-A1 (10/12) cũng chưa → 36tr
    const s = (await call(t, 'GET', '/api/v1/assets/pending-increase?to=2026-12-09')).body.data as { total: number; ledgerBalance: number };
    expect([s.total, s.ledgerBalance]).toEqual([51_000_000, 51_000_000]);
  }, 120_000);
});
