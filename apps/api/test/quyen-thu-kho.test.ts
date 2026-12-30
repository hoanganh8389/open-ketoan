// [2026-12-09 kiennt] NT-KHO-011 — vai Nhân viên làm được việc thủ kho; ghi nhận / quyết định xử lý kiểm kê theo đúng vai khai ở manifest (đóng góp)
// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * NT-KHO-011 (theo vị trí nền, vai-tro-nen.json):
 * - Thủ kho: xem / lập phiếu nhập, xuất kho (chờ duyệt), lập + nhận phiếu chuyển kho, lập / sửa / ghi nhận biên bản kiểm kê. Không duyệt, không huỷ phiếu kho, không xác minh / quyết định kiểm kê.
 * - Kế toán hàng hoá: lập phiếu kho, ghi nhận kiểm kê, không duyệt; Kế toán trưởng duyệt phiếu, xác minh, quyết định kiểm kê.
 * - 4 quyền ghi nhận / bỏ ghi nhận / quyết định / huỷ quyết định kiểm kê là rủi ro cao.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { listModulePermissions } from '@bizcity/platform/core/auth';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const tokens: Record<string, string> = {};
const as = (who: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => call(ctx, method, url, payload, { authorization: `Bearer ${tokens[who]}` });
const ok = <T = any>(r: { status: number; body: any }): T => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data as T; };

/** viTri: mã vị trí (vai trò nền) giao toàn đơn vị, hoặc 'staff' = thành viên chưa giao vị trí nào. */
async function addUser(key: string, viTri: string) {
  const email = `${key}@thukho.local`;
  const u = ok<{ id: string }>(await call(ctx, 'POST', '/api/v1/users', { email, fullName: key, role: 'staff', password: 'ThuKho@12345' }));
  if (viTri !== 'staff') ok(await ganViTri(ctx, String(u.id), viTri));
  tokens[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'ThuKho@12345' } })).json().data.token;
}
const quyen = async (who: string) => (ok<{ permissions: string[] }>(await as(who, 'GET', '/api/v1/auth/me'))).permissions;

beforeAll(async () => {
  ctx = await setupTenant();
  const tid = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
  ok(await call(ctx, 'POST', '/api/v1/branches', { code: 'SHOP1', name: 'Cửa hàng 1' }));
  for (const w of [{ code: 'KA-1', branchCode: 'CN01', name: 'Kho hàng', isDefault: true }, { code: 'KA-CL', branchCode: 'CN01', name: 'Kho cách ly' }, { code: 'S1', branchCode: 'SHOP1', name: 'Kho cửa hàng', isDefault: true }]) {
    ok(await call(ctx, 'POST', '/api/v1/warehouses', w));
  }
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NM-TK1', branchCode: 'CN01', docNo: 'NM-TK1', docDate: '2026-11-02', partner: { code: 'NCC-TK', name: 'NCC' },
    lines: [{ lineKey: 'l1', sku: 'TK-SUA', name: 'Sữa thủ kho', unit: 'Hộp', qty: 20, warehouseCode: 'KA-1', lotNo: 'L1', expDate: '2027-06-30', amountBeforeTax: 200_000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 200_000, tax: 0, total: 200_000 },
  }));
  await sql`INSERT INTO stock_purposes (tenant_id, code, name, direction, account_code, is_active) VALUES (${tid}, 'NK-THUA', 'Nhập hàng thừa', 'increase', '7118', true)
    ON CONFLICT DO NOTHING`.execute(db);
  await addUser('thukho', VI_TRI.thuKho);
  await addUser('ketoan', VI_TRI.keToanHangHoa);
  await addUser('ktt', VI_TRI.keToanTruong);
  await addUser('xem', 'staff');
}, 300_000);
afterAll(async () => { await ctx.app.close(); });

describe('NT-KHO-011 — quyền theo vai', () => {
  it('Thủ kho có quyền xem / lập phiếu nhập xuất kho, lập chuyển kho, nhận hàng, lập + ghi nhận kiểm kê; không có duyệt, huỷ, xác minh, quyết định', async () => {
    const p = await quyen('thukho');
    expect(p).toEqual(expect.arrayContaining(['kho:adjustment-read', 'kho:adjustment-create', 'kho:transfer-read', 'kho:transfer-create', 'kho:transfer-receive',
      'kho:stock-count-read', 'kho:stock-count-create', 'kho:stock-count-update', 'kho:stock-count-record']));
    for (const k of ['kho:adjustment-approve', 'kho:adjustment-cancel', 'kho:transfer-cancel', 'kho:stock-count-verify', 'kho:stock-count-decide', 'kho:stock-count-decide-cancel']) expect(p).not.toContain(k);
  });

  it('Kế toán hàng hoá: lập phiếu kho, ghi nhận kiểm kê có; duyệt phiếu, xác minh, quyết định không. Kế toán trưởng duyệt, xác minh, quyết định', async () => {
    const kt = await quyen('ketoan');
    expect(kt).toEqual(expect.arrayContaining(['kho:adjustment-read', 'kho:adjustment-create', 'kho:stock-count-record']));
    for (const k of ['kho:adjustment-approve', 'kho:stock-count-verify', 'kho:stock-count-decide']) expect(kt).not.toContain(k);
    expect(await quyen('ktt')).toEqual(expect.arrayContaining(['kho:adjustment-approve', 'kho:stock-count-verify', 'kho:stock-count-decide']));
    // Thành viên chưa giao vị trí: không có quyền kho nào
    expect((await quyen('xem')).filter((k) => k.startsWith('kho:'))).toEqual([]);
  });

  it('4 quyền ghi nhận / quyết định kiểm kê là rủi ro cao', () => {
    const risk = new Map(listModulePermissions().map((p) => [p.key, p.risk]));
    for (const k of ['kho:stock-count-record', 'kho:stock-count-unrecord', 'kho:stock-count-decide', 'kho:stock-count-decide-cancel']) expect(risk.get(k)).toBe('high');
  });
});

describe('NT-KHO-011 — thủ kho làm việc kho qua API', () => {
  it('Phiếu nhập kho: thủ kho xem danh sách, lập = chờ duyệt; duyệt, huỷ bị chặn; kế toán trưởng duyệt', async () => {
    ok(await as('thukho', 'GET', '/api/v1/kho/phieu?huong=nhap'));
    // Ô chọn hàng: thủ kho tìm được mặt hàng + số lượng tồn (không cần quyền báo cáo)
    const mh = ok<{ sku: string; stock: number | null }[]>(await as('thukho', 'GET', '/api/v1/inventory/items?search=TK-SUA&branchCode=CN01'));
    expect(mh.find((x) => x.sku === 'TK-SUA')?.stock).toBe(20);
    const body = { key: 'thukho-nk-0001-abcdef', docDate: '2026-11-10', branchCode: 'CN01', purposeCode: 'NK-THUA', lines: [{ lineKey: '1', sku: 'TK-SUA', name: 'Sữa thủ kho', unit: 'Hộp', qty: 2, price: 10_000 }] };
    const r = ok<{ docKey: string; status: string }>(await as('thukho', 'POST', '/api/v1/kho/phieu-nhap', body));
    expect(r.status).toBe('pending');
    ok(await as('thukho', 'GET', `/api/v1/kho/phieu/chi-tiet?ref=${encodeURIComponent(`kho.nhap:${r.docKey}`)}`));
    expect((await as('thukho', 'POST', '/api/v1/kho/phieu-nhap/duyet', { docKey: r.docKey })).status).toBe(403);
    expect((await as('thukho', 'POST', '/api/v1/kho/phieu-nhap/huy', { docKey: r.docKey, reason: 'thử' })).status).toBe(403);
    ok(await as('ktt', 'POST', '/api/v1/kho/phieu-nhap/duyet', { docKey: r.docKey }));
  });

  it('Chuyển kho: thủ kho lập nháp, không tự duyệt xuất; kế toán trưởng duyệt xuất; thủ kho nhận hàng được; huỷ bị chặn', async () => {
    ok(await as('thukho', 'GET', '/api/v1/kho/transfers'));
    // Thủ kho không giữ kho:transfer-approve-issue: lưu nháp rồi người có quyền duyệt xuất (BL-04)
    const t = ok<{ id: string; status: string }>(await as('thukho', 'POST', '/api/v1/kho/transfers', {
      docDate: '2026-11-11', fromBranchCode: 'CN01', toBranchCode: 'SHOP1', note: 'Thủ kho chuyển', mode: 'draft', lines: [{ lineKey: 'a', sku: 'TK-SUA', name: 'Sữa thủ kho', unit: 'Hộp', qty: 3 }],
    }));
    expect((await as('thukho', 'POST', `/api/v1/kho/transfers/${t.id}/ship`, {})).status).toBe(403);
    ok(await as('ktt', 'POST', `/api/v1/kho/transfers/${t.id}/ship`, {}));
    expect((await as('thukho', 'POST', `/api/v1/kho/transfers/${t.id}/cancel`, { reason: 'thử' })).status).toBe(403);
    const n = ok<{ status: string }>(await as('thukho', 'POST', `/api/v1/kho/transfers/${t.id}/receive`, { receivedDate: '2026-11-12', lines: [{ lineKey: 'a', receivedQty: 3 }] }));
    expect(n.status).toBe('received');
  });

  it('Kiểm kê: thủ kho lấy số tồn, lập, sửa biên bản nháp và ghi nhận; quyết định chỉ Kế toán trưởng', async () => {
    const book = ok<{ lines: Record<string, unknown>[] }>(await as('thukho', 'GET', '/api/v1/kho/kiem-ke/so-ton?branchCode=CN01&warehouse=KA-1&date=2026-11-30'));
    expect(book.lines.length).toBeGreaterThan(0);
    const lines = book.lines.map((l) => ({ ...l, countedQty: Number(l.bookQty) - 1 }));
    const draft = { countDate: '2026-11-30', branchCode: 'CN01', warehouseCode: 'KA-1', quarantineWarehouse: 'KA-CL', purpose: 'Thủ kho kiểm kê', members: [{ name: 'Thủ kho', title: 'Thủ kho', represent: 'Kho' }], lines };
    const c = ok<{ id: string }>(await as('thukho', 'POST', '/api/v1/kho/kiem-ke', draft));
    ok(await as('thukho', 'PUT', `/api/v1/kho/kiem-ke/${c.id}`, { ...draft, purpose: 'Thủ kho sửa nháp' }));
    ok(await as('thukho', 'POST', `/api/v1/kho/kiem-ke/${c.id}/ghi-nhan`, {}));
    const qd = { decisionNo: 'QĐ-TK', decisionDate: '2026-12-05' };
    expect((await as('thukho', 'POST', `/api/v1/kho/kiem-ke/${c.id}/quyet-dinh`, qd)).status).toBe(403);
    expect((await as('ketoan', 'POST', `/api/v1/kho/kiem-ke/${c.id}/quyet-dinh`, qd)).status).toBe(403);
    // Kế toán trưởng qua được cửa quyền (chặn ở luật nghiệp vụ: chưa xác minh → 409)
    expect((await as('ktt', 'POST', `/api/v1/kho/kiem-ke/${c.id}/quyet-dinh`, qd)).status).toBe(409);
  });
});
