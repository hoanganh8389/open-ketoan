// [2026-12-31 10:21 PM Johnny Chu - Chu Hoàng Anh] NGUOI-LAP-KHONG-DUYET — chứng từ mua: người lập, người sửa cuối không tự duyệt; đơn vị nhỏ được cho phép từng loại
/** Chủ đơn vị cũng bị chặn. Bật lại quy trình về mặc định (chưa cho tự duyệt) rồi thử bằng hai Kế toán trưởng và chủ đơn vị. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { lyDoKhongTuDuyet, nguoiSuaCuoi } from '../src/phan-he/mua-hang/nguoi-lap.js';
import type { CauHinhDuyet } from '../src/phan-he/mua-hang/duyet-nhieu-cap.js';
import { call, nguoiViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

const BANG = '/api/v1/purchase/documents';
let chu: TestCtx, a: TestCtx & { userId: string }, b: TestCtx & { userId: string };
let tid = '', n = 0;
const data = (r: { status: number; body: any }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const than = (kind: string, qty = 10) => ({ kind, docDate: '2026-12-10', branchCode: 'CN01', partnerCode: 'NCC-NL', priceIncludesVat: false, orderDiscount: {},
  lines: [{ lineKey: `l${++n}`, sku: 'NL-1', name: 'Hàng thử', unit: 'Lon', taxCode: 'V08', qty, price: 100000, lineType: 'buy' }] });
const quyTrinh = (type: string, them: Record<string, unknown>) => call(chu, 'PUT', `/api/v1/approval-flows/${type}`, { type, on: false, levels: {}, reason: 'Thử người lập', ...them });
const lap = async (c: TestCtx, kind: string) => { const d = data(await call(c, 'POST', BANG, than(kind))); return { id: String(d.id), u: `${BANG}/${d.id}` }; };
const trinh = async (c: TestCtx, u: string) => data(await call(c, 'POST', `${u}/submit`));
const dong = (id: string) => db.selectFrom('purchase_documents').select(['status', 'data']).where('tenant_id', '=', tid).where('id', '=', id).executeTakeFirstOrThrow();
const suKien = async () => (await db.selectFrom('accounting_events').select('id').where('tenant_id', '=', tid).execute()).length;

beforeAll(async () => {
  chu = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', chu.tenantCode).executeTakeFirstOrThrow()).id);
  data(await call(chu, 'POST', '/api/v1/warehouses', { code: 'KHO-NL', branchCode: 'CN01', name: 'Kho', isDefault: true }));
  data(await call(chu, 'PUT', '/api/v1/partners/NCC-NL', { name: 'NCC thử', kind: 'supplier' }));
  await db.insertInto('products').values({ tenant_id: tid, sku: 'NL-1', name: 'Hàng thử', unit: 'Lon', tax_in_code: 'V08' }).execute();
  a = await nguoiViTri(chu, VI_TRI.keToanTruong);
  b = await nguoiViTri(chu, VI_TRI.keToanTruong);
  for (const t of ['mua-hang.order', 'mua-hang.receipt']) data(await quyTrinh(t, { selfApprove: false }));
});
afterAll(async () => { await chu.app.close(); });

describe('Người lập không tự duyệt chứng từ mua', () => {
  it('đơn vị chưa chỉnh gì: loại chứng từ mua mặc định chặn, loại khác không có cài đặt này', () => {
    const flow = (selfApprove?: boolean) => ({ flow: { selfApprove } }) as unknown as CauHinhDuyet;
    const d = { docNo: 'P1', createdBy: 'user:1', nguoiSua: 'user:2' };
    expect(lyDoKhongTuDuyet(d, flow(false), 'user:1')).toContain('người lập');
    expect(lyDoKhongTuDuyet(d, flow(false), 'user:2')).toContain('người sửa cuối');
    expect(lyDoKhongTuDuyet(d, flow(false), 'user:3')).toBeUndefined();
    expect(lyDoKhongTuDuyet(d, flow(true), 'user:1')).toBeUndefined();
    expect(lyDoKhongTuDuyet(d, flow(undefined), 'user:1')).toBeUndefined();
    expect(nguoiSuaCuoi({ duyet: [{ buoc: 'sua', actor: 'user:5' }, { buoc: 'trinh', actor: 'user:6' }] })).toBe('user:5');
    expect(nguoiSuaCuoi({})).toBeNull();
  });

  it('danh sách quy trình: có cài đặt ở chứng từ mua, không có ở chính sách, hợp đồng; gửi cho loại không áp thì từ chối', async () => {
    const items = data(await call(chu, 'GET', '/api/v1/approval-flows')).items as { type: string; selfApprove?: boolean }[];
    const f = new Map(items.map((x) => [x.type, x.selfApprove]));
    expect(f.get('mua-hang.order')).toBe(false);
    expect(f.get('mua-hang.policy')).toBeUndefined();
    expect(f.get('mua-hang.contract')).toBeUndefined();
    expect((await quyTrinh('mua-hang.policy', { on: true, selfApprove: true })).status).toBe(400);
  });

  it('phiếu nhập: người lập và chủ đơn vị tự lập đều bị chặn, không ghi sổ; người khác duyệt được', async () => {
    const truoc = await suKien();
    const p = await lap(a, 'receipt'); await trinh(a, p.u);
    expect((await call(a, 'POST', `${p.u}/approve`)).status).toBe(403);
    const c = await lap(chu, 'receipt'); await trinh(chu, c.u);
    expect((await call(chu, 'POST', `${c.u}/approve`)).status).toBe(403);
    expect(await suKien()).toBe(truoc);
    data(await call(b, 'POST', `${p.u}/approve`));
    expect((await dong(p.id)).status).toBe('approved');
    expect(await suKien()).toBeGreaterThan(truoc);
  });

  it('người sửa cuối phiếu của người khác cũng bị chặn; người thứ ba duyệt được', async () => {
    const p = await lap(a, 'order'); await trinh(a, p.u);
    const luu = await call(b, 'PUT', p.u, than('order', 7));
    data(luu); await trinh(a, p.u);
    const r = await call(b, 'POST', `${p.u}/approve`);
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).toContain('người sửa cuối');
    expect((await call(a, 'POST', `${p.u}/approve`)).status).toBe(403);
    data(await call(chu, 'POST', `${p.u}/approve`));
  });

  it('trình duyệt: danh sách người duyệt được không có người lập', async () => {
    const p = await lap(a, 'order'); await trinh(a, p.u);
    const buoc = data(await call(chu, 'GET', `${p.u}/trinh-duyet`)).buoc as { trangThai: string; nguoi: { userId: string }[] }[];
    const nguoi = buoc.filter((x) => x.trangThai === 'dang').flatMap((x) => x.nguoi.map((y) => y.userId));
    expect(nguoi).toContain(b.userId);
    expect(nguoi).not.toContain(a.userId);
  });

  it('đơn vị cho phép: phải có lý do; tự duyệt được đúng loại đó; đổi cài đặt khác thì giữ nguyên; tắt lại thì chặn lại', async () => {
    expect((await call(chu, 'PUT', '/api/v1/approval-flows/mua-hang.order', { type: 'mua-hang.order', on: false, levels: {}, selfApprove: true })).status).toBe(400);
    expect(data(await quyTrinh('mua-hang.order', { selfApprove: true, reason: 'Đơn vị một kế toán' })).selfApprove).toBe(true);
    const p = await lap(a, 'order'); await trinh(a, p.u);
    data(await call(a, 'POST', `${p.u}/approve`));
    const q = await lap(a, 'receipt'); await trinh(a, q.u);
    expect((await call(a, 'POST', `${q.u}/approve`)).status).toBe(403);
    expect(data(await quyTrinh('mua-hang.order', {})).selfApprove).toBe(true);
    data(await quyTrinh('mua-hang.order', { selfApprove: false }));
    const s = await lap(a, 'order'); await trinh(a, s.u);
    expect((await call(a, 'POST', `${s.u}/approve`)).status).toBe(403);
    // Ai đổi được cài đặt = người có settings:write toàn đơn vị: Kế toán công nợ không; Kế toán trưởng có (hiện trạng, đã báo chủ dự án)
    const kt = await nguoiViTri(chu, VI_TRI.keToanCongNo);
    const mo = { type: 'mua-hang.order', on: false, levels: {}, selfApprove: true, reason: 'tự mở' };
    expect((await call(kt, 'PUT', '/api/v1/approval-flows/mua-hang.order', mo)).status).toBe(403);
    expect((await call(a, 'PUT', '/api/v1/approval-flows/mua-hang.order', mo)).status).toBe(200);
  });
});
