/**
 * [2026-11-15 Nguyễn Văn Thủy] Sửa phiếu mua đã ghi sổ (đóng góp)
 * [2026-12-12 Nguyễn Văn Thủy] ĐỔI theo luồng mới: bỏ 'Lập điều chỉnh' — sửa phiếu đã ghi sổ = Bỏ ghi sổ (đảo bút toán + kho,
 *   phiếu về nháp) → sửa → Ghi sổ lại (cùng chứng từ kế toán). /adjust giữ đường dẫn cũ, nay chạy đúng như Bỏ ghi sổ (đóng góp)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let tenantId: string;
type Doc = { id: string; status: string; ledger?: string; lines: { qty: number }[]; links: { eventId: string; docKey: string }[]; boGhiSo?: { reason: string; ban: { lines: { qty: number }[] } }[] };
const body = (qty: number, extra: Record<string, unknown> = {}) => ({
  kind: 'receipt', outsideOrder: { reason: 'Phép thử: điều chỉnh' }, docDate: '2026-10-08', branchCode: 'CN-NA', partnerCode: 'NCC-DIEUCHINH', priceIncludesVat: false, orderDiscount: {},
  lines: [{ lineKey: 'a', sku: '110154028', name: 'Anlene Gold 5X hương vani 400g', unit: 'Lon', qty, price: 250000, taxCode: 'V08', lineType: 'buy', lotNo: 'L1', expDate: '2028-01-01' }], ...extra,
});
const get = async (id: string) => { const x = (await call(t, 'GET', `/api/v1/purchase/documents/${id}`)).body.data as Doc & { doc?: Doc }; return x.doc ?? x; };
const approve = async (id: string) => { const r = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`); expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(200); return r.body.data as Doc; };
/** Số đang có hiệu lực trên sổ của một chứng từ kế toán (gốc + đảo âm + mới) và số bút toán đảo. */
async function ledger(eventId: string) {
  const r = await sql<{ debit: string; is_reversal: boolean }>`
    SELECT SUM(l.debit) AS debit, e.is_reversal FROM ledger_entries e JOIN ledger_lines l ON l.entry_id = e.id
     WHERE e.tenant_id = ${tenantId} AND e.event_id = ${eventId} AND e.status IN ('posted', 'reversed') GROUP BY e.id, e.is_reversal`.execute(db);
  const rows = r.rows.map((x) => ({ debit: Number(x.debit), rev: x.is_reversal }));
  return { net: rows.reduce((s, x) => s + x.debit, 0), reversals: rows.filter((x) => x.rev).length };
}

beforeAll(async () => {
  t = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
  expect((await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#' })).status).toBe(200);
  await call(t, 'PUT', '/api/v1/partners/NCC-DIEUCHINH', { name: 'NCC điều chỉnh', kind: 'supplier' });
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('Phiếu mua đã ghi sổ — Bỏ ghi sổ rồi sửa', () => {
  it('bỏ ghi sổ: về nháp, sổ đảo hết; sửa rồi ghi sổ lại cùng chứng từ kế toán; lịch sử bỏ ghi sổ giữ bản cũ', async () => {
    const d = await approve(((await call(t, 'POST', '/api/v1/purchase/documents', body(10))).body.data as Doc).id);
    const ev = d.links[0]!.eventId;
    const before = await ledger(ev);
    expect(before.net).toBeGreaterThan(0);

    const s = await call(t, 'POST', `/api/v1/purchase/documents/${d.id}/adjust`, { reason: 'NCC giao thêm 2 lon theo biên bản' });
    expect(s.status, JSON.stringify(s.body).slice(0, 400)).toBe(200);
    expect((s.body.data as Doc).status).toBe('draft');
    expect((await ledger(ev)).net).toBe(0); // không còn bản cũ chạy song song

    const put = await call(t, 'PUT', `/api/v1/purchase/documents/${d.id}`, body(12));
    expect(put.status, JSON.stringify(put.body).slice(0, 400)).toBe(200);
    expect((await ledger(ev)).net).toBe(0);

    const done = await approve(d.id);
    expect(done.links[0]!.eventId).toBe(ev);
    const after = await ledger(ev);
    expect(after.reversals).toBeGreaterThan(0);
    expect(after.net).toBeCloseTo(before.net * 1.2, 0);
    const h = await get(d.id);
    expect(h.boGhiSo?.[0]?.reason).toBe('NCC giao thêm 2 lon theo biên bản');
    expect(h.boGhiSo?.[0]?.ban.lines[0]?.qty).toBe(10);
  });

  it('phiếu nháp sau bỏ ghi sổ huỷ được, sổ không còn gì', async () => {
    const d = await approve(((await call(t, 'POST', '/api/v1/purchase/documents', body(5, { docDate: '2026-10-09' }))).body.data as Doc).id);
    const ev = d.links[0]!.eventId;
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${d.id}/unapprove`, { reason: 'Nhập nhầm' })).status).toBe(200);
    const c = await call(t, 'POST', `/api/v1/purchase/documents/${d.id}/cancel`);
    expect(c.status, JSON.stringify(c.body).slice(0, 400)).toBe(200);
    expect((c.body.data as Doc).status).toBe('cancelled');
    expect((await ledger(ev)).net).toBe(0);
  });

  it('đơn đặt hàng không ghi sổ', async () => {
    const o = (await call(t, 'POST', '/api/v1/purchase/documents', { ...body(3), kind: 'order', outsideOrder: undefined })).body.data as Doc;
    const a = await call(t, 'POST', `/api/v1/purchase/documents/${o.id}/approve`);
    expect(a.status, JSON.stringify(a.body).slice(0, 300)).toBe(200);
    const list = (await call(t, 'GET', '/api/v1/purchase/documents?kind=order')).body.data as Doc[] | { docs: Doc[] };
    const rows = Array.isArray(list) ? list : list.docs;
    expect(rows.find((x) => x.id === o.id)?.ledger).toBe('none');
  });

  it('bỏ ghi sổ: phiếu nháp không vào doanh số thưởng; ghi sổ lại thì tính lại', async () => {
    await call(t, 'PUT', '/api/v1/partners/NCC-DC-THUONG', { name: 'NCC điều chỉnh thưởng', kind: 'supplier' });
    const pol = await call(t, 'POST', '/api/v1/purchase/policies', { code: 'DC-THUONG', kind: 'period_rebate', name: 'Thưởng tháng thử', scope: { partnerCode: 'NCC-DC-THUONG' }, rule: { period: 'month', tiers: [{ from: 1000000, pct: 2 }] }, validFrom: '2026-10-01', isActive: true });
    expect(pol.status, JSON.stringify(pol.body).slice(0, 300)).toBeLessThan(300);
    const d = await approve(((await call(t, 'POST', '/api/v1/purchase/documents', body(10, { partnerCode: 'NCC-DC-THUONG', docDate: '2026-10-10' }))).body.data as Doc).id);
    const xem = async () => (await call(t, 'POST', '/api/v1/purchase/rebates/preview', { policyCode: 'DC-THUONG', period: '2026-10' })).body.data as { base: number };
    const truoc = await xem();
    expect(truoc.base).toBeGreaterThan(0);
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${d.id}/unapprove`, { reason: 'Sửa giá theo biên bản' })).status).toBe(200);
    expect((await xem()).base).toBe(0);
    await approve(d.id);
    expect((await xem()).base).toBe(truoc.base);
  });
});
