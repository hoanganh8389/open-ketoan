// [2026-12-26 07:00 PM Johnny Chu - Chu Hoàng Anh] L1-C26 — kết ca, đóng ngày, khoá kỳ là ba việc riêng (BL-30), chạy trên API thật
// [2026-12-26 08:15 PM Johnny Chu - Chu Hoàng Anh] BL-08-NOI — đóng ngày đi đường hội tụ: nghĩa vụ lõi pos.close-day (nguồn POS thật) ký ⇒ Kernel đóng ngày; bỏ [lỗ còn]
/**
 * L1-C26 "Kết ca, đóng ngày và khoá kỳ là ba việc riêng: kết ca đủ các ca không tự đóng ngày; đóng ngày không khoá kỳ;
 * khoá kỳ không đánh dấu ngày đã đóng".
 *   - Kết ca: máy bán POS thật (`/api/v1/m/pos/shifts/open` → `/shifts/close`), không còn ca mở.
 *   - Đóng ngày: đường hội tụ (BL-30-HOI-TU-LANE-2 §2): nghĩa vụ lõi `pos.close-day` của module POS kiểm ca thật của ngày, cửa hàng
 *     trưởng ký, lõi phát `core.duty.signed` qua outbox thật, subscriber Kernel đóng Store Day (phạm vi thật `posStoreDayScope`).
 *     Không nguồn mẫu, không phát hiện mẫu. Đường đóng trực tiếp của BL-30 (`dong-ngay/nguon.ts`) không dùng: L1-H3 gọn nó về nghĩa vụ.
 *   - Khoá kỳ: API kỳ kế toán thật (`PUT /api/v1/periods/locks`).
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerStoreDayScope } from '@ketoan/kernel';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { dispatchOnce } from '../src/core/events.js';
import { posStoreDayScope } from '../src/phan-he/ke-toan/dong-ngay/pham-vi.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { bill, chuanBi, tenantIdOf, view } from './bl-30-khung.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const POS_READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds', 'bizcity_read.cash_transfers'];
const M = '/api/v1/m/pos';
/** Ngày kinh doanh hôm nay của CN01 (mốc cắt mặc định 00:00, giờ Việt Nam). */
const HOM_NAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
/** Một ngày của kỳ sẽ khoá (tháng 9/2026), không có ca, không đóng ngày. */
const NGAY_KY_KHOA = '2026-09-15';

let A: TestCtx; let tenantA = '';
let cn01 = ''; let tokCht = '';
type R = { status: number; body: { data?: unknown; error?: unknown } };
const ok = <T>(r: R): T => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data as T; };
const asCht = (method: 'GET' | 'POST', url: string, payload?: unknown) => call(A, method, url, payload, { authorization: `Bearer ${tokCht}` }) as Promise<R>;
/** Giao sự kiện `core.duty.*` qua outbox thật tới subscriber Kernel (cùng cách bl-30-hoi-tu.test.ts). */
const giao = async () => { for (let i = 0; i < 10; i++) { const r = await dispatchOnce({ consumers: ['ke-toan.store-day-duty'], tenantId: tenantA, limit: 50 }); if (r.failed || r.dead) throw new Error(`giao lỗi: ${JSON.stringify(r)}`); if (!r.done) break; } };
const locksOf = async (tenant: string) => Number((await sql<{ n: string }>`SELECT count(*)::text AS n FROM period_locks WHERE tenant_id = ${tenant}`.execute(db)).rows[0]!.n);

beforeAll(async () => {
  registerStoreDayScope(posStoreDayScope);
  A = await setupTenant(); tenantA = await tenantIdOf(A); await chuanBi(A, tenantA);
  await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: POS_READS });
  await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:l1-c26', trx as never); });
  const w = await call(A, 'POST', '/api/v1/warehouses', { code: 'CN01-K1', branchCode: 'CN01', name: 'Kho CN01', isDefault: true });
  expect(w.status, JSON.stringify(w.body)).toBeLessThan(300);
  cn01 = String(ok<{ id: string; code: string }[]>(await call(A, 'GET', '/api/v1/branches') as R).find((b) => b.code === 'CN01')!.id);
  // Cửa hàng trưởng CN01: vai trò đơn vị `cua-hang-truong` gán tại chi nhánh (STORE-DAY §7 dòng 14), quyền ký `pos:close-day`.
  const role = ok<{ id: string }>(await call(A, 'POST', '/api/v1/roles', { code: 'cua-hang-truong', label: 'Cửa hàng trưởng', kind: 'job', baseRole: 'staff', reason: 'L1-C26 (thử)' }) as R);
  for (const permission of ['pos:close-day', 'pos:report']) expect((await call(A, 'POST', `/api/v1/roles/${role.id}/rules`, { permission, effect: 'allow', reason: 'L1-C26 (thử)' })).status).toBe(201);
  const u = ok<{ id: string }>(await call(A, 'POST', '/api/v1/users', { email: 'cht@l1-c26.local', fullName: 'cht', role: 'staff', password: 'CuaHang@12345' }) as R);
  expect((await call(A, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role.id, scopeType: 'branch', scopeId: cn01, reason: 'L1-C26 (thử)' })).status).toBe(201);
  // Cùng chỗ hở ba-g3-1-dong-ngay.test.ts đã báo: HT12 chỉ gán mục đích `operate`, lõi ký đòi `approve` ⇒ thêm dòng `approve` cùng vai, cùng chi nhánh.
  await db.transaction().execute(async (trx) => {
    await sql`SET LOCAL ROLE NONE`.execute(trx);
    await sql`INSERT INTO user_role_assignments (tenant_id, user_id, tenant_role_id, scope_type, scope_id, purpose, valid_from, reason, granted_by)
      SELECT tenant_id, user_id, tenant_role_id, scope_type, scope_id, 'approve', valid_from, 'L1-C26 (thử): mục đích ký', granted_by
        FROM user_role_assignments WHERE tenant_id = ${tenantA} AND user_id = ${u.id} AND purpose = 'operate' AND revoked_at IS NULL`.execute(trx);
  });
  tokCht = (await A.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: A.tenantCode, email: 'cht@l1-c26.local', password: 'CuaHang@12345' } })).json().data.token;
  expect(tokCht).toBeTruthy();
}, 120_000);
afterAll(async () => {
  registerStoreDayScope(undefined);
  await A?.app.close();
});

describe('L1-C26 kết ca, đóng ngày, khoá kỳ là ba việc riêng', () => {
  it('L1-C26 kết ca đủ các ca không tự đóng ngày; khoá kỳ không đánh dấu ngày đã đóng', async () => {
    const b = await call(A, 'POST', '/api/v1/documents', bill(2601, { date: HOM_NAY }));
    expect(b.status, JSON.stringify(b.body)).toBeLessThan(300);

    // kết ca: mở rồi chốt ca duy nhất của CN01 ⇒ không còn ca mở, nhưng ngày vẫn chưa đóng
    const mo = await call(A, 'POST', `${M}/shifts/open`, { openingCash: 0, branchCode: 'CN01' });
    expect(mo.status, JSON.stringify(mo.body)).toBe(201);
    const ket = await call(A, 'POST', `${M}/shifts/close`, { shiftId: mo.body.data.id, countedCash: 0, force: true });
    expect(ket.status, JSON.stringify(ket.body)).toBeLessThan(300);
    const conMo = await call(A, 'GET', `${M}/shifts/current?branch=CN01`);
    expect(JSON.stringify(conMo.body.data ?? null)).not.toContain(mo.body.data.id);
    const sauKetCa = await view(A, 'CN01', HOM_NAY);
    expect(sauKetCa.state).toBe('chua-dong');
    expect(sauKetCa.history.filter((d: { type: string }) => d.type === 'close')).toHaveLength(0);

    // khoá kỳ tháng 9: ngày của kỳ khoá KHÔNG thành đã đóng; ngày hôm nay cũng không đổi
    expect(await locksOf(tenantA)).toBe(0);
    const khoa = await call(A, 'PUT', '/api/v1/periods/locks', { year: 2026, month: 9, changes: [{ branchCode: 'CN01', docType: 'sale', locked: true }] });
    expect(khoa.status, JSON.stringify(khoa.body)).toBeLessThan(300);
    expect(await locksOf(tenantA)).toBeGreaterThan(0);
    const ngayKyKhoa = await view(A, 'CN01', NGAY_KY_KHOA);
    expect(ngayKyKhoa.state).toBe('chua-dong');
    expect(ngayKyKhoa.history.filter((d: { type: string }) => d.type === 'close')).toHaveLength(0);
    expect((await view(A, 'CN01', HOM_NAY)).state).toBe('chua-dong');
  });

  it('L1-C26 đóng ngày không khoá kỳ: cửa hàng trưởng ký nghĩa vụ đóng ngày trên ca thật ⇒ Kernel ghi ngày đã đóng, số dòng khoá kỳ không đổi', async () => {
    const before = await locksOf(tenantA);
    expect((await call(A, 'PUT', '/api/v1/settings/values/bizcity.pos.close_day_enabled', { value: true, reason: 'L1-C26 (thử)' })).status).toBeLessThan(300);
    ok(await call(A, 'POST', '/api/v1/workspace/duties/sync', { businessDate: HOM_NAY }) as R);
    const duty = (await sql<{ id: string }>`SELECT id::text AS id FROM workspace_duties WHERE tenant_id = ${tenantA} AND duty_type = 'pos.close-day'
      AND business_date = ${HOM_NAY} AND place_type = 'branch' AND place_id = ${cn01}`.execute(db)).rows[0]?.id ?? '';
    expect(duty).not.toBe('');
    const w = ok<{ seats: { id: string; place: { type: string; id?: string } }[] }>(await asCht('GET', '/api/v1/workspace'));
    const seat = w.seats.find((x) => x.place.type === 'branch' && x.place.id === cn01)?.id ?? '';
    const run = ok<{ run: { revision: number; check: { result: string; sources: { key: string; state: string }[] } } }>(await asCht('POST', `/api/v1/workspace/duties/${duty}/check`, { seat })).run;
    expect(run.check.result).toBe('match');
    expect(run.check.sources.find((x) => x.key === 'pos.shifts')?.state).toBe('complete');
    ok(await asCht('POST', `/api/v1/workspace/duties/${duty}/sign`, { seat, revision: run.revision }));
    await giao();
    const v = await view(A, 'CN01', HOM_NAY);
    expect(v.state).toBe('da-dong');
    expect(v.history.filter((d: { type: string; via?: string }) => d.type === 'close' && d.via === 'pos.close-day')).toHaveLength(1);
    expect(await locksOf(tenantA)).toBe(before);
    // kỳ tháng của hôm nay vẫn mở cho mọi loại chứng từ của CN01
    const thang = Number(HOM_NAY.slice(5, 7)), nam = Number(HOM_NAY.slice(0, 4));
    const kl = (await sql<{ n: string }>`SELECT count(*)::text AS n FROM period_locks l JOIN fiscal_periods p ON p.id = l.period_id WHERE l.tenant_id = ${tenantA} AND p.year = ${nam} AND p.month = ${thang}`.execute(db)).rows[0]!.n;
    expect(Number(kl)).toBe(0);
  });
});
