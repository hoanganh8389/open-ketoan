// [2026-12-21 06:30 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: quy tắc mã hàng theo đơn vị (bizcity.item.code_rule) — segmented giữ luật cũ và bịt lỗ hổng mã tiền tố (D-MA-3); free giữ mã nguồn khi tạo mới (D-MA-2) (đóng góp)
/**
 * NT-KHO-018 · bản thiết kế quy tắc mã (docs/dac-ta-nghiep-vu/khong-gian-lam-viec/nt-kho-018-thiet-ke.md, mục "Kiểm bằng gì"):
 *   1. segmented: mã SP + 6 số dưới nhóm thường → ITEM-BLOCK-007 (trước đây lọt vì trùng dáng mã linh động).
 *   2. free: mã nguồn (SP…, OC…, VTTH-…, mã vạch 12 số, mã có "-1") tạo được dưới nhóm cấp 2; mã vạch 12 số không bị coi là mã biến thể.
 *   3. free: có khoảng trắng / trùng mã → vẫn chặn.
 *   4. free: nhóm cố định CCDC vẫn cấp mã linh động CCDC000001; nhóm thường không sinh mã (người dùng tự gõ).
 *   5. free → segmented: mặt hàng cũ vẫn sửa được.
 * Dữ liệu giả, không lấy từ tệp của đơn vị.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { closeDb } from '../src/db/client.js';

const KEY = 'bizcity.item.code_rule';
let t: TestCtx;

const datQuyTac = async (value: 'segmented' | 'free') => {
  const r = await call(t, 'PUT', `/api/v1/settings/values/${KEY}`, { value, validFrom: '2020-01-01', reason: `Kiểm thử NT-KHO-018 (${value})` });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
};
const taoHang = (sku: string, over: Record<string, unknown> = {}) =>
  call(t, 'PUT', `/api/v1/catalog/products/${encodeURIComponent(sku)}?new=1`, { name: `Hàng thử ${sku}`, unit: 'Kg', groupCode: 'RAU-LA', units: [{ unit: 'Kg', ratio: 1, isDefault: true, isPurchaseDefault: true }], ...over });

beforeAll(async () => {
  t = await setupTenant();
  // Cây 2 cấp như tệp tồn bán lẻ: Hàng hoá → Rau ăn lá.
  for (const [code, name, parentCode, skuCode] of [['HH', 'Hàng hoá', null, '90'], ['RAU-LA', 'Rau ăn lá', 'HH', '001']] as const) {
    const r = await call(t, 'PUT', `/api/v1/item-classes/group/${code}?new=1`, parentCode ? { name, parentCode, skuCode } : { name, skuCode });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  }
}, 120_000);
afterAll(async () => { await t?.app.close(); await closeDb(); });

describe('NT-KHO-018 · quy tắc mã hàng theo đơn vị', () => {
  it('mặc định segmented: GET code-rule trả segmented; mã SP + 6 số dưới nhóm thường bị chặn ITEM-BLOCK-007 (D-MA-3)', async () => {
    expect((await call(t, 'GET', '/api/v1/catalog/code-rule')).body.data.rule).toBe('segmented');
    const r = await taoHang('SP900001');
    expect(r.status).not.toBe(200);
    expect(JSON.stringify(r.body)).toContain('ITEM-BLOCK-007');
  });

  it('free: mã nguồn tạo được dưới nhóm cấp 2; mã vạch 12 số không thành mã biến thể', async () => {
    await datQuyTac('free');
    expect((await call(t, 'GET', '/api/v1/catalog/code-rule')).body.data.rule).toBe('free');
    for (const sku of ['SP900002', 'OC0000099', 'VTTH-000099', '099900016700', '4900000000001-1']) {
      const r = await taoHang(sku);
      expect(r.status, `${sku}: ${JSON.stringify(r.body)}`).toBe(200);
    }
    const p = await call(t, 'GET', '/api/v1/catalog/products/099900016700');
    expect(p.body.data.groupCode).toBe('RAU-LA');
  });

  it('free: khoảng trắng và trùng mã vẫn chặn', async () => {
    expect((await taoHang('SP 900003')).status).not.toBe(200);
    expect((await taoHang('SP900002')).status).not.toBe(200);
  });

  it('free: nhóm cố định CCDC vẫn cấp mã linh động; nhóm thường không sinh mã', async () => {
    const nhom = (await call(t, 'GET', '/api/v1/item-classes/group')).body.data as { code: string; role?: string | null }[];
    const ccdc = nhom.find((c) => c.role === 'tool');
    expect(ccdc).toBeTruthy();
    const a = await call(t, 'GET', `/api/v1/catalog/next-sku?groupCode=${encodeURIComponent(ccdc!.code)}`);
    expect(a.body.data.sku).toMatch(/^CCDC[0-9]{6}$/);
    const b = await call(t, 'GET', '/api/v1/catalog/next-sku?groupCode=RAU-LA');
    expect(b.body.data).toMatchObject({ sku: '', free: true });
  });

  it('free → segmented: mặt hàng đã tạo vẫn sửa tên được', async () => {
    await datQuyTac('segmented');
    const r = await call(t, 'PUT', '/api/v1/catalog/products/SP900002', { name: 'Hàng thử đổi tên' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  });
});
