// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * Registry quyền theo module (PHASES 3.3, năng lực permissions.module) + ctx.port(LEDGER).cancel / get (PHASES 3.1):
 *   - quyền module phải dạng `<key>:<việc>`, không trùng quyền Core / module khác;
 *   - vai trò nhận quyền module theo `roles` (vai trò hệ thống chỉ còn owner + staff); chủ đơn vị nhận mọi quyền module; quyền không khai roles thì staff không có;
 *   - quyền risk high: người dùng làm được, trợ lý AI (call.via) bị FORBIDDEN;
 *   - GET /api/v1/system/permissions nhóm quyền theo module;
 *   - ctx.port(LEDGER).get / cancel chỉ trên chứng từ của chính module; cancel chỉ trong action ghi.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { defineAction, z, type AnyActionDef } from '@bizcity/module-sdk';
import { isKnownPermission, registerModulePermissions, rolePermissions, type Permission } from '@bizcity/platform/core/auth';
import { withRequestContext } from '@bizcity/platform/core/request-context';
import type { AuthContext } from '../src/core/auth.js';
import { runAction } from '../src/core/actions.js';
import { db } from '../src/db/client.js';
import { saleDoc, setupTenant, type TestCtx } from './helpers.js';
import { LEDGER } from '@ketoan/ledger-port';

registerModulePermissions('thu-quyen', [
  { key: 'thu-quyen:duyet', label: 'Duyệt phiếu thử', roles: ['staff'], risk: 'low' },
  { key: 'thu-quyen:xoa-het', label: 'Xoá hết dữ liệu thử', risk: 'high' },
]);

let ctx: TestCtx;
let tenantId = '';
const auth = (perms: string[]): AuthContext => ({ tenantId, actor: 'system:perm-test', actorName: 'Thử quyền', kind: 'user', role: 'owner', permissions: new Set(perms as Permission[]) } as AuthContext);
const run = (def: AnyActionDef, input: unknown, a: AuthContext, via?: string) => withRequestContext(
  { requestId: `perm-${Math.random().toString(36).slice(2, 10)}`, correlationId: 'perm', tenantId },
  () => runAction(def, input, { auth: a, requestId: `perm-${Math.random().toString(36).slice(2, 10)}`, idempotencyKey: `perm-${Math.random().toString(36).slice(2, 12)}`, via }),
);

const xoaHet = defineAction({
  id: 'thu-quyen.du-lieu.xem-truoc-xoa', title: 'Xem trước xoá dữ liệu thử', permission: 'thu-quyen:xoa-het', effect: 'read', idempotency: 'none',
  input: z.object({}), output: z.object({ ok: z.boolean() }), expose: {}, handler: async () => ({ ok: true }),
});
const nopVaHuy = defineAction({
  id: 'thu-quyen.phieu.nop-huy', title: 'Nộp rồi huỷ phiếu', permission: 'documents:write', effect: 'write', idempotency: 'required', sideEffects: ['documents', 'ledger'],
  input: z.object({ no: z.string(), foreign: z.boolean().optional() }),
  output: z.object({ before: z.string().nullable(), after: z.string().nullable(), cancelRequested: z.boolean() }), expose: {},
  handler: async (c, { no, foreign }) => {
    const key = `thu-quyen:CN01:${no}`;
    if (foreign) await c.port(LEDGER).get(`pos:CN01:${no}`);
    await c.port(LEDGER).submit(saleDoc({ docKey: key, docNo: no }));
    const before = await c.port(LEDGER).get(key);
    await c.port(LEDGER).cancel(key, 'Khách huỷ đơn (thử)');
    const after = await c.port(LEDGER).get(key);
    return { before: before?.status ?? null, after: after?.status ?? null, cancelRequested: after?.cancelRequested ?? false };
  },
});
const huyTrongDoc = defineAction({
  id: 'thu-quyen.phieu.huy-doc', title: 'Huỷ trong action đọc', permission: 'documents:read', effect: 'read', idempotency: 'none',
  input: z.object({}), output: z.object({ ok: z.boolean() }), expose: {},
  handler: async (c) => { await c.port(LEDGER).cancel('thu-quyen:CN01:X', 'không được'); return { ok: true }; },
});

const DT = { code: 'KH-DT01', name: 'Khách đối trừ (thử)' };
const doiTru = defineAction({
  id: 'thu-quyen.cong-no.doi-tru', title: 'Đối trừ công nợ', permission: 'documents:write', effect: 'write', idempotency: 'required', sideEffects: ['ledger'],
  input: z.object({ from: z.string(), to: z.string(), amount: z.number(), seed: z.boolean().optional() }), output: z.object({ allocated: z.number() }), expose: {},
  handler: async (c, i) => {
    if (i.seed) {
      await c.port(LEDGER).submit({ docType: 'sale', docKey: 'thu-quyen:CN01:BC1', branchCode: 'CN01', docNo: 'BC1', docDate: '2026-10-05', partner: DT,
        lines: [{ lineKey: 'l1', sku: 'SUA01', name: 'Sữa bột 900g', unit: 'Hộp', qty: 1, amountBeforeTax: 100000, taxCode: 'R08', taxAmount: 8000 }],
        payments: [], totals: { beforeTax: 100000, tax: 8000, total: 108000 } });
      await c.port(LEDGER).submit({ docType: 'customer_payment', docKey: 'thu-quyen:CN01:PT1', branchCode: 'CN01', docNo: 'PT1', docDate: '2026-10-06', partner: DT, methodCode: 'TM', totals: { total: 50000 } });
    }
    return c.port(LEDGER).allocateDebt({ partnerCode: DT.code, from: i.from, to: i.to, amount: i.amount });
  },
});

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
});
afterAll(async () => {
  await ctx.app.close();
});

describe('Registry quyền theo module', () => {
  it('quyền module phải mang tiền tố module, không trùng Core', () => {
    expect(() => registerModulePermissions('thu-quyen', [{ key: 'khac:duyet', label: 'x' }])).toThrow(/phải dạng "thu-quyen:/);
    expect(() => registerModulePermissions('documents', [{ key: 'documents:read', label: 'x' }])).toThrow(/trùng quyền Core/);
    expect(isKnownPermission('thu-quyen:duyet')).toBe(true);
    expect(isKnownPermission('thu-quyen:khong-co')).toBe(false);
  });

  it('vai trò nhận quyền module theo roles; chủ đơn vị nhận hết; quyền không khai roles thì thành viên không có', () => {
    expect([...rolePermissions('staff')]).toEqual(expect.arrayContaining(['thu-quyen:duyet', 'catalog:read']));
    expect(rolePermissions('staff').has('thu-quyen:xoa-het')).toBe(false);
    expect(rolePermissions('staff').has('documents:write')).toBe(false);
    expect(rolePermissions('owner').has('thu-quyen:xoa-het')).toBe(true);
    expect(rolePermissions('owner').has('thu-quyen:duyet')).toBe(true);
  });

  it('quyền risk high: người dùng làm được, trợ lý AI → FORBIDDEN', async () => {
    expect((await run(xoaHet, {}, auth(['thu-quyen:xoa-het']))).data).toEqual({ ok: true });
    await expect(run(xoaHet, {}, auth(['thu-quyen:xoa-het']), 'mcp')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('GET /api/v1/system/permissions nhóm quyền theo module', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/v1/system/permissions', headers: { authorization: `Bearer ${ctx.token}` } });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().data.core).toContain('documents:write');
    expect(res.json().data.modules).toEqual(expect.arrayContaining([{ module: 'thu-quyen', permissions: expect.arrayContaining([expect.objectContaining({ key: 'thu-quyen:xoa-het', risk: 'high' })]) }]));
  });
});

describe('ctx.port(LEDGER).get / cancel (3.1)', () => {
  it('nộp → get thấy posted → cancel → huỷ (hoặc chờ huỷ) chứng từ của chính module', async () => {
    const r = await run(nopVaHuy, { no: 'Q1' }, auth(['documents:write']));
    expect(r.data.before).toBe('posted');
    expect(r.data.after === 'cancelled' || r.data.cancelRequested).toBe(true);
  });

  it('allocateDebt (3.16): đối trừ cùng đối tượng, cùng tài khoản giữa hai chứng từ của module; quá phần còn lại / docKey nguồn khác → VALIDATION', async () => {
    const before = await db.selectFrom('debt_allocations').select(db.fn.countAll().as('n')).where('tenant_id', '=', tenantId).executeTakeFirstOrThrow();
    const r = await run(doiTru, { from: 'thu-quyen:CN01:BC1', to: 'thu-quyen:CN01:PT1', amount: 20000, seed: true }, auth(['documents:write']));
    expect(r.data).toEqual({ allocated: 1 });
    const after = await db.selectFrom('debt_allocations').select(db.fn.countAll().as('n')).where('tenant_id', '=', tenantId).executeTakeFirstOrThrow();
    expect(Number(after.n) - Number(before.n)).toBe(1);
    await expect(run(doiTru, { from: 'thu-quyen:CN01:BC1', to: 'thu-quyen:CN01:PT1', amount: 999999 }, auth(['documents:write']))).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(run(doiTru, { from: 'thu-quyen:CN01:BC1', to: 'pos:CN01:PT9', amount: 1 }, auth(['documents:write']))).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('get chứng từ của nguồn khác → VALIDATION; cancel trong action đọc → lỗi', async () => {
    await expect(run(nopVaHuy, { no: 'Q2', foreign: true }, auth(['documents:write']))).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(run(huyTrongDoc, {}, auth(['documents:read']))).rejects.toThrow(/chỉ trong action ghi/);
  });
});
