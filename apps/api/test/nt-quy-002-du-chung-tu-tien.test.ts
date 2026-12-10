// [2026-11-30 04:10 PM khanhtd] NGHIEM-THU — NT-QUY-002: ACC51–54 thấy đủ chứng từ của mọi bút toán tiền (đóng góp)
/**
 * NT-QUY-002 — GET /api/v1/cash-movements đọc theo DÒNG SỔ như Sổ quỹ ACC55 / Tiền gửi ACC56:
 *   H2 gom theo chứng từ × chi nhánh × tài khoản tiền (chuyển tiền quỹ A → quỹ B không ra 0 rồi biến mất);
 *   H3 lọc theo ngày ghi sổ và chi nhánh của dòng sổ;
 *   H1 tham số direction = in | out cho bốn màn /nghiep-vu/phieu-*.
 * Bất biến: khung + phiếu tay ghi sổ = phát sinh Nợ − Có của 111 trong kỳ, từng chi nhánh.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, saleDoc, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tenantId: string;
const FROM = '2026-11-01';
const TO = '2026-11-30';

const list = async (q: string) => {
  const r = await call(ctx, 'GET', `/api/v1/cash-movements?from=${FROM}&to=${TO}&${q}`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data as any[];
};
const post = async (doc: unknown) => {
  const r = await call(ctx, 'POST', '/api/v1/documents', doc);
  expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted');
};
const transfer = (over: Record<string, unknown>) => ({
  docType: 'cash_transfer', docKey: 'CT-Q1', branchCode: 'CN01', toBranchCode: 'CN02', docNo: 'CT-Q1', docDate: '2026-11-10',
  fromMethodCode: 'TM', toMethodCode: 'TM', status: 'sent', totals: { total: 5000000 }, ...over,
});

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
  expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 02' })).status).toBeLessThan(300);
  await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA01', name: 'Sữa bột 900g', unit: 'Hộp' }] });
  await post(saleDoc({ docKey: 'pos:CN01:HD-Q1', docNo: 'HD-Q1', docDate: '2026-11-05' }));
  await post(transfer({}));
  await post(transfer({ version: 2, status: 'received' }));
});
afterAll(async () => {
  await ctx.app.close();
});

describe('NT-QUY-002 — khung tiền từ chứng từ khác khớp sổ quỹ', () => {
  it('H2: chuyển tiền quỹ CN01 → quỹ CN02 hiện hai dòng (CN01 chi, CN02 thu), không biến mất', async () => {
    const rows = (await list('kind=cash')).filter((x) => x.docNo === 'CT-Q1');
    expect(rows.map((x) => `${x.branchCode} ${x.thu} ${x.chi}`).sort(), JSON.stringify(rows)).toEqual(['CN01 0 5000000', 'CN02 5000000 0']);
    expect(new Set(rows.map((x) => x.key)).size).toBe(2);
  });

  it('H3: lọc chi nhánh nơi nhận thấy dòng thu của phiếu chuyển tiền; ngày là ngày ghi sổ', async () => {
    const rows = await list('kind=cash&branchCodes=CN02');
    expect(rows.map((x) => x.docNo), JSON.stringify(rows)).toEqual(['CT-Q1']);
    expect(rows[0]).toMatchObject({ branchCode: 'CN02', thu: 5000000, chi: 0, postingDate: '2026-11-10', docDate: '2026-11-10' });
  });

  it('H1: direction=out chỉ lấy tiền ra, direction=in chỉ lấy tiền vào', async () => {
    const out = await list('kind=cash&direction=out');
    expect(out.length).toBeGreaterThan(0);
    expect(out.every((x) => x.chi > 0 && x.thu === 0), JSON.stringify(out)).toBe(true);
    const vao = await list('kind=cash&direction=in');
    expect(vao.map((x) => x.docNo).sort()).toEqual(['CT-Q1', 'HD-Q1']);
    expect(vao.every((x) => x.thu > 0 && x.chi === 0)).toBe(true);
  });

  it('bất biến: tổng Thu − Chi của khung = phát sinh Nợ − Có TK 111 trong kỳ, từng chi nhánh', async () => {
    const rows = await list('kind=cash');
    const khung: Record<string, number> = {};
    for (const r of rows) khung[r.branchCode] = (khung[r.branchCode] ?? 0) + r.thu - r.chi;
    const so = await sql<{ code: string; n: string }>`
      SELECT b.code, sum(l.debit - l.credit) AS n FROM ledger_lines l JOIN branches b ON b.id = l.branch_id
       WHERE l.tenant_id = ${tenantId} AND l.account_code LIKE '111%' AND l.posting_date BETWEEN ${FROM}::date AND ${TO}::date
       GROUP BY b.code HAVING sum(l.debit - l.credit) <> 0`.execute(db);
    expect(khung).toEqual(Object.fromEntries(so.rows.map((r) => [r.code, Number(r.n)])));
  });
});
