// [2026-12-19 11:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — K08: giữ bằng chứng phạm vi chi nhánh của xác nhận nhận tiền; ca đang sai viết it.fails
// [2026-12-20 11:22 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — K08 đã vá: bốn ca it.fails thành it; thêm ca từ chối cả lô, lô của mình, đổi header
// [2026-12-26 05:01 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * Phiếu chuyển tiền giữa chi nhánh — PHẠM VI THEO PHÍA khi công tắc `bizcity.authz.branch_scope` bật. Xác nhận / bỏ xác nhận "đã nhận tiền" là
 * việc của bên NHẬN (bút toán sinh ra nằm ở chi nhánh nhận). Lô có phiếu ngoài phạm vi: từ chối cả lô (chủ dự án chốt 20/12/2026).
 * PT = bên gửi, SD = bên nhận, XX = chi nhánh không liên quan. Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tenantId: string;
const bid: Record<string, string> = {};
const tok: Record<string, string> = {};
const MK = 'PhamVi@12345';
const ok = <R>(r: { status: number; body: { data: R } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBeLessThan(300); return r.body.data; };
const as = (u: string, cn: string, method: 'POST' | 'DELETE', url: string, payload?: unknown) =>
  call(ctx, method, url, payload, { authorization: `Bearer ${tok[u]}`, 'x-chi-nhanh': cn });

/** Phiếu chuyển tiền đã gửi, chưa nhận (do chủ đơn vị lập); trả id sự việc. */
async function phieu(key: string, to = 'SD'): Promise<string> {
  const d = ok(await call<{ data: { status: string } }>(ctx, 'POST', '/api/v1/documents', {
    docType: 'cash_transfer', docKey: key, docNo: key, branchCode: 'PT', toBranchCode: to, docDate: '2026-11-02',
    fromMethodCode: 'TM', toMethodCode: 'CK', status: 'sent', totals: { total: 100000 },
  }));
  expect(d.status).toBe('posted');
  return String((await db.selectFrom('accounting_events').select('id').where('tenant_id', '=', tenantId).where('doc_key', '=', key).executeTakeFirstOrThrow()).id);
}
const daXacNhan = async (id: string) =>
  (await sql<{ c: boolean }>`SELECT receipt_confirmation IS NOT NULL AS c FROM accounting_events WHERE tenant_id = ${tenantId} AND id = ${id}::bigint`.execute(db)).rows[0]!.c;

async function keToan(key: string, cn: string) {
  const email = `${key}@pham-vi-tien.local`;
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: `Kế toán ${cn}`, role: 'staff', password: MK }));
  ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { role: 'vitri-ke-toan-tong-hop', scope: { type: 'branch', id: bid[cn] }, reason: `Kế toán tại ${cn} (thử)`, confirmPassword: 'Test@123' }));
  tok[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: MK } })).json().data.token;
}

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
  for (const code of ['PT', 'SD', 'XX']) ok(await call(ctx, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}` }));
  for (const b of ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
  await keToan('gui', 'PT'); await keToan('nhan', 'SD'); await keToan('khac', 'XX');
  ok(await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn theo chi nhánh (thử)' }));
});
afterAll(async () => { await ctx.app.close(); });

describe('Chuyển tiền — phạm vi chi nhánh theo phía của phiếu (công tắc bật)', () => {
  it('đối chứng: bên nhận xác nhận rồi bỏ xác nhận được', async () => {
    const id = await phieu('PV-CT-1');
    ok(await as('nhan', 'SD', 'POST', `/api/v1/documents/${id}/confirm-receipt`, {}));
    expect(await daXacNhan(id)).toBe(true);
    ok(await as('nhan', 'SD', 'DELETE', `/api/v1/documents/${id}/confirm-receipt`));
    expect(await daXacNhan(id)).toBe(false);
  });

  it('K08a: bên gửi xác nhận thay bên nhận → 403, không ghi', async () => {
    const id = await phieu('PV-CT-2');
    const r = await as('gui', 'PT', 'POST', `/api/v1/documents/${id}/confirm-receipt`, {});
    expect([r.status, await daXacNhan(id)]).toEqual([403, false]);
  });

  it('K08b: chi nhánh không liên quan xác nhận → 403, không ghi', async () => {
    const id = await phieu('PV-CT-3');
    const r = await as('khac', 'XX', 'POST', `/api/v1/documents/${id}/confirm-receipt`, {});
    expect([r.status, await daXacNhan(id)]).toEqual([403, false]);
  });

  it('K08c: lô có phiếu của chi nhánh khác → 403 cả lô, không phiếu nào được ghi', async () => {
    const cuaMinh = await phieu('PV-CT-4', 'XX');
    const cuaNguoi = await phieu('PV-CT-5');
    const r = await as('khac', 'XX', 'POST', '/api/v1/documents/confirm-receipts', { ids: [cuaMinh, cuaNguoi] });
    expect([r.status, await daXacNhan(cuaMinh), await daXacNhan(cuaNguoi)]).toEqual([403, false, false]);
    expect(JSON.stringify(r.body)).toContain('BRANCH_OUT_OF_SCOPE');
  });

  it('lô chỉ có phiếu của mình → xác nhận được; lỗi khác vẫn báo theo từng phiếu', async () => {
    const a = await phieu('PV-CT-7', 'XX');
    const b = await phieu('PV-CT-8', 'XX');
    ok(await as('khac', 'XX', 'POST', `/api/v1/documents/${a}/confirm-receipt`, {}));
    const r = ok(await as('khac', 'XX', 'POST', '/api/v1/documents/confirm-receipts', { ids: [a, b] })) as { confirmed: number; errors: { id: string }[] };
    expect([r.confirmed, r.errors.map((e) => e.id), await daXacNhan(b)]).toEqual([1, [a], true]);
  });

  it('khai chi nhánh nhận trong header hay trong thân cũng không qua được', async () => {
    const id = await phieu('PV-CT-9');
    const le = await as('khac', 'SD', 'POST', `/api/v1/documents/${id}/confirm-receipt`, {});
    const lo = await as('khac', 'XX', 'POST', '/api/v1/documents/confirm-receipts', { ids: [id], branchCode: 'XX' });
    expect([le.status, lo.status, await daXacNhan(id)]).toEqual([403, 403, false]);
  });

  it('K08d: chi nhánh không liên quan bỏ xác nhận của bên nhận → 403, giữ xác nhận', async () => {
    const id = await phieu('PV-CT-6');
    ok(await call(ctx, 'POST', `/api/v1/documents/${id}/confirm-receipt`, {}));
    const r = await as('khac', 'XX', 'DELETE', `/api/v1/documents/${id}/confirm-receipt`);
    expect([r.status, await daXacNhan(id)]).toEqual([403, true]);
  });
});
