// [2026-12-28 11:00 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — kết nối KIỂM TRA riêng của mã test, tách khỏi pool của sản phẩm
/**
 * RLS của lõi đóng khi thiếu đơn vị (0039). Hàng trăm tệp test đọc / dựng dữ liệu thẳng bằng `db` mà không gắn đơn vị — đó là MẮT của
 * người kiểm, không phải đường của sản phẩm. vitest.config.ts trỏ riêng câu `import … from '../src/db/client.js'` của tệp trong
 * apps/api/test sang tệp này; mã sản phẩm (apps/api/src, packages, lõi) luôn dùng pool thật, nên đường nào của sản phẩm — kể cả việc
 * nền gọi thẳng từ test — quên gắn đơn vị thì vẫn đỏ.
 *   - cùng vai trò CSDL (DB_SET_ROLE) và cùng quyền bảng như pool thật: không thành superuser;
 *   - đang trong ngữ cảnh có đơn vị (withRequestContext) ⇒ đúng một đơn vị, đóng như sản phẩm;
 *   - không có đơn vị ⇒ mở phạm vi hệ thống trên RIÊNG kết nối này;
 *   - test tự đặt `bizcity.tenant_id` (đo cách ly) ⇒ bỏ phạm vi hệ thống ngay trên kết nối đó, chỉ còn đúng đơn vị vừa đặt.
 * Test muốn đo chính pool của sản phẩm thì import '@bizcity/platform/db/client'.
 */
import pg from 'pg';
import { Kysely, PostgresDialect } from 'kysely';
import { closeDb as dongPoolSanPham, type Db } from '@bizcity/platform/db/client';
import { currentRequest } from '@bizcity/platform/core/request-context';
import { currentSiteId, DEFAULT_SITE_ID, poolOf } from '@bizcity/platform/db/site';
import type { Database } from '../src/db/types.js';
import { env } from '../src/config/env.js';

export * from '@bizcity/platform/db/client';

const goc = new pg.Pool({ connectionString: env.DATABASE_URL, max: 5, allowExitOnIdle: true });
// [2026-12-28 11:18 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — test tự gắn đơn vị thì mắt kiểm cũng phải đóng, nếu không test cách ly xanh / đỏ giả
const DAT_DON_VI = /set_config\(\s*'bizcity\.tenant_id'|set\s+(local\s+)?bizcity\.tenant_id/i;
/** Đã gắn đơn vị ⇒ đóng; trả đơn vị về rỗng (withKnownTenant của lõi làm vậy sau mỗi lần gắn) ⇒ mở lại như lúc mượn kết nối. */
const THEO_DON_VI = "SELECT set_config('bizcity.tenant_scope', CASE WHEN coalesce(current_setting('bizcity.tenant_id', true), '') = '' THEN 'all' ELSE '' END, true)";
function dongKhiGanDonVi(c: pg.PoolClient): pg.PoolClient {
  return new Proxy(c, {
    get(t, k) {
      const v = Reflect.get(t, k, t) as unknown;
      if (k !== 'query') return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
      return (...a: unknown[]) => {
        const kq = (t.query as (...x: unknown[]) => unknown)(...a);
        const cau = typeof a[0] === 'string' ? a[0] : (a[0] as { text?: string } | undefined)?.text ?? '';
        if (!DAT_DON_VI.test(cau) || cau.includes('bizcity.tenant_scope')) return kq; // câu tự đặt cả phạm vi: giữ đúng ý test
        return Promise.resolve(kq).then(async (r) => { await t.query(THEO_DON_VI); return r; });
      };
    },
  });
}

// [2026-12-28 11:25 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — nhiều site: mắt kiểm đi đúng CSDL của site đang chạy như sản phẩm (ADR-0036)
/** Kết nối riêng tới CSDL của site (không mượn pool của sản phẩm: để lại phạm vi hệ thống trên đó là làm hỏng phép đo). */
async function ketNoi(): Promise<pg.PoolClient> {
  const site = currentSiteId();
  if (site === DEFAULT_SITE_ID) return goc.connect();
  const p = poolOf(site) as pg.Pool & { options?: pg.ClientConfig };
  if (!p.options) return p.connect(); // pool giả của test (site hỏng)
  const c = new pg.Client(p.options) as unknown as pg.PoolClient;
  c.on('error', () => undefined);
  await (c as unknown as pg.Client).connect();
  c.release = () => { void (c as unknown as pg.Client).end().catch(() => undefined); };
  return c;
}

const poolKiem = {
  async connect(): Promise<pg.PoolClient> {
    const c = await ketNoi();
    const donVi = currentRequest()?.tenantId ?? '';
    try {
      if (env.DB_SET_ROLE) await c.query("SELECT set_config('role', $1, false)", [env.DB_SET_ROLE]);
      await c.query("SELECT set_config('bizcity.tenant_id', $1, false), set_config('bizcity.tenant_scope', $2, false)", [donVi, donVi ? '' : 'all']);
    } catch (e) { c.release(e as Error); throw e; }
    return dongKhiGanDonVi(c);
  },
  end: () => goc.end(),
};
export const db = new Kysely<Database>({ dialect: new PostgresDialect({ pool: poolKiem }) });
export type { Db };

export async function closeDb(): Promise<void> {
  if (!goc.ended) await db.destroy().catch(() => undefined);
  await dongPoolSanPham();
}
