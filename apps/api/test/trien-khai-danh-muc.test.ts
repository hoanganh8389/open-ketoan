/**
 * [2026-12-23 11:30 PM Nguyễn Văn Thủy] TRIEN-KHAI-DM — công cụ triển khai danh mục: mật khẩu, cấp nhóm 5 cấp 2·2·2·2·2, nạp cây (xem trước / ghi / nạp lại),
 *   nạp mặt hàng (mã mới theo đủ các cấp, mã cũ vào Barcode, tên dài / trùng tự sửa, nạp lại bỏ qua), làm mới xoá vĩnh viễn (đóng góp)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let tid = '';
const MK = 'Thuy!@#'; // vitest.config.ts đặt CATALOG_WIPE_PASSWORD cho CSDL test
const cay = [
  { code: '10', name: 'Freshfood' }, { code: '1001', name: 'UltraFresh' }, { code: '100101', name: 'Rau, củ, quả' },
  { code: '10010101', name: 'Rau, củ' }, { code: '1001010101', name: 'Rau ăn lá' }, { code: '10010102', name: 'Trái cây' }, { code: '1001010201', name: 'Nho' },
  { code: '20', name: 'FMCG' }, { code: '2001', name: 'Bánh kẹo' }, { code: '200101', name: 'Bánh, kẹo' }, { code: '20010101', name: 'Bánh' }, { code: '2001010101', name: 'Bánh quy' },
];
const ten60 = 'Bàn chải đánh răng siêu mềm cho bé từ 2 tuổi trở lên loại cao cấp';
const hang = [
  { row: 2, oldSku: 'SP002521', barcode: '', name: 'Nho sữa đỏ', unit: 'Kg', groupCode: '1001010201' },
  { row: 3, oldSku: '4067796149500', barcode: '4067796149500', name: ten60, unit: 'Cái', groupCode: '2001010101' },
  { row: 4, oldSku: 'SP000111', barcode: '893000111', name: 'Nho sữa đỏ', unit: 'Kg', groupCode: '1001010201' },
  { row: 5, oldSku: 'SP000999', barcode: '', name: 'Cải ngọt', unit: 'Kg', groupCode: '1001' },
];

beforeAll(async () => {
  t = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('Triển khai danh mục hàng hoá', () => {
  it('sai mật khẩu bị chặn; đúng thì mở', async () => {
    expect((await call(t, 'POST', '/api/v1/catalog/deploy/unlock', { password: 'sai' })).status).toBe(403);
    expect((await call(t, 'POST', '/api/v1/catalog/deploy/unlock', { password: MK })).status).toBe(200);
  });

  it('cấp nhóm: mã hàng 10–12 số bị chặn; xem trước không ghi; ghi xong GET trả 5 cấp', async () => {
    const sai = await call(t, 'POST', '/api/v1/catalog/deploy/group-levels', { password: MK, lens: [2, 2, 2, 2], names: ['A', 'B', 'C', 'D'], apply: false });
    expect(sai.status).toBe(400);
    const body = { password: MK, lens: [2, 2, 2, 2, 2], names: ['Ngành hàng', 'Phân ngành', 'Nhóm hàng', 'Phân nhóm', 'Chủng loại'] };
    const xem = await call(t, 'POST', '/api/v1/catalog/deploy/group-levels', { ...body, apply: false });
    expect(xem.status, JSON.stringify(xem.body)).toBe(200);
    expect((await call(t, 'GET', '/api/v1/catalog/group-levels')).body.data.lens).toEqual([2, 3, 1]);
    expect((await call(t, 'POST', '/api/v1/catalog/deploy/group-levels', { ...body, apply: true })).status).toBe(200);
    expect((await call(t, 'GET', '/api/v1/catalog/group-levels')).body.data.lens).toEqual([2, 2, 2, 2, 2]);
  });

  it('nạp cây: xem trước liệt kê tạo mới; ghi; nạp lại chỉ đổi tên nút đổi tên', async () => {
    const xem = await call(t, 'POST', '/api/v1/catalog/deploy/tree', { password: MK, rows: cay, apply: false });
    expect(xem.status, JSON.stringify(xem.body)).toBe(200);
    expect(xem.body.data).toMatchObject({ taoMoi: cay.length, loi: 0 });
    expect((await call(t, 'POST', '/api/v1/catalog/deploy/tree', { password: MK, rows: cay, apply: true })).status).toBe(200);
    const g = await sql<{ code: string; parent_code: string; sku_code: string }>`SELECT code, parent_code, sku_code FROM item_classes WHERE tenant_id = ${tid}::bigint AND kind = 'group' AND code = 'N1001010101'`.execute(db);
    expect(g.rows[0]).toMatchObject({ parent_code: 'N10010101', sku_code: '01' });
    const lai = await call(t, 'POST', '/api/v1/catalog/deploy/tree', { password: MK, rows: cay.map((x) => (x.code === '20' ? { ...x, name: 'Hàng tiêu dùng' } : x)), apply: false });
    expect(lai.body.data).toMatchObject({ taoMoi: 0, doiTen: 1, giuNguyen: cay.length - 1 });
    const loi = await call(t, 'POST', '/api/v1/catalog/deploy/tree', { password: MK, rows: [{ code: '301', name: 'Sai độ dài' }], apply: false });
    expect(loi.body.data.loi).toBe(1);
  });

  it('nhóm thêm tay cấp 4 dùng 2 ký tự theo cài đặt', async () => {
    const ok = await call(t, 'PUT', '/api/v1/item-classes/group/9001?new=1', { name: 'Rau gia vị', parentCode: 'N100101', skuCode: '09', isActive: true });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    const sai = await call(t, 'PUT', '/api/v1/item-classes/group/9002?new=1', { name: 'Rau thơm', parentCode: 'N100101', skuCode: '1', isActive: true });
    expect(sai.status).toBe(400);
  });

  it('nạp mặt hàng: mã mới theo đủ các cấp, mã cũ vào Barcode, tên dài / trùng tự sửa, nhóm cấp 2 báo lỗi', async () => {
    const xem = await call(t, 'POST', '/api/v1/catalog/deploy/items', { password: MK, rows: hang, apply: false });
    expect(xem.status, JSON.stringify(xem.body)).toBe(200);
    expect(xem.body.data).toMatchObject({ taoMoi: 3, loi: 1 });
    const ghi = await call(t, 'POST', '/api/v1/catalog/deploy/items', { password: MK, rows: hang, apply: true });
    expect(ghi.body.data.taoMoi, JSON.stringify(ghi.body.data.rows)).toBe(3);
    const p = (await sql<{ sku: string; name: string; barcode: string }>`SELECT sku, name, barcode FROM products WHERE tenant_id = ${tid}::bigint AND sku LIKE '1001%' OR (tenant_id = ${tid}::bigint AND sku LIKE '2001%') ORDER BY sku`.execute(db)).rows;
    expect(p.map((x) => x.sku)).toEqual(['1001010201001', '1001010201002', '2001010101001']);
    expect(p[0]).toMatchObject({ name: 'Nho sữa đỏ', barcode: 'SP002521' });
    expect(p[1]).toMatchObject({ name: 'Nho sữa đỏ SP000111', barcode: '893000111/SP000111' });
    expect(p[2]!.name.length).toBeLessThanOrEqual(50);
    expect(p[2]!.barcode).toBe('4067796149500');
    const lai = await call(t, 'POST', '/api/v1/catalog/deploy/items', { password: MK, rows: hang, apply: false });
    expect(lai.body.data).toMatchObject({ taoMoi: 0, boQua: 3 });
  });

  it('5 cấp: mặt hàng phải chọn tới cấp 5 (nhóm cấp 4 báo lỗi)', async () => {
    const r = [{ row: 9, oldSku: 'SP777', barcode: '', name: 'Rau muống', unit: 'Bó', groupCode: '10010101' }];
    const x4 = await call(t, 'POST', '/api/v1/catalog/deploy/items', { password: MK, rows: r, apply: false });
    expect(x4.body.data.rows[0].ghiChu.join(' ')).toContain('cấp 5');
    const x5 = await call(t, 'POST', '/api/v1/catalog/deploy/items', { password: MK, rows: [{ ...r[0], groupCode: '1001010101' }], apply: false });
    expect(x5.body.data.taoMoi).toBe(1);
  });

  it('làm mới: xem trước đếm, ghi xoá vĩnh viễn mặt hàng, nhóm hàng, bảng nhận diện NCC', async () => {
    const xem = await call(t, 'POST', '/api/v1/catalog/deploy/purge', { password: MK, items: true, groups: true, aliases: true, apply: false });
    expect(xem.status, JSON.stringify(xem.body)).toBe(200);
    expect(xem.body.data.hangXoa).toBeGreaterThanOrEqual(3);
    expect(xem.body.data.nhomXoa).toBeGreaterThanOrEqual(cay.length);
    const ghi = await call(t, 'POST', '/api/v1/catalog/deploy/purge', { password: MK, items: true, groups: true, aliases: true, apply: true });
    expect(ghi.status, JSON.stringify(ghi.body)).toBe(200);
    const con = await sql<{ n: number }>`SELECT count(*)::int AS n FROM products WHERE tenant_id = ${tid}::bigint AND barcode LIKE '%SP0%'`.execute(db);
    expect(con.rows[0]!.n).toBe(0);
    const nhom = await sql<{ n: number }>`SELECT count(*)::int AS n FROM item_classes WHERE tenant_id = ${tid}::bigint AND kind = 'group' AND code LIKE 'N%'`.execute(db);
    expect(nhom.rows[0]!.n).toBe(0);
    // nạp lại từ đầu được (mã hàng cũ đã xoá vĩnh viễn — không bị chặn "mã không cấp lại")
    expect((await call(t, 'POST', '/api/v1/catalog/deploy/tree', { password: MK, rows: cay, apply: true })).status).toBe(200);
    const lai = await call(t, 'POST', '/api/v1/catalog/deploy/items', { password: MK, rows: hang.slice(0, 1), apply: true });
    expect(lai.body.data.taoMoi, JSON.stringify(lai.body.data.rows)).toBe(1);
  });
});
