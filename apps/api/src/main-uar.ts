// @bizcity-layer P apps/api
// [2026-12-06 07:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-11 B3b phần 2: đường khởi động thứ hai qua Universal App Runner (createServer của @bizcity/server).
// [2026-12-13 01:19 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-4: đây là tệp khởi động duy nhất (npm start, Docker).
/**
 * open-ketoan trên Universal App Runner (UAR-05B, docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/B3-UAR-ENTRY.md).
 *
 * Lõi lắp Fastify, ngữ cảnh yêu cầu, xác thực, lỗi, quan sát, readiness, sự kiện; app góp phần của mình qua `extend` = `assembleApp`.
 * Phần app giữ riêng, có chủ ý:
 *   - Lõi giữ `/api/v1/system/health` và `/health/ready` (`coreHealth`); kiểm L1 kế toán chạy trong readiness của lõi (`ketoan.l1`, V1).
 *   - `moduleActions: false`: app giữ `core.module.*` riêng (bảo vệ module bắt buộc `ke-toan`, `he-thong` — V2).
 *   - `observability.metricsRoute: false`: app giữ `/metrics` riêng (bộ thu ledger, postings, outbox, tenants — V3).
 *   - Không tự migrate: thao tác migrate riêng (job db-migrate / `migrate()`); readiness báo khi còn tệp chưa áp.
 *   - Không gọi `suaSoDuDauKyCu` lúc boot: S045-12 đã chuyển thành thao tác bảo trì có dry-run.
 *   - `bookMode`, `envLabel`, `bugReportUrl`, phiên bản bản dựng: không nằm trong thân health của lõi; app gắn `GET /api/v1/system/info`
 *     (công khai, có trên cả hai đường) và web đọc route đó — S045-21, B3-UAR-ENTRY §10.
 *     [2026-12-08 06:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-21 thay dòng "Chưa có" cũ.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppLock, LockInput, ServerHandle } from '@bizcity/server';

const SERVICE = 'api';

// [2026-12-07 11:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-11 phần 3: MỘT nguồn tham số cho cả lúc chạy (createKetoanServer) lẫn bộ sinh lock
//   (scripts/uar-lock.mjs) ⇒ lock không thể lệch tham số chạy. Module: đúng danh sách module SDK mà đường nạp hiện tại tìm thấy (discoverSdkModules);
//   lõi chưa nạp module qua `createServer({ modules })` (B6), nên lock khoá chúng bằng `hashModuleDir` như registry cũ đang làm.
/** Tham số UAR của open-ketoan: app, nguồn migration, module SDK (manifest + thư mục). Không chạm CSDL. */
export type KetoanUarInputs = Required<Pick<LockInput, 'app' | 'migrations' | 'modules'>>;

export async function ketoanUarInputs(modulesDir?: string): Promise<KetoanUarInputs> {
  const { MIGRATIONS_DIR } = await import('@bizcity/platform/db/paths');
  const { discoverSdkModules } = await import('./core/sdk-modules.js');
  const root = fileURLToPath(new URL('../../../', import.meta.url)); // gốc repo — src/ và dist/ cùng độ sâu
  const manifest = JSON.parse(readFileSync(path.join(root, 'bizcity.app.json'), 'utf8')) as { id: string };
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string };
  return {
    app: { id: manifest.id, version: pkg.version },
    migrations: [{ name: 'app', dir: MIGRATIONS_DIR }],
    modules: discoverSdkModules(modulesDir).map((m) => ({
      manifest: { key: m.key, version: m.manifest.version },
      requires: { modules: (m.manifest as { requires?: { modules?: Record<string, string> } }).requires?.modules ?? {} },
      dir: m.dir,
    })),
  };
}

export interface KetoanServerOptions {
  /** Thư mục module SDK khác mặc định (test dựng module mẫu ở thư mục tạm). */
  modulesDir?: string;
  /** 'production' bắt băm module khớp sổ (UAR). Mặc định theo NODE_ENV như lõi. */
  profile?: 'production' | 'dev';
  /** false trong test. */
  logger?: boolean;
  /** Đường lock; mặc định `<gốc repo>/bizcity.lock.json` (S045-20). Test truyền tệp tạm. */
  lockFile?: string;
  // [2026-12-08 06:35 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-22 (B3-UAR-ENTRY §11): bật / tắt việc nền trong tiến trình.
  /**
   * Dispatcher outbox (1 giây) + đồng hồ sự kiện (60 giây) của Platform — lõi chạy trong `handle.start()`, dừng trước khi đóng pool.
   * Mặc định `true` (như `main.ts`). `false` khi đối soát B4: chạy đường UAR song song với đường cũ trên cùng CSDL mà chỉ một dispatcher giao.
   */
  events?: boolean;
}

// [2026-12-08 01:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-20 (B3-UAR-ENTRY §9, điều kiện G5 / Q045-13): kiểm bizcity.lock.json PHÍA APP trước khi lắp server.
/**
 * Vì sao không đưa lock cho lõi (`createServer({ lock })`): lõi 0.8.0-beta.7 tính lock "thật" chỉ từ module TRUYỀN VÀO createServer; open-ketoan
 * nạp module qua assembleApp (đường cũ), không truyền ⇒ lõi thấy "11 module locked but not present" và từ chối khởi động production.
 * Ở đây dùng ĐÚNG phép của lõi (computeLock + verifyLock) với ĐÚNG tham số chạy (ketoanUarInputs), nên không có cách băm thứ hai.
 *
 *   production: thiếu lock ⇒ UAR_LOCK_MISSING; lock hỏng ⇒ UAR_LOCK_UNREADABLE; lệch ⇒ UAR_LOCK_DRIFT (kèm từng mục) — dừng, không khởi động.
 *   dev:        thiếu lock ⇒ bỏ qua; hỏng / lệch ⇒ cảnh báo (readiness ghi lại), vẫn chạy.
 */
export type LockErrorCode = 'UAR_LOCK_MISSING' | 'UAR_LOCK_UNREADABLE' | 'UAR_LOCK_DRIFT';

export class KetoanLockError extends Error {
  constructor(readonly code: LockErrorCode, message: string, readonly details: string[] = []) {
    super(`${code}: ${message}${details.length ? ` — ${details.join('; ')}` : ''}`);
    this.name = 'KetoanLockError';
  }
}

export interface LockCheckResult {
  status: 'pass' | 'warn' | 'skip';
  detail: string;
  drift: string[];
}

/** Cùng quy tắc với lõi (`resolveProfile` của @bizcity/server): không truyền thì NODE_ENV=production ⇒ production, còn lại dev. */
export const resolveKetoanProfile = (p?: 'production' | 'dev'): 'production' | 'dev' => p ?? (process.env.NODE_ENV === 'production' ? 'production' : 'dev');

/** `<gốc repo>/bizcity.lock.json` (src/ và dist/ cùng độ sâu; trong ảnh Docker là /app/bizcity.lock.json). */
export function defaultLockFile(): string {
  return fileURLToPath(new URL('../../../bizcity.lock.json', import.meta.url));
}

export async function checkKetoanLock(opts: {
  profile: 'production' | 'dev';
  inputs: Required<Pick<LockInput, 'app' | 'migrations' | 'modules'>>;
  file?: string;
}): Promise<LockCheckResult> {
  const file = opts.file ?? defaultLockFile();
  const prod = opts.profile === 'production';
  if (!existsSync(file)) {
    if (prod) throw new KetoanLockError('UAR_LOCK_MISSING', `không có ${file}; bản production phải mang lock sinh ở bước build (node scripts/uar-lock.mjs, docker/api.Dockerfile)`);
    return { status: 'skip', detail: 'không có bizcity.lock.json (hồ sơ dev)', drift: [] };
  }
  let locked: AppLock;
  try {
    locked = JSON.parse(readFileSync(file, 'utf8')) as AppLock;
  } catch (e) {
    const msg = `${file} không đọc được: ${(e as Error).message}`;
    if (prod) throw new KetoanLockError('UAR_LOCK_UNREADABLE', msg);
    return { status: 'warn', detail: msg, drift: [] };
  }
  const { computeLock, verifyLock } = await import('@bizcity/server');
  const drift = verifyLock(locked, await computeLock(opts.inputs));
  if (drift.length) {
    if (prod) throw new KetoanLockError('UAR_LOCK_DRIFT', 'mã đang chạy không khớp bizcity.lock.json; triển khai đúng bản đã khoá, hoặc sinh lại lock từ mã đã duyệt', drift);
    return { status: 'warn', detail: `UAR_LOCK_DRIFT ${drift.join('; ')}`, drift };
  }
  return { status: 'pass', detail: `khớp ${String(locked.digest).slice(0, 19)}`, drift: [] };
}

// [2026-12-11 12:06 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-1: hai việc main.ts làm lúc khởi động mà đường UAR còn thiếu — lấp trước khi đổi runtime mặc định (B3-UAR-ENTRY §12).
/** Giới hạn thân yêu cầu của route app — bằng `bodyLimit` của đường cũ (app.ts). */
export const KETOAN_BODY_LIMIT = 20 * 1024 * 1024;

/**
 * Cấu trúc CSDL trước khi lắp server, như main.ts: `AUTO_MIGRATE=1` (chạy dev) tự áp migration; còn lại (Docker: job db-migrate lo)
 * thiếu migration thì DỪNG, báo rõ — không khởi động rồi để readiness đỏ `UAR_SCHEMA_PENDING`. Trả số tệp vừa áp.
 */
// [2026-12-11 08:27 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13: `pending` chỉ để test thay danh sách migration chưa áp — test không phải xoá tạm dòng schema_migrations dùng chung (các tệp test chạy song song trên cùng CSDL).
export async function prepareKetoanSchema(opts: { autoMigrate: boolean; log?: (m: string) => void; pending?: () => Promise<string[]> }): Promise<{ applied: number }> {
  await import('./ketoan-legacy-nap.js'); // hook migration của app (runLast / coveredBy) phải nạp trước khi tính kế hoạch
  const m = await import('./db/migrate.js');
  const pendingMigrations = opts.pending ?? m.pendingMigrations;
  const { runMigrations } = m;
  if (opts.autoMigrate) {
    const before = (await pendingMigrations()).length;
    if (before) await runMigrations(opts.log ?? (() => undefined));
    return { applied: before };
  }
  const pending = await pendingMigrations();
  if (pending.length) throw new Error(`Cơ sở dữ liệu chưa nâng cấp (${pending.length} migration chưa áp, mới nhất ${pending[pending.length - 1]}): chạy job db-migrate trước (docker compose up db-migrate).`);
  return { applied: 0 };
}

/** Lắp open-ketoan trên lõi, chưa mở cổng. Test gọi trực tiếp (`handle.app.inject`, `handle.readiness()`). */
export async function createKetoanServer(opts: KetoanServerOptions = {}): Promise<ServerHandle> {
  await import('./ketoan-legacy-nap.js'); // vai / quyền, hook migration, cổng MASTERDATA… — trước khi lõi nạp phần còn lại
  const { createServer } = await import('@bizcity/server');
  const inputs = await ketoanUarInputs(opts.modulesDir);
  // [2026-12-08 01:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-20: kiểm lock phía app TRƯỚC khi lắp server (production lệch / thiếu ⇒ dừng ở đây).
  const lock = await checkKetoanLock({ profile: resolveKetoanProfile(opts.profile), inputs, ...(opts.lockFile ? { file: opts.lockFile } : {}) });
  const { DEFAULT_SITE_ID, withSite } = await import('@bizcity/platform/db/site');
  const { assembleApp } = await import('./app.js');
  const { ketoanReadinessL1 } = await import('./modules/system/system.routes.js');
  const [{ env }, { BUILD_VERSION }, { loggerOptions }] = await Promise.all([import('./config/env.js'), import('./core/version.js'), import('@bizcity/platform/core/logger')]);
  return createServer({
    ...(opts.profile ? { profile: opts.profile } : {}),
    // [2026-12-11 12:06 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-1: log như đường cũ (app.ts) — stdout + dòng ≥ LOG_FILE_LEVEL chép vào logs/<dịch vụ>/<ngày>.log; `logger: true` của lõi không có phần tệp.
    logger: opts.logger === false ? false : loggerOptions({ service: SERVICE, level: env.LOG_LEVEL, silent: env.NODE_ENV === 'test', dir: env.LOG_DIR, fileLevel: env.LOG_FILE_LEVEL }),
    service: SERVICE,
    migrations: inputs.migrations,
    events: opts.events ?? true,
    moduleActions: false,
    // [2026-12-23 12:30 AM Nguyễn Văn Thủy] BL-25 — bàn làm việc của lõi (core.workspace.*, core.duty.* dưới /api/v1/workspace); cùng dòng BA-G3-1 khai, gộp không lệch (đóng góp)
    workspace: true,
    observability: { metricsRoute: false },
    // [2026-12-09 08:22 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 H: health của lõi theo khuôn BIZCITY-API-v1 (beta.13) — app góp các trường đường cũ trả (phiên bản, chuẩn, chế độ sổ, nhãn môi trường, trang báo lỗi)
    healthInfo: () => ({ bookMode: env.BOOK_MODE, envLabel: env.ENV_LABEL, bugReportUrl: env.BUG_REPORT_URL || null, ...BUILD_VERSION }),
    readinessChecks: [{
      name: 'ketoan.l1',
      run: async () => { const r = await ketoanReadinessL1(); return { ok: r.ok, ...(r.detail ? { detail: r.detail } : {}) }; },
    }, {
      // kết quả kiểm lock lúc khởi động: production đã dừng nếu lệch, nên ở đây chỉ còn pass / skip / warn (dev)
      name: 'ketoan.lock',
      run: async () => ({ ok: true, detail: `${lock.status}: ${lock.detail}` }),
    }],
    extend: (app) => withSite(DEFAULT_SITE_ID, async () => {
      // [2026-12-11 12:06 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-1: giới hạn thân yêu cầu như đường cũ (app.ts `bodyLimit` 20 MiB — tệp nhập, ảnh chứng từ). Lõi tạo Fastify với mặc định 1 MiB và không
      //   nhận tuỳ chọn này ⇒ đặt theo từng route của app (route khai giới hạn riêng thì giữ).
      app.addHook('onRoute', (route) => { route.bodyLimit ??= KETOAN_BODY_LIMIT; });
      await assembleApp(app, opts.modulesDir ? { modulesDir: opts.modulesDir } : {});
    }),
  });
}

async function start(): Promise<void> {
  const { preflightConfig } = await import('@bizcity/server');
  preflightConfig(); // thiếu DATABASE_URL ⇒ dừng, không rơi về CSDL mặc định (UAR-AT-06)
  const { env } = await import('./config/env.js');
  await prepareKetoanSchema({ autoMigrate: env.AUTO_MIGRATE === '1', log: (m) => { process.stdout.write(`${m}\n`); } });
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
