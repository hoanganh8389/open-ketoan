// [2026-12-27 12:20 PM Johnny Chu - Chu Hoàng Anh] BL-05-B2 — hồ sơ ngoại lệ qua API thật: UAT35, UAT36, UAT37; khung nhìn số còn chờ khớp màn chuyển kho
/**
 * PostgreSQL thật; CSDL kế toán dựng bằng dãy migration thật, module tra-cuu bằng migration của module. Không mock lõi hay CSDL. Dữ liệu giả.
 * Dữ liệu: kho K1 xuất 10 hộp SUA cho cửa hàng S1, S1 nhận 8: còn 2 hộp chờ nhận (thiếu hàng chuyển kho).
 * Người: chủ đơn vị (mở, giao, đóng, mở lại); Thủ kho S1 giữ ghế "thủ kho @ S1" (nhận, giải trình); Kiểm soát nội bộ (kiểm lại).
 * Việc của ghế và hạn nằm ở entity_tasks của lõi (core.task.*), gắn vào thực thể tra-cuu.ho-so:<id>.
 * Chạy đúng như API thật thì đặt DB_SET_ROLE=ketoan_app (CI đặt sẵn): vai trò API không phải superuser, RLS và quyền cột có hiệu lực.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/tra-cuu/', import.meta.url));
const M = '/api/v1/m/tra-cuu';
const NGAY = '2026-12-20';

let owner: TestCtx; let thuKho: TestCtx; let kiemSoat: TestCtx;
let app: FastifyInstance;
let tenantId = ''; let s1 = ''; let gheThuKho = '';
let phieu = { id: '', docNo: '' };

const ok = <T = any>(r: { status: number; body: any }): T => { expect(r.status, JSON.stringify(r.body).slice(0, 800)).toBeLessThan(300); return r.body.data as T; };
const as = (who: TestCtx) => ({ ...who, app });
// Thủ kho có quyền theo chi nhánh S1: gửi kèm chi nhánh đang làm việc, như màn của module.
const buoc = (who: TestCtx, id: string, lenh: Record<string, unknown>) => call(as(who), 'POST', `${M}/ho-so/${id}/buoc`, { lenh, ...(who === thuKho ? { branchCode: 'S1' } : {}) });
const hoSo = async (id: string) => ok(await call(as(owner), 'GET', `${M}/ho-so/${id}`));
const viecCua = async (id: string) => (await sql<{ id: string; status: string; seat_tenant_role_id: string | null; seat_scope_type: string | null; seat_scope_id: string | null; due_at: string | null }>`
  SELECT id::text, status, seat_tenant_role_id::text, seat_scope_type, seat_scope_id::text, due_at::text FROM entity_tasks t WHERE tenant_id = ${tenantId} AND ref = ${`tra-cuu.ho-so:${id}`} ORDER BY t.id`.execute(db)).rows;

async function nguoi(email: string, ten: string, quyen: string[], scope: { scopeType: 'branch' | 'tenant'; scopeId?: string }) {
  const u = ok<{ id: string }>(await call(owner, 'POST', '/api/v1/users', { email, fullName: ten, role: 'staff', password: 'Pass@12345' }));
  const role = ok<{ id: string }>(await call(owner, 'POST', '/api/v1/roles', { code: email.split('@')[0]!.replace(/\W/g, '_'), label: ten, kind: 'job', baseRole: 'staff', reason: 'BL-05' })).id;
  for (const permission of quyen) ok(await call(owner, 'POST', `/api/v1/roles/${role}/rules`, { permission, effect: 'allow', reason: 'BL-05' }));
  ok(await call(owner, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role, ...scope, reason: 'BL-05' }));
  const res = await owner.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: owner.tenantCode, email, password: 'Pass@12345' } });
  return { ctx: { ...owner, token: res.json().data.token as string }, role, userId: u.id };
}

beforeAll(async () => {
  owner = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', owner.tenantCode).executeTakeFirstOrThrow()).id);
  await runModuleMigrations('tra-cuu', path.join(DIR, 'migrations'), { reads: ['bizcity_read.transfer_pending_lines'] });
  await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:bl-05', trx as never); });
  app = await buildApp();
  for (const code of ['K1', 'S1']) ok(await call(owner, 'POST', '/api/v1/branches', { code, name: `Nơi ${code}` }));
  for (const [c, b] of [['K1-1', 'K1'], ['S1-1', 'S1']]) ok(await call(owner, 'POST', '/api/v1/warehouses', { code: c, branchCode: b, name: c, isDefault: true }));
  s1 = (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = 'S1'`.execute(db)).rows[0]!.id;
  ok(await call(owner, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'BL05-NM', branchCode: 'K1', docNo: 'BL05-NM', docDate: '2026-12-01', partner: { code: 'NCC-BL05', name: 'NCC thử' },
    lines: [{ lineKey: 'p', sku: 'SUA', name: 'Sữa hộp', unit: 'Hộp', qty: 100, amountBeforeTax: 1_000_000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 1_000_000, tax: 0, total: 1_000_000 },
  }));
  phieu = ok(await call(owner, 'POST', '/api/v1/kho/transfers', { docDate: NGAY, fromBranchCode: 'K1', toBranchCode: 'S1', lines: [{ lineKey: 'a', sku: 'SUA', name: 'Sữa hộp', unit: 'Hộp', qty: 10 }] }));
  ok(await call(owner, 'POST', `/api/v1/kho/transfers/${phieu.id}/receive`, { receivedDate: NGAY, lines: [{ lineKey: 'a', receivedQty: 8 }], note: 'Nhận 8, thiếu 2' }));
  const tk = await nguoi('tk.s1@ketoan.local', 'Thủ kho S1', ['tra-cuu:exception-read', 'tra-cuu:exception-work'], { scopeType: 'branch', scopeId: s1 });
  thuKho = tk.ctx; gheThuKho = tk.role;
  kiemSoat = (await nguoi('ks@ketoan.local', 'Kiểm soát nội bộ', ['tra-cuu:exception-read', 'tra-cuu:exception-work'], { scopeType: 'tenant' })).ctx;
}, 300_000);
afterAll(async () => { await app?.close(); await owner?.app.close(); });

describe('BL-05 — hồ sơ ngoại lệ thiếu hàng chuyển kho (M05)', () => {
  let id = '';

  // [2027-01-02 04:20 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu (không nhận từng phần, không biên bản chênh lệch); thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (đóng góp)
  it.skip('khung nhìn số còn chờ khớp pendingQty của màn chuyển kho; phiên bản đổi khi phiếu đổi', async () => {
    const api = ok<{ pendingQty: number; status: string }>(await call(owner, 'GET', `/api/v1/kho/transfers/${phieu.id}`));
    const v = (await sql<{ qty_pending: string; version: string }>`SELECT qty_pending::text, version FROM bizcity_read.transfer_pending_lines WHERE tenant_id = ${tenantId} AND transfer_id = ${phieu.id}::bigint`.execute(db)).rows;
    expect(api).toMatchObject({ status: 'receiving', pendingQty: 2 });
    expect(v.map((x) => Number(x.qty_pending))).toEqual([2]);
    const lai = (await sql<{ version: string }>`SELECT version FROM bizcity_read.transfer_pending_lines WHERE tenant_id = ${tenantId} AND transfer_id = ${phieu.id}::bigint`.execute(db)).rows[0]!.version;
    expect(lai).toBe(v[0]!.version);
  });

  // [2027-01-02 04:20 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu (không nhận từng phần, không biên bản chênh lệch); thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (đóng góp)
  it.skip('UAT35 khi chưa có quyết định, dòng Chịu trách nhiệm ghi "Chưa kết luận" (cả trước và sau khi có người nhận việc)', async () => {
    const h = ok(await call(as(owner), 'POST', `${M}/ho-so`, { transferId: phieu.id }));
    id = h.id;
    expect(h).toMatchObject({ code: expect.stringMatching(/^HS-\d{6}$/), nguonSo: phieu.docNo, branchCode: 'S1', dangMo: true, trangThai: 'chua_giao', nguon: { conLai: 2, donVi: 'Hộp' } });
    expect(h.baVai).toEqual({ dangGiuHang: 'Hàng đang chuyển K1 → S1', thucHien: 'Chưa rõ', chiuTrachNhiem: 'Chưa kết luận' });
    // Mỗi chứng từ một hồ sơ đang mở (R02).
    const lap = await call(as(owner), 'POST', `${M}/ho-so`, { transferId: phieu.id });
    expect(lap.status).toBe(409);
    expect(JSON.stringify(lap.body)).toContain(h.code);
    // Giao cho ghế thủ kho @ S1 kèm hạn; việc của lõi mang ghế, hạn — module không chép.
    const han = new Date(Date.now() + 2 * 86_400_000).toISOString();
    ok(await buoc(owner, id, { buoc: 'giao', seat: { role: `tenant:${gheThuKho}`, scope: { type: 'branch', id: s1 } }, han }));
    const [viec] = await viecCua(id);
    expect(viec).toMatchObject({ status: 'open', seat_tenant_role_id: gheThuKho, seat_scope_type: 'branch', seat_scope_id: s1 });
    expect(Date.parse(viec!.due_at!)).toBe(Date.parse(han));
    // Người không giữ ghế không nhận được; người giữ ghế nhận được.
    expect((await buoc(kiemSoat, id, { buoc: 'nhan' })).status).toBe(403);
    const sauNhan = ok(await buoc(thuKho, id, { buoc: 'nhan' }));
    expect(sauNhan.trangThai).toBe('dang_xu_ly');
    expect(sauNhan.baVai.thucHien).toMatch(/^user:\d+$/);
    expect(sauNhan.baVai.chiuTrachNhiem).toBe('Chưa kết luận');
  });

  // [2027-01-02 04:20 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu (không nhận từng phần, không biên bản chênh lệch); thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (đóng góp)
  it.skip('UAT36 chỉ bình luận rồi bấm Đóng: bị từ chối, nêu đủ điều còn thiếu; còn 2 hộp: kiểm lại không đạt', async () => {
    ok(await buoc(owner, id, { buoc: 'binh_luan', noiDung: 'Kho S1 xác nhận thiếu 2 hộp' }));
    const dong = await buoc(owner, id, { buoc: 'dong' });
    expect(dong.status).toBe(409);
    const thieu = (dong.body as { error: { details: { thieu: string[] } } }).error.details.thieu;
    // Nêu đủ một lần: chưa giải trình, chưa bằng chứng, còn 2 hộp, chưa ai kiểm lại (đã giao, đã có người nhận).
    expect(thieu).toEqual(['chưa có giải trình', 'chưa có bằng chứng', 'còn 2 Hộp chưa xử lý', 'chưa có người kiểm tra lại']);
    // Bình luận không tính là giải trình; giải trình phải có nội dung và bằng chứng.
    expect((await buoc(thuKho, id, { buoc: 'giai_trinh', noiDung: 'Xe giao thiếu', bangChung: [] })).status).toBe(400);
    const gt = ok(await buoc(thuKho, id, { buoc: 'giai_trinh', noiDung: 'Xe giao thiếu 2 hộp, có biên bản của tài xế', bangChung: ['bien-ban-giao-nhan-S1.jpg'] }));
    expect(gt.trangThai).toBe('da_giai_trinh');
    expect((await viecCua(id)).map((v) => v.status)).toEqual(['done']); // giải trình xong phần của ghế
    // Người giải trình không tự kiểm lại (R04).
    expect((await buoc(thuKho, id, { buoc: 'kiem' })).status).toBe(403);
    const kiem = ok(await buoc(kiemSoat, id, { buoc: 'kiem' }));
    expect(kiem).toMatchObject({ trangThai: 'cho_kiem_lai', kiem: { dat: false, hetHieuLuc: false } });
    expect(kiem.lichSu.at(-1)).toMatchObject({ buoc: 'kiem', dat: false, conLai: 2 });
    expect(kiem.dieuConThieu).toContain('còn 2 Hộp chưa xử lý');
    expect(kiem.dieuConThieu).toContain('lần kiểm tra lại gần nhất chưa đạt');
    // Kiểm lại không đạt: ghế nhận lại việc.
    expect((await viecCua(id)).map((v) => v.status)).toEqual(['done', 'open']);
    expect((await buoc(owner, id, { buoc: 'dong' })).status).toBe(409);
  });

  // [2027-01-02 04:20 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu (không nhận từng phần, không biên bản chênh lệch); thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (đóng góp)
  it.skip('UAT37 đóng rồi mở lại: lịch sử có đủ hai lần, lần kiểm lại cũ mất hiệu lực', async () => {
    // Nhận nốt 2 hộp: phiếu đổi phiên bản, số còn lệch đọc lại từ phiếu = 0.
    ok(await call(owner, 'POST', `/api/v1/kho/transfers/${phieu.id}/receive`, { receivedDate: NGAY, lines: [{ lineKey: 'a', receivedQty: 2 }], note: 'Nhận nốt 2' }));
    expect((await hoSo(id)).nguon.conLai).toBe(0);
    ok(await buoc(thuKho, id, { buoc: 'giai_trinh', noiDung: 'Đã nhận đủ 2 hộp còn lại', bangChung: ['phieu-nhan-lan-2.pdf'] }));
    const kiemDat = ok(await buoc(kiemSoat, id, { buoc: 'kiem' }));
    expect(kiemDat).toMatchObject({ trangThai: 'da_kiem', kiem: { dat: true }, dieuConThieu: [] });
    // Người kiểm lại không tự đóng (§5, chốt 25/12).
    expect((await buoc(kiemSoat, id, { buoc: 'dong' })).status).toBe(403);
    const dong = ok(await buoc(owner, id, { buoc: 'dong' }));
    expect(dong).toMatchObject({ trangThai: 'da_dong', dangMo: false });
    expect((await viecCua(id)).every((v) => v.status !== 'open')).toBe(true);

    const mo = ok(await buoc(owner, id, { buoc: 'mo_lai', lyDo: 'Kho báo 1 hộp trong số nhận bù bị móp' }));
    expect(mo).toMatchObject({ trangThai: 'mo_lai', vong: 2, dangMo: true, kiem: null, nguoiNhan: null });
    // Lần kiểm cũ hết hiệu lực: chưa có người kiểm của vòng mới, chưa đóng lại được.
    expect(mo.dieuConThieu).toContain('chưa có người kiểm tra lại');
    expect(mo.dieuConThieu).toContain('chưa có giải trình');
    expect((await buoc(owner, id, { buoc: 'dong' })).status).toBe(409);
    // Lịch sử giữ đủ hai lần: hai lần kiểm, một lần đóng, một lần mở lại; không mất dòng nào.
    const cacBuoc = mo.lichSu.map((x: { buoc: string }) => x.buoc);
    expect(cacBuoc).toEqual(['giao', 'nhan', 'binh_luan', 'giai_trinh', 'kiem', 'giai_trinh', 'kiem', 'dong', 'mo_lai']);
    expect(mo.lichSu.filter((x: { buoc: string }) => x.buoc === 'kiem').map((x: { dat: boolean }) => x.dat)).toEqual([false, true]);
    // Mở lại: ghế nhận việc mới; người giữ ghế nhận lại được.
    expect((await viecCua(id)).filter((v) => v.status === 'open')).toHaveLength(1);
    expect(ok(await buoc(thuKho, id, { buoc: 'nhan' })).trangThai).toBe('dang_xu_ly');
    // Lịch sử chỉ thêm: không sửa, không xoá được (kể cả quyền CSDL).
    const sua = (cau: ReturnType<typeof sql>) => db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await cau.execute(trx); });
    await expect(sua(sql`UPDATE mod_tra_cuu.lich_su SET ai = 'sua' WHERE ho_so_id = ${id}::bigint`)).rejects.toThrow(/chỉ thêm/);
    await expect(sua(sql`DELETE FROM mod_tra_cuu.lich_su WHERE ho_so_id = ${id}::bigint`)).rejects.toThrow(/chỉ thêm/);
    // Nhật ký hồ sơ của lõi có lần giao việc.
    const nk = (await sql<{ data: { event?: string } }>`SELECT data FROM entity_activities WHERE tenant_id = ${tenantId} AND entity_type = 'tra-cuu.ho-so' AND entity_id = ${id} ORDER BY id`.execute(db)).rows;
    expect(nk.map((x) => x.data.event)).toContain('task.created');
  });

  // [2027-01-02 04:20 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu (không nhận từng phần, không biên bản chênh lệch); thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (đóng góp)
  it.skip('danh sách theo phạm vi: thủ kho S1 thấy hồ sơ của S1', async () => {
    const ds = ok<{ items: { id: string; branchCode: string }[] }>(await call(as(thuKho), 'GET', `${M}/ho-so?dangMo=true&branchCode=S1`));
    expect(ds.items.map((x) => x.id)).toContain(id);
  });
});
