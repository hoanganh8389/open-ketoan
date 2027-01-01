// [2026-12-31 06:55 PM Johnny Chu - Chu Hoàng Anh] VAI-TRO-NEN-DUYET — vai trò nền không tự đổi quyền ở đơn vị đang dùng: xem trước, áp dụng có lý do
/**
 * Đơn vị mới tự có đủ vai trò nền. Đơn vị đang dùng mà bản chuẩn đổi thì quyền GIỮ NGUYÊN: HT12 cho xem trước (thêm / bớt / đổi tên, mấy
 * người giữ), người có quyền toàn đơn vị bấm áp dụng kèm lý do. Giả lập "bản chuẩn đổi" bằng cách sửa vai trò đang lưu + dấu băm cũ.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { damBaoVaiTroNen, isHighPermission, resetVaiTroNen, vaiTroNen } from '../src/modules/access/tenant-role.service.js';
import { auditRows, call, nguoiViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

const XEM = '/api/v1/roles/vai-tro-nen/xem-truoc';
const AP = '/api/v1/roles/vai-tro-nen/dong-bo';
const VAI = VI_TRI.keToanCongNo;
const THUA = 'periods:lock'; // không thuộc Kế toán công nợ
let ctx: TestCtx;
let tid = '';
let thieu = ''; // một quyền chuẩn của vai, bị gỡ để giả bản cũ

const roleId = async () => (await sql<{ id: string }>`SELECT id::text FROM tenant_roles WHERE tenant_id = ${tid} AND code = ${VAI}`.execute(db)).rows[0]!.id;
const luat = async () => (await sql<{ p: string }>`SELECT permission AS p FROM tenant_role_rules WHERE tenant_id = ${tid} AND tenant_role_id = ${await roleId()} AND effect = 'allow' AND removed_at IS NULL ORDER BY 1`.execute(db)).rows.map((r) => r.p);
const bam = async () => (await sql<{ b: string | null }>`SELECT settings->>'vaiTroNen' AS b FROM tenants WHERE id = ${tid}`.execute(db)).rows[0]!.b;
const datBam = (b: string) => sql`UPDATE tenants SET settings = settings || jsonb_build_object('vaiTroNen', ${b}::text) WHERE id = ${tid}`.execute(db);
const themLuat = async (p: string) => sql`INSERT INTO tenant_role_rules (tenant_id, tenant_role_id, permission, effect, note, created_by) VALUES (${tid}, ${await roleId()}, ${p}, 'allow', 'Vai trò nền', 'test')`.execute(db);
const goLuat = async (p: string) => sql`UPDATE tenant_role_rules SET removed_by = 'test', removed_at = now(), remove_reason = 'giả bản cũ' WHERE tenant_id = ${tid} AND tenant_role_id = ${await roleId()} AND permission = ${p} AND removed_at IS NULL`.execute(db);
/** Như máy chủ vừa khởi động lại rồi nhận lần gọi đầu của đơn vị. */
const khoiDongLai = async () => { resetVaiTroNen(); await damBaoVaiTroNen(tid); };
const xem = async (c: TestCtx = ctx) => (await call(c, 'GET', XEM)).body.data as { dau: string; vaiTro: { code: string; tenCu: string | null; moi: boolean; nguoiGiu: number; them: { key: string }[]; go: { key: string; high: boolean }[] }[] };

beforeAll(async () => {
  ctx = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  await call(ctx, 'GET', '/api/v1/roles');
});
afterAll(async () => { await ctx.app.close(); });

describe('Vai trò nền: đơn vị mới tự có, đơn vị đang dùng phải duyệt', () => {
  it('đơn vị mới: lần gọi đầu có đủ vai trò nền, không có bản chờ', async () => {
    const { rows } = await sql<{ n: number }>`SELECT count(*)::int AS n FROM tenant_roles WHERE tenant_id = ${tid} AND code LIKE 'vitri\_%'`.execute(db);
    expect(rows[0]!.n).toBe(vaiTroNen().length);
    expect((await xem()).vaiTro).toEqual([]);
    expect(await bam()).toMatch(/^[0-9a-f]{16}$/);
  });

  it('bản chuẩn đổi: khởi động lại nhiều lần quyền vẫn giữ nguyên, xem trước nói đúng thêm / bớt / đổi tên / người giữ', async () => {
    const nguoi = await nguoiViTri(ctx, VAI);
    expect(nguoi.userId).toBeTruthy();
    thieu = (await luat()).find((p) => p.startsWith('mua-hang:'))!;
    await goLuat(thieu);
    await themLuat(THUA);
    await sql`UPDATE tenant_roles SET label = 'Tên bản cũ', version = version + 1, updated_by = 'test', updated_at = now() WHERE id = ${await roleId()}`.execute(db);
    await datBam('bancu');
    const truoc = await luat();
    await khoiDongLai();
    await khoiDongLai();
    expect(await luat()).toEqual(truoc);
    expect(await bam()).toBe('bancu');
    const x = await xem();
    expect(x.vaiTro).toHaveLength(1);
    expect(x.vaiTro[0]).toMatchObject({ code: VAI, tenCu: 'Tên bản cũ', moi: false, nguoiGiu: 1 });
    expect(x.vaiTro[0]!.them.map((q) => q.key)).toEqual([thieu]);
    expect(x.vaiTro[0]!.go).toEqual([expect.objectContaining({ key: THUA, high: true })]);
  });

  it('từ chối, không ghi gì: thiếu lý do, thân kiểu cũ, dấu sai, người không có quyền, người không tự có quyền sẽ cấp', async () => {
    const truoc = await luat();
    const { dau } = await xem();
    expect((await call(ctx, 'POST', AP, {})).status).toBe(400);
    expect((await call(ctx, 'POST', AP, { dau })).status).toBe(400);
    expect((await call(ctx, 'POST', AP, { dau: 'f'.repeat(32), reason: 'thử dấu sai' })).status).toBe(409);
    const kt = await nguoiViTri(ctx, VAI);
    expect((await call(kt, 'GET', XEM)).status).toBe(403);
    expect((await call(kt, 'POST', AP, { dau, reason: 'tự áp dụng' })).status).toBe(403);
    const qt = await nguoiViTri(ctx, VI_TRI.quanTri);
    const { dau: dauQt } = await xem(qt);
    const r = await call(qt, 'POST', AP, { dau: dauQt, reason: 'không có quyền mua hàng' });
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).toContain(thieu);
    expect(await luat()).toEqual(truoc);
    expect(await bam()).toBe('bancu');
  });

  it('vai trò đổi sau lúc xem: từ chối, xem lại mới áp được', async () => {
    const { dau } = await xem();
    const khac = (await luat()).find((p) => p !== THUA)!;
    await goLuat(khac);
    expect((await call(ctx, 'POST', AP, { dau, reason: 'bản xem đã cũ' })).status).toBe(409);
    expect(await luat()).not.toContain(khac);
  });

  it('áp dụng: đúng bản đã xem, giữ luật Cấm, nhật ký có lý do + bản trước / sau + chi tiết từng vai', async () => {
    await sql`INSERT INTO tenant_role_rules (tenant_id, tenant_role_id, permission, effect, note, created_by) VALUES (${tid}, ${await roleId()}, 'ledger:read', 'deny', 'đơn vị tự cấm', 'test')`.execute(db);
    const { dau, vaiTro } = await xem();
    const r = await call(ctx, 'POST', AP, { dau, reason: 'Đã đối chiếu với BA' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const sau = await luat();
    expect(sau).toContain(thieu);
    expect(sau).not.toContain(THUA);
    const cam = await sql<{ n: number }>`SELECT count(*)::int AS n FROM tenant_role_rules WHERE tenant_role_id = ${await roleId()} AND effect = 'deny' AND removed_at IS NULL`.execute(db);
    expect(cam.rows[0]!.n).toBe(1);
    expect(await bam()).toMatch(/^[0-9a-f]{16}$/);
    const nk = (await auditRows(tid, 'role.base_sync')).at(-1)!;
    expect(nk.after).toMatchObject({ reason: 'Đã đối chiếu với BA', banCu: 'bancu', banMoi: await bam(), doiTen: 1, go: 1 });
    expect(nk.after.chiTiet).toEqual([{ code: VAI, tenCu: 'Tên bản cũ', them: vaiTro[0]!.them.map((q) => q.key), go: [THUA] }]);
    expect((await xem()).vaiTro).toEqual([]);
  });

  it('chỉ dấu băm khác mà quyền đã khớp: tự ghi lại dấu, không đòi bấm', async () => {
    await datBam('bancu');
    const truoc = await luat();
    await khoiDongLai();
    expect(await luat()).toEqual(truoc);
    expect(await bam()).toMatch(/^[0-9a-f]{16}$/);
  });

  it('thêm quyền rủi ro cao, đơn vị bật nhập mật khẩu: thiếu / sai mật khẩu thì từ chối, đúng mới áp', async () => {
    const KHOA = '/api/v1/settings/values/bizcity.phan_quyen.bat_mat_khau';
    const { rows } = await sql<{ id: string; p: string }>`SELECT x.id::text, x.permission AS p FROM tenant_role_rules x JOIN tenant_roles r ON r.id = x.tenant_role_id
      WHERE r.tenant_id = ${tid} AND r.code = ${VI_TRI.keToanTruong} AND x.effect = 'allow' AND x.removed_at IS NULL`.execute(db);
    const cao = rows.find((r) => isHighPermission(r.p))!;
    await sql`UPDATE tenant_role_rules SET removed_by = 'test', removed_at = now(), remove_reason = 'giả bản cũ' WHERE id = ${cao.id}`.execute(db);
    expect((await call(ctx, 'PUT', KHOA, { value: 'on', reason: 'Thử bắt nhập mật khẩu' })).status).toBeLessThan(300);
    try {
      const { dau } = await xem();
      expect((await call(ctx, 'POST', AP, { dau, reason: 'thiếu mật khẩu' })).status).toBe(400);
      expect((await call(ctx, 'POST', AP, { dau, reason: 'sai mật khẩu', confirmPassword: 'Sai@123' })).status).toBe(400);
      expect((await xem()).vaiTro).toHaveLength(1);
      const r = await call(ctx, 'POST', AP, { dau, reason: 'đúng mật khẩu', confirmPassword: 'Test@123' });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect((await xem()).vaiTro).toEqual([]);
    } finally { await call(ctx, 'PUT', KHOA, { value: 'off', reason: 'Thử xong' }); }
  });
});
