// [2026-12-26 03:50 PM Johnny Chu - Chu Hoàng Anh] GN-B — L1-C18: Store Day theo ngày kinh doanh của cửa hàng (mốc cắt), không chia theo ngày máy chủ
/**
 * L1-C18 "Store Day là bộ sổ × cửa hàng × ngày kinh doanh theo lịch của cửa hàng: ca 22:00 → 02:00 hôm sau thuộc một ngày theo mốc cắt
 * của cửa hàng, không bị chia theo ngày máy chủ".
 *   1. Phía Kernel (đạt): ngày chứng từ tính bằng hàm THẬT của L2-H9 (`businessDateAt`, mốc 04:00, giờ +07:00 cố định — chủ chốt 25/12);
 *      cả ca đêm vào Store Day ngày 14, ngày 15 trống. Kernel lấy ngày theo `docDate`, không tự suy theo giờ máy chủ.
 *   2. Phía POS ([lỗ còn]): khoá `bizcity.pos.day_cutoff` chưa khai, POS chưa áp mốc cắt lúc lập chứng từ — `day-cutoff.ts` ghi "Chưa nối"
 *      (tệp đang ở dòng HT12-CHUAN + KHUNG-ERP). Khi nối xong ca này hỏng ⇒ đổi `it.fails` thành `it`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerStoreDayScope } from '@ketoan/kernel';
import { posStoreDayScope } from '../src/phan-he/ke-toan/dong-ngay/pham-vi.js';
import { businessDateAt } from '../../../modules/pos/api/domain/day-cutoff.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { bill, chuanBi, tenantIdOf, view } from './bl-30-khung.js';

let A: TestCtx; let tenantA = '';
/** Ca đêm của quầy Q09: 22:00 ngày 14 → 02:00 ngày 15 (giờ Việt Nam), mốc cắt 04:00. */
const CA_DEM = ['2026-10-14T22:00:00+07:00', '2026-10-14T23:45:00+07:00', '2026-10-15T01:30:00+07:00', '2026-10-15T02:00:00+07:00'];
const MOC = '04:00';

beforeAll(async () => {
  registerStoreDayScope(posStoreDayScope);
  A = await setupTenant(); tenantA = await tenantIdOf(A); await chuanBi(A, tenantA);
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

  // [lỗ còn] tới khi L2-H9 nối vào POS: khai khoá + áp lúc lập chứng từ (modules/pos/settings.registry.json, đường lập hoá đơn — dòng HT12-CHUAN + KHUNG-ERP)
  it.fails('L1-C18 [lỗ còn] mốc cắt đặt được theo chi nhánh qua cài đặt `bizcity.pos.day_cutoff` (L2-H9 chưa nối vào POS)', async () => {
    const r = await call(A, 'PUT', '/api/v1/settings/values/bizcity.pos.day_cutoff', { value: MOC, scope: 'branch', branchCode: 'CN01', reason: 'L1-C18' });
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    const g = await call(A, 'GET', '/api/v1/settings/values/bizcity.pos.day_cutoff?branchCode=CN01');
    expect(g.status).toBe(200);
    expect(JSON.stringify(g.body)).toContain(MOC);
  });
});
