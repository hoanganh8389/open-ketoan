// [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — chính sách mua là chứng từ có vòng đời + chính sách ngoài hợp đồng áp cả đơn theo hợp đồng (đóng góp)
/**
 * 1. Vòng đời: lập Nháp → không áp; Duyệt → áp; Bỏ duyệt khi chưa dùng → về Nháp; đã áp vào phiếu thì không bỏ duyệt được (409);
 *    Ngừng áp dụng → không áp phiếu mới; Áp dụng lại → áp; sổ chứng từ (business_documents) theo đúng trạng thái.
 * 2. Ưu tiên: đơn theo hợp đồng quét cả chính sách ngoài hợp đồng của NCC; cùng thứ tự áp thì chính sách của hợp đồng thắng;
 *    chính sách ngoài hợp đồng xếp thứ tự 1 thì thắng chính sách hợp đồng không xếp thứ tự; đơn không theo hợp đồng chỉ gặp
 *    chính sách ngoài hợp đồng.
 * 3. Thưởng theo kỳ vẫn tách bạch: thưởng ngoài hợp đồng không tính trên phiếu theo hợp đồng.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx, khaiKho } from './helpers.js';

type Trace = { policy: string; kind: string; amount?: number };
type An = { calc: { orderDiscount: number; trace?: Trace[] } };
const NCC = 'NCC-CSN';
const HD = 'HD-CSN';
const SKU = 'CSN-A';

describe('Chính sách mua ngoài hợp đồng + vòng đời chứng từ', () => {
  let t: TestCtx;
  const doc = (kind: 'receipt' | 'order', x: Record<string, unknown> = {}) => ({
    kind, docDate: new Date().toISOString().slice(0, 10), // sửa chính sách = bản mới áp từ hôm nay
    branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, ...(kind === 'receipt' ? { outsideOrder: { reason: 'Phép thử chính sách' } } : {}),
    lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng A', unit: 'Hộp', qty: 100, price: 1_000_000, taxCode: 'V08', lineType: 'buy' }], ...x,
  });
  const analyze = async (body: Record<string, unknown>) => { const r = await call<{ data: An }>(t, 'POST', '/api/v1/purchase/analyze', body); expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200); return r.body.data; };
  const ck = async (body: Record<string, unknown>) => (await analyze(body)).calc.orderDiscount;
  const policy = async (code: string, x: Record<string, unknown>) => {
    const r = await call(t, 'POST', '/api/v1/purchase/policies', { code, kind: 'trade_discount', name: code, scope: { partnerCode: NCC }, validFrom: '2026-10-01', priority: 0, rule: { pct: 5 }, ...x });
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(201);
    return String(r.body.data.id);
  };
  const life = (id: string, action: string, x: Record<string, unknown> = {}) => call(t, 'POST', `/api/v1/purchase/policies/${id}/lifecycle`, { action, ...x });
  const get = async (code: string) => (await call(t, 'GET', '/api/v1/purchase/policies')).body.data.find((p: { code: string }) => p.code === code);
  // [2026-12-30 01:35 PM Nguyễn Văn Thủy] VONG-DOI — chính sách có khâu duyệt (vòng đời chung): Trình duyệt rồi duyệt lần lượt tới Duyệt cuối (đóng góp)
  const duyet = async (id: string) => { const sub = await life(id, 'submit'); if (sub.status !== 200) return sub; let r = sub; for (let i = 0; i < 5 && r.body?.data?.docStatus !== 'approved'; i++) r = await life(id, 'approve'); return r; };
  const off = async (id: string) => { expect((await life(id, 'stop')).status).toBe(200); };

  beforeAll(async () => {
    t = await setupTenant();
    await khaiKho(t);
    await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC chính sách ngoài HĐ', kind: 'supplier' });
    await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=true`, { name: 'Hàng A', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
    expect((await call(t, 'PUT', '/api/v1/purchase/contracts', { code: HD, isNew: true, contract: { partnerCode: NCC, signedDate: '2026-01-01', startDate: '2026-01-01', endDate: '2026-12-31', skus: [SKU] } })).status).toBe(200);
  }, 90_000);
  afterAll(async () => { await t.app.close(); });

  it('vòng đời: Nháp không áp → Duyệt áp → Bỏ duyệt → Ngừng / Áp lại; đã dùng thì không bỏ duyệt', async () => {
    const id = await policy('CSN-NHAP', { docStatus: 'draft' });
    const p0 = await get('CSN-NHAP');
    expect(p0).toMatchObject({ docStatus: 'draft', isActive: false, approvedBy: null });
    expect(await ck(doc('receipt'))).toBe(0);
    // Sổ chứng từ: nháp.
    const tid = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
    const bd = () => db.transaction().execute(async (trx) => { await sql`SELECT set_config('bizcity.tenant_id', ${tid}, true)`.execute(trx); return (await sql<{ status: string }>`SELECT status FROM business_documents WHERE tenant_id = ${tid} AND doc_ref = ${`mua-hang.policy:${id}`}`.execute(trx)).rows[0]?.status; });
    expect(await bd()).toBe('draft');
    // Sửa nháp vẫn là nháp (không tự bật).
    expect((await call(t, 'PUT', `/api/v1/purchase/policies/${id}`, { ...p0, isActive: true, rule: { pct: 4 } })).status).toBe(200);
    expect(await get('CSN-NHAP')).toMatchObject({ docStatus: 'draft', isActive: false });
    // Duyệt.
    const a = await duyet(id);
    expect(a.status, JSON.stringify(a.body)).toBe(200);
    expect(a.body.data).toMatchObject({ docStatus: 'approved', isActive: true });
    expect(a.body.data.approvedBy).toBeTruthy();
    expect(await bd()).not.toBe('draft');
    expect(await ck(doc('receipt'))).toBe(4_000_000);
    expect((await life(id, 'approve')).status).toBe(409);
    // Bỏ duyệt khi chưa áp vào phiếu nào → về Nháp, thôi áp.
    expect((await life(id, 'unapprove')).status).toBe(200);
    expect(await ck(doc('receipt'))).toBe(0);
    expect((await life(id, 'stop')).status).toBe(409); // nháp không ngừng được
    expect((await duyet(id)).status).toBe(200);
    // Lưu phiếu áp chính sách → không bỏ duyệt được nữa.
    const r = await call(t, 'POST', '/api/v1/purchase/documents', doc('receipt'));
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
    const u = await life(id, 'unapprove');
    expect(u.status).toBe(409);
    expect(JSON.stringify(u.body)).toMatch(/Ngừng áp dụng/);
    // Ngừng áp dụng → phiếu mới không áp; áp lại → áp.
    expect((await life(id, 'stop')).status).toBe(200);
    expect(await get('CSN-NHAP')).toMatchObject({ docStatus: 'approved', isActive: false });
    expect(await ck(doc('receipt', { docDate: new Date().toISOString().slice(0, 10) }))).toBe(0);
    expect((await life(id, 'stop')).status).toBe(409);
    expect((await life(id, 'resume')).status).toBe(200);
    expect(await ck(doc('receipt', { docDate: new Date().toISOString().slice(0, 10) }))).toBe(4_000_000);
    await off(id);
  });

  it('API cũ (không gửi docStatus) vẫn lập chính sách đã duyệt', async () => {
    const id = await policy('CSN-CU', {});
    expect(await get('CSN-CU')).toMatchObject({ docStatus: 'approved', isActive: true });
    await off(id);
  });

  it('đơn theo hợp đồng quét cả chính sách ngoài hợp đồng; cùng thứ tự → hợp đồng thắng; thứ tự 1 ngoài hợp đồng thắng hợp đồng không xếp', async () => {
    const ngoai = await policy('CSN-NGOAI-5', { rule: { pct: 5 } });
    // Chưa có chính sách hợp đồng: đơn theo hợp đồng vẫn hưởng chính sách ngoài hợp đồng của NCC.
    expect(await ck(doc('order', { contractCode: HD }))).toBe(5_000_000);
    expect(await ck(doc('order'))).toBe(5_000_000);
    const trong = await policy('CSN-HD-3', { scope: { partnerCode: NCC, contractCode: HD }, rule: { pct: 3 } });
    // Cùng "không xếp thứ tự": hợp đồng thắng trên đơn theo hợp đồng; đơn ngoài hợp đồng chỉ gặp chính sách ngoài.
    const a = await analyze(doc('order', { contractCode: HD }));
    expect(a.calc.orderDiscount).toBe(3_000_000);
    expect(a.calc.trace?.map((x) => x.policy)).toContain('CSN-HD-3');
    expect(await ck(doc('order'))).toBe(5_000_000);
    expect(await ck(doc('receipt', { contractCode: HD }))).toBe(3_000_000);
    // Ngoài hợp đồng xếp thứ tự 1 (priority 99) → xét trước, thắng.
    const p = await get('CSN-NGOAI-5');
    expect((await call(t, 'PUT', `/api/v1/purchase/policies/${ngoai}`, { ...p, priority: 99 })).status).toBe(200);
    expect(await ck(doc('order', { contractCode: HD }))).toBe(5_000_000);
    // Hợp đồng cũng thứ tự 1 → cùng thứ tự, hợp đồng thắng lại.
    const q = await get('CSN-HD-3');
    expect((await call(t, 'PUT', `/api/v1/purchase/policies/${trong}`, { ...q, priority: 99 })).status).toBe(200);
    expect(await ck(doc('order', { contractCode: HD }))).toBe(3_000_000);
    await off(ngoai); await off(trong);
  });

  it('chính sách hợp đồng nháp không áp; thưởng theo kỳ ngoài hợp đồng không tính trên phiếu theo hợp đồng', async () => {
    const homNay = new Date().toISOString().slice(0, 10); // các chính sách bài trước đã ngừng từ hôm nay
    const nhap = await policy('CSN-HD-NHAP', { docStatus: 'draft', scope: { partnerCode: NCC, contractCode: HD }, rule: { pct: 7 } });
    expect(await ck(doc('order', { contractCode: HD, docDate: homNay }))).toBe(0);
    expect((await duyet(nhap)).status).toBe(200);
    expect(await ck(doc('order', { contractCode: HD, docDate: homNay }))).toBe(7_000_000);
    await off(nhap);
    const { contractAppliesDoc } = await import('@bizcity/mua-hang-domain');
    expect(contractAppliesDoc({ kind: 'period_rebate', scope: { partnerCode: NCC } }, HD)).toBe(false);
    expect(contractAppliesDoc({ kind: 'trade_discount', scope: { partnerCode: NCC } }, HD)).toBe(true);
    expect(contractAppliesDoc({ kind: 'trade_discount', scope: { partnerCode: NCC, contractCode: HD } }, undefined)).toBe(false);
  });
});
