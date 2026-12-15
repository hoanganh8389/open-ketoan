// [2026-12-11 07:18 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-14 B5-1 / B5-3: job db-migrate tự trả quyền sở hữu schema module; CSDL đã có đơn vị thì không tạo đơn vị mới.
/**
 * B5 (B5-DIEN-TAP.md) tìm thấy trên bản sao ẩn danh:
 *   B5-1  khôi phục bằng pg_restore --no-owner ⇒ schema mod_<key> đổi chủ ⇒ migration module dừng "permission denied".
 *         Ca: module giả có schema / bảng (kèm sequence serial) / sequence riêng / hàm / kiểu enum bị đổi chủ ⇒ traChuSoHuuModule trả hết về
 *         mod_<key>_owner; vai đó tạo bảng được; chạy lại không đổi gì; module chưa cài thì bỏ qua.
 *   B5-3  CSDL đã có đơn vị, mã SEED_TENANT_CODE chưa có ⇒ không tạo, câu báo nói rõ; mã đã có hoặc CSDL trống ⇒ tạo như cũ.
 */
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ensureModuleDb, moduleRoles } from '@bizcity/platform/db/module-db';
import { cauTraChu, quyetTaoDonVi, traChuSoHuuModule, type Queryable } from '../src/cli/nang-cap-an-toan.js';
import { setupTenant, testRuntime, type TestCtx } from './helpers.js';

const KEY = 'b5-thu-chu';
const R = moduleRoles(KEY);
let c: pg.Client;
let ctx: TestCtx;

const chu = async () => (await c.query<{ loai: string; ten: string; chu: string }>(`
  SELECT 'schema' AS loai, nspname::text AS ten, pg_get_userbyid(nspowner) AS chu FROM pg_namespace WHERE nspname = $1
  UNION ALL SELECT 'rel:' || c.relkind::text, c.relname::text, pg_get_userbyid(c.relowner) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relkind IN ('r', 'S')
  UNION ALL SELECT 'ham', p.proname::text, pg_get_userbyid(p.proowner) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = $1
  UNION ALL SELECT 'kieu', t.typname::text, pg_get_userbyid(t.typowner) FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = $1 AND t.typtype = 'e'
  ORDER BY 1, 2`, [R.schema])).rows;

beforeAll(async () => {
  ctx = await setupTenant();
  c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  await c.query(`DROP SCHEMA IF EXISTS "${R.schema}" CASCADE`);
  await ensureModuleDb(c, KEY);
  // giống bản khôi phục --no-owner: schema và mọi thứ trong đó thuộc người nạp (vai đang kết nối)
  await c.query(`ALTER SCHEMA "${R.schema}" OWNER TO CURRENT_USER`);
  await c.query(`CREATE TABLE "${R.schema}".phieu (id serial PRIMARY KEY, ghi_chu text)`);
  await c.query(`CREATE SEQUENCE "${R.schema}".so_rieng`);
  await c.query(`CREATE TYPE "${R.schema}".trang_thai AS ENUM ('nhap', 'duyet')`);
  await c.query(`CREATE FUNCTION "${R.schema}".cong(a int, b int) RETURNS int LANGUAGE sql AS 'SELECT a + b'`);
});
afterAll(async () => {
  await c?.query(`DROP SCHEMA IF EXISTS "${R.schema}" CASCADE`);
  await c?.end();
  await ctx?.app.close();
});

describe(`B5-1 — tự trả quyền sở hữu schema module (đường ${testRuntime()})`, () => {
  it('schema, bảng, sequence, hàm, kiểu bị đổi chủ ⇒ trả hết về mod_<key>_owner; vai đó tạo bảng được', async () => {
    expect((await chu()).filter((r) => r.chu !== R.owner).length).toBeGreaterThanOrEqual(5);
    const kq = await traChuSoHuuModule(c, [{ key: KEY, ...R }]);
    expect(kq).toHaveLength(1);
    expect(kq[0]!.doi).toBeGreaterThanOrEqual(5);
    expect(cauTraChu(kq[0]!)).toMatch(/^Module b5-thu-chu: đã tự sửa quyền sở hữu \d+ mục về mod_b5_thu_chu_owner .* không cần làm gì thêm\.$/);
    expect((await chu()).filter((r) => r.chu !== R.owner)).toEqual([]);
    await c.query('BEGIN');
    await c.query(`SET LOCAL ROLE "${R.owner}"`);
    await c.query(`SET LOCAL search_path = "${R.schema}"`);
    await c.query('CREATE TABLE moi (id int)'); // migration module mới: trước khi trả chủ thì "permission denied"
    await c.query('ROLLBACK');
  });

  it('chạy lại ⇒ không đổi gì; module chưa cài trên CSDL ⇒ bỏ qua', async () => {
    expect(await traChuSoHuuModule(c, [{ key: KEY, ...R }])).toEqual([]);
    expect(await traChuSoHuuModule(c, [{ key: 'chua-cai', ...moduleRoles('chua-cai-b5') }])).toEqual([]);
  });
});

describe(`B5-3 — nâng cấp không tự tạo đơn vị mới (đường ${testRuntime()})`, () => {
  it('CSDL đã có đơn vị, mã chưa có ⇒ không tạo, câu báo nói rõ không cần làm gì và cách thêm đơn vị', async () => {
    const q = await quyetTaoDonVi(c, 'demo-khong-co-b5');
    expect(q.tao).toBe(false);
    expect(q.cau).toMatch(/bỏ qua bước tạo đơn vị "demo-khong-co-b5"/);
    expect(q.cau).toMatch(/Không cần làm gì/);
    expect(q.cau).toMatch(/Quản trị › Đơn vị/);
  });

  it("mã đã có (kể cả khi CSDL có nhiều hơn 6 đơn vị) ⇒ chạy seed như cũ; CSDL chưa có đơn vị nào (cài mới) ⇒ tạo", async () => {
    expect(await quyetTaoDonVi(c, ctx.tenantCode)).toEqual({ tao: true });
    const trong: Queryable = { query: async (q: string) => ({ rows: q.includes('EXISTS') ? [{ co: false }] : [] }) } as Queryable;
    expect(await quyetTaoDonVi(trong, 'demo')).toEqual({ tao: true });
  });
});
