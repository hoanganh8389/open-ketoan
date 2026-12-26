// [2026-12-20 12:51 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-32: lệnh theo mã của tài sản, chứng từ nguồn, tệp đính kèm, tài khoản ngân hàng, giá mua theo chi nhánh của bản ghi
// [2026-12-26 04:38 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const bid: Record<string, string> = {}, tok: Record<string, string> = {};
type R = { status: number; body: { data: any } };
const ok = (r: R) => { expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBeLessThan(300); return r.body.data; };
const as = (u: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown, cn?: string) =>
  call(ctx, method as 'POST', url, payload, { authorization: `Bearer ${tok[u]}`, ...(cn ? { 'x-chi-nhanh': cn } : {}) }) as Promise<R>;
const yc = (submit = true) => ({ requestDate: '2026-10-12', branchCode: 'PT', partnerCode: 'NCC-PV', amount: 1000000, debitAccount: '64211', method: 'cash', description: 'Thử phạm vi', submit });

async function nguoi(key: string, cn: string) {
  const email = `${key}.phamvi@example.test`;
  const u = ok(await call(ctx, 'POST', '/api/v1/users', { email, fullName: key, role: 'staff', password: 'PhamVi@12345' }));
  ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { role: 'vitri-ke-toan-truong', scope: { type: 'branch', id: bid[cn] }, reason: 'thử', confirmPassword: 'Test@123' }));
  tok[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'PhamVi@12345' } })).json().data.token;
}

beforeAll(async () => {
  ctx = await setupTenant();
  for (const [code, name] of [['PT', 'Kho tổng'], ['SD', 'Cửa hàng']] as const) bid[code] = String(ok(await call(ctx, 'POST', '/api/v1/branches', { code, name })).id);
  ok(await call(ctx, 'PUT', '/api/v1/partners/NCC-PV', { name: 'NCC phạm vi', kind: 'supplier' }));
  ok(await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'thử' }));
  await nguoi('lan', 'SD'); await nguoi('binh', 'PT');
});
afterAll(async () => { await ctx?.app.close(); });

const them = async (q: ReturnType<typeof sql<{ id: string }>>) => (await q.execute(db)).rows[0]!.id;
const TN = () => sql`(SELECT id FROM tenants WHERE code = ${ctx.tenantCode})`;
const suKien = async (code: string) => {
  ok(await call(ctx, 'POST', '/api/v1/assets', { code, name: code, kind: 'fixed_asset', categoryCode: 'TS-MAY', branchCode: 'PT', startDate: '2026-01-01', originalCost: 36000000, usefulLifeMonths: 36, assetAccount: '2112', depreciationAccount: '2141', expenseAccount: '6424' }));
  return String(ok(await call(ctx, 'POST', `/api/v1/assets/${code}/events`, { kind: 'transfer', date: '2026-10-10', toBranchCode: 'HN' })).id);
};
const H = { SD: 'SD', PT: 'PT' };
const ma = async (u: string, m: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, b?: unknown, cn?: string) => (await as(u, m, url, b, cn)).status;
describe('lệnh theo mã tính theo chi nhánh của bản ghi (nhóm còn lại)', () => {
  it('điều chuyển tài sản PT → HN: SD không xem / lập phiếu / xoá được; bên nhận xem được, không lập được; bên giao lập được', async () => {
    ok(await call(ctx, 'POST', '/api/v1/branches', { code: 'HN', name: 'Khác', accountingUnitCode: 'DVHN' }));
    bid.HN = (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${TN()} AND code = 'HN'`.execute(db)).rows[0]!.id;
    await nguoi('hoa', 'HN');
    await suKien('TS-1'); await suKien('TS-2');
    const ids = (await sql<{ id: string }>`SELECT id::text FROM asset_events WHERE tenant_id = ${TN()} AND kind = 'transfer' ORDER BY id`.execute(db)).rows.map((x) => x.id);
    const lap = `/api/v1/asset-events/${ids[0]}/transfer-posting`, xoa = `/api/v1/asset-events/${ids[1]}`;
    expect({ xem: await ma('lan', 'GET', lap, undefined, H.SD), lap: await ma('lan', 'POST', lap, {}, H.SD), xoa: await ma('lan', 'DELETE', xoa, undefined, H.SD) }).toEqual({ xem: 403, lap: 403, xoa: 403 });
    expect({ xem: await ma('hoa', 'GET', lap, undefined, 'HN'), lap: await ma('hoa', 'POST', lap, {}, 'HN') }).toEqual({ xem: 200, lap: 403 });
    ok(await as('binh', 'POST', lap, {}, H.PT)); ok(await as('binh', 'DELETE', xoa, undefined, H.PT));
  });
  it('chứng từ nguồn của PT: SD không đóng được, PT đóng được', async () => {
    const id = await them(sql<{ id: string }>`INSERT INTO reference_documents (tenant_id, kind, doc_key, doc_no, doc_date, branch_code) VALUES (${TN()}, 'purchase_invoice', 'pv:1', 'PV1', '2026-10-01', 'PT') RETURNING id::text`);
    expect(await ma('lan', 'PATCH', `/api/v1/reference-documents/${id}`, { status: 'closed' }, H.SD)).toBe(403);
    ok(await as('binh', 'PATCH', `/api/v1/reference-documents/${id}`, { status: 'closed' }, H.PT));
  });
  it('tài khoản ngân hàng của PT: SD không sửa / xoá được, PT xoá được; tài khoản dùng chung giữ như cũ', async () => {
    for (const [c, b, tk] of [['NH-PT', 'PT', '1121'], ['NH-CHUNG', null, '1122']]) await sql`INSERT INTO bank_accounts (tenant_id, code, bank_name, account_no, account_code, branch_code) VALUES (${TN()}, ${c}, 'X', '1', ${tk}, ${b})`.execute(db);
    expect({ sua: await ma('lan', 'PUT', '/api/v1/bank-accounts/NH-PT', { bankName: 'Y', accountNo: '2', accountCode: '1121', branchCode: 'SD' }, H.SD), xoa: await ma('lan', 'DELETE', '/api/v1/bank-accounts/NH-PT', undefined, H.SD) }).toEqual({ sua: 403, xoa: 403 });
    ok(await as('binh', 'DELETE', '/api/v1/bank-accounts/NH-PT', undefined, H.PT)); ok(await as('lan', 'DELETE', '/api/v1/bank-accounts/NH-CHUNG', undefined, H.SD));
  });
  it('giá mua riêng của PT: SD không xoá được, PT xoá được', async () => {
    const id = await them(sql<{ id: string }>`INSERT INTO supplier_products (tenant_id, partner_code, sku, unit, branch_code) VALUES (${TN()}, 'NCC-PV', 'SP1', 'cái', 'PT') RETURNING id::text`);
    expect(await ma('lan', 'DELETE', `/api/v1/purchase/supplier-products/${id}`, undefined, H.SD)).toBe(403);
    ok(await as('binh', 'DELETE', `/api/v1/purchase/supplier-products/${id}`, undefined, H.PT));
  });
  it('tệp trên phiếu chi, biên bản kiểm kê và chứng từ trong sổ chung của PT: SD không tải / gỡ được, PT tải và gỡ được', async () => {
    const pr = ok(await call(ctx, 'POST', '/api/v1/payment-requests', yc())).id;
    const soChung = (await sql<{ r: string }>`SELECT doc_ref r FROM business_documents WHERE tenant_id = ${TN()} AND branch_code = 'PT' AND doc_ref LIKE 'quy.payment_request:%' ORDER BY id DESC LIMIT 1`.execute(db)).rows[0]!.r;
    ok(await call(ctx, 'POST', `/api/v1/payment-requests/${pr}/approve`, {})); ok(await call(ctx, 'POST', `/api/v1/payment-requests/${pr}/pay`, { docDate: '2026-10-13', moneyAccount: '1111' }));
    const k = (await sql<{ k: string }>`SELECT doc_key k FROM accounting_events WHERE tenant_id = ${TN()} AND doc_key LIKE 'manual:payment:%' ORDER BY id DESC LIMIT 1`.execute(db)).rows[0]!.k;
    const kk = (await sql<{ id: string }>`INSERT INTO stock_counts (tenant_id, doc_no, count_date, branch_code) VALUES (${TN()}, 'KK-PV', '2026-10-01', 'PT') RETURNING id::text`.execute(db)).rows[0]!.id;
    for (const docRef of [`ledger.event:${k}`, `kho.stock_count:${kk}`, soChung]) {
      const f = ok(await call(ctx, 'POST', '/api/v1/document-attachments', { docRef, fileName: 'a.txt', contentType: 'text/plain', dataBase64: 'eA==' })).id;
      const tai = async (u: string, cn: string) => (await ctx.app.inject({ method: 'GET', url: `/api/v1/document-attachments/${f}/file`, headers: { authorization: `Bearer ${tok[u]}`, 'x-chi-nhanh': cn } })).statusCode;
      const go = `/api/v1/document-attachments/${f}/archive`;
      expect({ docRef, sdTai: await tai('lan', 'SD'), sdGo: await ma('lan', 'POST', go, {}, H.SD), ptTai: await tai('binh', 'PT'), ptGo: await ma('binh', 'POST', go, {}, H.PT) }).toEqual({ docRef, sdTai: 403, sdGo: 403, ptTai: 200, ptGo: 200 });
    }
  });
  // [2026-12-20 01:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-33: gắn tệp và xem danh sách tệp theo docRef
  it('gắn / xem danh sách tệp theo docRef: SD bị chặn, PT làm được; hồ sơ không gắn chi nhánh giữ như cũ', async () => {
    const k = (await sql<{ k: string }>`SELECT doc_key k FROM accounting_events WHERE tenant_id = ${TN()} AND doc_key LIKE 'manual:payment:%' ORDER BY id DESC LIMIT 1`.execute(db)).rows[0]!.k;
    const docRef = `ledger.event:${k}`, xem = `/api/v1/document-attachments?docRef=${encodeURIComponent(docRef)}`;
    const gui = (ref: string) => ({ docRef: ref, fileName: 'b.txt', contentType: 'text/plain', dataBase64: 'eXk=' });
    expect({ gan: await ma('lan', 'POST', '/api/v1/document-attachments', gui(docRef), 'SD'), xem: await ma('lan', 'GET', xem, undefined, 'SD') }).toEqual({ gan: 403, xem: 403 });
    ok(await as('binh', 'POST', '/api/v1/document-attachments', gui(docRef), 'PT'));
    expect(ok(await as('binh', 'GET', xem, undefined, 'PT')).files).toHaveLength(1);
    expect(await ma('lan', 'POST', '/api/v1/document-attachments', gui('thu.ho-so:1'), 'SD')).toBe(201);
  });
  it('phiếu chuyển kho PT → SD: bên nhận xem và tải được tệp, không gắn / gỡ được; chi nhánh thứ ba không xem được', async () => {
    const mau = (await sql<{ id: string }>`SELECT id::text FROM accounting_events WHERE tenant_id = ${TN()} AND doc_key LIKE 'manual:payment:%' ORDER BY id DESC LIMIT 1`.execute(db)).rows[0]!.id;
    const that = (await sql<{ k: string }>`SELECT doc_key k FROM accounting_events WHERE id = ${mau}`.execute(db)).rows[0]!.k;
    await sql`INSERT INTO stock_transfer_docs (tenant_id, doc_no, doc_date, from_branch_code, to_branch_code, out_doc_key, in_doc_key) VALUES (${TN()}, 'CK-PV', '2026-10-01', 'PT', 'SD', ${that}, 'ck-pv:in')`.execute(db);
    const docRef = `ledger.event:${that}`, xem = `/api/v1/document-attachments?docRef=${encodeURIComponent(docRef)}`;
    const f = ok(await as('lan', 'GET', xem, undefined, 'SD')).files[0].id;
    const tai = async (u: string, cn: string) => (await ctx.app.inject({ method: 'GET', url: `/api/v1/document-attachments/${f}/file`, headers: { authorization: `Bearer ${tok[u]}`, 'x-chi-nhanh': cn } })).statusCode;
    expect({ tai: await tai('lan', 'SD'), gan: await ma('lan', 'POST', '/api/v1/document-attachments', { docRef, fileName: 'c.txt', contentType: 'text/plain', dataBase64: 'eno=' }, 'SD'), go: await ma('lan', 'POST', `/api/v1/document-attachments/${f}/archive`, {}, 'SD'), ba: await ma('hoa', 'GET', xem, undefined, 'HN') })
      .toEqual({ tai: 200, gan: 403, go: 403, ba: 403 });
  });
});
