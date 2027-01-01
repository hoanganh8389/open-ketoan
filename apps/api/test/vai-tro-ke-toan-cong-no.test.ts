// [2026-12-31 04:57 PM Johnny Chu - Chu Hoàng Anh] KTCN-HT — ca kiểm hiện trạng vai trò Kế toán công nợ (hai chi nhánh)
/**
 * Hai nhóm:
 * - "Giữ nguyên": luật đang đúng, đỏ là lỗi.
 * - "Hiện trạng chờ BA quyết": chỉ ghi lại hành vi hôm nay, KHÔNG phải mong đợi đã duyệt. Đỏ nghĩa là hành vi đã đổi:
 *   đối chiếu câu tương ứng trong bảng quyết định của BA rồi sửa ca theo câu trả lời đã ký.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

type Kq = { status: number; body: any };
let ctx: TestCtx;
let tid = '';
let donA = '';
let donB = '';
const tok: Record<string, string> = {};
const id: Record<string, string> = {};
const cn: Record<string, string> = {};
const data = (r: Kq) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const chu = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown): Promise<Kq> => call(ctx, method, url, payload);
const as = (ai: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, payload?: unknown): Promise<Kq> =>
  call(ctx, method, url, payload, { authorization: `Bearer ${tok[ai]}` });
const bang = '/api/v1/purchase/documents';
let n = 0;
const phieu = (kind: 'order' | 'receipt', branchCode: string) => ({
  kind, docDate: '2026-12-10', branchCode, partnerCode: 'NCC-CN', priceIncludesVat: false, orderDiscount: {},
  lines: [{ lineKey: `l${++n}`, sku: 'CN-1', name: 'Hàng thử', unit: 'Lon', taxCode: 'V08', qty: 10, price: 100000, lineType: 'buy' }],
});
const quyTrinh = (type: 'mua-hang.order' | 'mua-hang.receipt', on: boolean) => chu('PUT', `/api/v1/approval-flows/${type}`, { type, on, levels: {}, selfApprove: false, reason: 'Phép thử vai trò' });
const dong = (docId: string) => db.selectFrom('purchase_documents').select(['status', 'created_by', 'data']).where('tenant_id', '=', tid).where('id', '=', docId).executeTakeFirstOrThrow();
const suKien = async () => (await db.selectFrom('accounting_events').select('id').where('tenant_id', '=', tid).execute()).length;

/** Tạo người dùng, giao từng ghế [vai trò, chi nhánh | null = toàn đơn vị, thời hạn], rồi đăng nhập. */
async function nguoi(ten: string, ghe: [string, string | null, Record<string, unknown>?][]) {
  const email = `${ten}@ktcn.local`;
  id[ten] = String(data(await chu('POST', '/api/v1/users', { email, fullName: ten, role: 'staff', password: 'Ktcn@12345' })).id);
  for (const [vai, noi, han] of ghe) data(await ganViTri(ctx, id[ten], vai, noi ? { type: 'branch', id: cn[noi] } : { type: 'tenant' }, han));
  tok[ten] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Ktcn@12345' } })).json().data.token;
}

beforeAll(async () => {
  ctx = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  data(await chu('POST', '/api/v1/branches', { code: 'CN02', name: 'Chi nhánh 02' }));
  for (const b of data(await chu('GET', '/api/v1/branches'))) cn[b.code] = String(b.id);
  for (const c of ['CN01', 'CN02']) data(await chu('POST', '/api/v1/warehouses', { code: `KHO-${c}`, branchCode: c, name: `Kho ${c}`, isDefault: true }));
  data(await chu('PUT', '/api/v1/partners/NCC-CN', { name: 'NCC thử', kind: 'supplier' }));
  await db.insertInto('products').values({ tenant_id: tid, sku: 'CN-1', name: 'Hàng thử', unit: 'Lon', tax_in_code: 'V08' }).execute();
  await nguoi('congNoA', [[VI_TRI.keToanCongNo, 'CN01']]);
  await nguoi('congNoToan', [[VI_TRI.keToanCongNo, null]]);
  await nguoi('haiGhe', [[VI_TRI.keToanCongNo, 'CN01'], [VI_TRI.muaHang, 'CN02']]);
  await nguoi('kiem', [[VI_TRI.keToanCongNo, 'CN01'], [VI_TRI.muaHang, 'CN01']]);
  await nguoi('hetHan', [[VI_TRI.keToanCongNo, 'CN01', { validFrom: '2026-01-01', validTo: '2026-06-30' }]]);
  await nguoi('thuHoi', [[VI_TRI.keToanCongNo, 'CN01']]);
  await nguoi('truong', [[VI_TRI.keToanTruong, null]]);
  await nguoi('tongHop', [[VI_TRI.keToanTongHop, null]]);
  donA = String(data(await chu('POST', bang, phieu('order', 'CN01'))).id);
  donB = String(data(await chu('POST', bang, phieu('order', 'CN02'))).id);
});
afterAll(async () => { await ctx.app.close(); });

describe('Kế toán công nợ — giữ nguyên', () => {
  it('ở CN01: danh sách chỉ có phiếu CN01; mở phiếu CN02 báo ngoài chi nhánh', async () => {
    const ds = data(await as('congNoA', 'GET', bang));
    const ids = (Array.isArray(ds) ? ds : ds.items ?? ds.rows).map((d: { id: string }) => String(d.id));
    expect(ids).toContain(donA);
    expect(ids).not.toContain(donB);
    data(await as('congNoA', 'GET', `${bang}/${donA}`));
    const r = await as('congNoA', 'GET', `${bang}/${donB}`);
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).toContain('BRANCH_OUT_OF_SCOPE');
  });

  it('không lập, không xoá đơn mua; đơn không đổi', async () => {
    expect((await as('congNoA', 'POST', bang, phieu('order', 'CN01'))).status).toBe(403);
    expect((await as('congNoA', 'POST', `${bang}/${donA}/cancel`)).status).toBe(403);
    expect((await dong(donA)).status).toBe('draft');
  });

  it('hai ghế không dùng chung quyền: lập được ở CN02 (Mua hàng), không lập được ở CN01 (Công nợ)', async () => {
    data(await as('haiGhe', 'POST', bang, phieu('order', 'CN02')));
    expect((await as('haiGhe', 'POST', bang, phieu('order', 'CN01'))).status).toBe(403);
  });

  it('lần gán đã hết hạn thì không xem được', async () => {
    expect((await as('hetHan', 'GET', `${bang}/${donA}`)).status).toBe(403);
  });

  it('thu hồi vai trò: phiên đang mở mất quyền ở yêu cầu kế tiếp', async () => {
    data(await as('thuHoi', 'GET', `${bang}/${donA}`));
    const gan = data(await chu('GET', `/api/v1/permissions/access/${id.thuHoi}`)).assignments.find((g: { id: string }) => g.id !== 'primary');
    data(await chu('POST', `/api/v1/users/${id.thuHoi}/roles/${gan.id}/revoke`, { reason: 'Phép thử thu hồi', confirmPassword: 'Test@123' }));
    expect((await as('thuHoi', 'GET', `${bang}/${donA}`)).status).toBe(403);
  });

  it('không xem được quyền của người khác', async () => {
    expect((await as('congNoA', 'GET', `/api/v1/permissions/access/${id.truong}`)).status).toBe(403);
  });
});

// [2026-12-31 10:21 PM Johnny Chu - Chu Hoàng Anh] NGUOI-LAP-KHONG-DUYET — câu 7 đã chốt 31/12: ba ca hiện trạng "tự duyệt được" đổi thành luật chặn
describe('Câu 7 đã chốt — người lập không tự duyệt', () => {
  it('quy trình tắt: người kiêm Mua hàng + Công nợ lập đơn rồi tự duyệt thì bị chặn', async () => {
    data(await quyTrinh('mua-hang.order', false));
    const u = `${bang}/${data(await as('kiem', 'POST', bang, phieu('order', 'CN01'))).id}`;
    data(await as('kiem', 'POST', `${u}/submit`));
    const r = await as('kiem', 'POST', `${u}/approve`);
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).toContain('người lập');
    expect((await dong(u.split('/').pop()!)).status).toBe('pending_approval');
  });

  it('quy trình bật: người lập không tự kiểm cấp 1', async () => {
    data(await quyTrinh('mua-hang.order', true));
    const u = `${bang}/${data(await as('kiem', 'POST', bang, phieu('order', 'CN01'))).id}`;
    data(await as('kiem', 'POST', `${u}/submit`));
    const r = await as('kiem', 'POST', `${u}/step`, { action: 'check' });
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).toContain('người lập');
  });

  it('Kế toán trưởng lập phiếu nhập rồi tự duyệt: bị chặn, không ghi sổ', async () => {
    data(await quyTrinh('mua-hang.receipt', false));
    const truoc = await suKien();
    const u = `${bang}/${data(await as('truong', 'POST', bang, phieu('receipt', 'CN01'))).id}`;
    data(await as('truong', 'POST', `${u}/submit`));
    expect((await as('truong', 'POST', `${u}/approve`)).status).toBe(403);
    expect((await dong(u.split('/').pop()!)).status).toBe('pending_approval');
    expect(await suKien()).toBe(truoc);
  });
});

// [2027-01-01 10:12 AM Johnny Chu - Chu Hoàng Anh] QUYEN-CONG-NO-GON — câu 1, 2 đã chốt 01/01/2027: ba ca hiện trạng "ghi được danh mục chung" đổi thành luật chặn
describe('Câu 1, 2 đã chốt — Kế toán công nợ không ghi danh mục chung', () => {
  it('câu 1: không thêm, sửa, xoá chi nhánh, kể cả khi giữ vai trò toàn đơn vị', async () => {
    for (const ai of ['congNoToan', 'congNoA']) {
      expect((await as(ai, 'POST', '/api/v1/branches', { code: 'CN09', name: 'Chi nhánh 09' })).status).toBe(403);
      expect((await as(ai, 'PATCH', '/api/v1/branches/CN01', { name: 'Đổi tên' })).status).toBe(403);
      expect((await call(ctx, 'DELETE', '/api/v1/branches/CN01', undefined, { authorization: `Bearer ${tok[ai]}` })).status).toBe(403);
    }
  });

  it('câu 1: không lập được thẻ tài sản, không sinh thẻ', async () => {
    const the = { code: 'TS-CN', name: 'Thẻ thử', kind: 'fixed_asset', branchCode: 'CN01', originalCost: 50_000_000, usefulLifeMonths: 60,
      inServiceDate: '2026-12-01', startDate: '2026-12-01', assetAccount: '2111', depreciationAccount: '2141', expenseAccount: '6424' };
    for (const ai of ['congNoToan', 'congNoA']) expect((await as(ai, 'POST', '/api/v1/assets', the)).status).toBe(403);
    // Cùng thân dữ liệu, người có quyền vẫn lập được: 403 ở trên là do quyền, không do dữ liệu sai.
    expect((await chu('POST', '/api/v1/assets', the)).status).toBe(201);
  });

  it('câu 2: không thêm được nhà cung cấp, vẫn đọc được danh sách', async () => {
    for (const ai of ['congNoToan', 'congNoA']) expect((await as(ai, 'PUT', '/api/v1/partners/NCC-MOI', { name: 'NCC mới', kind: 'supplier' })).status).toBe(403);
    expect((await as('congNoToan', 'GET', '/api/v1/partners')).status).toBe(200);
  });
});

describe('Hiện trạng chờ BA quyết — không phải mong đợi đã duyệt', () => {
  it('câu 3, 4: không nhập được hoá đơn đầu vào, không lập được yêu cầu thanh toán', async () => {
    const hoaDon = { partnerCode: 'NCC-CN', form: '1', series: 'C26TCN', no: '1', date: '2026-12-10', sellerTaxCode: '0101234567', totalBeforeTax: 1_000_000, totalTax: 80_000, total: 1_080_000, source: 'excel',
      lines: [{ nccSku: 'x', nccName: 'x', nccUnit: 'LON', qty: 10, price: 100_000, amount: 1_000_000, taxRate: 8, taxAmount: 80_000 }] };
    const hd = await as('congNoA', 'POST', '/api/v1/purchase/invoices', hoaDon);
    expect(hd.status).toBe(403);
    expect(JSON.stringify(hd.body)).toContain('mua-hang:supplier-invoice-create');
    const yc = await as('congNoA', 'POST', '/api/v1/payment-requests', { requestDate: '2026-12-10', branchCode: 'CN01', partnerCode: 'NCC-CN', amount: 1_000_000 });
    expect(yc.status).toBe(403);
    expect(JSON.stringify(yc.body)).toContain('documents:write');
  });

  it('câu 10: Kế toán tổng hợp có quyền duyệt, xoá không khai trong vai trò (kéo theo documents:write)', async () => {
    const co: string[] = data(await chu('GET', `/api/v1/permissions/access/${id.tongHop}`)).permissions;
    expect(co).toEqual(expect.arrayContaining(['quy:payment-voucher-approve', 'mua-hang:document-approve', 'he-thong:branch-delete']));
  });
});
