// [2026-12-06 12:09 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B3a (S045-11): assembleApp lắp cùng một bề mặt route trên Fastify do bên ngoài tạo (đường Universal App Runner) như buildApp (đường cũ)
/**
 * UAR-05B B3a. `buildApp` = Fastify + mảnh lõi + `assembleApp`. Đường Universal App Runner (B3b) tạo Fastify và gắn mảnh lõi
 * + xác thực ở lõi, rồi gọi `assembleApp(app, { withAuth: false })` trong `extend`. Test này dựng đường thứ hai bằng tay
 * (chưa có gói `@bizcity/server`) và đòi hai đường cho đúng cùng một cây route, cùng phân hệ, cùng manifest.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, describe, expect, it } from 'vitest';
import { assembleApp, buildApp } from '../src/app.js';
import { authPlugin } from '../src/core/auth.js';
import { registerErrorHandler } from '../src/core/http.js';
import { registerRequestContext } from '../src/core/request-context.js';
import { mountActions } from '@bizcity/platform/core/actions';
import { INSPECTOR_ACTIONS } from '@bizcity/platform/inspect/actions';

const opened: FastifyInstance[] = [];
afterAll(async () => { for (const a of opened) await a.close(); });

function shape(app: FastifyInstance) {
  return {
    routes: app.printRoutes({ commonPrefix: false }),
    modules: [...app.enabledModules].sort(),
    manifests: app.moduleManifests.length,
    addins: app.addins.map((a) => a.manifest.id).sort(),
  };
}

describe('PHASE-045 B3a — assembleApp dùng chung cho hai đường khởi động', () => {
  it('Fastify bên ngoài + xác thực ở ngoài + assembleApp(withAuth:false) cho đúng bề mặt của buildApp', async () => {
    const legacy = await buildApp();
    opened.push(legacy);
    await legacy.ready();

    const outer = Fastify({ logger: false, bodyLimit: 20 * 1024 * 1024 });
    opened.push(outer);
    outer.setValidatorCompiler(validatorCompiler);
    outer.setSerializerCompiler(serializerCompiler);
    registerRequestContext(outer);
    registerErrorHandler(outer);
    await outer.register(authPlugin);
    await assembleApp(outer, { withAuth: false });
    // [2026-12-10 12:41 AM Johnny Chu - Chu Hoàng Anh] CAT-0.4.1 — createServer của lõi gắn action ĐỌC của Bàn soi (core.inspect.*) trên đường UAR; assembleApp(withAuth:false) cố ý không gắn lại (trùng route). Fastify ngoài ở đây đóng vai lõi nên gắn như lõi
    mountActions(outer, INSPECTOR_ACTIONS.filter((x) => x.effect === 'read'));
    await outer.ready();

    expect(shape(outer)).toEqual(shape(legacy));
  });
});
