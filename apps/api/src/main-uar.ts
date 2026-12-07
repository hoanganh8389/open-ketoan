// @bizcity-layer P apps/api
// [2026-12-06 07:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-11 B3b phần 2: đường khởi động thứ hai qua Universal App Runner (createServer của @bizcity/server).
//   Chạy THỬ song song: `npm run start:uar`. Đường mặc định vẫn là main.ts (`npm start`) cho tới B6 (S045-15).
/**
 * open-ketoan trên Universal App Runner (UAR-05B, docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/B3-UAR-ENTRY.md).
 *
 * Lõi lắp Fastify, ngữ cảnh yêu cầu, xác thực, lỗi, quan sát, readiness, sự kiện; app góp phần của mình qua `extend` = `assembleApp`
 * (cùng hàm đường cũ dùng — B3a). Khác đường cũ, có chủ ý:
 *   - Lõi giữ `/api/v1/system/health` và `/health/ready` (`coreHealth`); kiểm L1 kế toán chạy trong readiness của lõi (`ketoan.l1`, V1).
 *   - `moduleActions: false`: app giữ `core.module.*` riêng (bảo vệ module bắt buộc `ke-toan`, `he-thong` — V2).
 *   - `observability.metricsRoute: false`: app giữ `/metrics` riêng (bộ thu ledger, postings, outbox, tenants — V3).
 *   - Không tự migrate: thao tác migrate riêng (job db-migrate / `migrate()`); readiness báo khi còn tệp chưa áp.
 *   - Không gọi `suaSoDuDauKyCu` lúc boot: S045-12 đã chuyển thành thao tác bảo trì có dry-run.
 *   - Chưa có: `bookMode`, `envLabel`, `bugReportUrl` trong thân `/api/v1/system/health` (route của lõi) — giao diện mất dải nhãn
 *     môi trường / nút báo lỗi trên đường này; hướng xử lý ghi ở B3-UAR-ENTRY §6, làm trước khi đổi mặc định.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LockInput, ServerHandle } from '@bizcity/server';

const SERVICE = 'api';

// [2026-12-07 11:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-11 phần 3: MỘT nguồn tham số cho cả lúc chạy (createKetoanServer) lẫn bộ sinh lock
//   (scripts/uar-lock.mjs) ⇒ lock không thể lệch tham số chạy. Module: đúng danh sách module SDK mà đường nạp hiện tại tìm thấy (discoverSdkModules);
//   lõi chưa nạp module qua `createServer({ modules })` (B6), nên lock khoá chúng bằng `hashModuleDir` như registry cũ đang làm.
/** Tham số UAR của open-ketoan: app, nguồn migration, module SDK (manifest + thư mục). Không chạm CSDL. */
export type KetoanUarInputs = Required<Pick<LockInput, 'app' | 'migrations' | 'modules'>>;

export async function ketoanUarInputs(): Promise<KetoanUarInputs> {
  const { MIGRATIONS_DIR } = await import('@bizcity/platform/db/paths');
  const { discoverSdkModules } = await import('./core/sdk-modules.js');
  const root = fileURLToPath(new URL('../../../', import.meta.url)); // gốc repo — src/ và dist/ cùng độ sâu
  const manifest = JSON.parse(readFileSync(path.join(root, 'bizcity.app.json'), 'utf8')) as { id: string };
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string };
  return {
    app: { id: manifest.id, version: pkg.version },
    migrations: [{ name: 'app', dir: MIGRATIONS_DIR }],
    modules: discoverSdkModules().map((m) => ({
      manifest: { key: m.key, version: m.manifest.version },
      requires: { modules: (m.manifest as { requires?: { modules?: Record<string, string> } }).requires?.modules ?? {} },
      dir: m.dir,
    })),
  };
}

export interface KetoanServerOptions {
  /** 'production' bắt băm module khớp sổ (UAR). Mặc định theo NODE_ENV như lõi. */
  profile?: 'production' | 'dev';
  /** false trong test. */
  logger?: boolean;
}

/** Lắp open-ketoan trên lõi, chưa mở cổng. Test gọi trực tiếp (`handle.app.inject`, `handle.readiness()`). */
export async function createKetoanServer(opts: KetoanServerOptions = {}): Promise<ServerHandle> {
  await import('./ketoan-legacy-nap.js'); // vai / quyền, hook migration, cổng MASTERDATA… — trước khi lõi nạp phần còn lại
  const { createServer } = await import('@bizcity/server');
  const inputs = await ketoanUarInputs();
  // [2026-12-08 01:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-20: kiểm lock phía app TRƯỚC khi lắp server (production lệch / thiếu ⇒ dừng ở đây).
  const { checkKetoanLock, resolveKetoanProfile } = await import('./uar-lock-check.js');
  const lock = await checkKetoanLock({ profile: resolveKetoanProfile(opts.profile), inputs });
  const { DEFAULT_SITE_ID, withSite } = await import('@bizcity/platform/db/site');
  const { assembleApp } = await import('./app.js');
  const { ketoanReadinessL1 } = await import('./modules/system/system.routes.js');
  return createServer({
    ...(opts.profile ? { profile: opts.profile } : {}),
    logger: opts.logger ?? true,
    service: SERVICE,
    migrations: inputs.migrations,
    events: true,
    moduleActions: false,
    observability: { metricsRoute: false },
    readinessChecks: [{
      name: 'ketoan.l1',
      run: async () => { const r = await ketoanReadinessL1(); return { ok: r.ok, ...(r.detail ? { detail: r.detail } : {}) }; },
    }, {
      // kết quả kiểm lock lúc khởi động: production đã dừng nếu lệch, nên ở đây chỉ còn pass / skip / warn (dev)
      name: 'ketoan.lock',
      run: async () => ({ ok: true, detail: `${lock.status}: ${lock.detail}` }),
    }],
    extend: (app) => withSite(DEFAULT_SITE_ID, async () => { await assembleApp(app, { withAuth: false, coreHealth: true }); }),
  });
}

async function start(): Promise<void> {
  const { preflightConfig } = await import('@bizcity/server');
  preflightConfig(); // thiếu DATABASE_URL ⇒ dừng, không rơi về CSDL mặc định (UAR-AT-06)
  const { env } = await import('./config/env.js');
  const handle = await createKetoanServer();
  const shutdown = async (signal: string) => {
    handle.app.log.info(`Nhận ${signal}, đang dừng…`);
    await handle.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  await handle.start({ port: env.PORT, host: env.HOST });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { installProcessHandlers, logStartFailure } = await import('@bizcity/platform/core/logger');
  installProcessHandlers({ service: SERVICE });
  start().catch((err) => {
    logStartFailure(err, { service: SERVICE });
    process.exit(1);
  });
}
