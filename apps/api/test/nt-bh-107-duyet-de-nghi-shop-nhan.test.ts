/**
 * NT-BH-107 — shop NHẬN duyệt / từ chối đề nghị điều chuyển KHO04 trên máy bán (quyền de-nghi-dieu-chuyen:request-receiver-approve, phạm vi = chi nhánh nhận).
 * Dữ liệu như NT-BH-056: CN01 cha, CH02 / CH03 cùng cha. Thu ngân CH02 (xem / lap tại CH02) lập đề nghị CH02 → CH03.
 * Nhân viên CH03 (vé máy bán: xem / lap / duyet-nhan + kho:transfer-create, gán tại CH03) duyệt đề nghị chuyển về CH03, không duyệt được
 * đề nghị chuyển về CN01; thu ngân CH02 (bên gửi) không duyệt được bằng lệnh của shop nhận.
 */
// [2026-12-09 11:30 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-107 (đóng góp)
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { nhapTon } from './pos-nhap-ton.js';

const DIR = fileURLToPath(new URL('../../../modules/de-nghi-dieu-chuyen/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.warehouses', 'bizcity_read.products', 'bizcity_read.stock_on_hand', 'bizcity_read.partners'];
const SKU = 'SUA01';
const M = '/api/v1/m/de-nghi-dieu-chuyen';
const CK = '/api/v1/kho/transfers';

type Phieu = { id: string; docNo: string; status: string; version: number; totalQty: number; lines: { sku: string; qty: number; stock: number }[];
  transfer: { id: string; docNo: string; status?: string } | null; toBranchCode: string; source: string; rejectReason: string | null };
type Prepared = { phieu: Phieu; payload: Record<string, unknown> & { lines: { sku: string; qty: number }[]; fromWarehouse: string; toWarehouse: string; mode: string } };

describe.skipIf(!HAS)('NT-BH-107 — shop nhận duyệt đề nghị điều chuyển trên máy bán', () => {
  let ctx: TestCtx;
  let tn: TestCtx;
  let nv: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const req = (who: TestCtx, method: 'GET' | 'POST', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-107-${++k}-${Date.now()}` }) },
  });
  const ok = <T>(r: { statusCode: number; body: string; json: () => { data: T } }) => { expect(r.statusCode, r.body.slice(0, 600)).toBeLessThan(300); return r.json().data; };
  const codes = (r: { json: () => { error?: { details?: { findings?: { code: string }[] } } } }) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const stock = async (wh: string) => Number((await sql<{ q: string | null }>`
    SELECT SUM(qty) AS q FROM bizcity_read.stock_on_hand WHERE tenant_id = ${tenantId} AND sku = ${SKU} AND warehouse_code = ${wh}`.execute(db)).rows[0]?.q ?? 0);
  const base = (over: Record<string, unknown> = {}) => ({ branchCode: 'CH02', toBranchCode: 'CH03', note: 'Chuyển hàng sang CH03', source: 'pos', lines: [{ sku: SKU, qty: 2 }], ...over });
  const branchId = async (code: string) => (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = ${code}`.execute(db)).rows[0]!.id;
  const user = async (code: string, branch: string, perms: string[]): Promise<TestCtx> => {
    const email = `${code}@ketoan.local`;
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: code, role: 'viewer', password: 'Pass@12345' });
    expect(u.status).toBe(201);
    const role = (await call(ctx, 'POST', '/api/v1/roles', { code, label: code, kind: 'job', baseRole: 'viewer', reason: 'NT-BH-107' })).body.data.id;
    for (const permission of perms) expect((await call(ctx, 'POST', `/api/v1/roles/${role}/rules`, { permission, effect: 'allow', reason: 'NT-BH-107' })).status).toBe(201);
    expect((await call(ctx, 'POST', `/api/v1/users/${u.body.data.id}/roles`, { tenantRoleId: role, scopeType: 'branch', scopeId: await branchId(branch), reason: 'NT-BH-107' })).status).toBe(201);
    const res = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Pass@12345' } });
    return { ...ctx, token: res.json().data.token };
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('de-nghi-dieu-chuyen', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-107', trx as never); });
    app = await buildApp();
    for (const b of [{ code: 'CH02', name: 'Cửa hàng 02' }, { code: 'CH03', name: 'Cửa hàng 03' }]) expect((await call(ctx, 'POST', '/api/v1/branches', b)).status).toBe(201);
    await sql`UPDATE branches SET unit_parent_id = (SELECT id FROM branches WHERE tenant_id = ${tenantId} AND code = 'CN01'), level = 'shop'
               WHERE tenant_id = ${tenantId} AND code IN ('CH02', 'CH03')`.execute(db);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: SKU, name: 'Sữa 01', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', `/api/v1/products/${SKU}`, { taxOutCode: 'KCT' })).status).toBe(200);
    for (const [code, branchCode, name] of [['CN01-KT', 'CN01', 'Kho tổng CN01'], ['CH02-K1', 'CH02', 'Kho bán CH02'], ['CH03-K1', 'CH03', 'Kho bán CH03']] as const) {
      expect((await call(ctx, 'POST', '/api/v1/warehouses', { code, branchCode, name, isDefault: true })).status).toBe(201);
    }
    await nhapTon(ctx, 'CH02', [[SKU, 10, 'Hộp']], '2026-10-01', 'NHAP-107-CH02', 'CH02-K1');
    tn = await user('tn_107', 'CH02', ['de-nghi-dieu-chuyen:request-read', 'de-nghi-dieu-chuyen:request-create']);
    nv = await user('nv_107', 'CH03', ['de-nghi-dieu-chuyen:request-read', 'de-nghi-dieu-chuyen:request-create', 'de-nghi-dieu-chuyen:request-receiver-approve', 'kho:transfer-read', 'kho:transfer-create', 'kho:transfer-receive']);
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'NT-BH-107' })).status).toBeLessThan(300);
  });

  it('T1: danh mục báo canApproveReceive cho nhân viên shop nhận, không cho thu ngân bên gửi', async () => {
    expect(ok<{ canApproveReceive: boolean; canApprove: boolean }>(await req(nv, 'GET', `${M}/danh-muc?branchCode=CH03`))).toMatchObject({ canApproveReceive: true, canApprove: false });
    expect(ok<{ canApproveReceive: boolean }>(await req(tn, 'GET', `${M}/danh-muc?branchCode=CH02`)).canApproveReceive).toBe(false);
  });

  // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-107 theo NT-KHO-013 (dev): phiếu KHO01 theo đề nghị lập NHÁP — chưa trừ tồn, bên gửi Duyệt xuất ở KHO01 rồi shop nhận Nhận hàng (đóng góp)
  it('T2: shop nhận duyệt đề nghị chuyển về mình — KHO01 nháp CH02-K1 → CH03-K1 (chưa trừ tồn), đề nghị Đã lập chuyển kho', async () => {
    const a = ok<Phieu>(await req(tn, 'POST', `${M}/phieu`, base()));
    // Bên gửi không duyệt được bằng lệnh của shop nhận; lệnh duyệt của kế toán vẫn đòi quyền duyet.
    expect((await req(tn, 'POST', `${M}/phieu/${a.id}/duyet-nhan`, { step: 'prepare' })).statusCode).toBe(403);
    expect((await req(nv, 'POST', `${M}/phieu/${a.id}/approve`, { step: 'prepare' })).statusCode).toBe(403);
    // Khai chi nhánh không phải chi nhánh nhận → chặn.
    expect((await req(nv, 'POST', `${M}/phieu/${a.id}/duyet-nhan`, { step: 'prepare', branchCode: 'CH02' })).statusCode).toBeGreaterThanOrEqual(400);
    const before = await stock('CH02-K1');
    const p = ok<Prepared>(await req(nv, 'POST', `${M}/phieu/${a.id}/duyet-nhan`, { step: 'prepare', branchCode: 'CH03' }));
    expect(p.payload).toMatchObject({ deNghiId: a.id, fromBranchCode: 'CH02', fromWarehouse: 'CH02-K1', toBranchCode: 'CH03', toWarehouse: 'CH03-K1', mode: 'draft' });
    // Không mã đề nghị / sửa dòng / thêm hàng → lõi chặn (không lập phiếu tuỳ ý từ shop khác).
    const { deNghiId: _d, ...noRef } = p.payload;
    expect((await req(nv, 'POST', CK, noRef)).statusCode).toBe(403);
    expect((await req(nv, 'POST', CK, { ...p.payload, lines: [{ ...p.payload.lines[0], qty: 5 }] })).statusCode).toBe(403);
    expect((await req(tn, 'POST', CK, p.payload)).statusCode).toBe(403);
    const t = ok<{ id: string | number; docNo: string; status: string }>(await req(nv, 'POST', CK, p.payload));
    expect(t.status).toBe('draft');
    const done = ok<Phieu>(await req(nv, 'POST', `${M}/phieu/${a.id}/duyet-nhan`, { step: 'record', branchCode: 'CH03', transfer: { id: String(t.id), docNo: t.docNo, status: t.status } }));
    expect(done).toMatchObject({ status: 'converted', transfer: { id: String(t.id), docNo: t.docNo } });
    expect(await stock('CH02-K1')).toBe(before);
  });

  it('T3: đề nghị chuyển về CN01 — nhân viên CH03 không duyệt / từ chối được (ngoài phạm vi chi nhánh nhận)', async () => {
    const b = ok<Phieu>(await req(tn, 'POST', `${M}/phieu`, base({ toBranchCode: 'CN01', lines: [{ sku: SKU, qty: 1 }] })));
    // Chi nhánh của lệnh = chi nhánh nhận của đề nghị (CN01) — ngoài phạm vi CH03; khai CH03 thì bị báo không khớp.
    expect((await req(nv, 'POST', `${M}/phieu/${b.id}/duyet-nhan`, { step: 'prepare' })).statusCode).toBe(403);
    expect((await req(nv, 'POST', `${M}/phieu/${b.id}/tu-choi-nhan`, { reason: 'Không nhận hàng này' })).statusCode).toBe(403);
    expect((await req(nv, 'POST', `${M}/phieu/${b.id}/duyet-nhan`, { step: 'prepare', branchCode: 'CH03' })).statusCode).toBeGreaterThanOrEqual(400);
    expect(ok<Phieu>(await req(ctx, 'GET', `${M}/phieu/${b.id}`)).status).toBe('pending');
  });

  it('T4: shop nhận từ chối — lý do ≥ 5 ký tự; bỏ chuẩn bị (abort) giữ Đã duyệt (NT-KHO-013), vẫn từ chối được', async () => {
    const c = ok<Phieu>(await req(tn, 'POST', `${M}/phieu`, base({ lines: [{ sku: SKU, qty: 1 }] })));
    const at = { branchCode: 'CH03' };
    const p = ok<Prepared>(await req(nv, 'POST', `${M}/phieu/${c.id}/duyet-nhan`, { ...at, step: 'prepare' }));
    expect(p.phieu.status).toBe('approved');
    expect(ok<Phieu>(await req(nv, 'POST', `${M}/phieu/${c.id}/duyet-nhan`, { ...at, step: 'abort' })).status).toBe('approved');
    expect(codes(await req(nv, 'POST', `${M}/phieu/${c.id}/tu-choi-nhan`, { ...at, reason: 'ko' }))).toEqual(['DNDC_REASON_REQUIRED']);
    const r = ok<Phieu>(await req(nv, 'POST', `${M}/phieu/${c.id}/tu-choi-nhan`, { ...at, reason: 'Shop 03 đủ hàng' }));
    expect(r).toMatchObject({ status: 'rejected', rejectReason: 'Shop 03 đủ hàng' });
  });
});
