// [2026-12-27 02:40 PM Johnny Chu - Chu Hoàng Anh] BL-01 — UAT34 qua API + CSDL thật (trước chỉ có test thuần ở apps/web/src/layout/rail/bl-01-nguon-viec.test.ts); lane 1 làm thay lane 4 theo lệnh chủ 27/12
/**
 * UAT34 (FR34): thanh việc không được biến "thiếu quyền" hay "thiếu dữ liệu" thành "hết việc". Phần màn (câu chữ, không hiện số 0) có test
 * thuần ở web; ở đây kiểm phần máy chủ mà màn dựa vào, đúng các nguồn thanh việc đọc (apps/web/src/layout/rail/useViec.ts):
 *   Dũng  phân công Kế toán tổng hợp có hiệu lực từ ngày mai ⇒ hôm nay chưa có phân công hiệu lực: mọi nguồn trả 403, không trả 200 rỗng.
 *         Giao thêm một phân công có hiệu lực ngay ⇒ cùng các nguồn trả 200 (403 trước đó là do phân công, không phải do nguồn hỏng).
 *   Mai   Giám đốc chi nhánh: nguồn ca bán (GET /api/v1/m/pos/data-completeness) nêu CH Tam Dương chưa gửi ca, kèm lần gửi cuối; không ghi 0.
 * Dữ liệu giả: CN01 mở và chốt ca một đơn hôm nay; CH07 "CH Tam Dương" từng bán (ca cũ 3 ngày trước, đặt thẳng vào bảng vì API máy bán
 * không mở ca lùi ngày), hôm nay im lặng.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds', 'bizcity_read.cash_transfers'];
const M = '/api/v1/m/pos';
const SKU = 'SUA330';
const D = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
/** Thanh việc chỉ đọc nguồn khi có quyền này (useViec.ts: coQuyen = can('documents:read')); không có thì hiện câu thiếu quyền. */
const QUYEN_THANH_VIEC = 'documents:read';
/** Nguồn chung của đơn vị mà thanh việc đọc. Hàng việc cá nhân (/queue/mine) chỉ chứa việc của chính người hỏi nên không gác quyền. */
const NGUON = ['/api/v1/purchase/todo', '/api/v1/alerts'];
const MK = 'NguonViec@12345';

type R = { status: number; body: { data?: unknown; error?: { code?: string; message?: string } } };
let C: TestCtx; let tenant = ''; let seq = 0;
const uid: Record<string, string> = {};
const gan: Record<string, string> = {};
const tok: Record<string, string> = {};
const ok = <T>(r: R): T => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data as T; };
const uuid = () => `0193a1b2-0000-7000-8000-${String(3_400_000 + ++seq).padStart(12, '0')}`;
const as = (who: string, url: string) => call(C, 'GET', url, undefined, { authorization: `Bearer ${tok[who]}` }) as Promise<R>;
const quyen = async (who: string) => ok<{ permissions: string[] }>(await as(who, '/api/v1/auth/me')).permissions;

async function nguoi(key: string, ten: string, viTri: string, scope: { type: 'tenant' | 'branch'; id?: string }, extra: Record<string, unknown> = {}) {
  const email = `${key}.uat34@example.test`;
  const u = ok<{ id: string }>(await call(C, 'POST', '/api/v1/users', { email, fullName: ten, role: 'staff', password: MK }) as R);
  uid[key] = String(u.id);
  const g = await ganViTri(C, uid[key]!, viTri, scope, extra);
  expect(g.status, JSON.stringify(g.body).slice(0, 400)).toBeLessThan(300);
  gan[key] = String(g.body.data.id);
  tok[key] = (await C.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: C.tenantCode, email, password: MK } })).json().data.token;
}

beforeAll(async () => {
  C = await setupTenant();
  tenant = (await sql<{ id: string }>`SELECT id::text AS id FROM tenants WHERE code = ${C.tenantCode}`.execute(db)).rows[0]!.id;
  await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
  await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:bl-01-uat34', trx as never); });
  ok(await call(C, 'POST', '/api/v1/branches', { code: 'CH07', name: 'CH Tam Dương' }) as R);
  for (const code of ['CN01', 'CH07']) {
    const w = await call(C, 'POST', '/api/v1/warehouses', { code: `${code}-K1`, branchCode: code, name: `Kho ${code}`, isDefault: true });
    expect([201, 200, 409]).toContain(w.status);
  }
  expect((await call(C, 'PUT', '/api/v1/products', { products: [{ sku: SKU, name: 'Sữa 330', unit: 'Hộp' }] })).status).toBeLessThan(300);
  expect((await call(C, 'PUT', `/api/v1/products/${SKU}`, { taxOutCode: 'R08' })).status).toBe(200);
  await nhapTon(C, 'CN01', [[SKU, 10, 'Hộp']]);
  await khaiGia(tenant, [[SKU, 'Hộp', 330_000]]);
  const mo = ok<{ id: string }>(await call(C, 'POST', `${M}/shifts/open`, { openingCash: 1_000_000, branchCode: 'CN01' }) as R);
  expect((await call(C, 'POST', `${M}/orders`, {
    id: uuid(), branchCode: 'CN01', businessDate: D, shiftId: `ngay-${D}`, exportReasonCode: 'XBA', customer: { retail: true },
    lines: [{ lineId: 'l1', productId: SKU, sku: SKU, unitName: 'Hộp', unitQty: 1, clientUnitPrice: 330_000 }],
    promotionSelections: [], payment: { mode: 'cash', cashGiven: 330_000 }, clientTotal: 330_000, coreVersion: '0.1.0', promotionsVersion: '',
  })).status).toBe(201);
  const hien = ok<{ expectedCash: number }>(await call(C, 'GET', `${M}/shifts/current?branch=CN01`) as R);
  ok(await call(C, 'POST', `${M}/shifts/close`, { shiftId: mo.id, countedCash: hien.expectedCash }) as R);
  await db.transaction().execute(async (trx) => {
    await sql`SET LOCAL ROLE NONE`.execute(trx);
    await sql`INSERT INTO mod_pos.shifts (tenant_id, shift_id, branch_code, status, opened_at, opened_by, opened_by_name, opening_cash, closed_at, closed_by, counted_cash, expected_cash, difference, report)
      VALUES (${tenant}, 'CH07-cu', 'CH07', 'closed', now() - interval '3 days', 'test', 'Thu ngân', 0, now() - interval '3 days' + interval '8 hours', 'test', 0, 0, 0, '{"total": 330000}')`.execute(trx);
  });
  const ngayMai = new Date(Date.now() + 86_400_000);
  await nguoi('dung', 'Dũng Kế Toán', VI_TRI.keToanTongHop, { type: 'tenant' }, { validFromAt: ngayMai.toISOString() });
  await nguoi('mai', 'Mai Giám Đốc', VI_TRI.gdcn, { type: 'tenant' });
}, 300_000);
afterAll(async () => { await C?.app.close(); });

describe('BL-01 nguồn việc thật — thiếu quyền, thiếu dữ liệu không thành hết việc (UAT34)', () => {
  it('UAT34 Dũng chưa có phân công hiệu lực: máy chủ không cấp quyền đọc của thanh việc (màn hiện câu thiếu quyền), mọi nguồn chung trả 403, không trả 200 với danh sách rỗng hay số 0', async () => {
    const roles = ok<{ assignments: { id: string; active: boolean }[] }>(await call(C, 'GET', `/api/v1/users/${uid.dung}/roles`) as R);
    expect(roles.assignments.find((a) => a.id === gan.dung)?.active).toBe(false);
    expect(await quyen('dung')).not.toContain(QUYEN_THANH_VIEC);
    for (const url of [...NGUON, `${M}/data-completeness?date=${D}`]) {
      const r = await as('dung', url);
      expect(r.status, `${url} ${JSON.stringify(r.body).slice(0, 300)}`).toBe(403);
      expect(r.body.data, url).toBeUndefined();
    }
  });

  it('UAT34 giao Dũng một phân công có hiệu lực ngay thì cùng các nguồn đọc được: 403 trước đó là do phân công, không phải nguồn hỏng', async () => {
    const g = await ganViTri(C, uid.dung!, VI_TRI.keToanTruong, { type: 'tenant' });
    expect(g.status, JSON.stringify(g.body).slice(0, 400)).toBeLessThan(300);
    expect(await quyen('dung')).toContain(QUYEN_THANH_VIEC);
    for (const url of NGUON) expect((await as('dung', url)).status, url).toBe(200);
  });

  it('UAT34 Mai thấy nguồn ca bán thiếu CH Tam Dương: nêu đúng cửa hàng, lần gửi cuối, "Chưa nhận" thay cho 0', async () => {
    const d = ok<{ expected: number; sent: number; missingCount: number; missing: { code: string; name: string }[];
      stores: { code: string; name: string; status: string; revenue: number | null; lastReceivedAt: string | null }[] }>(await as('mai', `${M}/data-completeness?date=${D}`));
    expect(d.missing.map((m) => m.name)).toEqual(['CH Tam Dương']);
    expect(d.missingCount).toBe(1);
    expect(d.sent).toBeGreaterThanOrEqual(1);
    const ch07 = d.stores.find((s) => s.code === 'CH07')!;
    expect(ch07.status).toBe('missing');
    expect(ch07.revenue).toBeNull();
    expect(ch07.lastReceivedAt).toBeTruthy();
    expect(new Date(ch07.lastReceivedAt!).getTime()).toBeLessThan(Date.now() - 2 * 86_400_000);
  });
});
