/**
 * [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — danh mục hàng hoá, dịch vụ (0222): nhóm cấp 1 cố định (Dịch vụ, CCDC, Chi phí trả trước, TSCĐ,
 *   TSCĐ vô hình) mã linh động; mã hàng = ghép tiền tố + 6 số; nhóm con tích linh động (không bắt buộc); mã biến thể "-đuôi";
 *   nhóm cố định không đổi / không xoá; nhập Excel tự cấp mã; mục đích mua theo nhóm (đóng góp)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let tid = '';
const ack = { warnAck: { reason: 'thử nhóm linh động', codes: ['ITEM-HINT-001', 'ITEM-HINT-003', 'ITEM-HINT-004', 'ITEM-HINT-005'] } };
const dvt = { units: [{ unit: 'Cái', ratio: 1, isDefault: true, isPurchaseDefault: true }] };
type Nhom = { code: string; name: string; parentCode: string | null; skuCode: string; flexibleCode: boolean; isFixed: boolean; groupRole: string | null; role: string | null; purchasePurposeCode: string | null };
let nhom: Record<string, Nhom> = {};

beforeAll(async () => {
  t = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
  const r = await call(t, 'GET', '/api/v1/item-classes/group');
  nhom = Object.fromEntries((r.body.data as Nhom[]).filter((x) => x.groupRole).map((x) => [x.groupRole!, x]));
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('Danh mục hàng hoá, dịch vụ — nhóm cố định, mã linh động', () => {
  it('gieo sẵn 5 nhóm cấp 1 cố định, mã linh động, có mục đích mua', () => {
    // [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — 0224: nhóm cố định trỏ 4 mục đích mới (đóng góp)
    expect(nhom['service']).toMatchObject({ name: 'Dịch vụ', skuCode: 'DV', flexibleCode: true, isFixed: true, purchasePurposeCode: 'MUA-DV-QL' });
    expect(nhom['tool']).toMatchObject({ skuCode: 'CCDC', isFixed: true });
    expect(nhom['prepaid']).toMatchObject({ skuCode: 'CPTT', purchasePurposeCode: 'MUA-CCDC' });
    expect(nhom['fixed_asset']).toMatchObject({ skuCode: 'TSCD', purchasePurposeCode: 'MUA-TSCD' });
    expect(nhom['intangible_asset']).toMatchObject({ skuCode: 'TSVH', purchasePurposeCode: 'MUA-TSCD' });
  });

  it('next-sku theo tiền tố; ghi mặt hàng; mã biến thể "-A" nhận mã cha; mục đích mua theo nhóm', async () => {
    const dv = nhom['service']!.code;
    const n = await call(t, 'GET', `/api/v1/catalog/next-sku?groupCode=${dv}`);
    expect(n.status, JSON.stringify(n.body)).toBe(200);
    expect(n.body.data.sku).toBe('DV000001');
    const p = await call(t, 'PUT', '/api/v1/catalog/products/DV000001?new=1', { name: 'Phí vận chuyển', groupCode: dv, noSale: true, ...dvt, ...ack });
    expect(p.status, JSON.stringify(p.body)).toBe(200);
    expect((await call(t, 'GET', `/api/v1/catalog/next-sku?groupCode=${dv}`)).body.data.sku).toBe('DV000002');
    const v = await call(t, 'PUT', '/api/v1/catalog/products/DV000001-A?new=1', { name: 'Phí vận chuyển A', groupCode: dv, noSale: true, ...dvt, ...ack });
    expect(v.status, JSON.stringify(v.body)).toBe(200);
    const r = await sql<{ parent_sku: string | null }>`SELECT parent_sku FROM products WHERE tenant_id = ${tid}::bigint AND sku = 'DV000001-A'`.execute(db);
    expect(r.rows[0]?.parent_sku).toBe('DV000001');
    const d = await call(t, 'GET', '/api/v1/catalog/products/DV000001');
    expect(d.body.data.purchasePurposeCode).toBe('MUA-DV-QL');
  });

  it('nhóm con tích linh động ghép tiền tố; không tích thì dùng tiền tố nhóm trên', async () => {
    const cc = nhom['tool']!.code;
    const vp = await call(t, 'PUT', '/api/v1/item-classes/group/CCDC-VP?new=1', { name: 'Văn phòng', parentCode: cc, skuCode: 'VP', flexibleCode: true, isActive: true });
    expect(vp.status, JSON.stringify(vp.body)).toBe(200);
    expect((await call(t, 'GET', '/api/v1/catalog/next-sku?groupCode=CCDC-VP')).body.data.sku).toBe('CCDCVP000001');
    const kho = await call(t, 'PUT', '/api/v1/item-classes/group/CCDC-KHO?new=1', { name: 'Kho bãi', parentCode: cc, skuCode: '', isActive: true });
    expect(kho.status, JSON.stringify(kho.body)).toBe(200);
    expect((await call(t, 'GET', '/api/v1/catalog/next-sku?groupCode=CCDC-KHO')).body.data.sku).toBe('CCDC000001');
    const sai = await call(t, 'PUT', '/api/v1/item-classes/group/CCDC-X?new=1', { name: 'Sai mã', parentCode: cc, skuCode: '12', flexibleCode: true, isActive: true });
    expect(sai.status).toBe(400);
  });

  it('nhóm cố định: không đổi tên, không xoá; sửa ghi chú / mục đích được', async () => {
    const g = nhom['fixed_asset']!;
    const doi = await call(t, 'PUT', `/api/v1/item-classes/group/${g.code}`, { name: 'Tài sản khác', parentCode: g.parentCode ?? undefined, skuCode: g.skuCode, flexibleCode: true, isActive: true });
    expect(doi.status).toBe(400);
    const md = await call(t, 'PUT', `/api/v1/item-classes/group/${g.code}`, { name: g.name, parentCode: g.parentCode ?? undefined, skuCode: g.skuCode, flexibleCode: true, isActive: true, note: 'ghi chú', purchasePurposeCode: 'MUA-TSCD' });
    expect(md.status, JSON.stringify(md.body)).toBe(200);
    const x = await call(t, 'POST', '/api/v1/catalog-trash/trash', { catalog: 'item-classes.group', keys: [g.code] });
    expect(x.status, JSON.stringify(x.body)).toBe(200);
    expect(x.body.data.done).toBe(0);
    expect(JSON.stringify(x.body.data.skipped)).toContain('cố định');
  });

  it('nhập Excel: nhóm linh động để trống mã → tự cấp; chỉ ghi Ngành = nhóm cấp 1 cũng được; hàng hoá thiếu nhóm → lỗi', async () => {
    const r = await call(t, 'POST', '/api/v1/catalog/products/import', { dryRun: false, rows: [
      { row: 2, sku: '', name: 'Phí lắp đặt', unit: 'Lần', groupCode: 'Dịch vụ' },
      { row: 3, sku: '', name: 'Ghế xoay', unit: 'Cái', groupCode: 'Văn phòng' },
      { row: 4, sku: '', name: 'Phần mềm kế toán', unit: 'Bộ', industryCode: 'TSCĐ vô hình' },
      { row: 5, sku: '100999001', name: 'Sữa không nhóm', unit: 'Hộp' },
    ] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const rows = r.body.data.rows as { row: number; sku: string; action: string; errors: string[] }[];
    expect(rows.find((x) => x.row === 2), JSON.stringify(rows)).toMatchObject({ sku: 'DV000002', action: 'create' });
    expect(rows.find((x) => x.row === 3), JSON.stringify(rows)).toMatchObject({ sku: 'CCDCVP000001', action: 'create' });
    expect(rows.find((x) => x.row === 4), JSON.stringify(rows)).toMatchObject({ sku: 'TSVH000001', action: 'create' });
    expect(rows.find((x) => x.row === 5)?.action).toBe('error');
    expect(rows.find((x) => x.row === 5)?.errors.join(' ')).toContain('Nhóm hàng');
  });
});
