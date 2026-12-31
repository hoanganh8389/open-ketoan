// [2026-12-26 10:00 AM Johnny Chu - Chu Hoàng Anh] L1-C16-C17 — ca L1-C17: nâng lõi trên bản sao CSDL có sổ thật — sổ cân, số dòng sổ trước và sau bằng nhau, khôi phục lại được
/**
 * L1-C17 "Nâng trên bản sao: sổ cân, số dòng sổ trước và sau bằng nhau, khôi phục lại được".
 *   1. Ghi sổ thật qua API (3 phiếu bán, định khoản ngay) trên CSDL thử.
 *   2. Sao lưu CSDL thử bằng pg_dump (bản chụp nhất quán) → dựng BẢN SAO bằng pg_restore. Mọi bước sau chỉ chạm bản sao.
 *   3. Đưa bản sao về "trước khi nâng": lõi 0.9.18 thêm 0037 (hạn khoá API, chỉ thêm cột) và 0038, 0039 (định nghĩa lại hàm RLS) so với
 *      0.9.17; cả ba chạy lại vô hại. Gỡ dấu đã áp ⇒ bản sao có đúng ba migration lõi đang chờ, như CSDL đang ở lõi trước.
 *      [2026-12-27 03:53 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.16 — mốc 0035 (0.9.15) → 0036 (0.9.16)
 *   4. Nâng: chạy bộ migration THẬT của app trong tiến trình con (như `npm run db:migrate`) trỏ vào bản sao.
 *   5. So: số bút toán, số dòng sổ, md5 toàn bộ dòng sổ của đơn vị, tổng Nợ = tổng Có — trước và sau bằng nhau; 0036 đã ghi sổ migration.
 *   6. Khôi phục: pg_restore bản sao lưu của bước 2 vào CSDL mới ⇒ sổ khớp mốc trước, lược đồ như trước khi nâng (dấu 0036 của bước 2).
 * pg_dump / pg_restore: KETOAN_DB_CONTAINER đặt → chạy trong container đó (phải chính là máy chủ của DATABASE_URL, như site-backup.test.ts);
 * không đặt → công cụ của máy (localPgTools); không có cả hai → bỏ qua, nói rõ lý do (bỏ qua = chưa chạy, không tính đạt).
 */
import { execSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PLATFORM_MIGRATIONS_DIR } from '@bizcity/platform/db/paths';
import { localPgTools, runTool } from '@bizcity/platform/db/site-backup';
import { env } from '../src/config/env.js';
import { call, saleDoc, setupTenant, type TestCtx } from './helpers.js';
import { tenantIdOf } from './bl-30-khung.js';

const API_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const testDb = new URL(env.DATABASE_URL).pathname.slice(1);
const COPY = `${testDb}_l1c17_ban_sao`;
const BACK = `${testDb}_l1c17_khoi_phuc`;
// [2026-12-27 03:53 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.16 — migration lõi mới của bản đang ghim
// [2026-12-28 11:03 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — 0.9.18 thêm ba migration lõi so với 0.9.17
const LOI_MOI = ['0037_platform_han_khoa_api.sql', '0038_platform_pham_vi_he_thong.sql', '0039_platform_dong_khi_thieu_don_vi.sql'];
const CONTAINER = process.env.KETOAN_DB_CONTAINER ?? '';
const urlOf = (name: string) => { const u = new URL(env.DATABASE_URL); u.pathname = `/${name}`; return u.toString(); };

async function must(args: string[], what: string): Promise<void> {
  const r = await runTool('docker', args);
  if (r.code !== 0) throw new Error(`${what}: ${r.err}`);
}
/** pg_dump / pg_restore dạng custom, trong container (tệp qua `docker cp`) hoặc của máy. */
const congCu = {
  async available() { return CONTAINER ? (await runTool('docker', ['exec', CONTAINER, 'pg_dump', '--version'])).code === 0 : localPgTools.available(); },
  async dump(url: string, file: string) {
    if (!CONTAINER) return localPgTools.dump(url, file);
    const u = new URL(url), t = `/tmp/okt-l1c17-${process.pid}.dump`;
    await must(['exec', '-e', `PGPASSWORD=${decodeURIComponent(u.password)}`, CONTAINER, 'pg_dump', '--format=custom', `--file=${t}`, '-h', '127.0.0.1', '-U', decodeURIComponent(u.username), u.pathname.slice(1)], 'pg_dump');
    await must(['cp', `${CONTAINER}:${t}`, file], 'docker cp ra');
    await runTool('docker', ['exec', CONTAINER, 'rm', '-f', t]);
  },
  async restore(url: string, file: string) {
    if (!CONTAINER) return localPgTools.restore(url, file);
    const u = new URL(url), t = `/tmp/okt-l1c17-${process.pid}-r.dump`;
    await must(['cp', file, `${CONTAINER}:${t}`], 'docker cp vào');
    try {
      await must(['exec', '-e', `PGPASSWORD=${decodeURIComponent(u.password)}`, CONTAINER, 'pg_restore', '--exit-on-error', '-h', '127.0.0.1', '-U', decodeURIComponent(u.username), '-d', u.pathname.slice(1), t], 'pg_restore');
    } finally { await runTool('docker', ['exec', CONTAINER, 'rm', '-f', t]); }
  },
};

async function q<T extends pg.QueryResultRow>(database: string, text: string, values: unknown[] = []): Promise<T[]> {
  const c = new pg.Client({ connectionString: urlOf(database) });
  await c.connect();
  try { return (await c.query<T>(text, values)).rows; } finally { await c.end(); }
}
const dropAll = async () => { for (const d of [COPY, BACK]) await q('postgres', `DROP DATABASE IF EXISTS ${d} WITH (FORCE)`); };

interface MocSo { butToan: number; dong: number; md5Entries: string; md5Lines: string; no: string; co: string }
/** Mốc sổ của một đơn vị: đếm + md5 theo id của bút toán và dòng sổ, tổng Nợ / Có. */
async function moc(database: string, tenant: string): Promise<MocSo> {
  const [r] = await q<{ e: number; l: number; me: string; ml: string; no: string; co: string }>(database, `
    SELECT (SELECT count(*)::int FROM ledger_entries WHERE tenant_id = $1) AS e,
           (SELECT count(*)::int FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id WHERE e.tenant_id = $1) AS l,
           (SELECT md5(coalesce(string_agg(e::text, '|' ORDER BY e.id), '')) FROM ledger_entries e WHERE e.tenant_id = $1) AS me,
           (SELECT md5(coalesce(string_agg(l::text, '|' ORDER BY l.id), '')) FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id WHERE e.tenant_id = $1) AS ml,
           (SELECT coalesce(sum(l.debit), 0)::text FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id WHERE e.tenant_id = $1) AS no,
           (SELECT coalesce(sum(l.credit), 0)::text FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id WHERE e.tenant_id = $1) AS co`, [tenant]);
  return { butToan: r!.e, dong: r!.l, md5Entries: r!.me, md5Lines: r!.ml, no: r!.no, co: r!.co };
}
// [2026-12-27 04:15 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.16 — pg_dump không chép thiết lập mức CSDL (TimeZone của CSDL test). Bản sao không có ⇒ e::text in giờ theo múi của máy chủ, md5 lệch (máy chủ UTC). Tạo CSDL mới kèm đúng múi giờ của CSDL gốc, như khi khôi phục thật.
async function taoCsdlNhuGoc(name: string): Promise<void> {
  const [tz] = await q<{ tz: string }>(testDb, "SELECT current_setting('TimeZone') AS tz");
  await q('postgres', `CREATE DATABASE ${name}`);
  await q('postgres', `ALTER DATABASE ${name} SET TimeZone = '${tz!.tz.replace(/'/g, "''")}'`);
}
const daAp = async (database: string) => (await q<{ n: number }>(database, 'SELECT count(*)::int AS n FROM schema_migrations WHERE name = ANY($1)', [LOI_MOI]))[0]!.n;

let ctx: TestCtx;
let tenant: string;
let coCongCu = false;
let tmp = '';
let truoc: MocSo;

beforeAll(async () => {
  coCongCu = await congCu.available();
  if (!coCongCu) return;
  await dropAll();
  ctx = await setupTenant();
  tenant = String(await tenantIdOf(ctx));
  for (const n of [1, 2, 3]) {
    const r = await call(ctx, 'POST', '/api/v1/documents', saleDoc({ docKey: `pos:CN01:L1C17-${n}`, docNo: `L1C17-${n}`, invoice: undefined }));
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
  }
  tmp = mkdtempSync(path.join(os.tmpdir(), 'okt-l1c17-'));
}, 240_000);

afterAll(async () => {
  if (coCongCu) await dropAll();
  if (tmp) rmSync(tmp, { recursive: true, force: true });
  await ctx?.app.close();
});

describe('L1-C17 nâng lõi trên bản sao CSDL có sổ thật', () => {
  it('L1-C17 nâng trên bản sao: sổ cân, số dòng sổ trước và sau bằng nhau, khôi phục lại được', async (t) => {
    if (!coCongCu) { t.skip(); return; } // thiếu pg_dump / pg_restore (đặt KETOAN_DB_CONTAINER hoặc cài công cụ): chưa chạy
    for (const f of LOI_MOI) expect(existsSync(path.join(PLATFORM_MIGRATIONS_DIR, f)), `lõi đang ghim có ${f}`).toBe(true);

    // 1–2. Sổ thật trên CSDL thử → sao lưu → bản sao
    const goc = await moc(testDb, tenant);
    expect(goc.butToan).toBeGreaterThanOrEqual(3);
    expect(goc.no).toBe(goc.co);
    const file = path.join(tmp, 'truoc-nang.dump');
    await congCu.dump(env.DATABASE_URL, file);
    await taoCsdlNhuGoc(COPY);
    await congCu.restore(urlOf(COPY), file);
    expect(await moc(COPY, tenant)).toEqual(goc);

    // 3. Bản sao về "trước khi nâng": đúng các migration lõi mới đang chờ
    await q(COPY, 'DELETE FROM schema_migrations WHERE name = ANY($1)', [LOI_MOI]);
    expect(await daAp(COPY)).toBe(0);
    truoc = await moc(COPY, tenant);
    const soMigTruoc = (await q<{ n: number }>(COPY, 'SELECT count(*)::int AS n FROM schema_migrations'))[0]!.n;
    const banSaoLuu = path.join(tmp, 'ban-sao-truoc-nang.dump');
    await congCu.dump(urlOf(COPY), banSaoLuu); // sao lưu trước khi nâng (quy trình vận hành)

    // 4. Nâng: bộ migration thật của app, tiến trình con, trỏ vào bản sao
    const out = execSync('npx tsx --conditions=development src/db/migrate.ts', { cwd: API_DIR, env: { ...process.env, DATABASE_URL: urlOf(COPY) }, stdio: 'pipe', encoding: 'utf8' });
    expect(out).toMatch(new RegExp(`Đã áp ${LOI_MOI.length} migration`));
    expect(await daAp(COPY)).toBe(LOI_MOI.length);

    // 5. Sổ trước và sau nâng bằng nhau, sổ cân
    const sau = await moc(COPY, tenant);
    expect(sau).toEqual(truoc);
    expect(sau.no).toBe(sau.co);
    expect((await q<{ n: number }>(COPY, 'SELECT count(*)::int AS n FROM schema_migrations'))[0]!.n).toBe(soMigTruoc + LOI_MOI.length);

    // 6. Khôi phục bản sao lưu trước khi nâng vào CSDL mới: sổ khớp mốc trước, lược đồ như trước khi nâng
    await taoCsdlNhuGoc(BACK);
    await congCu.restore(urlOf(BACK), banSaoLuu);
    expect(await moc(BACK, tenant)).toEqual(truoc);
    expect(await daAp(BACK)).toBe(0);
    expect((await q<{ n: number }>(BACK, 'SELECT count(*)::int AS n FROM schema_migrations'))[0]!.n).toBe(soMigTruoc);
  }, 600_000);
});
