// [2026-12-27 11:25 AM Johnny Chu - Chu Hoàng Anh] BL-15 — hồ sơ đơn vị theo ngày, xem trước ảnh hưởng, lịch đổi cơ cấu qua API thật: UAT25, UAT26, UAT27; luật 1–5, 7 của bl-15-thiet-ke.md
/**
 * PostgreSQL thật, dãy migration thật, không mock. Dữ liệu giả, theo tên trong đặc tả (van-hanh-chuoi.md UAT25–27).
 * Ngày tính theo hôm nay (giờ VN): D = mùng 1 tháng sau (luôn ở tương lai), D-1 = ngày cuối tháng này.
 * Cây: CTY (MST 0101234567) › PT Phú Thọ (MST …-001), VP Vĩnh Phúc (MST …-002); PT › TD Tam Dương, SD Sơn Dương; K1 kho tổng thuộc CTY; TH12 thuộc CTY.
 * Chạy như API thật: DB_SET_ROLE=ketoan_app (CI đặt sẵn).
 */
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, type Db } from '../src/db/client.js';
import { dongBoCoCau } from '../src/modules/co-cau/co-cau.js';
import { apLich } from '../src/modules/co-cau/lich-co-cau.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let owner: TestCtx;
let tenantId = '';
const ok = <T = any>(r: { status: number; body: any }): T => { expect(r.status, JSON.stringify(r.body).slice(0, 800)).toBeLessThan(300); return r.body.data as T; };
const homNay = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const [y, m] = homNay.split('-').map(Number) as [number, number];
const D = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`;
const truoc = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const sau = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const homQua = truoc(homNay);

const unit = (code: string, name: string, parentCode: string | null, extra: Record<string, unknown> = {}) => call(owner, 'POST', '/api/v1/co-cau/units', { code, name, parentCode: parentCode ?? '', ...extra });
const hoSo = async (code: string, ngay: string) => ok(await call(owner, 'GET', `/api/v1/co-cau/units/${code}/ho-so?ngay=${ngay}`));
const chaHienTai = async (code: string) => (ok<{ units: { code: string; parentCode: string | null }[] }>(await call(owner, 'GET', '/api/v1/co-cau'))).units.find((u) => u.code === code)?.parentCode;
const lich = async (code?: string) => ok<{ rows: { code: string; loai: string; validFrom: string; moi: string | null; cu: string | null }[] }>(await call(owner, 'GET', `/api/v1/co-cau/lich${code ? `?code=${code}` : ''}`)).rows;
const ap = (ngay: string) => db.transaction().execute((trx) => apLich(trx as unknown as Db, tenantId, ngay, dongBoCoCau));

async function nguoiVung(email: string, ten: string, vung: string) {
  const u = ok<{ id: string }>(await call(owner, 'POST', '/api/v1/users', { email, fullName: ten, role: 'staff', password: 'Pass@12345' }));
  const role = ok<{ id: string }>(await call(owner, 'POST', '/api/v1/roles', { code: email.split('@')[0]!.replace(/\W/g, '_'), label: ten, kind: 'job', baseRole: 'staff', reason: 'BL-15' })).id;
  ok(await call(owner, 'POST', `/api/v1/roles/${role}/rules`, { permission: 'catalog:read', effect: 'allow', reason: 'BL-15' }));
  const id = (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = ${vung}`.execute(db)).rows[0]!.id;
  ok(await call(owner, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role, scopeType: 'org_unit', scopeId: id, reason: 'BL-15' }));
  return u.id;
}

let quanLyPT = ''; let quanLyVP = '';
beforeAll(async () => {
  owner = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', owner.tenantCode).executeTakeFirstOrThrow()).id);
  ok(await unit('CTY', 'Công ty', null, { taxCode: '0101234567', levelLabel: 'Công ty' }));
  ok(await unit('PT', 'Phú Thọ', 'CTY', { taxCode: '0101234567-001', levelLabel: 'Vùng' }));
  ok(await unit('VP', 'Vĩnh Phúc', 'CTY', { taxCode: '0101234567-002', levelLabel: 'Vùng' }));
  ok(await unit('TD', 'CH Tam Dương', 'PT', { levelLabel: 'Cửa hàng' }));
  ok(await unit('SD', 'CH Sơn Dương', 'PT', { levelLabel: 'Cửa hàng' }));
  ok(await unit('K1', 'Kho tổng', 'CTY', { levelLabel: 'Kho' }));
  ok(await unit('TH12', 'CH Thanh Hoá 12', 'CTY', { levelLabel: 'Cửa hàng' }));
  for (const [c, b] of [['K1-1', 'K1'], ['SD-1', 'SD']]) ok(await call(owner, 'POST', '/api/v1/warehouses', { code: c, branchCode: b, name: c, isDefault: true }));
  ok(await call(owner, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'BL15-NM', branchCode: 'K1', docNo: 'BL15-NM', docDate: homNay, partner: { code: 'NCC-BL15', name: 'NCC thử' },
    lines: [{ lineKey: 'p', sku: 'SUA', name: 'Sữa hộp', unit: 'Hộp', qty: 50, amountBeforeTax: 500_000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 500_000, tax: 0, total: 500_000 },
  }));
  // 7 hộp đang đi K1 → Sơn Dương (đã xuất, chưa nhận).
  ok(await call(owner, 'POST', '/api/v1/kho/transfers', { docDate: homNay, fromBranchCode: 'K1', toBranchCode: 'SD', lines: [{ lineKey: 'a', sku: 'SUA', name: 'Sữa hộp', unit: 'Hộp', qty: 7 }] }));
  quanLyPT = await nguoiVung('ql.pt@ketoan.local', 'Quản lý vùng Phú Thọ', 'PT');
  quanLyVP = await nguoiVung('ql.vp@ketoan.local', 'Quản lý vùng Vĩnh Phúc', 'VP');
}, 300_000);
afterAll(async () => { await owner?.app.close(); });

describe('BL-15 — hồ sơ đơn vị theo ngày, xem trước ảnh hưởng khi đổi cấp (M02)', () => {
  it('UAT27 đơn vị chưa khai đơn vị công nợ nằm trong danh sách; khai xong thì rời danh sách và cặp nội bộ hết "chưa khai"', async () => {
    const ds = async () => ok<{ rows: { code: string; findings: string[] }[] }>(await call(owner, 'GET', `/api/v1/co-cau/internal-units?date=${D}`)).rows;
    expect((await ds()).find((r) => r.code === 'TH12')?.findings).toContain('not-declared');
    const cap = async () => (await sql<{ state: string; reason: string }>`
      SELECT c.state, c.reason FROM branches f, branches t, bizcity_internal_pair_classify(f.tenant_id, f.id, t.id, ${D}::date) c
       WHERE f.tenant_id = ${tenantId} AND f.code = 'K1' AND t.tenant_id = f.tenant_id AND t.code = 'TH12'`.execute(db)).rows[0]!;
    expect(await cap()).toMatchObject({ state: 'unresolved' });
    ok(await call(owner, 'PUT', '/api/v1/co-cau/internal-units', { validFrom: homNay, reason: 'Khai đơn vị công nợ BL-15', items: [{ branchCode: 'CTY', unitCode: 'CTY' }, { branchCode: 'PT', unitCode: 'PT' }, { branchCode: 'VP', unitCode: 'VP' }] }));
    // CN01 = chi nhánh gốc có sẵn của đơn vị thử (ngoài cây), không khai ở ca này.
    expect((await ds()).filter((r) => r.findings.includes('not-declared')).map((r) => r.code)).toEqual(['CN01']);
    expect(await cap()).toMatchObject({ state: 'same', reason: 'inherited/inherited' });
  });

  it('UAT25 CH Tam Dương: ngày D-1 thuộc Phú Thọ, ngày D thuộc Vĩnh Phúc — cây hiện tại giữ nguyên tới ngày D', async () => {
    const kq = ok(await call(owner, 'PATCH', '/api/v1/co-cau/units/TD', { parentCode: 'VP', validFrom: D }));
    expect(kq.lich).toEqual({ cha: D });
    expect(await chaHienTai('TD')).toBe('PT');                    // luật 3: chưa tới ngày, cây không đổi
    const h1 = await hoSo('TD', truoc(D));
    const h2 = await hoSo('TD', D);
    expect(h1.quanLy).toMatchObject({ ma: 'PT', canCu: 'khai-tai-don-vi' });
    expect(h2.quanLy).toMatchObject({ ma: 'VP', canCu: 'khai-tai-don-vi', tuNgay: D });
    // Bốn quan hệ nói rõ kế thừa từ đâu: công nợ và thuế theo cha tại ngày.
    expect(h1.congNo).toMatchObject({ ma: 'PT', canCu: 'ke-thua', tu: 'PT' });
    expect(h2.congNo).toMatchObject({ ma: 'VP', canCu: 'ke-thua', tu: 'VP' });
    expect(h1.thue).toMatchObject({ mst: '0101234567-001', canCu: 'ke-thua', tu: 'PT' });
    expect(h2.thue).toMatchObject({ mst: '0101234567-002', canCu: 'ke-thua', tu: 'VP' });
    expect(h2.giaVon.ghiChu).toContain('giá trị hiện tại');
    expect(await lich('TD')).toEqual([expect.objectContaining({ loai: 'cha', validFrom: D, moi: 'VP', cu: 'PT' })]);
  });

  it('luật 4: tới ngày D, lịch tự áp vào cây hiện tại; áp lại lần nữa như một', async () => {
    expect(await ap(truoc(D))).toEqual([]);                       // chưa tới ngày
    expect(await ap(D)).toEqual(['TD']);
    expect(await chaHienTai('TD')).toBe('VP');
    expect(await ap(D)).toEqual([]);
    expect(await ap(sau(D, 3))).toEqual([]);                      // máy chủ tắt qua ngày: lần sau không áp lại
    expect((await hoSo('TD', truoc(D))).quanLy.ma).toBe('PT');    // lịch sử theo ngày giữ nguyên
  });

  it('UAT26 đổi Sơn Dương sang Vĩnh Phúc: nêu người mất / thêm phạm vi và số hộp đang treo; ngày quá khứ bị từ chối', async () => {
    const a = ok(await call(owner, 'GET', `/api/v1/co-cau/units/SD/anh-huong?parentCode=VP&validFrom=${D}`));
    expect(a.quanLy).toEqual({ truoc: 'PT', sau: 'VP', doi: true });
    expect(a.matPhamVi.map((x: { userId: string; vung: string }) => [x.userId, x.vung])).toEqual([[quanLyPT, 'PT']]);
    expect(a.themPhamVi.map((x: { userId: string; vung: string }) => [x.userId, x.vung])).toEqual([[quanLyVP, 'VP']]);
    expect(a.hangDangDi).toEqual([expect.objectContaining({ tu: 'K1', den: 'SD', sku: 'SUA', donVi: 'Hộp', conLai: 7 })]);
    expect(a.congNo).toEqual({ truoc: 'PT', sau: 'VP', doi: true });
    expect(a.mst).toEqual({ truoc: '0101234567-001', sau: '0101234567-002', doi: true });
    expect(a.canhBao).toEqual([]);                                // mùng 1: không nhắc
    // Xem trước không ghi gì.
    expect(await chaHienTai('SD')).toBe('PT');
    expect(await lich('SD')).toEqual([]);
    // Ngày quá khứ bị từ chối ở xem trước và ở cả hai cửa lưu, không ghi gì.
    for (const r of [
      await call(owner, 'GET', `/api/v1/co-cau/units/SD/anh-huong?parentCode=VP&validFrom=${homQua}`),
      await call(owner, 'PATCH', '/api/v1/co-cau/units/SD', { parentCode: 'VP', validFrom: homQua }),
      await call(owner, 'PATCH', '/api/v1/branches/SD', { orgUnitCode: 'VP', validFrom: homQua }),
    ]) {
      expect(r.status).toBe(400);
      expect(JSON.stringify(r.body)).toContain('đã qua');
    }
    expect(await chaHienTai('SD')).toBe('PT');
    expect(await lich('SD')).toEqual([]);
  });

  it('luật 6 (chủ chốt 27/12: nhắc, không chặn): đổi giữa kỳ làm khác đơn vị công nợ / MST thì cảnh báo KT06-C08, vẫn lưu được', async () => {
    const giuaKy = sau(D, 1);
    const a = ok(await call(owner, 'GET', `/api/v1/co-cau/units/SD/anh-huong?parentCode=VP&validFrom=${giuaKy}`));
    expect(a.coChungTu).toBe(true);
    expect(a.canhBao.map((c: { ma: string }) => c.ma)).toEqual(['KT06-C08']);
    // Đơn vị chưa có chứng từ: không nhắc.
    expect(ok(await call(owner, 'GET', `/api/v1/co-cau/units/TH12/anh-huong?parentCode=VP&validFrom=${giuaKy}`)).canhBao).toEqual([]);
  });

  it('luật 5 + 7: cửa Chi nhánh lên lịch như DM16; đang có lịch thì phải huỷ trước; huỷ có nhật ký người huỷ', async () => {
    const r = ok(await call(owner, 'PATCH', '/api/v1/branches/SD', { orgUnitCode: 'VP', validFrom: D }));
    expect(r).toBeTruthy();
    expect(await chaHienTai('SD')).toBe('PT');
    expect(await lich('SD')).toEqual([expect.objectContaining({ loai: 'cha', validFrom: D, moi: 'VP' })]);
    // Đổi tiếp cùng quan hệ khi đang có lịch: từ chối, nêu lịch đang chờ.
    const lap = await call(owner, 'PATCH', '/api/v1/co-cau/units/SD', { parentCode: 'CTY', validFrom: sau(D, 31) });
    expect(lap.status).toBe(409);
    expect(JSON.stringify(lap.body)).toContain('Huỷ lịch');
    // Huỷ lịch: phiên bản tương lai bỏ, hồ sơ ngày D trở về Phú Thọ, nhật ký có người huỷ.
    ok(await call(owner, 'POST', '/api/v1/co-cau/lich/huy', { code: 'SD', loai: 'cha', validFrom: D }));
    expect(await lich('SD')).toEqual([]);
    expect((await hoSo('SD', D)).quanLy.ma).toBe('PT');
    const nk = ok<{ data: { code: string; huyLich?: string; nguoi: string } }[]>(await call(owner, 'GET', '/api/v1/co-cau/doi-cha?code=SD'));
    expect(nk.some((x) => x.data.huyLich === 'cha' && x.data.nguoi)).toBe(true);
    expect((await call(owner, 'POST', '/api/v1/co-cau/lich/huy', { code: 'SD', loai: 'cha', validFrom: D })).status).toBe(404);
  });

  it('luật 2: ngày hôm nay (hoặc bỏ trống) đổi ngay như cũ; MST tương lai chỉ ghi phiên bản', async () => {
    ok(await call(owner, 'PATCH', '/api/v1/co-cau/units/TH12', { parentCode: 'VP', validFrom: homNay }));
    expect(await chaHienTai('TH12')).toBe('VP');
    expect((await hoSo('TH12', homNay)).quanLy).toMatchObject({ ma: 'VP', tuNgay: homNay });
    const mst = ok(await call(owner, 'PATCH', '/api/v1/co-cau/units/TH12', { taxCode: '0101234567-012', validFrom: D }));
    expect(mst.lich).toEqual({ mst: D });
    expect((await hoSo('TH12', truoc(D))).thue).toMatchObject({ mst: '0101234567-002', canCu: 'ke-thua' });
    expect((await hoSo('TH12', D)).thue).toMatchObject({ mst: '0101234567-012', canCu: 'khai-tai-don-vi', tuNgay: D });
    expect((await sql<{ t: string }>`SELECT COALESCE(tax_code, '') AS t FROM branches WHERE tenant_id = ${tenantId} AND code = 'TH12'`.execute(db)).rows[0]!.t).toBe('');
    expect(await ap(D)).toEqual(['TH12']);
    expect((await sql<{ t: string }>`SELECT tax_code AS t FROM branches WHERE tenant_id = ${tenantId} AND code = 'TH12'`.execute(db)).rows[0]!.t).toBe('0101234567-012');
  });
});
