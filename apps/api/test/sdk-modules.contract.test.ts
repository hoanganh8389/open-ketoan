// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * PHASE-014 W3 — test hợp đồng cho MỌI module SDK ở <gốc repo>/modules (hoặc đúng một module: BIZCITY_CHECK_MODULE=<key>,
 * `bizcity ketoan module check <key>` đặt biến này). Không có module nào → bỏ qua. Mỗi module, trên CSDL test:
 *   C-1  migration chạy bằng mod_<key>_owner; bảng khai ở data.tables có trong schema, FORCE RLS, COMMENT bảng + mọi cột
 *   C-2  action trong manifest = action trong defineModule (hai chiều); id, quyền mang tiền tố <key>
 *   C-3  quyền manifest mang tiền tố <key>:, vai trò hợp lệ; action ghi có idempotency (required | natural)
 *   C-4  API nạp module: mọi action GET không tham số đường dẫn trả 200 cho chủ đơn vị
 *   C-5  thành viên chưa giao vị trí (staff, không có quyền ghi) gọi action POST → 403
 */
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ModuleDef } from '@bizcity/module-sdk';
import { moduleRoles, runModuleMigrations } from '@bizcity/platform/db/module-db';
import { ROLES } from '@ketoan/contracts';
import type { AuthContext } from '../src/core/auth.js';
import { runAction } from '../src/core/actions.js';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { discoverSdkModules, importSdkModule, modulesRoot } from '../src/core/sdk-modules.js';
import { db } from '../src/db/client.js';
import { setupTenant, type TestCtx } from './helpers.js';

const only = process.env.BIZCITY_CHECK_MODULE;
const all = discoverSdkModules(modulesRoot());
const targets = only ? all.filter((m) => m.key === only) : all;
if (only && !targets.length) throw new Error(`BIZCITY_CHECK_MODULE=${only}: không có modules/${only}/bizcity.module.json`);

const asOwner = <T>(fn: (trx: typeof db) => Promise<T>) => db.transaction().execute(async (trx) => {
  await sql`SET LOCAL ROLE NONE`.execute(trx);
  return fn(trx as unknown as typeof db);
});

// [2026-12-10 10:50 PM Johnny Chu - Chu Hoàng Anh] TEST-C4-POS — action GET chỉ chạy khi công tắc tính năng của đơn vị bật (tắt thì 403 đúng
// thiết kế): bật trước C-4 để C-4 vẫn kiểm action chạy được. Danh sách tường minh — action mới có công tắc phải thêm khoá vào đây, không bỏ qua chung.
const FEATURE_KEYS_ON: Record<string, string[]> = {
  // BH17 khối Tính năng máy bán (mặc định tắt cả): pos.stock.others (NT-BH-106), pos.online.* (NT-BH-109, POS_ONLINE_OFF), ghi nợ / thu nợ (NT-BH-108)
  pos: ['bizcity.pos.feature_customer_edit', 'bizcity.pos.feature_stock_others', 'bizcity.pos.feature_manual_promo_all',
    'bizcity.pos.feature_sell_on_credit', 'bizcity.pos.feature_online_orders',
    // [2026-12-11 11:24 AM Võ Hoàng] NGHIEM-THU — NT-BH-110 / NT-BH-111: hoá đơn chờ phát hành (POS_EINVOICE_HOLD_OFF) + tiền ship thu hộ (đóng góp)
    'bizcity.pos.feature_invoice_hold', 'bizcity.pos.feature_ship_collect'],
};
// Action GET cần tham số truy vấn mới chạy được (khuôn input cho phép trống nhưng handler đòi): truyền mẫu tường minh, không bỏ qua chung.
const SAMPLE_QUERY: Record<string, string> = {
  'pos.stock.others': 'skus=MC-SKU-1', // khuôn input bắt buộc ít nhất một mã hàng ("Chọn mã hàng để xem tồn", POS-SKUS)
  // cổng đơn online cho bot (NT-BH-109): khuôn input bắt buộc chi nhánh / từ khoá / số điện thoại
  'pos.online.bot.catalog': 'branch=CN01',
  'pos.online.bot.products': 'branch=CN01&q=MC',
  'pos.online.bot.orders': 'phone=0900000001',
  // [2026-12-11 02:13 PM Võ Hoàng] NGHIEM-THU — NT-BH-115: hạn dùng cho bot bắt buộc chi nhánh (đóng góp)
  'pos.online.bot.expiry': 'branch=CN01',
  // [2026-12-16 08:27 AM khanhtd] PHASE-044 — C-4: bốn màn nhân sự đọc theo năm / kỳ / chi nhánh, khuôn input bắt buộc (đóng góp)
  'nhan-su.phep-nam.list': 'year=2026',
  'nhan-su.thue-nam.list': 'year=2026',
  'nhan-su.thue-tncn.bang-ke': 'period=2026-01',
  // [2026-12-19 12:05 PM kiennt] NT-KHO-020 — C-4: lệnh đọc kiểm kê / KSNB theo chi nhánh, kỳ, mã hàng (đóng góp)
  'kiem-ke-ksnb.nhiem-vu.de-xuat': 'branchCode=CN01',
  'kiem-ke-ksnb.nhiem-vu.tra-sku': 'branchCode=CN01&q=MC',
  'kiem-ke-ksnb.nguoi-dem.list': 'branchCode=CN01',
  'kiem-ke-ksnb.ksnb.tong-quan': 'from=2026-12-01&to=2026-12-19',
  'kiem-ke-ksnb.ksnb.giao-dich': 'branchCode=CN01&sku=MC-SKU-1&from=2026-12-01&to=2026-12-19',
  // [2026-12-27 08:30 PM khanhtd] NGHIEM-THU — NT-KHO-019: Trace 3 đọc theo chi nhánh / khoảng ngày, khuôn input bắt buộc (đóng góp)
  'trace3.warehouse.list': 'branchCode=CN01',
  'trace3.doc.list': 'dir=scan&from=2026-12-01&to=2026-12-31',
  'nhan-su.trich-truoc.goi-y': 'period=2026-01&branchCode=CN01', 'pos.chot-ngay.detail': 'branch=CN01&date=2026-10-05', // [2026-12-25 10:21 PM Johnny Chu - Chu Hoàng Anh] L1-10 — chốt ngày BH31: khuôn input bắt buộc cửa hàng và ngày
  'pos.chot-ngay-cua-hang.detail': 'branchCode=CN01&date=2026-10-05', // [2026-12-29 12:11 PM Johnny Chu - Chu Hoàng Anh] L2-02 — đường đọc BH31 của người đóng ngày
};

describe.skipIf(!targets.length)('Hợp đồng module SDK', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let viewer = '';
  const defs = new Map<string, ModuleDef>();

  beforeAll(async () => {
    ctx = await setupTenant();
    for (const m of targets) {
      await runModuleMigrations(m.key, path.join(m.dir, 'migrations'), { reads: (m.manifest.data as { reads?: string[] } | undefined)?.reads ?? [] });
      defs.set(m.key, await importSdkModule(m));
    }
    await asOwner((trx) => syncBundled('test:module-contract', trx));
    app = await buildApp();
    const u = await app.inject({ method: 'POST', url: '/api/v1/users', headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': 'mc-viewer' },
      payload: { email: 'xem-mc@ketoan.local', fullName: 'Người xem', role: 'staff', password: 'Xem@12345' } });
    expect(u.statusCode, u.body).toBe(201);
    viewer = (await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'xem-mc@ketoan.local', password: 'Xem@12345' } })).json().data.token;
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  for (const m of targets) {
    describe(m.key, () => {
      const key = m.key;
      const data = (m.manifest.data ?? {}) as { tables?: string[] };
      const perms = (m.manifest.permissions ?? []) as { key: string; roles?: string[] }[];

      it('C-1: bảng khai ở data.tables có trong schema mod_<key>, FORCE RLS, COMMENT bảng + mọi cột', async () => {
        const schema = moduleRoles(key).schema;
        for (const t of data.tables ?? []) {
          const r = await asOwner((trx) => sql<{ force: boolean; tcomment: string | null; missing: string[] }>`
            SELECT c.relforcerowsecurity AS force, obj_description(c.oid, 'pg_class') AS tcomment,
                   ARRAY(SELECT a.attname::text FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
                          AND col_description(c.oid, a.attnum) IS NULL AND a.attname NOT IN ('id')) AS missing
              FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = ${schema} AND c.relname = ${t}`.execute(trx));
          const row = r.rows[0];
          expect(row, `bảng ${schema}.${t} khai ở data.tables nhưng migration không tạo`).toBeDefined();
          expect(row!.force, `${schema}.${t}: thiếu FORCE ROW LEVEL SECURITY`).toBe(true);
          expect(row!.tcomment, `${schema}.${t}: thiếu COMMENT ON TABLE`).toBeTruthy();
          expect(row!.missing, `${schema}.${t}: cột thiếu COMMENT`).toEqual([]);
        }
      });

      it('C-2: action manifest = action defineModule; id và quyền mang tiền tố module', () => {
        const def = defs.get(key)!;
        const code = def.actions.map((a) => a.id).sort();
        expect(code).toEqual([...((m.manifest.actions as string[] | undefined) ?? [])].sort());
        for (const a of def.actions) expect(a.id.startsWith(`${key}.`), a.id).toBe(true);
        for (const s of def.subscribers) expect(s.id.startsWith(`${key}.`), s.id).toBe(true);
      });

      it('C-3: quyền mang tiền tố <key>:, vai trò hợp lệ; action ghi có idempotency', () => {
        const roles = new Set<string>(Object.values(ROLES));
        for (const p of perms) {
          expect(p.key.startsWith(`${key}:`), p.key).toBe(true);
          for (const r of p.roles ?? []) expect(roles.has(r), `${p.key}: vai trò ${r}`).toBe(true);
        }
        for (const a of defs.get(key)!.actions.filter((x) => x.effect === 'write')) {
          expect(['required', 'natural'], `${a.id}: action ghi cần idempotency required | natural`).toContain(a.idempotency);
          expect(a.permission.startsWith(`${key}:`) || a.permission.includes(':'), a.id).toBe(true);
        }
      });

      it('C-4: mọi action GET không tham số đường dẫn trả 200 cho chủ đơn vị', async () => {
        // [2026-12-10 10:50 PM Johnny Chu - Chu Hoàng Anh] TEST-C4-POS — bật công tắc tính năng của module (cùng cửa API cài đặt như NT-BH-106)
        for (const k of FEATURE_KEYS_ON[key] ?? []) {
          const s = await app.inject({ method: 'PUT', url: `/api/v1/settings/values/${k}`, headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `mc-feature-${k}` }, payload: { key: k, value: true } });
          expect(s.statusCode, `${k}: ${s.body}`).toBeLessThan(300);
        }
        const bad: string[] = []; // TEST-C4-POS — gom mọi action lỗi rồi báo một lần (trước đây dừng ở action đầu tiên, giấu các action sau)
        for (const a of defs.get(key)!.actions) {
          const h = a.expose.http;
          if (!h || h.method !== 'GET' || h.path.includes(':')) continue;
          // [2026-11-26 09:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-048: <key>.secrets.read (platform.secrets §6.2) chỉ cho khoá app — phiên người dùng, kể cả chủ đơn vị, luôn 403; test riêng ở secrets.test.ts (đóng góp)
          if (a.id === `${key}.secrets.read`) continue;
          const q = SAMPLE_QUERY[a.id]; // TEST-C4-POS
          const r = await app.inject({ method: 'GET', url: `/api/v1/m/${key}${h.path}${q ? `?${q}` : ''}`, headers: { authorization: `Bearer ${ctx.token}` } });
          if (r.statusCode !== 200) bad.push(`${a.id} → ${r.statusCode}: ${r.body.slice(0, 240)}`);
        }
        expect(bad).toEqual([]);
      });

      it('C-5: thành viên (staff) chưa giao vị trí không có quyền ghi của module → action ghi bị từ chối (FORBIDDEN, trước khi kiểm input)', async () => {
        // Quyền thật của phiên thành viên staff (registry quyền đã gộp roles của manifest), rồi chạy action qua runtime: runtime xét quyền
        // trước khi kiểm input — không cần dựng body hợp lệ (qua HTTP, Fastify kiểm khuôn body trước nên body rỗng ra 400).
        const me = await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { authorization: `Bearer ${viewer}` } });
        const granted = new Set<string>(me.json().data.permissions);
        const tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
        const auth: AuthContext = { tenantId, actor: 'user:viewer', actorName: 'Người xem', kind: 'user', role: 'staff', permissions: granted as AuthContext['permissions'] };
        for (const a of defs.get(key)!.actions.filter((x) => x.effect === 'write')) {
          expect(granted.has(a.permission), `${a.id}: staff không được có quyền ghi ${a.permission}`).toBe(false);
          // [2026-12-29 09:00 AM Nguyễn Văn Thủy] HT12-CHUAN — action khai ghế (seat): lõi WSF-1 để cửa ghế quyết với người dùng, sau bước kiểm input; quyền
          //   thường vẫn chặn đường khoá API ⇒ kiểm C-5 qua khoá API cùng tập quyền (pos.online.seen, tra-cuu.ho-so.mo, trace3.batch.create) (đóng góp)
          const goi: AuthContext = a.seat ? { ...auth, kind: 'apikey' } : auth;
          await expect(runAction(a, {}, { auth: goi, requestId: `mc-${a.id}`, idempotencyKey: `mc-${a.id}` }), a.id).rejects.toMatchObject({ code: 'FORBIDDEN' });
        }
        for (const p of perms.filter((x) => x.roles?.includes('staff'))) expect(granted.has(p.key), `staff phải có ${p.key} (roles trong manifest)`).toBe(true);
      });
    });
  }
});
// [2026-12-13 01:17 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-7: đổi tên lệnh `bizcity ketoan …`
