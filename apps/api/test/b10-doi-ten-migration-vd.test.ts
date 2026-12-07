// [2026-12-07 09:26 AM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.3.0 — B-10: chứng minh đổi tên migration VD an toàn khi nâng CSDL đã áp tên cũ của `main`
/**
 * Bối cảnh (PHAT-HANH-0.3.0 B-10): trước khi gộp, `main` áp hai tệp VD dưới tên `0211_quy_ke_toan_vao_so_chung_tu.sql`,
 * `0212_tai_san_vao_so_chung_tu.sql`; `dev` giữ `0211_supplier_items_rls.sql` và đổi số hai tệp VD thành 0212 / 0213
 * (ánh xạ RENAMED ở packages/ketoan-legacy/src/migrate-hooks.ts). Hợp đồng:
 *   1. CSDL đã áp tên cũ, nâng lên bản hiện tại: hai tệp VD KHÔNG chạy lại (chỉ ghi nhận tên mới), `0211_supplier_items_rls.sql` áp.
 *   2. Lần chạy kế tiếp không còn gì để áp.
 *   3. Lớp an toàn thứ hai: giả sử sổ mất cả tên cũ lẫn tên mới, hai tệp chạy lại vẫn không lỗi, không mất cột.
 * Chạy trên một CSDL test riêng (tên = CSDL test + `_b10`), tạo và xoá trong tệp này.
 */
import '../src/ketoan-legacy-nap.js'; // nguồn + móc migration của open-ketoan (registerMigrationDefaults)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { runMigrations } from '@bizcity/platform/db/migrate';

const RENAMED_VD: Readonly<Record<string, string>> = {
  '0212_quy_ke_toan_vao_so_chung_tu.sql': '0211_quy_ke_toan_vao_so_chung_tu.sql',
  '0213_tai_san_vao_so_chung_tu.sql': '0212_tai_san_vao_so_chung_tu.sql',
};
const RLS = '0211_supplier_items_rls.sql';
const MARK = 'B10-DAU: tệp VD chạy lại thì COMMENT ON ghi đè dấu này';
const MARKED: readonly [string, string][] = [['accounting_events', 'approved_by'], ['asset_depreciations', 'amount']];

const base = new URL(process.env.DATABASE_URL!);
const name = `${decodeURIComponent(base.pathname.slice(1))}_b10`;
const url = new URL(base);
url.pathname = `/${name}`;
const connectionString = url.toString();
const admin = new URL(base);
admin.pathname = '/postgres';

async function withClient<T>(cs: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: cs });
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}
const q = (sql: string, values?: unknown[]) => withClient(connectionString, (c) => c.query(sql, values));
const applied = async () => new Set((await q('SELECT name FROM schema_migrations')).rows.map((r) => String(r.name)));
const comment = async (table: string, column: string) =>
  (await q(`SELECT col_description(to_regclass($1), (SELECT attnum FROM pg_attribute WHERE attrelid = to_regclass($1) AND attname = $2)) AS c`, [table, column])).rows[0]?.c as string | null;

describe('B-10 · đổi tên migration VD (main 0211/0212 → dev 0212/0213)', () => {
  beforeAll(async () => {
    expect(name).toMatch(/test/i);
    await withClient(admin.toString(), async (c) => {
      await c.query(`DROP DATABASE IF EXISTS "${name}"`);
      await c.query(`CREATE DATABASE "${name}"`);
      await c.query(`ALTER DATABASE "${name}" SET timezone = 'Asia/Ho_Chi_Minh'`);
    });
    await runMigrations(() => undefined, { connectionString });
    const have = await applied();
    for (const f of [RLS, ...Object.keys(RENAMED_VD)]) expect(have.has(f), f).toBe(true);
  }, 600_000);

  afterAll(async () => {
    await withClient(admin.toString(), (c) => c.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`));
  });

  it('CSDL đã áp tên cũ của main: hai tệp VD không chạy lại, 0211_supplier_items_rls áp, lần sau không còn gì', async () => {
    // Dựng lại trạng thái bản cài chạy từ main cũ: sổ ghi tên cũ, chưa có RLS của supplier_items.
    for (const [now, was] of Object.entries(RENAMED_VD)) await q('UPDATE schema_migrations SET name = $2 WHERE name = $1', [now, was]);
    await q('DELETE FROM schema_migrations WHERE name = $1', [RLS]);
    await q('DROP POLICY IF EXISTS tenant_isolation ON supplier_items');
    await q('ALTER TABLE supplier_items NO FORCE ROW LEVEL SECURITY');
    await q('ALTER TABLE supplier_items DISABLE ROW LEVEL SECURITY');
    for (const [t, col] of MARKED) await q(`COMMENT ON COLUMN ${t}.${col} IS '${MARK}'`);

    const logs: string[] = [];
    const ran = await runMigrations((m) => logs.push(m), { connectionString });

    expect(ran).toContain(RLS);
    for (const now of Object.keys(RENAMED_VD)) expect(ran, now).not.toContain(now);
    for (const [now, was] of Object.entries(RENAMED_VD)) {
      expect(logs.some((l) => l.includes(was) && l.includes(now)), `nhật ký ghi nhận ${was} → ${now}`).toBe(true);
    }
    for (const [t, col] of MARKED) expect(await comment(t, col), `${t}.${col}`).toBe(MARK);

    const have = await applied();
    for (const [now, was] of Object.entries(RENAMED_VD)) { expect(have.has(now), now).toBe(true); expect(have.has(was), was).toBe(true); }
    const rls = (await q(`SELECT relrowsecurity AS on, relforcerowsecurity AS force FROM pg_class WHERE oid = 'supplier_items'::regclass`)).rows[0];
    expect(rls).toEqual({ on: true, force: true });
    expect((await q(`SELECT 1 FROM pg_policies WHERE tablename = 'supplier_items' AND policyname = 'tenant_isolation'`)).rowCount).toBe(1);

    expect(await runMigrations(() => undefined, { connectionString })).toEqual([]);
  }, 300_000);

  it('lớp thứ hai: sổ mất cả tên cũ lẫn tên mới thì hai tệp VD chạy lại vẫn không lỗi, giữ cột', async () => {
    for (const [now, was] of Object.entries(RENAMED_VD)) await q('DELETE FROM schema_migrations WHERE name = ANY($1)', [[now, was]]);
    const ran = await runMigrations(() => undefined, { connectionString });
    expect([...ran].sort()).toEqual(Object.keys(RENAMED_VD).sort());
    const cols = (await q(`SELECT table_name || '.' || column_name AS c FROM information_schema.columns
                            WHERE (table_name = 'accounting_events' AND column_name IN ('approved_by', 'receipt_confirmation'))
                               OR (table_name = 'asset_depreciations' AND column_name IN ('override_amount', 'override_reason', 'override_by', 'override_at'))`)).rows.map((r) => r.c);
    expect(cols).toHaveLength(6);
  }, 300_000);
});
