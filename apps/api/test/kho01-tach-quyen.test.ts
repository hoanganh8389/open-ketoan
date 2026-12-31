// [2026-12-19 09:24 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-27: tách quyền KHO01 theo thao tác (82 §5.4)
// [2026-12-19 10:22 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-27: migration đổi số thành 0259 (liền sau main)
// [2026-12-26 04:06 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * PHASE-028 · 82 §5.4 — KHO01 tách duyệt xuất, điều chỉnh, duyệt điều chỉnh khỏi Sửa; từ chối khỏi Huỷ.
 * - Bảng trước / sau: vai trò hệ thống (Chủ đơn vị, Nhân viên) × 15 lệnh ghi bằng nhau.
 * - Migration 0259 chép luật Cho / Cấm của vai trò đơn vị, chạy lại không thêm dòng, không chép luật đã gỡ.
 * - Duyệt xuất có ba cửa (ship, sửa kèm ship, lập và xuất luôn): cả ba cùng đòi duyệt xuất.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { transferActions } from '../src/phan-he/kho/phieu-chuyen-kho.js';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const tok: Record<string, string> = {};
const uid: Record<string, string> = {};
const rid: Record<string, string> = {};
type Luat = { permission: string; effect: 'allow' | 'deny' };
// [2026-12-22 08:40 PM Nguyễn Văn Thủy] KHUNG-ERP — luật nạp bằng mã cũ (như dữ liệu thật trước 0264), chạy 0259 rồi 0264; kiểm bằng mã tiếng Anh (đóng góp)
const OLD = (x: string) => `kho:chuyen-kho-${x}`;
const RENAMES = (JSON.parse(readFileSync(new URL('../../../modules/phan-quyen/permissions/_renames.json', import.meta.url), 'utf8')) as { renames: Record<string, string> }).renames;
const K = (x: string) => RENAMES[OLD(x)] ?? OLD(x);
const ok = <R>(r: { status: number; body: { data: R } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBeLessThan(300); return r.body.data; };
const as = (u: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => call(ctx, method, url, payload, { authorization: `Bearer ${tok[u]}` });
const quyen = async (u: string) => ok(await as(u, 'GET', '/api/v1/auth/me') as { status: number; body: { data: { permissions: string[] } } }).permissions;
const than = (mode: 'draft' | 'ship', note = '') => ({ docDate: '2026-11-05', fromBranchCode: 'CN01', toBranchCode: 'SHOP1', note, mode, lines: [{ lineKey: 'a', sku: 'TQ-SUA', name: 'Sữa thử tách quyền', unit: 'Hộp', qty: 1 }] });
const url = '/api/v1/kho/transfers';
const phieu = async (mode: 'draft' | 'ship') => ok(await call<{ data: { id: string; status: string } }>(ctx, 'POST', url, than(mode)));

/** role: 'owner' | 'staff'; viTri: vị trí nền giao thêm cho người staff. */
async function nguoi(key: string, role: 'owner' | 'staff', luat?: { kind: 'job' | 'restriction'; rules: Luat[] }, viTri: string[] = []) {
  const email = `${key}@tach-quyen.local`;
  uid[key] = String(ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: key, role, password: 'TachQuyen@12345' })).id);
  for (const v of viTri) ok(await ganViTri(ctx, uid[key]!, v));
  if (luat) {
    const code = `vt_${key}`.toLowerCase();
    rid[key] = String(ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/roles', { code, label: code, kind: luat.kind, ...(luat.kind === 'job' ? { baseRole: 'staff' } : {}), reason: 'Vai trò thử tách quyền' })).id);
    // Gán trước (vai trò chưa có luật), luật mã cũ chèn sau.
    ok(await call(ctx, 'POST', `/api/v1/users/${uid[key]}/roles`, { tenantRoleId: rid[key], reason: 'Gán thử' }));
    // Luật mã cũ chèn thẳng (API chỉ nhận mã đang có); 0264 đổi sang mã mới.
    const tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    for (const x of luat.rules) await sql`INSERT INTO tenant_role_rules (tenant_id, tenant_role_id, permission, effect, created_by) VALUES (${tid}::bigint, ${rid[key]}::bigint, ${x.permission}, ${x.effect}, 'test')`.execute(db);
  }
  tok[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'TachQuyen@12345' } })).json().data.token;
}
/** Chạy đúng câu SQL của 0259, chỉ cho đơn vị của test này (các tệp test khác chạy song song trên cùng CSDL). */
async function chay0259(tid: string) {
  const goc = readFileSync(new URL('../../../db/migrations/0259_kho01_tach_quyen.sql', import.meta.url), 'utf8');
  const cau = goc.replace('WHERE r.removed_at IS NULL\n', `WHERE r.tenant_id = ${BigInt(tid)} AND r.removed_at IS NULL\n`);
  expect(cau).not.toBe(goc);
  await sql.raw(cau).execute(db);
}
/** Chạy 0264 (đổi mã quyền sang tiếng Anh) chỉ cho đơn vị của test này. */
async function chay0264(tid: string) {
  const goc = readFileSync(new URL('../../../db/migrations/0264_ma_quyen_tieng_anh.sql', import.meta.url), 'utf8');
  const cau = goc.split(' WHERE r.removed_at IS NULL').join(` WHERE r.tenant_id = ${BigInt(tid)} AND r.removed_at IS NULL`).split('WHERE p.old_key = r.permission AND r.removed_at IS NULL').join(`WHERE p.old_key = r.permission AND r.tenant_id = ${BigInt(tid)} AND r.removed_at IS NULL`)
    .replace(/-- 2\. Quyền nhạy cảm[\s\S]*$/, '');
  expect(cau).not.toBe(goc);
  await sql.raw(`BEGIN; ${cau} COMMIT;`).execute(db);
}
const luatMo = async (key: string) => (await sql<{ p: string; effect: string; note: string | null }>`
  SELECT permission AS p, effect, note FROM tenant_role_rules WHERE tenant_role_id = ${rid[key]}::bigint AND removed_at IS NULL ORDER BY permission, effect`.execute(db)).rows;

beforeAll(async () => {
  ctx = await setupTenant();
  ok(await call(ctx, 'POST', '/api/v1/branches', { code: 'SHOP1', name: 'Cửa hàng 1' }));
  for (const [code, cn] of [['TQ-1', 'CN01'], ['TQ-S1', 'SHOP1']]) ok(await call(ctx, 'POST', '/api/v1/warehouses', { code, branchCode: cn, name: `Kho ${cn}`, isDefault: true }));
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NM-TQ1', branchCode: 'CN01', docNo: 'NM-TQ1', docDate: '2026-11-02', partner: { code: 'NCC-TQ', name: 'NCC' },
    lines: [{ lineKey: 'l1', sku: 'TQ-SUA', name: 'Sữa thử tách quyền', unit: 'Hộp', qty: 200, warehouseCode: 'TQ-1', lotNo: 'L1', expDate: '2027-06-30', amountBeforeTax: 2_000_000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 2_000_000, tax: 0, total: 2_000_000 },
  }));
  for (const r of ['owner', 'staff'] as const) await nguoi(r, r);
  // Người vừa lập vừa duyệt xuất được: Kế toán trưởng (duyệt xuất) kiêm Kế toán hàng hoá (lập / sửa / huỷ chuyển kho)
  const kiem = [VI_TRI.keToanTruong, VI_TRI.keToanHangHoa];
  await nguoi('choSua', 'staff', { kind: 'job', rules: [{ permission: OLD('sua'), effect: 'allow' }] });
  await nguoi('choLap', 'staff', { kind: 'job', rules: [{ permission: OLD('lap'), effect: 'allow' }] });
  await nguoi('camSua', 'staff', { kind: 'restriction', rules: [{ permission: OLD('sua'), effect: 'deny' }] }, kiem);
  await nguoi('camLapHuy', 'staff', { kind: 'restriction', rules: [{ permission: OLD('lap'), effect: 'deny' }, { permission: OLD('huy'), effect: 'deny' }] }, kiem);
  await nguoi('daGo', 'staff', { kind: 'job', rules: [{ permission: OLD('xem'), effect: 'allow' }] });
  await nguoi('camDuyet', 'staff', { kind: 'restriction', rules: [{ permission: OLD('duyet-xuat'), effect: 'deny' }] }, kiem);
  await nguoi('cuaHang', 'staff', { kind: 'job', rules: [{ permission: OLD('tu-choi'), effect: 'allow' }, { permission: OLD('nhan'), effect: 'allow' }] });
  await nguoi('lapDuyet', 'staff', undefined, kiem);
  const tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  await sql`INSERT INTO tenant_role_rules (tenant_id, tenant_role_id, permission, effect, created_by, removed_by, removed_at, remove_reason)
    VALUES (${tid}::bigint, ${rid.daGo}::bigint, ${OLD('sua')}, 'allow', 'test', 'test', now(), 'Đã gỡ (thử)')`.execute(db);
  await chay0259(tid);
  await chay0259(tid);
  await chay0264(tid);
  await chay0264(tid);
}, 300_000);
afterAll(async () => { await ctx.app.close(); });

describe('S028-27 — bảng quyền trước / sau theo vai trò hệ thống', () => {
  // Quyền của từng lệnh TRƯỚC P3 (82 §5.1), chép tay để so với mã hiện tại.
  const truoc: Record<string, string> = {
    create: 'lap', update: 'sua', receive: 'nhan', return: 'lap', settle: 'nhan', unreceive: 'nhan', reject: 'huy', cancel: 'huy', ship: 'sua', 'split-z': 'lap',
    // [2026-12-30 09:18 PM Nguyễn Văn Thủy] GHI-SO-CHOT — bỏ lệnh Lập điều chỉnh (đã duyệt cuối là chốt); còn xác nhận / duyệt / huỷ điều chỉnh cũ (đóng góp)
    'adjust-confirm': 'nhan', 'adjust-approve': 'sua', 'adjust-cancel': 'sua', einvoice: 'sua',
  };
  it('14 lệnh đều có trong bảng', () => {
    expect(transferActions.map((a) => a.id.replace('kho.transfer.', '')).sort()).toEqual(Object.keys(truoc).sort());
  });
  // Vai trò hệ thống chỉ còn Chủ đơn vị (đủ quyền) và Nhân viên (chỉ xem danh mục) — Q-P3-3 (Nhân viên thêm duyệt xuất) không còn áp dụng.
  it('bằng nhau từng ô', async () => {
    const khac: string[] = [];
    for (const vai of ['owner', 'staff']) {
      const co = new Set(await quyen(vai));
      for (const a of transferActions) {
        const lenh = a.id.replace('kho.transfer.', '');
        const [c, m] = [co.has(K(truoc[lenh]!)), co.has(a.permission as string)];
        if (c !== m) khac.push(`${vai} ${lenh}: ${c ? 'được' : 'không'} → ${m ? 'được' : 'không'}`);
      }
      // Lập và xuất luôn: trước chỉ cần lập, nay cần cả duyệt xuất — không vai trò hệ thống nào mất.
      expect(co.has(K('lap')) && !co.has(K('duyet-xuat')), vai).toBe(false);
    }
    expect(khac).toEqual([]);
  });
});

describe('S028-27 — migration 0259 chép luật của vai trò đơn vị', () => {
  it('Cho Sửa → Cho ba quyền tách ra, ghi chú nguồn; chạy hai lần không thêm dòng', async () => {
    const r = await luatMo('choSua');
    expect(r.map((x) => `${x.effect} ${x.p}`)).toEqual([K('dieu-chinh'), K('duyet-dieu-chinh'), K('duyet-xuat'), K('sua')].map((p) => `allow ${p}`));
    expect(r.find((x) => x.p === K('duyet-xuat'))!.note).toBe(`P3 tách quyền KHO01, chép từ ${OLD('sua')} · đổi mã từ ${OLD('duyet-xuat')}`);
  });
  it('Cho Lập → Cho duyệt xuất; Cấm Lập không thành Cấm duyệt xuất; Cấm Huỷ → Cấm từ chối', async () => {
    expect((await luatMo('choLap')).map((x) => `${x.effect} ${x.p}`)).toEqual([`allow ${K('duyet-xuat')}`, `allow ${K('lap')}`]);
    expect((await luatMo('camLapHuy')).map((x) => `${x.effect} ${x.p}`)).toEqual([`deny ${K('huy')}`, `deny ${K('lap')}`, `deny ${K('tu-choi')}`]);
  });
  it('luật đã gỡ không chép', async () => {
    expect((await luatMo('daGo')).map((x) => x.p)).toEqual([K('xem')]);
  });
  it('vai trò Cho Sửa vẫn duyệt xuất được; vai trò Cấm Sửa vẫn không', async () => {
    const d = await phieu('draft');
    expect((await as('camSua', 'POST', `${url}/${d.id}/ship`, {})).status).toBe(403);
    ok(await as('choSua', 'POST', `${url}/${d.id}/ship`, {}));
  });
});

describe('S028-27 — tách được người sửa với người duyệt', () => {
  it('Người lập + duyệt xuất bị Cấm duyệt xuất: sửa nháp được; ship, sửa kèm ship, lập và xuất luôn đều 403, phiếu còn nháp', async () => {
    const d = await phieu('draft');
    ok(await as('camDuyet', 'PUT', `${url}/${d.id}`, than('draft', 'Sửa nháp')));
    expect((await as('camDuyet', 'POST', `${url}/${d.id}/ship`, {})).status).toBe(403);
    expect((await as('camDuyet', 'PUT', `${url}/${d.id}`, than('ship'))).status).toBe(403);
    expect((await as('camDuyet', 'POST', url, than('ship'))).status).toBe(403);
    const { mode: _bo, ...khongMode } = than('ship');
    expect((await as('camDuyet', 'POST', url, khongMode)).status).toBe(403);
    ok(await as('camDuyet', 'POST', url, than('draft')));
    expect(ok(await call<{ data: { status: string; note: string } }>(ctx, 'GET', `${url}/${d.id}`))).toMatchObject({ status: 'draft', note: 'Sửa nháp' });
  });
  it('Người có cả lập và duyệt xuất (không bị Cấm) lập và xuất luôn được (nút lập chuyển kho từ đơn bán)', async () => {
    expect((ok(await as('lapDuyet', 'POST', url, than('ship'))) as { status: string }).status).toBe('shipped');
  });
  it('Cửa hàng chỉ có Từ chối + Nhận: từ chối được, huỷ phiếu 403', async () => {
    const [a, b] = [await phieu('ship'), await phieu('ship')];
    expect((await as('cuaHang', 'POST', `${url}/${a.id}/cancel`, { reason: 'Cửa hàng thử huỷ' })).status).toBe(403);
    ok(await as('cuaHang', 'POST', `${url}/${b.id}/reject`, { reason: 'Không nhận hàng' }));
  });
});
