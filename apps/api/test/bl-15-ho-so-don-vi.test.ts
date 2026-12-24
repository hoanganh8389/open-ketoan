// [2026-12-24 09:14 PM kiennt] BL-15 — hồ sơ đơn vị theo ngày, xem trước ảnh hưởng khi đổi cấp, lịch đổi cơ cấu (UAT25, UAT26, UAT27, KT06-C06) (đóng góp)
/**
 * Dữ liệu giả lập. Ngày tính từ hôm nay (giờ Việt Nam) để bộ test không phụ thuộc ngày chạy:
 *   F = mùng 1 tháng sau; G = 15 tháng sau. "Tới ngày" giả lập bằng cách lùi các phiên bản và lúc ghi của một đơn vị về trước.
 *   P  CTY ─ PT (điểm tính giá vốn) ─ TD, SD, KPT · VP (điểm tính giá vốn) ─ KVP
 *   N  đơn vị công nợ theo khai báo (mapping): T-PT ─ SD · T-VP ─ KVP · TH12 chưa khai
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { dispatchOnce, emitEvent } from '@bizcity/platform/core/events';
import { db } from '../src/db/client.js';
import { doiPhamVi } from '../src/modules/co-cau/anh-huong-doi-cap.js';
import { apLichDenHan, lyDoMungMot, type ThayDoi } from '../src/modules/co-cau/lich-co-cau.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

type R = { status: number; body: any };
interface T { ctx: TestCtx; id: string }
const KEY = 'bizcity.ke_toan.internal_unit_boundary';
const ok = <X = any>(r: R): X => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data as X; };
const posted = (r: R) => expect(r.body.data?.status, JSON.stringify(r.body).slice(0, 500)).toBe('posted');

const NAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const cong = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const thangSau = (d: string, ngay: number) => { const [y, m] = d.split('-').map(Number) as [number, number]; return new Date(Date.UTC(y, m, ngay)).toISOString().slice(0, 10); };
const F = thangSau(NAY, 1), G = thangSau(NAY, 15), HOM_QUA = cong(NAY, -1);
const vn = (d: string) => d.split('-').reverse().join('/');

async function tenant(): Promise<T> {
  const ctx = await setupTenant();
  return { ctx, id: String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id) };
}
const them = async (t: T, code: string, name: string, parentCode = '', extra: Record<string, unknown> = {}) => ok(await call(t.ctx, 'POST', '/api/v1/co-cau/units', { code, name, parentCode, ...extra }));
const doi = (t: T, code: string, body: Record<string, unknown>) => call(t.ctx, 'PATCH', `/api/v1/co-cau/units/${code}`, body) as Promise<R>;
const hoSo = async (t: T, code: string, date = NAY) => ok(await call(t.ctx, 'GET', `/api/v1/co-cau/ho-so?code=${code}&date=${date}`));
const xemTruoc = (t: T, code: string, parentCode: string, validFrom?: string) => call(t.ctx, 'GET', `/api/v1/co-cau/anh-huong?code=${code}&parentCode=${parentCode}${validFrom ? `&validFrom=${validFrom}` : ''}`) as Promise<R>;
const huy = (t: T, code: string, quanHe = 'cha') => call(t.ctx, 'POST', '/api/v1/co-cau/lich/huy', { code, quanHe }) as Promise<R>;
const lich = async (t: T) => ok<{ code: string; quanHe: string; tu: string | null; den: string | null; ngay: string }[]>(await call(t.ctx, 'GET', '/api/v1/co-cau/lich'));
const cay = async (t: T, code: string) => (await sql<{ cha: string | null; path: string; nhom: string | null; mst: string }>`
  SELECT p.code AS cha, b.unit_path AS path, a.code AS nhom, b.tax_code AS mst FROM branches b LEFT JOIN branches p ON p.id = b.unit_parent_id LEFT JOIN accounting_units a ON a.id = b.accounting_unit_id
   WHERE b.tenant_id = ${t.id}::bigint AND b.code = ${code}`.execute(db)).rows[0]!;
/** Ảnh mọi phiên bản và cây của đơn vị sử dụng: so trước – sau để biết có ghi gì không. */
const anh = async (t: T) => JSON.stringify((await sql`
  SELECT 'l' AS k, scope, ref_id::text AS r, parent_id::text AS v, valid_from::text AS f, valid_to::text AS e FROM org_link_versions WHERE tenant_id = ${t.id}::bigint
  UNION ALL SELECT 't', scope, ref_id::text, tax_id, valid_from::text, valid_to::text FROM tax_id_versions WHERE tenant_id = ${t.id}::bigint
  UNION ALL SELECT 'b', code, id::text, unit_parent_id::text, accounting_unit_id::text, unit_path || tax_code FROM branches WHERE tenant_id = ${t.id}::bigint ORDER BY 1, 2, 3, 5`.execute(db)).rows);
/** Giả lập thời gian trôi tới ngày hiệu lực `ngay`: lùi mọi phiên bản của đơn vị bấy nhiêu ngày. */
async function troiToi(t: T, code: string, ngay: string): Promise<void> {
  const n = Math.round((Date.parse(ngay) - Date.parse(NAY)) / 86_400_000);
  for (const bang of ['org_link_versions', 'tax_id_versions']) {
    const vs = (await sql<{ id: string }>`SELECT v.id::text FROM ${sql.table(bang)} v JOIN branches b ON b.id = v.ref_id WHERE v.tenant_id = ${t.id}::bigint AND b.code = ${code} AND v.scope IN ('unit_parent', 'branch') ORDER BY v.valid_from`.execute(db)).rows;
    for (const v of vs) {
      await sql`UPDATE ${sql.table(bang)} SET valid_from = CASE WHEN valid_from > '1900-01-01' THEN valid_from - ${n}::int ELSE valid_from END, valid_to = valid_to - ${n}::int,
        changed_at = changed_at - make_interval(days => ${n}::int) WHERE id = ${v.id}`.execute(db);
    }
  }
}
const chayViec = (t: T) => db.transaction().execute((trx) => apLichDenHan(trx, t.id));
const ban = (t: T, branchCode: string, key: string) => call(t.ctx, 'POST', '/api/v1/vouchers', { docType: 'payment', branchCode, docDate: NAY, description: key, lines: [{ debitAccount: '64211', creditAccount: '1111', amount: 1000, cashflowCode: '33' }] });

let P: T, N: T;
const bid: Record<string, string> = {};
const tok: Record<string, string> = {};
const as = (u: string, url: string) => call(P.ctx, 'GET', url, undefined, { authorization: `Bearer ${tok[u]}` }) as Promise<R>;

async function dungP(): Promise<void> {
  P = await tenant();
  await them(P, 'CTY', 'Công ty', '', { taxCode: '0312345678' });
  await them(P, 'PT', 'Phú Thọ', 'CTY'); await them(P, 'VP', 'Vĩnh Phúc', 'CTY');
  await sql`UPDATE branches SET own_cost_center = true WHERE tenant_id = ${P.id}::bigint AND code IN ('PT', 'VP')`.execute(db);
  for (const [c, n, cha] of [['TD', 'CH Tam Dương', 'PT'], ['SD', 'CH Sơn Dương', 'PT'], ['MOI', 'CH chưa mở bán', 'PT'], ['KPT', 'Kho Phú Thọ', 'PT'], ['KVP', 'Kho Vĩnh Phúc', 'VP']] as const) await them(P, c, n, cha);
  for (const b of ok<{ id: string; code: string }[]>(await call(P.ctx, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
  for (const c of ['KPT', 'SD', 'KVP']) ok(await call(P.ctx, 'POST', '/api/v1/warehouses', { code: `${c}-HH`, branchCode: c, name: `Kho ${c}`, isDefault: true }));
  posted(await call(P.ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'BL15-NM', docNo: 'BL15-NM', branchCode: 'KPT', docDate: NAY, partner: { code: 'NCC15', name: 'NCC' },
    lines: [{ lineKey: '1', sku: 'BL15', name: 'Sữa thử', unit: 'hộp', qty: 500, lotNo: 'L1', expDate: '2030-12-31', amountBeforeTax: 5_000_000, taxCode: 'V08', taxAmount: 0 }], totals: { beforeTax: 5_000_000, tax: 0, total: 5_000_000 },
  }));
  for (const c of ['TD', 'SD']) ok(await ban(P, c, `chi ${c}`));

  // Vai "Quản lý vùng" gán tại PT (An), tại VP (Bích), tại cả PT lẫn CTY (Cúc: không mất gì), thêm người chỉ xem ở TD (Dung).
  const vai = ok(await call(P.ctx, 'POST', '/api/v1/roles', { code: 'ql_vung', label: 'Quản lý vùng', kind: 'job', baseRole: 'staff', reason: 'Vai thử BL-15' }));
  for (const p of ['catalog:read', 'catalog:write', 'documents:read']) ok(await call(P.ctx, 'POST', `/api/v1/roles/${vai.id}/rules`, { permission: p, effect: 'allow', reason: 'Luật thử BL-15' }));
  for (const [k, ten, tai] of [['an', 'An Quản Lý PT', ['PT']], ['bich', 'Bích Quản Lý VP', ['VP']], ['cuc', 'Cúc Giám Sát', ['PT', 'CTY']]] as const) {
    const u = ok(await call(P.ctx, 'POST', '/api/v1/users', { email: `${k}@bl15.local`, fullName: ten, role: 'viewer', password: 'Bl15@12345' }));
    for (const c of tai) ok(await call(P.ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: vai.id, scopeType: 'org_unit', scopeId: bid[c], reason: `Gán tại ${c}` }));
    tok[k] = (await P.ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: P.ctx.tenantCode, email: `${k}@bl15.local`, password: 'Bl15@12345' } })).json().data.token;
  }
  ok(await call(P.ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn (test BL-15)' }));
}
async function dungN(): Promise<void> {
  N = await tenant();
  for (const [c, cha] of [['T-PT', ''], ['T-VP', ''], ['SD', 'T-PT'], ['KVP', 'T-VP'], ['TH12', '']] as const) await them(N, c, `Đơn vị ${c}`, cha);
  ok(await call(N.ctx, 'PUT', `/api/v1/settings/values/${KEY}`, { value: 'mapping', validFrom: '2026-01-01', reason: 'Kiểm thử BL-15' }));
}
beforeAll(async () => { await dungP(); await dungN(); }, 300_000);
afterAll(async () => { for (const t of [P, N]) await t?.ctx.app.close(); });

describe('BL-15 — luật thuần', () => {
  const td = (o: Partial<ThayDoi>): ThayDoi => ({ loai: 'nhom', code: 'SD', name: '', tu: 'A', den: 'B', coChungTu: true, ...o });
  it('đổi nhóm giá vốn, đơn vị công nợ, MST giữa tháng bị chặn; mùng 1, đơn vị chưa có chứng từ, khai lần đầu thì không', () => {
    expect(lyDoMungMot([td({})], '2027-01-15')).toContain('mùng 1');
    expect(lyDoMungMot([td({ loai: 'congNo' })], '2027-01-15')).toContain('đơn vị công nợ');
    expect(lyDoMungMot([td({ loai: 'mst' })], '2027-01-15')).toContain('mã số thuế');
    expect(lyDoMungMot([td({})], '2027-02-01')).toBeNull();
    expect(lyDoMungMot([td({ coChungTu: false })], '2027-01-15')).toBeNull();
    expect(lyDoMungMot([td({ loai: 'congNo', tu: null })], '2027-01-15')).toBeNull();
    expect(lyDoMungMot([td({ loai: 'nhom', tu: null })], '2027-01-15')).not.toBeNull();
    expect(lyDoMungMot([], '2027-01-15')).toBeNull();
  });
  it('người mất phạm vi: còn lần gán khác phủ thì không mất; vai khác thì vẫn mất', () => {
    const g = (user_id: string, vai: string, scope_type: string, scope_id: string | null) => ({ user_id, ten: user_id, vai, nhan: vai, scope_type, scope_id, tai: scope_id, han_che: false });
    const cu = new Set(['PT', 'CTY']), moi = new Set(['VP', 'CTY']);
    const ds = [g('an', 'ql', 'org_unit', 'PT'), g('bich', 'ql', 'org_unit', 'VP'), g('cuc', 'ql', 'org_unit', 'PT'), g('cuc', 'ql', 'org_unit', 'CTY'), g('dat', 'ql', 'org_unit', 'PT'), g('dat', 'xem', 'tenant', null), g('em', 'ql', 'org_unit', 'PT'), g('em', 'ql', 'branch', 'SD')];
    const kq = doiPhamVi(ds, cu, moi, ['SD']);
    expect(kq.mat.map((x) => x.ten)).toEqual(['an', 'dat']);
    expect(kq.them.map((x) => x.ten)).toEqual(['bich']);
  });
});

describe('BL-15 — xem trước ảnh hưởng (FR26)', () => {
  it('UAT26 đổi Sơn Dương sang Vĩnh Phúc: nêu đúng người mất, người thêm phạm vi, số hộp đang treo, nhóm giá vốn; không ghi gì', async () => {
    ok(await call(P.ctx, 'POST', '/api/v1/kho/transfers', { docDate: NAY, fromBranchCode: 'KPT', toBranchCode: 'SD', lines: [{ lineKey: 'a', sku: 'BL15', name: 'Sữa thử', unit: 'hộp', qty: 37 }] }));
    ok(await call(P.ctx, 'POST', '/api/v1/kho/transfers', { docDate: NAY, fromBranchCode: 'KPT', toBranchCode: 'KVP', lines: [{ lineKey: 'a', sku: 'BL15', name: 'Sữa thử', unit: 'hộp', qty: 9 }] }));
    const truoc = await anh(P);
    const a = ok(await xemTruoc(P, 'SD', 'VP', F));
    expect(await anh(P)).toBe(truoc);
    expect(a).toMatchObject({ code: 'SD', ngay: F, soDonVi: 1, chan: null, gioiHan: true });
    expect(a.matPhamVi.map((x: any) => [x.ten, x.tai])).toEqual([['An Quản Lý PT', 'Phú Thọ']]);
    expect(a.themPhamVi.map((x: any) => [x.ten, x.tai])).toEqual([['Bích Quản Lý VP', 'Vĩnh Phúc']]);
    expect(a.hangDangDi).toMatchObject({ soPhieu: 1, soLuong: 37 });
    expect(a.hangDangDi.ds[0]).toMatchObject({ tu: 'KPT', den: 'SD', soLuong: 37 });
    expect(a.viecMo.tong).toBe(1);
    expect(a.viecMo.ds[0]).toMatchObject({ action: 'Nhận hàng', branchCode: 'SD' });
    expect(a.thayDoi.map((x: any) => [x.loai, x.code])).toEqual([['nhom', 'SD']]);
  });

  it('UAT26 ngày hiệu lực đã qua bị từ chối ở cả ba đường: xem trước, Cơ cấu tổ chức, Chi nhánh; không ghi gì', async () => {
    const truoc = await anh(P);
    for (const r of [await xemTruoc(P, 'SD', 'VP', HOM_QUA), await doi(P, 'SD', { parentCode: 'VP', validFrom: HOM_QUA }), await doi(P, 'SD', { taxCode: '0312345678-009', validFrom: HOM_QUA }),
      await call(P.ctx, 'PATCH', '/api/v1/branches/SD', { orgUnitCode: 'VP', validFrom: HOM_QUA }) as R]) {
      expect(r.status, JSON.stringify(r.body)).toBe(400);
      expect(JSON.stringify(r.body)).toContain(`${vn(HOM_QUA)} đã qua`);
    }
    expect(await anh(P)).toBe(truoc);
  });

  it('chọn chính nó hoặc cấp dưới làm cha: từ chối', async () => {
    expect((await xemTruoc(P, 'PT', 'SD', F)).status).toBe(400);
    expect((await xemTruoc(P, 'PT', 'PT', F)).status).toBe(400);
    expect((await xemTruoc(P, 'KHONG-CO', 'PT', F)).status).toBe(404);
  });

  it('đổi khác nhóm giá vốn giữa tháng: đơn vị đã có chứng từ bị chặn, xem trước nêu cùng lý do; đơn vị chưa có chứng từ thì được', async () => {
    const x = ok(await xemTruoc(P, 'SD', 'VP', G));
    expect(x.chan).toContain('mùng 1');
    const r = await doi(P, 'SD', { parentCode: 'VP', validFrom: G });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain(x.chan);
    expect(ok(await xemTruoc(P, 'MOI', 'VP', G)).chan).toBeNull();
    expect(ok(await doi(P, 'MOI', { parentCode: 'VP', validFrom: G }))).toMatchObject({ code: 'MOI', lich: G });
    ok(await huy(P, 'MOI'));
  });

  it('người bị giới hạn chi nhánh: xem đơn vị ngoài phạm vi bị 403, lịch chỉ thấy phần của mình', async () => {
    expect((await as('an', `/api/v1/co-cau/ho-so?code=SD`)).status).toBe(200);
    for (const u of ['/api/v1/co-cau/ho-so?code=KVP', '/api/v1/co-cau/anh-huong?code=KVP&parentCode=PT']) expect((await as('an', u)).status, u).toBe(403);
  });
});

describe('BL-15 — hồ sơ theo ngày và lịch đổi (FR25)', () => {
  it('UAT25 Tam Dương: ngày cuối tháng thuộc Phú Thọ, từ mùng 1 thuộc Vĩnh Phúc; tới ngày mới đổi cây, quyền, nhóm giá vốn', async () => {
    const cu = await cay(P, 'TD');
    expect(ok(await doi(P, 'TD', { parentCode: 'VP', validFrom: F }))).toMatchObject({ code: 'TD', lich: F });
    expect(await cay(P, 'TD')).toEqual(cu);
    expect((await as('an', '/api/v1/co-cau/ho-so?code=TD')).status).toBe(200);
    expect((await as('bich', '/api/v1/co-cau/ho-so?code=TD')).status).toBe(403);

    const truoc = await hoSo(P, 'TD', cong(F, -1)), sau = await hoSo(P, 'TD', F);
    expect(truoc.quanLy).toMatchObject({ cha: { code: 'PT' }, den: cong(F, -1) });
    expect(sau.quanLy).toMatchObject({ cha: { code: 'VP' }, tu: F, den: null });
    expect(sau.duong.map((x: any) => x.code)).toEqual(['CTY', 'VP', 'TD']);
    expect(sau.giaVon).toMatchObject({ nguon: 'ke-thua', tuDonVi: { code: 'VP' }, duKien: true });
    expect((await hoSo(P, 'TD')).giaVon).toMatchObject({ tuDonVi: { code: 'PT' }, duKien: false, hienTai: false });
    expect(sau.thue).toMatchObject({ mst: '0312345678', nguon: 'ke-thua', tuDonVi: { code: 'CTY' } });
    expect(sau.congNo).toMatchObject({ donVi: null, nguon: 'chua-khai' });
    expect(sau.lich).toMatchObject([{ code: 'TD', quanHe: 'cha', tu: 'PT', den: 'VP', ngay: F }]);
    expect(await lich(P)).toMatchObject([{ code: 'TD', ngay: F }]);

    expect(await chayViec(P)).toBe(0);
    await troiToi(P, 'TD', F);
    expect(await chayViec(P)).toBe(1);
    const moi = await cay(P, 'TD');
    expect(moi).toMatchObject({ cha: 'VP', nhom: (await cay(P, 'KVP')).nhom });
    expect(moi.path).toContain('VP');
    expect(moi.nhom).not.toBe(cu.nhom);
    expect((await as('an', '/api/v1/co-cau/ho-so?code=TD')).status).toBe(403);
    expect((await as('bich', '/api/v1/co-cau/ho-so?code=TD')).status).toBe(200);
    const xong = await anh(P);
    expect(await chayViec(P)).toBe(0);
    expect(await anh(P)).toBe(xong);
    expect(await lich(P)).toEqual([]);
  });

  it('việc định kỳ core.co-cau-ap-lich đã đăng ký và áp lịch khi bộ phân phối giao tới', async () => {
    ok(await doi(P, 'MOI', { parentCode: 'VP', validFrom: F }));
    await troiToi(P, 'MOI', F);
    const viec = 'core.co-cau-ap-lich';
    await db.transaction().execute((trx) => emitEvent(trx as never, { tenantId: P.id, type: `${viec}.run-requested`, subject: 'clock', source: 'core', actor: { kind: 'system', id: 'core' }, data: {} }));
    await dispatchOnce({ tenantId: P.id, consumers: [viec], limit: 10 });
    expect((await cay(P, 'MOI')).cha).toBe('VP');
    ok(await doi(P, 'MOI', { parentCode: 'PT' }));
  });

  it('đang có lịch: đổi tiếp bị chặn tới khi huỷ; huỷ xong phiên bản cũ mở lại, huỷ lần hai báo không còn lịch', async () => {
    const truoc = await anh(P);
    ok(await doi(P, 'SD', { parentCode: 'VP', validFrom: F }));
    const r = await doi(P, 'SD', { parentCode: 'CTY', validFrom: thangSau(F, 1) });
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain(vn(F));
    expect(ok(await xemTruoc(P, 'SD', 'CTY', F)).chan).toContain('huỷ lịch');
    const xoa = await call(P.ctx, 'POST', '/api/v1/co-cau/delete', { key: 'u:VP', dryRun: true }) as R;
    expect(xoa.status).toBe(409);
    expect(ok(await huy(P, 'SD'))).toEqual({ code: 'SD', ngay: F });
    expect(await anh(P)).toBe(truoc);
    expect((await huy(P, 'SD')).status).toBe(409);
  });

  it('huỷ lịch theo nơi làm việc: người quản lý vùng khác bị 403 và lịch còn nguyên, người quản lý đúng vùng huỷ được', async () => {
    ok(await doi(P, 'SD', { parentCode: 'VP', validFrom: F }));
    const huyBoi = (u: string) => call(P.ctx, 'POST', '/api/v1/co-cau/lich/huy', { code: 'SD', quanHe: 'cha' }, { authorization: `Bearer ${tok[u]}` }) as Promise<R>;
    expect((await huyBoi('bich')).status).toBe(403);
    expect(await lich(P)).toMatchObject([{ code: 'SD' }]);
    expect(ok(await huyBoi('an'))).toEqual({ code: 'SD', ngay: F });
  });

  it('đổi hôm nay (ngày trống): có hiệu lực ngay, cả cấp dưới tính lại nhóm giá vốn', async () => {
    await them(P, 'CUM', 'Cụm thử', 'PT'); await them(P, 'CUM-1', 'CH trong cụm', 'CUM');
    const nhomPT = (await cay(P, 'CUM-1')).nhom;
    expect(ok(await doi(P, 'CUM', { parentCode: 'VP' }))).toMatchObject({ lich: null });
    const c = await cay(P, 'CUM-1');
    expect(c.nhom).toBe((await cay(P, 'KVP')).nhom);
    expect(c.nhom).not.toBe(nhomPT);
    expect(c.path).toContain('VP');
  });

  it('hai lịch chéo nhau thành vòng: lịch thứ hai bị từ chối', async () => {
    await them(P, 'V1', 'Vòng 1', 'CTY'); await them(P, 'V2', 'Vòng 2', 'CTY');
    ok(await doi(P, 'V1', { parentCode: 'V2', validFrom: F }));
    const r = await doi(P, 'V2', { parentCode: 'V1', validFrom: F });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('nằm trong chính nó');
    ok(await huy(P, 'V1'));
  });

  it('MST theo cùng luật: ngày tới chỉ lên lịch, tới ngày thì áp; đổi giữa tháng khi đã có chứng từ bị chặn', async () => {
    const M = '0312345678-001';
    expect((await doi(P, 'SD', { taxCode: M, validFrom: G })).status).toBe(400);
    expect(ok(await doi(P, 'SD', { taxCode: M, validFrom: F }))).toMatchObject({ lich: F });
    expect((await cay(P, 'SD')).mst).toBe('');
    expect((await hoSo(P, 'SD', cong(F, -1))).thue).toMatchObject({ mst: '0312345678', nguon: 'ke-thua' });
    expect((await hoSo(P, 'SD', F)).thue).toMatchObject({ mst: M, nguon: 'tai-cho', tu: F });
    await troiToi(P, 'SD', F);
    expect(await chayViec(P)).toBe(1);
    expect((await cay(P, 'SD')).mst).toBe(M);
    expect(await chayViec(P)).toBe(0);
  });

  it('đường Chi nhánh dùng cùng luật: ngày tới chỉ lên lịch, thấy và huỷ được ở Cơ cấu tổ chức', async () => {
    ok(await call(P.ctx, 'PATCH', '/api/v1/branches/KPT', { orgUnitCode: 'VP', validFrom: F }));
    expect((await cay(P, 'KPT')).cha).toBe('PT');
    expect(await lich(P)).toMatchObject([{ code: 'KPT', den: 'VP', ngay: F }]);
    ok(await huy(P, 'KPT'));
    const giua = await call(P.ctx, 'PATCH', '/api/v1/branches/KPT', { orgUnitCode: 'VP', validFrom: G }) as R;
    expect(giua.status).toBe(400);
    expect(JSON.stringify(giua.body)).toContain('mùng 1');
    ok(await call(P.ctx, 'PATCH', '/api/v1/branches/KPT', { name: 'Kho Phú Thọ 2', orgUnitCode: 'PT', validFrom: NAY }));
    expect(await lich(P)).toEqual([]);
  });
});

describe('BL-15 — đơn vị công nợ (FR27, KT06-C06)', () => {
  const URL = '/api/v1/co-cau/internal-units';
  const khai = async (items: Record<string, string>, validFrom = NAY) => ok(await call(N.ctx, 'PUT', URL, { validFrom, reason: 'Khai kiểm thử BL-15', items: Object.entries(items).map(([branchCode, unitCode]) => ({ branchCode, unitCode })) }));
  const chuaKhai = async () => ok(await call(N.ctx, 'GET', `${URL}?date=${NAY}`)).rows.filter((r: any) => r.findings.includes('not-declared')).map((r: any) => r.code) as string[];
  const cap = async (t: T) => ok(await call(t.ctx, 'GET', `/api/v1/reports/internal-pairs?to=${NAY}`)).rows as { unitCode: string; counterUnitCode: string; status: string }[];

  it('UAT27 Thanh Hoá 12 nằm trong danh sách chưa khai; khai xong thì rời danh sách và cặp công nợ hết "chưa khai"', async () => {
    await khai({ 'T-PT': 'T-PT', 'T-VP': 'T-VP' });
    expect(await chuaKhai()).toContain('TH12');
    expect(await chuaKhai()).not.toContain('SD');
    // Phiếu mới có Thanh Hoá 12 không định khoản được, lỗi chỉ đúng nơi khai.
    const gui = () => call(N.ctx, 'POST', '/api/v1/documents', { docType: 'cash_transfer', docKey: 'BL15-CT', docNo: 'BL15-CT', branchCode: 'T-PT', toBranchCode: 'TH12', docDate: NAY, fromMethodCode: 'TM', toMethodCode: 'CK', status: 'received', totals: { total: 1_000_000 } }) as Promise<R>;
    const loi = await gui();
    expect(loi.body.data).toMatchObject({ status: 'error' });
    expect(JSON.stringify(loi.body)).toContain('đơn vị công nợ nội bộ của TH12');
    await khai({ TH12: 'TH12' });
    expect(await chuaKhai()).not.toContain('TH12');
    posted(await gui());
    expect((await cap(N)).filter((x) => [x.unitCode, x.counterUnitCode].includes('TH12')).map((x) => x.status)).toEqual(['khop_con_mo']);
    expect((await hoSo(N, 'TH12')).congNo).toMatchObject({ donVi: { code: 'TH12' }, nguon: 'tai-cho', tu: NAY });
    expect((await hoSo(N, 'SD')).congNo).toMatchObject({ donVi: { code: 'T-PT' }, nguon: 'ke-thua', tuDonVi: { code: 'T-PT' } });
  });

  it('UAT27 công nợ có từ trước khi áp đơn vị công nợ: cặp của Thanh Hoá 12 đang "chưa khai", khai xong thì hết', async () => {
    const U = await tenant();
    try {
      for (const c of ['HO', 'TH12']) ok(await call(U.ctx, 'POST', '/api/v1/branches', { code: c, name: `Đơn vị ${c}`, accountingUnitCode: `DV-${c}` }));
      posted(await call(U.ctx, 'POST', '/api/v1/documents', { docType: 'cash_transfer', docKey: 'U-CT', docNo: 'U-CT', branchCode: 'HO', toBranchCode: 'TH12', docDate: NAY, fromMethodCode: 'TM', toMethodCode: 'CK', status: 'received', totals: { total: 15_000 } }));
      ok(await call(U.ctx, 'PUT', `/api/v1/settings/values/${KEY}`, { value: 'mapping', validFrom: NAY, reason: 'Kiểm thử BL-15' }));
      const khaiU = async (code: string) => ok(await call(U.ctx, 'PUT', URL, { validFrom: NAY, reason: 'Khai kiểm thử BL-15', items: [{ branchCode: code, unitCode: code }] }));
      await khaiU('HO');
      expect((await cap(U)).map((x) => [[x.unitCode, x.counterUnitCode].sort(), x.status])).toEqual([[['?TH12', 'HO'], 'chua_xac_dinh']]);
      await khaiU('TH12');
      expect((await cap(U)).map((x) => [[x.unitCode, x.counterUnitCode].sort(), x.status])).toEqual([[['HO', 'TH12'], 'khop_con_mo']]);
    } finally { await U.ctx.app.close(); }
  });

  it('KT06-C06 xuất trước ngày đổi, nhận sau ngày đổi: công nợ theo đơn vị tại ngày xuất; phiếu xuất sau ngày đổi theo đơn vị mới', async () => {
    const chuyen = (key: string, leg: 'out' | 'in', docDate: string, nhom: string) => call(N.ctx, 'POST', '/api/v1/documents', {
      docType: 'transfer', docKey: key, docNo: key, docDate, leg, ...(leg === 'out' ? { branchCode: 'KVP', toBranchCode: 'SD' } : { branchCode: 'SD', fromBranchCode: 'KVP' }),
      lines: [{ lineKey: 'l1', sku: 'C06', qty: 5, amount: 0 }], totals: { total: 0 }, extra: { transferGroup: nhom },
    });
    posted(await call(N.ctx, 'POST', '/api/v1/documents', { docType: 'purchase', docKey: 'C06-NM', docNo: 'C06-NM', branchCode: 'KVP', docDate: NAY, partner: { code: 'NCC-C06' },
      lines: [{ lineKey: '1', sku: 'C06', qty: 100, amountBeforeTax: 1_000_000, taxCode: 'V08', taxAmount: 0 }], totals: { beforeTax: 1_000_000, tax: 0, total: 1_000_000 } }));
    // Xuất hôm nay: SD thuộc T-PT, KVP thuộc T-VP → khác đơn vị. Từ F, SD sang T-VP → cùng đơn vị.
    posted(await chuyen('C06-A-OUT', 'out', NAY, 'C06-A'));
    expect(ok(await doi(N, 'SD', { parentCode: 'T-VP', validFrom: F }))).toMatchObject({ lich: F });
    expect((await hoSo(N, 'SD', NAY)).congNo.donVi.code).toBe('T-PT');
    expect((await hoSo(N, 'SD', F)).congNo.donVi.code).toBe('T-VP');
    posted(await chuyen('C06-A-IN', 'in', cong(F, 2), 'C06-A'));
    posted(await chuyen('C06-B-OUT', 'out', cong(F, 3), 'C06-B'));
    posted(await chuyen('C06-B-IN', 'in', cong(F, 4), 'C06-B'));
    const qd = async (key: string) => (await sql<{ tu: string | null; den: string | null }>`
      SELECT u1.code AS tu, u2.code AS den FROM accounting_events e JOIN branches k ON k.tenant_id = e.tenant_id AND k.code = 'KVP' JOIN branches s ON s.tenant_id = e.tenant_id AND s.code = 'SD'
        CROSS JOIN LATERAL bizcity_internal_unit_at(e.tenant_id, k.id, e.doc_date) r1 CROSS JOIN LATERAL bizcity_internal_unit_at(e.tenant_id, s.id, e.doc_date) r2
        LEFT JOIN branches u1 ON u1.id = r1.unit_id LEFT JOIN branches u2 ON u2.id = r2.unit_id WHERE e.tenant_id = ${N.id}::bigint AND e.doc_no = ${key}`.execute(db)).rows[0];
    expect(await qd('C06-A-IN')).toEqual({ tu: 'T-VP', den: 'T-VP' });     // theo ngày nhận thì là cùng đơn vị…
    for (const p of [NAY.slice(0, 7), F.slice(0, 7)]) ok(await call(N.ctx, 'POST', '/api/v1/inventory/costing', { period: p }));
    const defs = ok<{ key: string; accountCode: string | null }[]>(await call(N.ctx, 'GET', '/api/v1/posting/defaults'));
    const tk = (k: string) => defs.find((d) => d.key === k)?.accountCode || '';
    const recv = tk('internal_receivable_goods') || tk('internal_receivable'), pay = tk('internal_payable');
    const dong = (await sql<{ b: string; a: string; n: string }>`
      SELECT b.code AS b, l.account_code AS a, sum(l.debit - l.credit)::text AS n FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id JOIN branches b ON b.id = l.branch_id
       WHERE l.tenant_id = ${N.id}::bigint AND e.doc_type = 'cogs' AND l.account_code IN (${recv}, ${pay}) GROUP BY 1, 2 HAVING sum(l.debit - l.credit) <> 0 ORDER BY 1, 2`.execute(db)).rows;
    // …nhưng sổ ghi đúng một lần 5 hộp × 10.000 của phiếu A (khác đơn vị tại ngày xuất); phiếu B cùng đơn vị nên không có công nợ.
    expect(dong.map((x) => [x.b, x.a, Number(x.n)])).toEqual([['KVP', recv, 50_000], ['SD', pay, -50_000]]);
  });
});
