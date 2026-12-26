// [2026-12-16 11:32 PM Johnny Chu - Chu Hoàng Anh] STAB-P3 INHERIT (lane I) — open-ketoan kế thừa bất biến SI-02 của lõi (Trust Silk
//   hoanganh8389/open-silk:trust.authorization): "action không được cấp quyền bị từ chối và không có hiệu ứng", chạy trên CHÍNH các action open-ketoan
//   đăng ký, qua lõi ghim trong package.json (@bizcity/platform tgz), trên CSDL thử riêng. Không chép test của lõi: oracle và fixture là của app.
//   Oracle (độc lập với mã lõi):
//     deny   — action có quyền khai báo, người gọi có tập quyền ngẫu nhiên (seed) THIẾU quyền đó ⇒ FORBIDDEN (quyền kiểm trước khi đọc input).
//     via    — đủ mọi quyền nhưng gọi qua trợ lý tới action không mở cho MCP ⇒ FORBIDDEN.
//     effect — tổng số dòng của mọi bảng trong CSDL thử không đổi qua cả đợt deny / via.
//     control— action đọc được cấp đúng quyền thì KHÔNG bị FORBIDDEN (oracle không rỗng).
//   Cổng hồi quy giả: tools/stab-inherit.mjs --fake-regression vá tạm lõi đã cài (bỏ kiểm quyền) ⇒ test này phải đỏ.
//   Chạy lại: STAB_SEED=<seed> (mặc định 20261216).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { listActions, runAction, SIGNED_IN, type AnyActionDef } from '../src/core/actions.js';
import type { AuthContext, Permission } from '../src/core/auth.js';
import { setupTenant, type TestCtx } from './helpers.js';

const SEED = Number(process.env.STAB_SEED ?? 20261216);
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}

/** Action đọc mà app chặn THÊM sau quyền lõi, trên đơn vị thử mới (đo 2026-12-16, lý do lấy từ thông báo lỗi thật). Fixture của app, không phải của lõi. */
const APP_EXTRA_GATES: Record<string, string> = {
  'core.devtools.ops.alerts': 'chế độ Vận hành chưa bật (DEVTOOLS_OPS)',
  'core.devtools.ops.health': 'chế độ Vận hành chưa bật (DEVTOOLS_OPS)',
  'core.notify.mine': 'chuông thông báo chỉ cho người dùng',
  'pos.einvoice-hold.list': 'tính năng Hoá đơn POS chờ phát hành đang tắt (POS_EINVOICE_HOLD_OFF)',
  'pos.online.bom': 'tính năng Đơn online đang tắt (POS_ONLINE_OFF)',
  'pos.online.bot.shops': 'tính năng Đơn online đang tắt (POS_ONLINE_OFF)',
  'pos.online.bot.updates': 'tính năng Đơn online đang tắt (POS_ONLINE_OFF)',
  'pos.online.list': 'tính năng Đơn online đang tắt (POS_ONLINE_OFF)',
  'pos.transfer.suggest': 'tính năng Đơn online đang tắt (POS_ONLINE_OFF)',
  'pos.report.promo-changes': 'phạm vi cửa hàng của người gọi (branchScope)',
  'pos.report.promo-control': 'phạm vi cửa hàng của người gọi (branchScope)',
  // [2026-12-25 10:24 PM Johnny Chu - Chu Hoàng Anh] L1-10 — lõi 0.9.13+: action có ghế (seat) do cổng ghế quyết; người gọi thử không phải người dùng thật nên không có ghế (WS-NO-SEAT)
  'core.workspace.coverage': 'cổng ghế làm việc: cần người dùng đăng nhập thật (WS-NO-SEAT)',
  'core.workspace.queue': 'cổng ghế làm việc: cần người dùng đăng nhập thật (WS-NO-SEAT)',
  'ke-toan.desk.open': 'cổng ghế làm việc: cần người dùng đăng nhập thật (WS-NO-SEAT)',
  'pos.online.browse': 'tính năng Đơn online đang tắt (POS_ONLINE_OFF)',
};

let ctx: TestCtx;
let tenantId: string;
let actions: AnyActionDef[];
let universe: Permission[];
let k = 0;
const auth = (perms: Permission[], kind: AuthContext['kind'] = 'user'): AuthContext => ({ tenantId, actor: `${kind}:stab-p3`, actorName: 'STAB P3', kind, role: null, permissions: new Set(perms) });
const outcome = (def: AnyActionDef, perms: Permission[], via?: string, kind?: AuthContext['kind']) =>
  runAction(def, {}, { auth: auth(perms, kind), requestId: `stab-p3-${++k}`, idempotencyKey: `stab-p3-khoa-${String(k).padStart(6, '0')}`, ...(via ? { via } : {}) })
    .then(() => 'OK', (e: { code?: string; name?: string }) => e?.code ?? e?.name ?? 'ERROR');

/** Ảnh chụp độc lập: số dòng của từng bảng thường trong schema public (đọc thẳng CSDL, không qua lõi). */
async function rowCounts(): Promise<Record<string, number>> {
  const tables = (await sql<{ t: string }>`SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`.execute(db)).rows.map((r) => r.t);
  if (!tables.length) return {};
  const q = tables.map((t) => `SELECT '${t}' AS t, count(*)::int AS n FROM "${t}"`).join(' UNION ALL ');
  return Object.fromEntries((await sql.raw<{ t: string; n: number }>(q).execute(db)).rows.map((r) => [r.t, r.n]));
}
const diff = (a: Record<string, number>, b: Record<string, number>) => Object.keys({ ...a, ...b }).filter((t) => a[t] !== b[t]).map((t) => `${t}: ${a[t]} → ${b[t]}`);

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  actions = listActions().filter((d) => d.permission !== 'public').sort((a, b) => a.id.localeCompare(b.id));
  // [2026-12-25 10:24 PM Johnny Chu - Chu Hoàng Anh] L1-10 — `core:signed-in` (SIGNED_IN, WSF-1) không phải quyền để cấp: mọi người dùng đăng nhập đều qua, khoá API và trợ lý bị chặn — không đưa vào tập quyền
  universe = [...new Set(actions.map((d) => d.permission as Permission))].filter((p) => p !== SIGNED_IN).sort();
});
afterAll(async () => { await ctx.app.close(); });

describe(`STAB P3 SI-02 kế thừa trên action của open-ketoan (seed ${SEED})`, () => {
  it('positive/control: app đăng ký đủ action có quyền; action đọc được cấp đúng quyền thì không bị FORBIDDEN', async () => {
    expect(actions.length).toBeGreaterThan(50);
    expect(universe.length).toBeGreaterThan(3);
    const reads = actions.filter((d) => d.effect === 'read');
    expect(reads.length).toBeGreaterThan(5);
    const denied: string[] = [];
    for (const d of reads) if ((await outcome(d, [d.permission as Permission])) === 'FORBIDDEN') denied.push(d.id);
    // Cổng THÊM của app (chặt hơn lõi là đúng SI-02): đơn vị thử mới tạo chưa bật tính năng / chế độ, hoặc cần người dùng / phạm vi cửa hàng.
    const unexpected = denied.filter((id) => !APP_EXTRA_GATES[id]);
    expect(unexpected, `action đọc bị chặn dù có quyền và không thuộc cổng thêm đã biết của app: ${unexpected.join(', ')}`).toEqual([]);
    expect(denied.length).toBeLessThan(reads.length / 4);
  });

  it('systematic: mọi action có quyền, tập quyền sinh từ seed thiếu quyền khai báo ⇒ FORBIDDEN; qua trợ lý tới action không mở MCP ⇒ FORBIDDEN; CSDL không đổi', async () => {
    const r = rng(SEED);
    const before = await rowCounts();
    const bad: string[] = [];
    for (const d of actions) {
      const perms = universe.filter((p) => p !== d.permission && r() < 0.5);
      // [2026-12-25 10:24 PM Johnny Chu - Chu Hoàng Anh] L1-10 — action SIGNED_IN: phía bị từ chối là khoá API (đủ mọi quyền vẫn bị chặn), không phải người dùng thiếu quyền
      const got = d.permission === SIGNED_IN ? await outcome(d, universe, undefined, 'apikey') : await outcome(d, perms);
      if (got !== 'FORBIDDEN') bad.push(`deny ${d.id} [${perms.join(',')}] → ${got}`);
    }
    const hidden = actions.filter((d) => d.expose?.mcp !== true);
    for (const d of hidden) {
      const got = await outcome(d, universe, 'mcp:stab-p3');
      if (got !== 'FORBIDDEN') bad.push(`via ${d.id} → ${got}`);
    }
    const after = await rowCounts();
    expect(bad, `phản ví dụ (STAB_SEED=${SEED}): ${bad.slice(0, 5).join(' | ')}`).toEqual([]);
    expect(diff(before, after), 'bị từ chối mà CSDL vẫn đổi').toEqual([]);
    expect(hidden.length).toBeGreaterThan(0);
  });
});
