// [2026-12-14 03:00 PM Nguyễn Văn Thủy] TDCT — công tắc "Theo dõi chi tiết theo tài khoản" (bizcity.ketoan.track_detail)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const KHOA = '/api/v1/settings/values/bizcity.ketoan.track_detail';
const phieuChi = () => ({ docType: 'payment', branchCode: 'CN01', docDate: '2026-10-12', description: 'Chi phí văn phòng', counterparty: 'Công ty Văn phòng phẩm',
  lines: [{ debitAccount: '64211', creditAccount: '1111', amount: 1000 }] });
const tk64211 = async () => (await call(ctx, 'GET', '/api/v1/accounts/64211')).body.data;

beforeAll(async () => {
  ctx = await setupTenant();
  expect((await call(ctx, 'PUT', '/api/v1/dimensions/department/KD', { name: 'Phòng kinh doanh' })).status).toBe(200);
  expect((await call(ctx, 'PATCH', '/api/v1/branches/CN01', { departmentCode: 'KD' })).status).toBe(200);
});
afterAll(async () => {
  await ctx.app.close();
  await closeDb();
});

describe('công tắc theo dõi chi tiết theo tài khoản', () => {
  it('mặc định bật: tài khoản theo dõi bộ phận bắt chọn bộ phận', async () => {
    expect((await tk64211()).trackDepartment).toBe(true);
    const r = await call(ctx, 'POST', '/api/v1/vouchers', phieuChi());
    expect(r.status).toBe(400);
    expect(r.body.error.details.join(' ')).toMatch(/bắt buộc phải chọn bộ phận/);
  });

  it('tắt: tài khoản trả cờ chiều = false, phiếu không chọn bộ phận vẫn ghi sổ được', async () => {
    expect((await call(ctx, 'PUT', KHOA, { value: 'off', reason: 'Tạm tắt khi demo' })).status).toBe(200);
    const a = await tk64211();
    expect(a.trackDepartment).toBe(false);
    expect(a.detailRule).toEqual({});
    const ds = (await call(ctx, 'GET', '/api/v1/accounts')).body.data as { trackDepartment: boolean; trackCostItem: boolean }[];
    expect(ds.some((x) => x.trackDepartment || x.trackCostItem)).toBe(false);
    const r = await call(ctx, 'POST', '/api/v1/vouchers', phieuChi());
    expect(r.status, JSON.stringify(r.body)).toBe(201);
  });

  it('tắt: sửa tài khoản không ghi đè cờ đã khai; bật lại là bắt như cũ', async () => {
    expect((await call(ctx, 'PATCH', '/api/v1/accounts/64211', { name: 'Chi phí nhân viên bán hàng', trackDepartment: false })).status).toBe(200);
    expect((await call(ctx, 'PUT', KHOA, { value: 'on', reason: 'Bật lại' })).status).toBe(200);
    const a = await tk64211();
    expect(a.trackDepartment).toBe(true);
    expect(a.name).toBe('Chi phí nhân viên bán hàng');
    expect((await call(ctx, 'POST', '/api/v1/vouchers', phieuChi())).status).toBe(400);
  });
});
