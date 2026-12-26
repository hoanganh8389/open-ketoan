// [2026-12-26 03:50 PM Johnny Chu - Chu Hoàng Anh] GN-B — L1-C18: Store Day theo ngày kinh doanh của cửa hàng (mốc cắt), không chia theo ngày máy chủ
/**
 * L1-C18 "Store Day là bộ sổ × cửa hàng × ngày kinh doanh theo lịch của cửa hàng: ca 22:00 → 02:00 hôm sau thuộc một ngày theo mốc cắt
 * của cửa hàng, không bị chia theo ngày máy chủ".
 *   1. Phía Kernel (đạt): ngày chứng từ tính bằng hàm THẬT của L2-H9 (`businessDateAt`, mốc 04:00, giờ +07:00 cố định — chủ chốt 25/12);
 *      cả ca đêm vào Store Day ngày 14, ngày 15 trống. Kernel lấy ngày theo `docDate`, không tự suy theo giờ máy chủ.
 *   2. Phía POS (L2-H9-NOI, 26/12): mốc cắt chung `bizcity.pos.day_cutoff` + riêng từng cửa hàng `bizcity.pos.day_cutoff_by_shop`;
 *      máy bán nhận `businessDate` / `dayCutoff` của cửa hàng từ bootstrap; đổi mốc có lịch sử; mốc sai ⇒ lỗi rõ.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { registerStoreDayScope } from '@ketoan/kernel';
import { posStoreDayScope } from '../src/phan-he/ke-toan/dong-ngay/pham-vi.js';
import { businessDateAt } from '../../../modules/pos/api/domain/day-cutoff.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { bill, chuanBi, tenantIdOf, view } from './bl-30-khung.js';

let A: TestCtx; let tenantA = '';
/** Ca đêm của quầy Q09: 22:00 ngày 14 → 02:00 ngày 15 (giờ Việt Nam), mốc cắt 04:00. */
const CA_DEM = ['2026-10-14T22:00:00+07:00', '2026-10-14T23:45:00+07:00', '2026-10-15T01:30:00+07:00', '2026-10-15T02:00:00+07:00'];
const MOC = '04:00';
const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const POS_READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds', 'bizcity_read.cash_transfers'];

beforeAll(async () => {
  registerStoreDayScope(posStoreDayScope);
  A = await setupTenant(); tenantA = await tenantIdOf(A); await chuanBi(A, tenantA);
  // máy bán POS (L2-H9-NOI): khung dữ liệu module + kho mặc định của hai cửa hàng, như các test POS khác
  await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: POS_READS });
  await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:l1-c18', trx as never); });
  for (const b of ['CN01', 'CN02']) {
    const w = await call(A, 'POST', '/api/v1/warehouses', { code: `${b}-K1`, branchCode: b, name: `Kho ${b}`, isDefault: true });
    expect(w.status, JSON.stringify(w.body)).toBeLessThan(300);
  }
}, 120_000);
afterAll(async () => {
  registerStoreDayScope(undefined);
  await A?.app.close();
});

describe('L1-C18 ngày kinh doanh theo mốc cắt của cửa hàng', () => {
  it('L1-C18 ca 22:00 → 02:00 vào MỘT Store Day (ngày 14) theo mốc cắt 04:00; ngày 15 không có chứng từ nào của ca', async () => {
    const ngay = CA_DEM.map((t) => businessDateAt(t, MOC));
    expect(ngay).toEqual(['2026-10-14', '2026-10-14', '2026-10-14', '2026-10-14']);
    // không có mốc cắt (00:00) thì ca bị chia đôi theo ngày lịch — điều L1-C18 cấm
    expect(new Set(CA_DEM.map((t) => businessDateAt(t, '00:00')))).toEqual(new Set(['2026-10-14', '2026-10-15']));

    for (const [i, d] of ngay.entries()) {
      const r = await call(A, 'POST', '/api/v1/documents', bill(900 + i, { counter: 'Q09', shift: 'CA-DEM', date: d }));
      expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    }
    const ngay14 = await view(A, 'CN01', '2026-10-14');
    const ngay15 = await view(A, 'CN01', '2026-10-15');
    const cuaCa = (v: { docs: { pending: Array<{ docKey: string }> } }) => v.docs.pending.map((x) => x.docKey).filter((k) => /HD009\d\d$/.test(k)).sort();
    expect(cuaCa(ngay14)).toEqual(['pos:CN01:HD00900', 'pos:CN01:HD00901', 'pos:CN01:HD00902', 'pos:CN01:HD00903']);
    expect(cuaCa(ngay15)).toEqual([]);
    expect(tenantA).not.toBe('');
  });

  // [2026-12-26 05:50 PM Johnny Chu - Chu Hoàng Anh] L2-H9-NOI — POS đã nối: mốc cắt theo cửa hàng, máy bán nhận ngày kinh doanh từ bootstrap
  it('L1-C18 mốc cắt đặt riêng từng cửa hàng; máy bán nhận ngày kinh doanh theo mốc của cửa hàng mình; đổi mốc có lịch sử', async () => {
    const put = (key: string, value: unknown, reason: string) => call(A, 'PUT', `/api/v1/settings/values/${key}`, { value, reason });
    const boot = async (b: string) => {
      const t0 = Date.now(); const r = await call(A, 'GET', `/api/v1/m/pos/bootstrap?branch=${b}`); const t1 = Date.now();
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      const d = r.body.data as { businessDate: string; dayCutoff: string };
      expect([businessDateAt(t0, d.dayCutoff), businessDateAt(t1, d.dayCutoff)]).toContain(d.businessDate);
      return d;
    };
    // chưa đặt: mọi cửa hàng 00:00, ngày kinh doanh = ngày lịch giờ Việt Nam
    expect((await boot('CN01')).dayCutoff).toBe('00:00');

    expect((await put('bizcity.pos.day_cutoff_by_shop', ['CN01=23:59'], 'L1-C18 cửa hàng 01 cắt ngày 23:59')).status).toBeLessThan(300);
    const cn01 = await boot('CN01');
    const cn02 = await boot('CN02');
    expect(cn01.dayCutoff).toBe('23:59');
    expect(cn02.dayCutoff).toBe('00:00'); // cửa hàng khác giữ mốc chung
    // 23:59 ⇒ trước 23:59 là ngày hôm trước: hai cửa hàng cùng lúc ở hai ngày kinh doanh khác nhau (trừ đúng phút 23:59)
    const now = Date.now();
    if (businessDateAt(now, '00:00') !== businessDateAt(now, '23:59')) expect(cn01.businessDate < cn02.businessDate).toBe(true);

    // mốc chung + đổi mốc riêng: lịch sử giữ từng phiên bản
    expect((await put('bizcity.pos.day_cutoff', '04:00', 'L1-C18 mốc chung 04:00')).status).toBeLessThan(300);
    expect((await put('bizcity.pos.day_cutoff_by_shop', ['CN01=02:30'], 'L1-C18 đổi mốc cửa hàng 01')).status).toBeLessThan(300);
    expect((await boot('CN01')).dayCutoff).toBe('02:30');
    expect((await boot('CN02')).dayCutoff).toBe('04:00');
    const h = await call(A, 'GET', '/api/v1/settings/values/bizcity.pos.day_cutoff_by_shop/history');
    expect(h.status, JSON.stringify(h.body)).toBe(200);
    expect(JSON.stringify(h.body)).toContain('CN01=23:59');
    expect(JSON.stringify(h.body)).toContain('CN01=02:30');

    // mốc sai khuôn: máy bán của cửa hàng đó báo lỗi rõ, không lặng lẽ về 00:00
    expect((await put('bizcity.pos.day_cutoff_by_shop', ['CN01=25:00'], 'L1-C18 mốc sai')).status).toBeLessThan(300);
    const bad = await call(A, 'GET', '/api/v1/m/pos/bootstrap?branch=CN01');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
    expect(bad.body.error.message).toContain('Mốc cắt ngày của cửa hàng CN01');
    expect((await boot('CN02')).dayCutoff).toBe('04:00'); // cửa hàng khác không bị ảnh hưởng
  });
});
