// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-13 12:48 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 G4 phần runtime: nhiều site trên UAR — ca âm cấp site (P08).
/**
 * Hai site thật (database riêng, tạo qua Provisioning API) trên app dựng bằng createKetoanServer. Phiên đăng nhập và dữ liệu của site này
 * không dùng được ở tên miền site kia; tên miền lạ bị chặn trước xác thực, không rơi về site ngầm định.
 */
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ServerHandle } from '@bizcity/server';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setSiteModeForTest } from '@bizcity/platform/db/site';
import { closeSiteRegistry, configureSiteRegistryForTest } from '@bizcity/platform/db/site-registry';
import { configureProvisionerForTest, siteDbNames } from '@bizcity/platform/db/site-provisioner';
import { env } from '../src/config/env.js';
import { createKetoanServer } from '../src/main-uar.js';
import { createProvisionKey } from '../src/modules/sites/provisioning.service.js';

const API_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const testDb = new URL(env.DATABASE_URL).pathname.slice(1);
const CTL = `${testDb}_g4ctl`;
const TPL = `${testDb}_g4tpl`;
const ADMIN = 'admin.g4.test';
const SITES = [{ slug: 'g4-alpha', domain: 'alpha.g4.test' }, { slug: 'g4-beta', domain: 'beta.g4.test' }] as const;
const urlOf = (name: string) => { const u = new URL(env.DATABASE_URL); u.pathname = `/${name}`; return u.toString(); };
const mutableEnv = env as { SITE_ADMIN_HOST?: string };
const prevAdminHost = mutableEnv.SITE_ADMIN_HOST;

async function q<T extends pg.QueryResultRow>(database: string, text: string): Promise<T[]> {
  const c = new pg.Client({ connectionString: urlOf(database) });
  await c.connect();
  try { return (await c.query<T>(text)).rows; } finally { await c.end(); }
}
async function dropAll(): Promise<void> {
  for (const { slug } of SITES) {
    const { dbName, appRole } = siteDbNames(slug);
    await q('postgres', `DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await q('postgres', `DROP ROLE IF EXISTS ${appRole}`);
  }
  await q('postgres', `DROP DATABASE IF EXISTS ${TPL} WITH (FORCE)`);
  await q('postgres', `DROP DATABASE IF EXISTS ${CTL} WITH (FORCE)`);
}

let handle: ServerHandle;
let provKey = '';
const logins: { tenantCode: string; email: string; password: string }[] = [];

async function call(host: string, url: string, o: { method?: 'GET' | 'POST'; token?: string; idem?: string; body?: object } = {}) {
  setSiteModeForTest('multi');
  try {
    const headers: Record<string, string> = { host };
    if (o.token) headers.authorization = `Bearer ${o.token}`;
    if (o.idem) headers['idempotency-key'] = o.idem;
    const res = await handle.app.inject({ method: o.method ?? 'GET', url, headers, ...(o.body ? { payload: o.body } : {}) });
    return { status: res.statusCode, body: res.json() as Record<string, any> };
  } finally {
    setSiteModeForTest('single');
  }
}
const login = (host: string, i: number) => call(host, '/api/v1/auth/login', { method: 'POST', body: logins[i]! });

beforeAll(async () => {
  await dropAll();
  await q('postgres', `CREATE DATABASE ${CTL}`);
  await q('postgres', `CREATE DATABASE ${TPL}`);
  execSync('npx tsx --conditions=development src/db/migrate.ts', { cwd: API_DIR, env: { ...process.env, DATABASE_URL: urlOf(TPL) }, stdio: 'pipe' });
  await configureSiteRegistryForTest(urlOf(CTL), 'khoa-bi-mat-cua-test-phai-du-32-ky-tu!');
  configureProvisionerForTest({ templateDb: TPL, adminUrl: env.DATABASE_URL, parentRole: 'ketoan_app' });
  provKey = (await createProvisionKey('test G4')).key;
  handle = await createKetoanServer({ logger: false, profile: 'dev', events: false });
  await handle.start({ port: 0, host: '127.0.0.1' });
  mutableEnv.SITE_ADMIN_HOST = ADMIN;
  for (const [i, s] of SITES.entries()) {
    const email = `chu${i}@g4.test`;
    const r = await call(ADMIN, '/_sites/v1/sites', { method: 'POST', token: provKey, idem: `idem-g4-${s.slug}`, body: { slug: s.slug, domain: s.domain, displayName: s.slug, owner: { email, name: 'Chủ' } } });
    expect(r.status, JSON.stringify(r.body)).toBe(202);
    let job: Record<string, any> = {};
    let password: string | undefined;
    for (let n = 0; n < 300 && !password; n++) {
      job = (await call(ADMIN, `/_sites/v1/jobs/${r.body.jobId}`, { token: provKey })).body;
      password = job.owner?.initialPassword;
      if (job.status === 'failed') break;
      if (!password) await new Promise((res) => setTimeout(res, 200));
    }
    expect(password, JSON.stringify(job)).toBeTruthy();
    const [t] = await q<{ code: string }>(siteDbNames(s.slug).dbName, 'SELECT code FROM tenants LIMIT 1');
    logins.push({ tenantCode: t!.code, email, password: password! });
  }
}, 300_000);

afterAll(async () => {
  setSiteModeForTest('single');
  mutableEnv.SITE_ADMIN_HOST = prevAdminHost;
  await handle?.close();
  await closeSiteRegistry();
  await configureSiteRegistryForTest(undefined);
  await dropAll();
});

describe('G4 · P08 cô lập giữa hai site trên UAR', () => {
  it('đăng nhập đúng tên miền được; mật khẩu site này không vào được site kia', async () => {
    const own = await login(SITES[0].domain, 0);
    expect(own.status, JSON.stringify(own.body)).toBe(200);
    const cross = await login(SITES[1].domain, 0);
    expect([400, 401, 403, 404], JSON.stringify(cross.body)).toContain(cross.status);
  });

  it('phiên của site A dùng ở tên miền site B bị từ chối', async () => {
    const token = (await login(SITES[0].domain, 0)).body.data.token as string;
    const own = await call(SITES[0].domain, '/api/v1/accounts', { token });
    expect(own.status, JSON.stringify(own.body)).toBe(200);
    const cross = await call(SITES[1].domain, '/api/v1/accounts', { token });
    expect([401, 403], JSON.stringify(cross.body)).toContain(cross.status);
  });

  it('tên miền lạ ⇒ 404 SITE_NOT_FOUND trước xác thực, không rơi về site ngầm định', async () => {
    const token = (await login(SITES[0].domain, 0)).body.data.token as string;
    for (const r of [await login('la.g4.test', 0), await call('la.g4.test', '/api/v1/accounts', { token })]) {
      expect(r.status, JSON.stringify(r.body)).toBe(404);
      expect(r.body.error.code).toBe('SITE_NOT_FOUND');
    }
  });
});
