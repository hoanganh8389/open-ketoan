// [2026-12-13 05:21 PM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — job db-migrate thật trên CSDL trống kèm công ty mẫu (đường cài mới của bộ phát hành)
/**
 * Cài mới bằng cai-dat.sh đặt BIZCITY_SAMPLE: job nạp công ty mẫu dựng máy chủ rồi đóng, sau đó job còn phải thoát mã 0.
 * Trước bài này không ca nào chạy src/db/setup.ts trọn đường, nên lỗi đóng pool hai lần lọt tới rc.5.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const API = fileURLToPath(new URL('../', import.meta.url));
const GOC = new URL(process.env.DATABASE_URL ?? 'postgres://ketoan:ketoan@localhost:5434/ketoan_test');
const TEN_DB = `${GOC.pathname.slice(1)}_cai_moi`;
const url = (db: string) => { const u = new URL(GOC); u.pathname = `/${db}`; return u.toString(); };

async function quanTri(sql: string): Promise<void> {
  const c = new pg.Client({ connectionString: url('postgres') });
  await c.connect();
  try { await c.query(sql); } finally { await c.end(); }
}

describe('job db-migrate · cài mới kèm công ty mẫu', () => {
  beforeAll(async () => {
    await quanTri(`DROP DATABASE IF EXISTS ${TEN_DB} WITH (FORCE)`);
    await quanTri(`CREATE DATABASE ${TEN_DB}`);
  }, 60_000);
  afterAll(async () => { await quanTri(`DROP DATABASE IF EXISTS ${TEN_DB} WITH (FORCE)`); }, 60_000);

  it('thoát mã 0 và báo đã nạp đơn vị mẫu', () => {
    const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: url(TEN_DB), BIZCITY_SAMPLE: 'thuong-mai-ban-le', SEED_TENANT_CODE: 'caimoi', SEED_ADMIN_PASSWORD: 'CaiMoi@123' };
    delete env.DB_APP_PASSWORD; // bước đó đổi mật khẩu vai trò ketoan_app của cả máy chủ PostgreSQL
    delete env.PG_EXPORTER_PASSWORD;
    const r = spawnSync(process.execPath, ['--conditions=development', '--import', 'tsx', 'src/db/setup.ts'], { cwd: API, env, encoding: 'utf8', timeout: 480_000, maxBuffer: 1 << 26 });
    const ra = `${r.stdout}\n${r.stderr}`;
    expect(r.status, ra.slice(-3000)).toBe(0);
    expect(ra).toContain('Công ty mẫu: đơn vị mau');
    expect(ra).not.toContain('Công ty mẫu: không nạp được');
  }, 500_000);
});
