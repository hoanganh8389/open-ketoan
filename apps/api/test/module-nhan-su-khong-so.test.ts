/**
 * APR100 B3 — module nhân sự khi máy chủ KHÔNG có nhà cấp sổ kế toán: hồ sơ, hợp đồng, tính lương, duyệt vẫn chạy (HR-S);
 * ghi sổ, tạm ứng, đọc sổ (HR-A) bị từ chối bằng CAPABILITY_MISSING 501, không để lại dữ liệu dở. Dữ liệu giả.
 */
// [2026-12-31 12:54 PM Johnny Chu - Chu Hoàng Anh] APR100-B3 — PM-03, PM-08 trong open-ketoan (chưa chứng minh trên máy chủ khác)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { providePort } from '@bizcity/platform/core/ports';
import { Errors } from '@bizcity/platform/core/errors';
import { LEDGER } from '@ketoan/ledger-port';
import { sql } from 'kysely';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, type TestCtx, VI_TRI } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/nhan-su/', import.meta.url));
const M = '/api/v1/m/nhan-su';
const PERIOD = '2026-11';
const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: 730_000, recoveryMaxPct: 30 };

describe('APR100 B3 — nhân sự không có sổ kế toán', () => {
  let ctx: TestCtx;
  let ktt: string; // phiên kế toán trưởng — người duyệt phải khác người lập bảng lương
  let app: FastifyInstance;
  let tenantId: string;
  let run: Record<string, any>;
  let employeeId: string;
  let k = 0;
  const req = async (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown, token = ctx.token) => {
    const r = await app.inject({ method, url, ...(payload ? { payload: payload as never } : {}),
      headers: { authorization: `Bearer ${token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-ks-${++k}-${Date.now()}` }) } });
    return { status: r.statusCode, body: r.body, json: r.json() as { data: Record<string, any>; error?: { code: string } } };
  };
  const ok = async (p: ReturnType<typeof req>) => { const r = await p; expect(r.status, r.body.slice(0, 600)).toBeLessThan(300); return r.json.data; };
  const chan = async (p: ReturnType<typeof req>) => { const r = await p; expect([r.status, r.json.error?.code], r.body.slice(0, 400)).toEqual([501, 'CAPABILITY_MISSING']); };
  const dem = () => db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); return (await sql<{ so: number; nap: number; chi: number }>`
    SELECT (SELECT count(*)::int FROM ledger_entries WHERE tenant_id = ${tenantId}::bigint) AS so,
           (SELECT count(*)::int FROM intake_inbox WHERE tenant_id = ${tenantId}::bigint) AS nap,
           (SELECT count(*)::int FROM mod_nhan_su.payroll_payments WHERE tenant_id = ${tenantId}::bigint) AS chi`.execute(trx)).rows[0]; });

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: ['bizcity_read.branches', 'bizcity_read.dimensions', 'bizcity_read.partners'] });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-ks', trx as never); });
    app = await buildApp();
    // Lõi không có hàm gỡ một cổng: gắn nhà cấp ném đúng lỗi resolvePort ném khi cổng trống.
    providePort(LEDGER, () => { throw Errors.capabilityMissing(`port:${LEDGER.name}`); }, { replaces: 'test: máy chủ không có sổ' });
    for (const [code, body] of [
      ['NS-DOAN-PHI', { name: 'Trừ đoàn phí', kind: 'journal', debitAccount: '33411', creditAccount: '3382' }],
      ['NS-CHI-LUONG', { name: 'Chi lương', kind: 'journal', debitAccount: '33411', creditAccount: '1111' }],
    ] as const) expect((await call(ctx, 'PUT', `/api/v1/posting/reasons/${code}`, body)).status).toBe(200);
    for (const code of ['BHXH-THU', 'CDCS-THU', 'CQT-THU']) await db.insertInto('partners').values({ tenant_id: tenantId, code, name: code, kind: 'other' } as never).execute();
    for (const [n, value] of Object.entries({ remit_insurance: 'BHXH-THU', remit_union: 'CDCS-THU', remit_tax: 'CQT-THU', reason_union_fee: 'NS-DOAN-PHI', reason_salary_payment: 'NS-CHI-LUONG', approval_levels: 1, revenue_accounts: '511' })) {
      await ok(req('PUT', `/api/v1/settings/values/bizcity.nhan_su.${n}`, { value, reason: 'Cài đặt thử' }));
    }
    const u = await call(ctx, 'POST', '/api/v1/users', { email: 'ktt-ks@ketoan.local', fullName: 'KTT thử', role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    expect((await ganViTri(ctx, String(u.body.data.id), VI_TRI.keToanTruong)).status).toBeLessThan(300);
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'ktt-ks@ketoan.local', password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    ktt = login.json().data.accessToken ?? login.json().data.token;
  });

  it('HR-S chạy: hồ sơ, hợp đồng, bảng công, tính lương, duyệt bảng lương', async () => {
    await ok(req('PUT', '/api/v1/dimensions/employee/NV301', { name: 'Nhân viên thử' }));
    const e = (await ok(req('POST', `${M}/nhan-vien`, { code: 'NV301', fullName: 'Nhân viên thử', bankAccount: '0000NV301', bankName: 'Ngân hàng thử', branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [] }))).employee;
    employeeId = e.id;
    const c = (await ok(req('POST', `${M}/hop-dong`, { employeeId, contractNo: 'HD-301', kind: 'indefinite', startDate: '2026-01-01', baseSalary: 10_000_000 }))).contract;
    await ok(req('POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    run = await ok(req('POST', `${M}/bang-luong`, { period: PERIOD, branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    run = await ok(req('POST', `${M}/bang-luong/${run.id}/tinh`, { version: run.version, standardDays: 26, policy: POLICY, lines: [] }));
    expect(run.lines[0].result.gross).toBe(10_000_000);
    run = await ok(req('POST', `${M}/bang-luong/${run.id}/gui-duyet`, { version: run.version }));
    run = await ok(req('POST', `${M}/bang-luong/${run.id}/duyet`, { version: run.version }, ktt));
    expect(run.status).toBe('approved');
  });

  it('HR-A ghi: ghi sổ bảng lương bị chặn 501, bảng vẫn "đã duyệt", không dòng nào vào sổ / hàng chờ / phiếu chi', async () => {
    const truoc = await dem();
    await chan(req('POST', `${M}/bang-luong/${run.id}/ghi-so`, { version: run.version }));
    const sau = await ok(req('GET', `${M}/bang-luong/${run.id}`));
    expect([sau.status, sau.version]).toEqual(['approved', run.version]);
    expect(await dem()).toEqual(truoc);
  });
  it('HR-A ghi: tạm ứng bị chặn 501, không phiếu nào được lập', async () => {
    await ok(req('POST', `${M}/bang-cong`, { period: '2026-10', branchCode: 'CN01' }));
    const truoc = await dem();
    await chan(req('POST', `${M}/tam-ung`, { employeeId, period: '2026-10', payDate: '2026-10-15', amount: 1_000_000 }));
    expect(await dem()).toEqual(truoc);
  });
  it('HR-A đọc: báo cáo chi phí nhân sự đọc sổ bị chặn 501, không trả số 0 giả', async () => {
    await chan(req('GET', `${M}/bao-cao/chi-phi-nhan-su?period=${PERIOD}&from=${PERIOD}&to=${PERIOD}`));
  });
});
