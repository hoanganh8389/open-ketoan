// [2026-12-27 12:45 PM Johnny Chu - Chu Hoàng Anh] BL-16 — UAT28, UAT29, UAT31, UAT32 qua API thật: hạn mức theo phân công, phạm vi tới kho, uỷ quyền theo giờ, quyền lúc ký
/**
 * Giá trị phiếu = số lượng × đơn giá bình quân tháng gần nhất đã tính giá vốn (chủ chốt 27/12): nhập mua tháng 11 giá 1.000.000 / hộp, chạy tính giá vốn
 * tháng 11, phiếu chuyển kho tháng 12. Người lập (An) là Kế toán trưởng; người duyệt là Giám đốc chi nhánh gán theo chi nhánh / kho, có hoặc không có hạn mức.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, VI_TRI, type NoiGan, type TestCtx } from './helpers.js';

interface ChuKy { nguoi: string | null; lucKy: string; lucKyNhan: string; homNay: { conQuyen: boolean; lyDo: string } | null; phanCong: { amountMax?: number | null } | null; buoc: unknown[] }
interface ThamQuyen { giaTri: number; dongChuaGia: number; giaiThich: { duoc: boolean; lyDo: string; buoc: { step: string }[] }; nguoiDuyetDuoc: { ten: string }[]; chuKyXuat: ChuKy | null }
type Tra<T = { id: string; status: string; docNo: string }> = { status: number; body: { data: T; error?: { message: string } } };
let ctx: TestCtx, tenantId: string;
const tok: Record<string, string> = {}, uid: Record<string, string> = {}, gan: Record<string, string> = {}, kho: Record<string, string> = {};
const URL_CK = '/api/v1/kho/transfers';
const GIA = 1_000_000;
const ok = <T>(r: Tra<T>) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const as = <T = { id: string; status: string; docNo: string }>(u: string, method: 'GET' | 'POST', url: string, payload?: unknown) =>
  call(ctx, method, url, payload, { authorization: `Bearer ${tok[u]}` }) as Promise<Tra<T>>;
/** Phiếu nháp do An lập: `hop` hộp × 1.000.000 từ kho của CN01 sang SD. */
const nhap = async (hop: number, tuKho = '106', sku = 'HANG16') =>
  ok(await as('an', 'POST', URL_CK, { docDate: '2026-12-05', fromBranchCode: 'CN01', fromWarehouse: tuKho, toBranchCode: 'SD', mode: 'draft', lines: [{ lineKey: 'a', sku, name: sku, unit: 'hộp', qty: hop }] }));
const duyet = (u: string, id: string) => as(u, 'POST', `${URL_CK}/${id}/ship`, {});
const thamQuyen = async (u: string, id: string) => ok(await as<ThamQuyen>(u, 'GET', `${URL_CK}/${id}/tham-quyen`));
const trangThai = async (id: string) => (await sql<{ s: string }>`SELECT status AS s FROM stock_transfer_docs WHERE id = ${id}::bigint`.execute(db)).rows[0]!.s;
const soSo = async (id: string) => Number((await sql<{ n: string }>`SELECT count(*)::text AS n FROM accounting_events WHERE doc_key LIKE ${`erp:ck:${id}:%`}`.execute(db)).rows[0]!.n);

async function nguoi(key: string, ten: string, viTri: string, scope: NoiGan = { type: 'tenant' }, extra: Record<string, unknown> = {}) {
  const email = `${key}.bl16@example.test`;
  const u = (await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: ten, role: 'staff', password: 'ThamQuyen@12345' })).body.data;
  uid[key] = String(u.id);
  const g = await ganViTri(ctx, uid[key]!, viTri, scope, extra);
  expect(g.status, JSON.stringify(g.body).slice(0, 400)).toBeLessThan(300);
  gan[key] = String(g.body.data.id);
  tok[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'ThamQuyen@12345' } })).json().data.token;
}

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  ok(await call(ctx, 'POST', '/api/v1/branches', { code: 'SD', name: 'Cửa hàng' }));
  for (const w of [{ code: '106', branchCode: 'CN01', name: 'Kho 106', isDefault: true }, { code: '109', branchCode: 'CN01', name: 'Kho 109' }, { code: 'SD-1', branchCode: 'SD', name: 'Kho cửa hàng', isDefault: true }]) ok(await call(ctx, 'POST', '/api/v1/warehouses', w));
  for (const w of (await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/warehouses')).body.data) kho[w.code] = String(w.id);
  const cn01 = String((await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = 'CN01'`.execute(db)).rows[0]!.id);
  // Nhập mua tháng 11 ở cả hai kho rồi tính giá vốn tháng 11: đơn giá bình quân 1.000.000
  for (const [wh, key] of [['106', 'NK-BL16-1'], ['109', 'NK-BL16-2']] as const) {
    ok(await call(ctx, 'POST', '/api/v1/documents', {
      docType: 'purchase', docKey: key, branchCode: 'CN01', docNo: key, docDate: '2026-11-02', partner: { code: 'NCC-BL16', name: 'NCC BL-16' },
      lines: [{ lineKey: 'l1', sku: 'HANG16', name: 'Hàng BL-16', unit: 'hộp', qty: 500, warehouseCode: wh, amountBeforeTax: 500 * GIA, taxCode: 'V08', taxAmount: 0 }],
      totals: { beforeTax: 500 * GIA, tax: 0, total: 500 * GIA },
    }));
  }
  ok(await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-11' }));
  await nguoi('an', 'An Người Lập', VI_TRI.keToanTruong);
  await nguoi('mai', 'Mai Giám Đốc', VI_TRI.gdcn, { type: 'branch', id: cn01 }, { amountMax: 50_000_000 });
  await nguoi('minh', 'Minh Giám Đốc', VI_TRI.gdcn, { type: 'branch', id: cn01 }, { amountMax: 100_000_000 });
  await nguoi('binh', 'Bình Kho 106', VI_TRI.gdcn, { type: 'warehouse', id: kho['106']! });
});
afterAll(async () => { await ctx?.app.close(); });

describe('BL-16 — thẩm quyền duyệt xuất phiếu chuyển kho trên chính phiếu', () => {
  it('UAT28 Mai duyệt phiếu 60 triệu bị từ chối vì vượt hạn mức 50 triệu; câu báo nêu Minh là người duyệt được; Minh duyệt được', async () => {
    const p = await nhap(60);
    const tq = await thamQuyen('mai', p.id);
    expect(tq.giaTri).toBe(60 * GIA);
    expect(tq.dongChuaGia).toBe(0);
    expect(tq.giaiThich.duoc).toBe(false);
    expect(tq.giaiThich.buoc.map((b) => b.step)).toContain('condition');
    expect(tq.nguoiDuyetDuoc.map((u) => u.ten)).toContain('Minh Giám Đốc');
    expect(tq.nguoiDuyetDuoc.map((u) => u.ten)).not.toContain('Mai Giám Đốc');
    expect(tq.nguoiDuyetDuoc.map((u) => u.ten)).not.toContain('An Người Lập'); // người lập không tự duyệt (BL-04)
    const r = await duyet('mai', p.id);
    expect(r.status).toBe(403);
    expect(r.body.error!.message).toMatch(/60\.000\.000 đ/);
    expect(r.body.error!.message).toMatch(/hạn mức duyệt 50\.000\.000 đ/);
    expect(r.body.error!.message).toMatch(/Minh Giám Đốc/);
    expect(await trangThai(p.id)).toBe('draft');
    expect(await soSo(p.id)).toBe(0);
    // bằng chứng của lần bị từ chối giữ quyết định của bộ tính (Δ3)
    const ev = (await sql<{ a: { allowed: boolean; reasonCode: string }[] }>`
      SELECT after_data->'authz' AS a FROM audit_logs WHERE tenant_id = ${tenantId} AND action = 'kho.transfer.ship' AND object_id = ${p.id} AND NOT result_ok ORDER BY id DESC LIMIT 1`.execute(db)).rows[0]!.a;
    expect(ev.at(-1)).toMatchObject({ allowed: false, reasonCode: 'AUTHZ-CONDITION' });
    expect(ok(await duyet('minh', p.id)).status).toBe('shipped');
  });

  it('UAT28 biên: phiếu đúng bằng hạn mức 50 triệu Mai duyệt được', async () => {
    const p = await nhap(50);
    expect(ok(await duyet('mai', p.id)).status).toBe('shipped');
  });

  it('UAT29 Bình có kho 106 không xuất được phiếu của kho 109 dù cùng chi nhánh; phiếu kho 106 xuất được', async () => {
    const p109 = await nhap(2, '109');
    const r = await duyet('binh', p109.id);
    expect(r.status).toBe(403);
    expect(r.body.error!.message).toMatch(/không chứa kho 109 của chi nhánh CN01/);
    expect(await trangThai(p109.id)).toBe('draft');
    const p106 = await nhap(2, '106');
    expect(ok(await duyet('binh', p106.id)).status).toBe('shipped');
  });

  it('UAT31 uỷ quyền theo giờ: trong giờ Hà duyệt được (trong hạn mức riêng 20 triệu), vượt hạn mức bị từ chối; hết giờ bị từ chối ở máy chủ', async () => {
    const cn01 = String((await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = 'CN01'`.execute(db)).rows[0]!.id);
    const het = new Date(Date.now() + 6000);
    await nguoi('ha', 'Hà Uỷ Quyền', VI_TRI.gdcn, { type: 'branch', id: cn01 }, { amountMax: 20_000_000, validUntil: het.toISOString() });
    // [2026-12-27 01:28 PM Johnny Chu - Chu Hoàng Anh] BL-16 — lát 2 phần B: hộp Tài khoản đọc hạn mức và giờ hết từ danh sách phân công
    const lanGan = async () => (await call<{ data: { assignments: { id: string; active: boolean; amountMax: number | null; validUntil: string | null }[] } }>(ctx, 'GET', `/api/v1/users/${uid.ha}/roles`)).body.data.assignments.find((x) => x.id === gan.ha)!;
    expect(await lanGan()).toMatchObject({ active: true, amountMax: 20_000_000, validUntil: het.toISOString() });
    const [a, b, c] = [await nhap(10), await nhap(30), await nhap(10)];
    expect(ok(await duyet('ha', a.id)).status).toBe('shipped');
    const vuot = await duyet('ha', b.id);
    expect(vuot.status).toBe(403);
    expect(vuot.body.error!.message).toMatch(/hạn mức duyệt 20\.000\.000 đ/);
    await new Promise((r) => setTimeout(r, Math.max(0, het.getTime() - Date.now()) + 300));
    const muon = await duyet('ha', c.id);
    expect((await lanGan()).active).toBe(false);
    expect(muon.status).toBe(403);
    expect(await trangThai(c.id)).toBe('draft');
    expect(await soSo(c.id)).toBe(0);
  });

  it('UAT32 Bình ký xuất: lúc ký "Đúng thẩm quyền"; sau khi thu hồi phân công vẫn đúng lúc ký, hôm nay "Không còn quyền"; phiếu cũ không bằng chứng "Không kết luận được"', async () => {
    const p = await nhap(3, '106');
    ok(await duyet('binh', p.id));
    const truoc = (await thamQuyen('an', p.id)).chuKyXuat!;
    expect(truoc).toMatchObject({ nguoi: 'Bình Kho 106', lucKy: 'dung', lucKyNhan: 'Đúng thẩm quyền', homNay: { conQuyen: true } });
    expect(truoc.buoc.length).toBeGreaterThan(0);
    expect((await call(ctx, 'POST', `/api/v1/users/${uid.binh}/roles/${gan.binh}/revoke`, { reason: 'Chuyển việc (BL-16)' })).status).toBe(200);
    const sau = (await thamQuyen('an', p.id)).chuKyXuat!;
    expect(sau).toMatchObject({ lucKy: 'dung', lucKyNhan: 'Đúng thẩm quyền', homNay: { conQuyen: false, lyDo: 'Không còn quyền' } });
    // Phiếu cũ (trước BL-16): đã xuất nhưng bằng chứng không có quyết định thẩm quyền
    const cu = (await sql<{ id: string }>`
      INSERT INTO stock_transfer_docs (tenant_id, doc_no, doc_date, from_branch_code, from_warehouse, to_branch_code, to_warehouse, note, status, lines, out_doc_key, in_doc_key, created_actor, edited_actor, shipped_actor)
      VALUES (${tenantId}, 'CK-CU-BL16', '2026-10-05', 'CN01', '106', 'SD', 'SD-1', '', 'shipped', ${JSON.stringify([{ lineKey: 'a', sku: 'HANG16', name: 'HANG16', unit: 'hộp', qty: 1 }])}::jsonb, '', '',
              ${`user:${uid.an}`}, ${`user:${uid.an}`}, ${`user:${uid.minh}`}) RETURNING id::text`.execute(db)).rows[0]!.id;
    expect((await thamQuyen('an', cu)).chuKyXuat).toMatchObject({ nguoi: 'Minh Giám Đốc', lucKy: 'khong-ket-luan', lucKyNhan: 'Không kết luận được' });
  });

  it('dòng chưa có giá vốn: không cộng vào giá trị, cho duyệt và nhắc trong câu trả lời (chủ chốt 27/12)', async () => {
    const p = await nhap(5, '106', 'HANG-MOI-BL16');
    const tq = await thamQuyen('mai', p.id);
    expect(tq).toMatchObject({ giaTri: 0, dongChuaGia: 1, giaiThich: { duoc: true } });
    expect(ok(await duyet('mai', p.id)).status).toBe('shipped');
    const ghi = (await sql<{ g: { dongChuaGia: number; giaTri: number } }>`
      SELECT after_data->'notes'->${`thamQuyenXuat:${p.id}`} AS g FROM audit_logs WHERE tenant_id = ${tenantId} AND action = 'kho.transfer.ship' AND object_id = ${p.id} AND result_ok`.execute(db)).rows[0]!.g;
    expect(ghi).toMatchObject({ giaTri: 0, dongChuaGia: 1 });
  });

  it('lập và xuất luôn cũng qua bộ tính: bằng chứng của lệnh lập giữ quyết định, chữ ký xuất đọc lại được', async () => {
    const r = await as('an', 'POST', URL_CK, { docDate: '2026-12-06', fromBranchCode: 'CN01', fromWarehouse: '106', toBranchCode: 'SD', lines: [{ lineKey: 'a', sku: 'HANG16', name: 'HANG16', unit: 'hộp', qty: 60 }] });
    expect(ok(r).status).toBe('shipped');
    const ev = (await sql<{ a: { allowed: boolean; permission: string }[] }>`
      SELECT after_data->'authz' AS a FROM audit_logs WHERE tenant_id = ${tenantId} AND action = 'kho.transfer.create' AND after_data->'notes' ? ${`thamQuyenXuat:${r.body.data.id}`}`.execute(db)).rows[0]!.a;
    expect(ev.at(-1)).toMatchObject({ allowed: true, permission: 'kho:transfer-approve-issue' });
    expect((await thamQuyen('an', r.body.data.id)).chuKyXuat).toMatchObject({ nguoi: 'An Người Lập', lucKy: 'dung' });
  });
});
