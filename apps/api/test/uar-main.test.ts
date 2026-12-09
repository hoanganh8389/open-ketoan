// [2026-12-06 07:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-11 B3b phần 2: test khởi động hai đường (cũ buildApp / UAR createKetoanServer) trên cùng CSDL test
/**
 * UAR-05B B3b. Đường UAR (`main-uar.ts`) phải:
 *   - lắp được trên lõi thật (`@bizcity/server`), không trùng route / action (V1, V2, V3 đã gỡ bằng tuỳ chọn);
 *   - giữ MỌI route của đường cũ (cùng method + url) — lõi chỉ được thêm, không làm mất route của app;
 *   - đưa kiểm L1 kế toán vào readiness của lõi (`app:ketoan.l1`);
 *   - để xác thực của lõi gác route của app (chưa đăng nhập ⇒ 401).
 */
import type { FastifyInstance } from 'fastify';
import type { ServerHandle } from '@bizcity/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { runMigrations } from '../src/db/migrate.js';
import { createKetoanServer } from '../src/main-uar.js';

let legacy: FastifyInstance;
let uar: ServerHandle;

beforeAll(async () => {
  await runMigrations(() => {}); // như setupTenant(): CSDL test dùng chung được migrate ở lần đầu cần
  legacy = await buildApp();
  await legacy.ready();
  uar = await createKetoanServer({ logger: false, profile: 'dev' });
  await uar.app.ready();
}, 120_000);
afterAll(async () => {
  await legacy?.close();
  await uar?.close();
});

/** Cặp (method, url) dựng lại từ cây printRoutes (mỗi dòng là một đoạn đường dưới nút cha) — bỏ HEAD (Fastify tự sinh theo GET). */
function routesOf(app: FastifyInstance): { method: string; url: string }[] {
  const out: { method: string; url: string }[] = [];
  const stack: string[] = [];
  for (const line of app.printRoutes({ commonPrefix: false }).split('\n')) {
    const i = line.search(/[├└]── /);
    if (i < 0) continue;
    const depth = i / 4;
    const m = line.slice(i + 4).match(/^(\S*?)(?: \(([^)]+)\))?$/);
    if (!m) continue;
    stack.length = depth;
    stack[depth] = m[1]!;
    if (!m[2]) continue;
    const url = stack.join('');
    for (const method of m[2].split(',').map((x) => x.trim())) if (method !== 'HEAD') out.push({ method, url });
  }
  return out;
}

describe('PHASE-045 B3b — main-uar.ts: open-ketoan qua createServer', () => {
  it('đường UAR giữ mọi route của đường cũ (lõi chỉ thêm)', async () => {
    const old = routesOf(legacy);
    expect(old.length).toBeGreaterThan(100);
    // hasRoute không khớp đường có '*' (sai cả trên chính đường cũ) ⇒ hai route đại diện kiểm bằng gọi thật bên dưới
    const missing = old.filter((r) => !r.url.includes('*') && !uar.app.hasRoute(r as Parameters<FastifyInstance['hasRoute']>[0])).map((r) => `${r.method} ${r.url}`);
    expect(missing).toEqual([]);
    for (const url of ['/api/docs/static/index.html', '/api/docs/json']) {
      expect((await uar.app.inject({ method: 'GET', url })).statusCode, url).toBe((await legacy.inject({ method: 'GET', url })).statusCode);
    }
  });

  // [2026-12-06 07:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — V4 (mới, B3b phần 2): xác thực của lõi chạy trước CORS mà app gắn trong extend ⇒ preflight OPTIONS 401
  //   (đường cũ 204). Giao diện khác origin (dev Vite) bị trình duyệt chặn; bản Docker cùng origin qua nginx không bị. Gỡ ở LÕI (app không đổi được thứ tự hook).
  //   it.fails: đạt khi lỗi còn; lõi sửa xong thì test này đỏ — nhắc bỏ it.fails và dòng V4 ở B3-UAR-ENTRY.
  // [2026-12-07 10:03 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-19: lõi open-silk 0.8.0-beta.11 sửa V4 (open-silk #465) ⇒ bỏ it.fails, preflight phải 204 trên cả hai đường
  it('V4 — CORS preflight trên đường UAR trả 204 như đường cũ', async () => {
    const pre = { method: 'OPTIONS' as const, url: '/api/v1/modules', headers: { origin: 'http://localhost:8088', 'access-control-request-method': 'GET' } };
    expect((await legacy.inject(pre)).statusCode).toBe(204);
    expect((await uar.app.inject(pre)).statusCode).toBe(204);
  });

  it('kiểm L1 kế toán chạy trong readiness của lõi; lõi kiểm CSDL và migration', async () => {
    const r = await uar.readiness();
    expect(Object.keys(r.checks)).toEqual(expect.arrayContaining(['database', 'schema', 'app:ketoan.l1']));
    expect(r.checks.database).toBe('pass');
    expect(r.checks.schema, 'migration lõi nguồn platform / core không bị báo thiếu (S045-16)').toBe('pass');
  });

  it('health của lõi trả 200; route của app chưa đăng nhập ⇒ 401 (xác thực của lõi gác)', async () => {
    expect((await uar.app.inject({ method: 'GET', url: '/api/v1/system/health' })).statusCode).toBe(200);
    expect((await uar.app.inject({ method: 'GET', url: '/api/v1/modules' })).statusCode).toBe(401);
    expect((await uar.app.inject({ method: 'GET', url: '/metrics' })).statusCode, '/metrics của app (metricsRoute: false ở lõi)').not.toBe(404);
  });
});
