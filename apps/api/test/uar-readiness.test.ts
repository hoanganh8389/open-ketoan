// [2026-12-06 10:07 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B3b phần 1: cờ coreHealth bỏ đúng hai route health / ready của app; kiểm L1 dùng chung cho hai đường
/**
 * UAR-05B B3b phần 1. Đường Universal App Runner: lõi tự gắn `/api/v1/system/health` và `/health/ready`, app gọi
 * `assembleApp(app, { withAuth: false, coreHealth: true })` và đưa `ketoanReadinessL1()` vào `readinessChecks`.
 * Test dựng đường đó bằng tay (chưa có gói `@bizcity/server`): bề mặt chỉ thiếu đúng hai route health, route ready của
 * đường cũ trả cùng kết luận với `ketoanReadinessL1()`.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, describe, expect, it } from 'vitest';
import { assembleApp, buildApp } from '../src/app.js';
import { authPlugin } from '../src/core/auth.js';
import { registerErrorHandler } from '../src/core/http.js';
import { registerRequestContext } from '../src/core/request-context.js';
import { ketoanReadinessL1 } from '../src/modules/system/system.routes.js';

const opened: FastifyInstance[] = [];
afterAll(async () => { for (const a of opened) await a.close(); });

const HEALTH = ['/api/v1/system/health', '/api/v1/system/health/ready'];
const getRoutes = (app: FastifyInstance) => {
  const out: string[] = [];
  app.addHook('onRoute', (r) => { if ([r.method].flat().includes('GET')) out.push(r.url); });
  return out;
};

async function outerApp(coreHealth: boolean) {
  const outer = Fastify({ logger: false, bodyLimit: 20 * 1024 * 1024 });
  opened.push(outer);
  outer.setValidatorCompiler(validatorCompiler);
  outer.setSerializerCompiler(serializerCompiler);
  registerRequestContext(outer);
  registerErrorHandler(outer);
  const routes = getRoutes(outer);
  await outer.register(authPlugin);
  await assembleApp(outer, { withAuth: false, coreHealth });
  await outer.ready();
  return { outer, routes };
}

describe('PHASE-045 B3b phần 1 — coreHealth và kiểm L1 dùng chung', () => {
  it('coreHealth: true bỏ đúng hai route health / ready, giữ nguyên mọi route GET khác', async () => {
    const withApp = await outerApp(false);
    const withCore = await outerApp(true);
    for (const u of HEALTH) {
      expect(withApp.routes).toContain(u);
      expect(withCore.routes).not.toContain(u);
    }
    expect(withCore.routes.slice().sort()).toEqual(withApp.routes.filter((u) => !HEALTH.includes(u)).sort());
  });

  it('route ready của đường cũ và ketoanReadinessL1() cho cùng kết luận', async () => {
    const legacy = await buildApp();
    opened.push(legacy);
    await legacy.ready();
    const res = await legacy.inject({ method: 'GET', url: '/api/v1/system/health/ready' });
    const l1 = await ketoanReadinessL1();
    expect(res.statusCode === 200).toBe(l1.ok);
    if (!l1.ok) expect(l1.detail).toBeTruthy();
    expect(l1.checks.length).toBeGreaterThan(0);
  });
});
