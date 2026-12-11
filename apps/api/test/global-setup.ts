import '../src/ketoan-legacy-nap.js'; // đổi nguồn lõi 0.7 — nạp trước mọi import khác
// [2026-11-02 04:00 PM Johnny Chu - Chu Hoàng Anh] FIX — test chạy trên CSDL riêng: tạo CSDL test nếu chưa có (vitest globalSetup)
/**
 * Chạy một lần trước cả bộ test (vitest globalSetup). vitest.config.ts đã chặn CSDL không phải CSDL test; ở đây chỉ tạo CSDL đó trên
 * cùng máy chủ PostgreSQL nếu chưa có (vd lần đầu `docker compose up -d db && npm test`), rồi áp migration lõi và cấp quyền đọc khung nhìn
 * cho mọi module theo manifest, ghi registry module đủ như bản cài (grantModuleReads). Migration module do từng tệp test tự áp như cũ.
 * Không có quyền CREATE DATABASE (CI dùng sẵn POSTGRES_DB) thì bỏ qua — lỗi kết nối thật sẽ hiện ở tệp test đầu tiên.
 */
import pg from 'pg';

export default async function setup(): Promise<void> {
  const url = new URL(process.env.DATABASE_URL!);
  const name = decodeURIComponent(url.pathname.slice(1));
  const admin = new URL(url);
  admin.pathname = '/postgres';
  const client = new pg.Client({ connectionString: admin.toString() });
  try {
    await client.connect();
    const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (!found.rowCount) {
      // Tên đã qua khuôn ở vitest.config.ts (chữ, số, _); đặt trong ngoặc kép cho chắc.
      await client.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
      console.log(`Đã tạo CSDL test ${name}`);
    }
    // [2026-12-07 08:53 AM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.3.0 — B-12: CSDL test theo giờ Việt Nam như compose / CI (TZ) và chuẩn cài (install.diag "TimeZone");
    //   máy chủ PostgreSQL chạy UTC thì CURRENT_DATE lệch todayVN() từ 0h–7h ⇒ test ngày hiệu lực trượt. Chỉ áp cho CSDL test (tên đã qua khuôn ở vitest.config.ts).
    await client.query(`ALTER DATABASE "${name.replace(/"/g, '""')}" SET timezone = 'Asia/Ho_Chi_Minh'`);
  } catch (e) {
    console.warn(`Không kiểm / tạo được CSDL test ${name}: ${(e as Error).message}`);
  } finally {
    await client.end().catch(() => undefined);
  }
  await grantModuleReads();
}

// [2026-12-11 01:12 PM Johnny Chu - Chu Hoàng Anh] TEST-MODULE-READS (#1187) — mỗi tệp test tự cài module bằng runModuleMigrations với BẢN CHÉP
//   danh sách khung nhìn (`const READS = [...]`, 67 tệp); manifest thêm khung nhìn mới (vd pos thêm branch_prices) mà bản chép không theo ⇒ CSDL test
//   TẠO MỚI báo "permission denied for view …" (CSDL dùng lại thì quyền do tệp khác cấp che lỗi). Bản cài thật (db/setup.ts) lấy từ manifest nên đúng.
//   Ở đây làm đúng như setup.ts, một lần trước cả bộ: migration lõi (để có khung nhìn bizcity_read), rồi vai / schema / quyền đọc của MỌI module
//   đi kèm theo `data.reads` của manifest — KHÔNG chạy migration module (tệp test vẫn tự cài như cũ). GRANT chỉ thêm quyền, nên bản chép thiếu
//   trong tệp test không còn làm mất quyền nào.
async function grantModuleReads(): Promise<void> {
  const { runMigrations } = await import('../src/db/migrate.js');
  const { pool } = await import('../src/db/client.js');
  const { discoverSdkModules } = await import('../src/core/sdk-modules.js');
  const { ensureModuleDb } = await import('@bizcity/platform/db/module-db');
  // [2026-12-11 01:31 PM Johnny Chu - Chu Hoàng Anh] TEST-MODULE-READS — registry module đủ như bản cài (setup.ts chạy syncBundled): registry rỗng thì
  //   tệp test đầu tiên ghi registry chỉ gồm module của nó (vd sdk-module-host với thư mục module riêng) ⇒ tệp sau dựng app bỏ qua pos ("chưa cài vào
  //   registry") ⇒ "Action khai quyền chưa đăng ký … pos:sell". CSDL test dùng lại vốn đã có registry đủ nên không lộ.
  const { db } = await import('../src/db/client.js');
  const { syncBundled } = await import('../src/core/module-lifecycle.js');
  const { sql } = await import('kysely');
  try {
    await runMigrations(() => {});
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:global-setup', trx as never); });
  } finally { await pool.end().catch(() => undefined); }
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock(727002)'); // cùng khoá với runModuleMigrations
    for (const m of discoverSdkModules()) {
      const reads = (m.manifest.data as { reads?: string[] } | undefined)?.reads ?? [];
      await client.query('BEGIN');
      try { await ensureModuleDb(client, m.key, reads); await client.query('COMMIT'); } catch (e) {
        await client.query('ROLLBACK');
        throw new Error(`Cấp quyền đọc cho module ${m.key} trên CSDL test lỗi: ${(e as Error).message}`);
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(727002)').catch(() => undefined);
    await client.end().catch(() => undefined);
  }
}
