// @bizcity-layer P apps/api
import '../ketoan-legacy-nap.js'; // đổi nguồn lõi 0.7 — nạp trước mọi import khác
// [2026-11-03 12:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W5 (SC-LAYER-2): điểm vào job db-migrate (node dist/db/setup.js) — gốc lắp ráp như main.ts (LAYOUT-6), được gọi việc cài đặt của phân hệ
/**
 * JOB CƠ SỞ DỮ LIỆU (Docker: service db-migrate; dòng lệnh: node dist/db/setup.js): áp migration chưa chạy rồi seed
 * dữ liệu gốc (an toàn khi chạy lại), xong thì thoát. Các container API chỉ khởi động sau khi job này xong
 * (depends_on: service_completed_successfully) — chỉ một nơi đụng tới cấu trúc DB.
 */
// [2026-11-21 03:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B1 (S038-5): nhật ký job ra logs/db-migrate.log (đầu khối: giờ, bản, commit; cuối khối: xong / lỗi đầy đủ); module khác nạp ĐỘNG để lỗi cấu hình lúc nạp cũng vào tệp
import type * as Client from './client.js';
import type * as KernelPublic from '../kernel/public.js';
// [2026-11-22 07:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B6 (D038-7): logs/db-migrate/<YYYY-MM-DD>.log — một ngày một tệp, giữ 30 ngày, thư mục 15 MB
import { baseFields, dailyFile, installProcessHandlers, logStartFailure, writeSync, type ThuMucNhatKy } from '@bizcity/platform/core/logger';

const SERVICE = 'db-migrate';
const THU_MUC: ThuMucNhatKy = 'db-migrate';
installProcessHandlers({ service: SERVICE, thuMuc: THU_MUC });

/**
 * Chép mọi dòng job in ra (console của migration, seed, module) vào logs/db-migrate/<ngày>.log, mỗi dòng có giờ (10 §7.3).
 * Dòng JSON khuôn pino (writeSync) đã tự ghi tệp — bỏ qua ở đây cho khỏi trùng.
 */
function teeConsoleToFile(): void {
  const file = dailyFile(THU_MUC);
  if (!file) return;
  for (const stream of [process.stdout, process.stderr]) {
    const orig = stream.write.bind(stream) as (chunk: unknown, ...rest: unknown[]) => boolean;
    stream.write = ((chunk: unknown, ...rest: unknown[]) => {
      const text = typeof chunk === 'string' ? chunk : Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
      if (!text.startsWith('{"level":')) {
        const at = new Date().toISOString();
        const rows = text.split('\n');
        if (rows.at(-1) === '') rows.pop();
        file.write(rows.map((l) => `${at} ${l}\n`).join(''));
      }
      return orig(chunk, ...rest);
    }) as typeof stream.write;
  }
}
teeConsoleToFile();

// Nạp trong main() (import động) — xem chú thích đầu khối PHASE-038 ở trên.
let pool!: typeof Client.pool;
let seed!: typeof KernelPublic.seed;

/**
 * Vai trò CSDL của API (R-SEC-6, migration 0032): có DB_APP_PASSWORD thì bật LOGIN + đặt mật khẩu cho ketoan_app để API kết
 * nối bằng vai trò thường thay cho vai trò sở hữu. Mật khẩu đưa qua format('%L') của PostgreSQL, không ghép chuỗi, không in ra log.
 */
async function enableAppRole(): Promise<void> {
  const password = process.env.DB_APP_PASSWORD ?? '';
  if (!password) return;
  if (password.length < 16) throw new Error('DB_APP_PASSWORD phải dài ít nhất 16 ký tự');
  const role = await pool.query<{ ok: boolean }>("SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_app') AS ok");
  if (!role.rows[0]?.ok) {
    // [2026-11-01 10:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-001 — P0-3: API mặc định ketoan_app, thiếu vai trò thì API không đăng nhập được — báo rõ cách sửa
    console.error('Vai trò ketoan_app chưa có (vai trò chạy migration không tạo được vai trò): người quản trị CSDL tạo theo db/migrations/0032_vai_tro_ung_dung.sql — API kết nối bằng ketoan_app sẽ lỗi tới khi có');
    return;
  }
  const q = await pool.query<{ q: string }>("SELECT format('ALTER ROLE ketoan_app WITH LOGIN PASSWORD %L', $1::text) AS q", [password]);
  await pool.query(q.rows[0]!.q);
  console.log('Vai trò ketoan_app: đã bật đăng nhập (API kết nối bằng vai trò này)');
}

// [2026-11-01 01:14 AM Johnny Chu - Chu Hoàng Anh] PHASE-018 — vai trò ketoan_monitor cho postgres-exporter (S018-5b): chỉ pg_monitor + CONNECT, tạo khi có PG_EXPORTER_PASSWORD
/**
 * Vai trò của postgres-exporter (bộ giám sát, PHASE-018): có PG_EXPORTER_PASSWORD thì tạo / cập nhật ketoan_monitor — LOGIN,
 * chỉ pg_monitor (đọc thống kê pg_stat_*) + CONNECT; không quyền trên bảng nghiệp vụ, không ghi, không vượt RLS. Không có biến
 * thì bỏ qua (máy thử dùng vai trò sở hữu). Không cần migration: vai trò thuộc hạ tầng giám sát, không thuộc cấu trúc dữ liệu.
 */
async function enableMonitorRole(): Promise<void> {
  const password = process.env.PG_EXPORTER_PASSWORD ?? '';
  if (!password) return;
  if (password.length < 16) throw new Error('PG_EXPORTER_PASSWORD phải dài ít nhất 16 ký tự');
  const me = await pool.query<{ can: boolean; exists: boolean }>(`
    SELECT (SELECT rolsuper OR rolcreaterole FROM pg_roles WHERE rolname = current_user) AS can,
           EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ketoan_monitor') AS exists`);
  const { can, exists } = me.rows[0]!;
  if (!exists && !can) {
    console.log('Vai trò ketoan_monitor chưa có và vai trò chạy job không tạo được vai trò — tạo tay theo infrastructure/monitoring/README.md §6');
    return;
  }
  const verb = exists ? 'ALTER' : 'CREATE';
  const q = await pool.query<{ q: string }>(
    `SELECT format('${verb} ROLE ketoan_monitor WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', $1::text) AS q`,
    [password],
  );
  await pool.query(q.rows[0]!.q);
  await pool.query('GRANT pg_monitor TO ketoan_monitor');
  const g = await pool.query<{ q: string }>("SELECT format('GRANT CONNECT ON DATABASE %I TO ketoan_monitor', current_database()) AS q");
  await pool.query(g.rows[0]!.q);
  console.log(`Vai trò ketoan_monitor: ${exists ? 'đã cập nhật mật khẩu' : 'đã tạo'} (postgres-exporter dùng khi PG_EXPORTER_USER=ketoan_monitor)`);
}

/**
 * Công ty mẫu (PHASE-036 · 00 §14): BIZCITY_SAMPLE = mã gói và CSDL vừa khởi tạo → tạo đơn vị SAMPLE_TENANT_CODE (mặc định "mau",
 * is_sample) cùng tài khoản quản trị, nạp gói qua action Core. Lỗi ở đây không làm hỏng job cài (in cảnh báo; vào TI15 của đơn vị
 * mẫu để chạy lại).
 */
async function sampleTenant(tenantsBefore: number, adminPassword: string): Promise<void> {
  const { sampleDecision, createSampleTenant } = await import('../modules/system/setup-run.js');
  const has = Number((await pool.query<{ n: string }>('SELECT count(*) AS n FROM tenants WHERE is_sample')).rows[0]!.n) > 0;
  const d = sampleDecision(process.env.BIZCITY_SAMPLE, tenantsBefore, has);
  if (!d.run) { if ((process.env.BIZCITY_SAMPLE ?? '').trim()) console.log(`Công ty mẫu: bỏ qua — ${d.why}`); return; }
  // Đăng ký action Core (bộ chạy gói gọi lại action) bằng cách dựng app, không mở cổng.
  // [2026-12-11 11:24 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-3: dựng qua createKetoanServer (UAR) thay buildApp đường cũ;
  //   không dispatcher nền (events: false — job chỉ cần action đã đăng ký). Dựng trong try: lỗi (vd lock lệch ở production) chỉ bỏ Công ty mẫu, job cài vẫn xong như cũ.
  let handle: Awaited<ReturnType<typeof import('../main-uar.js')['createKetoanServer']>> | undefined;
  try {
    const { createKetoanServer } = await import('../main-uar.js');
    handle = await createKetoanServer({ logger: false, events: false });
    await handle.app.ready();
    const code = (process.env.SAMPLE_TENANT_CODE ?? '').trim() || 'mau';
    const r = await createSampleTenant({ presetId: process.env.BIZCITY_SAMPLE!.trim(), code, adminPassword }, seed);
    for (const st of r.run?.steps ?? []) console.log(`  ${st.failed ? '✘' : '✔'} ${st.label}: ghi ${st.written}, đã có ${st.skipped}, lỗi ${st.failed}`);
    console.log(`Công ty mẫu: đơn vị ${code} — ${r.run?.status ?? 'đã có'} (đăng nhập mã đơn vị ${code}, cùng tài khoản quản trị)`);
  } catch (err) {
    console.warn('Công ty mẫu: không nạp được —', err instanceof Error ? err.message : err, '(job cài vẫn xong; vào TI15 của đơn vị mẫu để chạy lại)');
  } finally {
    await handle?.close();
  }
}

async function main(): Promise<void> {
  const b = baseFields(SERVICE);
  writeSync('info', { evt: 'bizcity.system.migrate_started', msg: `Job cơ sở dữ liệu bắt đầu — bản ${b.version}, commit ${b.commit ?? '(chưa đặt BIZCITY_GIT_SHA)'}` }, { service: SERVICE, thuMuc: THU_MUC });
  ({ pool } = await import('./client.js'));
  const { db } = await import('./client.js');
  ({ seed } = await import('../kernel/public.js'));
  const { runMigrations } = await import('./migrate.js');
  const { freezeApproved } = await import('../phan-he/mua-hang/analysis.js');
  const { syncBundled } = await import('../core/module-lifecycle.js');
  const { discoverSdkModules } = await import('../core/sdk-modules.js');
  const { runModuleMigrations } = await import('@bizcity/platform/db/module-db');
  const applied = await runMigrations((m) => console.log(m));
  console.log(applied.length ? `Đã áp ${applied.length} migration.` : 'Cơ sở dữ liệu đã mới nhất.');
  await enableAppRole();
  await enableMonitorRole();
  // [2026-11-17 11:21 AM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-7 (B5a, 00 §14): đếm đơn vị trước seed — 0 = CSDL vừa khởi tạo (điều kiện tạo Công ty mẫu)
  const tenantsBefore = Number((await pool.query<{ n: string }>('SELECT count(*) AS n FROM tenants')).rows[0]!.n);
  // [2026-12-11 07:14 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-14 B5-3: CSDL đã có đơn vị mà chưa có mã SEED_TENANT_CODE ⇒ không tạo đơn vị mới (trước: lần nâng cấp tạo thêm "Công ty Demo")
  const { cauTraChu, quyetTaoDonVi, traChuSoHuuModule } = await import('../cli/nang-cap-an-toan.js');
  const taoDonVi = await quyetTaoDonVi(pool, (process.env.SEED_TENANT_CODE ?? 'demo').trim() || 'demo');
  if (taoDonVi.cau) console.log(taoDonVi.cau);
  const main = taoDonVi.tao ? await seed() : null;
  // Phiếu mua hàng đã duyệt từ trước: chốt chiết khấu tự áp từ chính sách vào phiếu (một lần, chạy lại bỏ qua).
  const fz = await freezeApproved(db);
  if (fz.frozen || fz.skipped.length) console.log(`Mua hàng: chốt chiết khấu ${fz.frozen} phiếu đã duyệt${fz.skipped.length ? `; lệch tổng, bỏ qua: ${fz.skipped.join(', ')}` : ''}`);
  // [2026-11-02 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.13 (ADR-0011 D2): đồng bộ registry module đi kèm bản dựng này (cài / nâng cấp / băm lại) — API chỉ nạp module đúng hash
  // [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W3: migration của module SDK (modules/<key>/migrations, vai trò mod_<key>_owner) trước khi ghi registry
  // [2026-12-11 07:14 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-14 B5-1: CSDL khôi phục bằng --no-owner ⇒ schema module đổi chủ, migration module dừng "permission denied" — tự trả chủ trước khi chạy
  const { moduleRoles } = await import('@bizcity/platform/db/module-db');
  for (const r of await traChuSoHuuModule(pool, discoverSdkModules().map((m) => ({ key: m.key, ...moduleRoles(m.key) })))) console.log(cauTraChu(r));
  for (const m of discoverSdkModules()) {
    const done = await runModuleMigrations(m.key, `${m.dir}/migrations`, { reads: (m.manifest.data as { reads?: string[] } | undefined)?.reads ?? [], log: (s) => console.log(s) });
    if (done.length) console.log(`Module ${m.key}: áp ${done.length} migration`);
  }
  const changes = await syncBundled('setup');
  console.log(changes.length ? `Registry module: ${changes.map((c) => `${c.action} ${c.key}`).join(', ')}` : 'Registry module: đã khớp bản dựng');
  if (main) await sampleTenant(tenantsBefore, main.adminPassword);
  // [2026-12-13 05:22 PM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — Công ty mẫu dựng createKetoanServer rồi close() đã đóng pool; đóng lần nữa làm job cài mới sập
  if (!pool.ended) await pool.end();
  writeSync('info', { evt: 'bizcity.system.migrate_done', msg: `Job cơ sở dữ liệu xong: áp ${applied.length} migration`, applied }, { service: SERVICE, thuMuc: THU_MUC });
}

main().catch((err) => {
  console.error('Job cơ sở dữ liệu lỗi:', err instanceof Error ? err.message : err);
  logStartFailure(err, { service: SERVICE, thuMuc: THU_MUC });
  process.exit(1);
});
