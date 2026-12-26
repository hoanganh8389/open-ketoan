// [2026-12-20 11:32 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-31: lệnh ghi theo mã (đề nghị thanh toán, kế hoạch tiền, đề nghị chuyển hàng) tính phạm vi theo chi nhánh của bản ghi
// [2026-12-26 05:15 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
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

describe('lệnh ghi theo mã tính theo chi nhánh của bản ghi', () => {
  for (const cn of [undefined, 'SD', 'PT']) {
    it(`đề nghị thanh toán của PT: người ở SD không duyệt / từ chối / huỷ / sửa / chi được (header ${cn ?? 'không'})`, async () => {
      const id = ok(await call(ctx, 'POST', '/api/v1/payment-requests', yc())).id;
      const kq: Record<string, number> = {};
      const s = async (n: string, f: Promise<R>) => { kq[n] = (await f).status; };
      await s('PUT', as('lan', 'PUT', `/api/v1/payment-requests/${id}`, { ...yc(), branchCode: 'SD' }, cn));
      await s('approve', as('lan', 'POST', `/api/v1/payment-requests/${id}/approve`, {}, cn));
      await s('pay', as('lan', 'POST', `/api/v1/payment-requests/${id}/pay`, { docDate: '2026-10-13', moneyAccount: '1111' }, cn));
      const id2 = ok(await call(ctx, 'POST', '/api/v1/payment-requests', yc())).id;
      await s('reject', as('lan', 'POST', `/api/v1/payment-requests/${id2}/reject`, { reason: 'thử' }, cn));
      const id3 = ok(await call(ctx, 'POST', '/api/v1/payment-requests', yc())).id;
      await s('cancel', as('lan', 'POST', `/api/v1/payment-requests/${id3}/cancel`, {}, cn));
      await s('GET', as('lan', 'GET', `/api/v1/payment-requests/${id3}`, undefined, cn));
      expect(kq).toEqual({ PUT: 403, approve: 403, pay: 403, reject: 403, cancel: 403, GET: 403 });
    });
    it(`kế hoạch tiền của PT: người ở SD không sửa / xoá được (header ${cn ?? 'không'})`, async () => {
      const p = { period: '2026-10', branchCode: 'PT', direction: 'out', description: 'thử', amount: 5 };
      const r = ok(await call(ctx, 'POST', '/api/v1/cash-plans', p));
      const id = r.id ?? r.ids?.[0];
      const kq = { PATCH: (await as('lan', 'PATCH', `/api/v1/cash-plans/${id}`, { ...p, branchCode: 'SD', amount: 9 }, cn)).status, DELETE: (await as('lan', 'DELETE', `/api/v1/cash-plans/${id}`, undefined, cn)).status };
      expect(kq).toEqual({ PATCH: 403, DELETE: 403 });
    });
  }
  it('đề nghị chuyển hàng xuất từ PT: người ở SD không huỷ / đánh dấu xong / mở lại được; người ở PT huỷ được', async () => {
    const id = (await sql<{ id: string }>`INSERT INTO transfer_requests (tenant_id, code, from_branch, to_branch, status, data)
      SELECT id, 'DNC-PV', 'PT', 'SD', 'open', '{"lines":[]}'::jsonb FROM tenants WHERE code = ${ctx.tenantCode} RETURNING id::text`.execute(db)).rows[0]!.id;
    for (const l of ['cancel', 'done', 'reopen']) expect((await as('lan', 'POST', `/api/v1/stock/transfer-requests/${id}/${l}`, {}, 'SD')).status, l).toBe(403);
    ok(await as('binh', 'POST', `/api/v1/stock/transfer-requests/${id}/cancel`, {}, 'PT'));
  });

  it('bút toán lặp của PT: người ở SD không sửa / xoá được; người ở PT xoá được', async () => {
    const id = (await sql<{ id: string }>`WITH t AS (INSERT INTO voucher_templates (tenant_id, code, name, doc_type, voucher)
      SELECT id, 'MAU-PV', 'Mẫu thử', 'manual', '{}'::jsonb FROM tenants WHERE code = ${ctx.tenantCode} RETURNING tenant_id)
      INSERT INTO voucher_recurrences (tenant_id, template_code, frequency, day_of_month, start_month, branch_code) SELECT tenant_id, 'MAU-PV', 'monthly', 5, '2026-10', 'PT' FROM t RETURNING id::text`.execute(db)).rows[0]!.id;
    const url = `/api/v1/voucher-recurrences/${id}`;
    const sua = { templateCode: 'MAU-PV', frequency: 'monthly', dayOfMonth: 6, startMonth: '2026-10', branchCode: 'SD' };
    expect((await as('lan', 'PUT', url, sua, 'SD')).status).toBe(403);
    expect((await as('lan', 'DELETE', url, undefined, 'SD')).status).toBe(403);
    ok(await as('binh', 'DELETE', url, undefined, 'PT'));
  });

  it('đối chứng: người ở PT đọc, duyệt và chi được đề nghị của PT', async () => {
    const id = ok(await call(ctx, 'POST', '/api/v1/payment-requests', yc())).id;
    ok(await as('binh', 'GET', `/api/v1/payment-requests/${id}`, undefined, 'PT'));
    ok(await as('binh', 'POST', `/api/v1/payment-requests/${id}/approve`, {}, 'PT'));
    ok(await as('binh', 'POST', `/api/v1/payment-requests/${id}/pay`, { docDate: '2026-10-13', moneyAccount: '1111' }, 'PT'));
  });
});
