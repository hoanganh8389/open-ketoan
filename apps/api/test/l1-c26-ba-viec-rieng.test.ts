// [2026-12-26 07:00 PM Johnny Chu - Chu Hoàng Anh] L1-C26 — kết ca, đóng ngày, khoá kỳ là ba việc riêng (BL-30), chạy trên API thật
/**
 * L1-C26 "Kết ca, đóng ngày và khoá kỳ là ba việc riêng: kết ca đủ các ca không tự đóng ngày; đóng ngày không khoá kỳ;
 * khoá kỳ không đánh dấu ngày đã đóng".
 *   - Kết ca: máy bán POS thật (`/api/v1/m/pos/shifts/open` → `/shifts/close`), không còn ca mở.
 *   - Đóng ngày: Store Day của Kernel với phạm vi thật `posStoreDayScope` (không nguồn mẫu, không phát hiện mẫu). Chưa có nguồn thật
 *     (BL-08) thì Kernel không cho đóng ngày, nên phần "đóng ngày không khoá kỳ" là [lỗ còn].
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
import { posStoreDayScope } from '../src/phan-he/ke-toan/dong-ngay/pham-vi.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { bill, chuanBi, close, tenantIdOf, view } from './bl-30-khung.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const POS_READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds', 'bizcity_read.cash_transfers'];
const M = '/api/v1/m/pos';
/** Ngày kinh doanh hôm nay của CN01 (mốc cắt mặc định 00:00, giờ Việt Nam). */
const HOM_NAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
/** Một ngày của kỳ sẽ khoá (tháng 9/2026), không có ca, không đóng ngày. */
const NGAY_KY_KHOA = '2026-09-15';

let A: TestCtx; let tenantA = '';
const locksOf = async (tenant: string) => Number((await sql<{ n: string }>`SELECT count(*)::text AS n FROM period_locks WHERE tenant_id = ${tenant}`.execute(db)).rows[0]!.n);

beforeAll(async () => {
  registerStoreDayScope(posStoreDayScope);
  A = await setupTenant(); tenantA = await tenantIdOf(A); await chuanBi(A, tenantA);
  await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: POS_READS });
  await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:l1-c26', trx as never); });
  const w = await call(A, 'POST', '/api/v1/warehouses', { code: 'CN01-K1', branchCode: 'CN01', name: 'Kho CN01', isDefault: true });
  expect(w.status, JSON.stringify(w.body)).toBeLessThan(300);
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
    const conMo = await call(A, 'GET', `${M}/shifts/current?branchCode=CN01`);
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

  // [lỗ còn] tới khi có nguồn thật mức quầy × ca × hình thức (BL-08, lane 4): chưa ai đăng ký nguồn (dong-ngay/nguon.ts) nên Store Day
  // từ chối đóng SOURCE_MISSING "(không có lịch dự kiến)". Không đăng ký nguồn mẫu để ghi đạt (không mock). Có nguồn thật ⇒ ca này hỏng ⇒ đổi it.fails thành it.
  it.fails('L1-C26 [lỗ còn] đóng ngày không khoá kỳ (chờ nguồn thật BL-08 để đóng được ngày)', async () => {
    const v = await view(A, 'CN01', HOM_NAY);
    const before = await locksOf(tenantA);
    const dong = await close(A, v.rev, { date: HOM_NAY });
    expect(dong.status, JSON.stringify(dong.body)).toBe(200);
    expect((await view(A, 'CN01', HOM_NAY)).state).toBe('da-dong');
    expect(await locksOf(tenantA)).toBe(before);
  });
});
