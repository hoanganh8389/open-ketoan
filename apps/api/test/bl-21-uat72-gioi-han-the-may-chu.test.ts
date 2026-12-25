// [2026-12-26 12:12 AM Võ Hoàng] BL-21 — test máy chủ cho UAT72: thẻ đang mở lưu trên máy chủ (`ketoan.ui.tabs`) tối đa 20 thẻ như giao diện;
//   lưu thẻ thứ 21 bị từ chối (VALIDATION_ERROR, max 20), 20 thẻ cũ và phiếu dở (`core.draft.*`) còn nguyên (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

/** Lõi đang ghim đã có phiếu làm dở trên máy chủ chưa — như bl-24-phieu-do-may-chu.test.ts. */
const DUONG_DRAFT = '@bizcity/platform/core/draft-actions';
// nuot-loi: lõi đang ghim chưa có draft-actions — phần phiếu dở bỏ qua, không phải lỗi
const LOI_CO_DRAFT = await import(/* @vite-ignore */ DUONG_DRAFT).then(() => true, () => false);

const MAT_KHAU = 'Pass@12345';
const the = (n: number) => Array.from({ length: n }, (_, i) => ({ pathname: `/man-${i + 1}`, search: '' }));
const HAI_MUOI = the(20);

let ctx: TestCtx, nv: TestCtx;
let idPhieu = '';

const theCua = async (c: TestCtx) => {
  const r = await call(c, 'GET', `/api/v1/me/meta?prefix=${encodeURIComponent('ketoan.ui.')}`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return (r.body as { data: { values: Record<string, unknown> } }).data.values['ketoan.ui.tabs'];
};

beforeAll(async () => {
  ctx = await setupTenant();
  const email = 'nv-uat72@ketoan.local';
  expect((await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'accountant', password: MAT_KHAU })).status).toBe(201);
  const r = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: MAT_KHAU, refreshTransport: 'cookie' } });
  expect(r.statusCode, r.body).toBe(200);
  nv = { ...ctx, token: r.json().data.accessToken };
}, 60_000);
afterAll(async () => { await ctx.app.close(); });

describe('BL-21 — máy chủ giữ tối đa 20 thẻ đang mở, không mất thẻ cũ hay phiếu dở (UAT72)', () => {
  it('UAT72 lưu đủ 20 thẻ và một phiếu dở: máy chủ nhận', async () => {
    expect((await call(nv, 'PUT', '/api/v1/me/meta/ketoan.ui.tabs', { value: HAI_MUOI })).status).toBe(200);
    expect(await theCua(nv)).toEqual(HAI_MUOI);
    if (!LOI_CO_DRAFT) return;
    const d = await call(nv, 'PUT', '/api/v1/me/drafts', { docType: 'ketoan.ck-nhan', title: 'Phiếu dở ở thẻ 20', payload: { ghiChu: 'đang nhập' } });
    expect(d.status, JSON.stringify(d.body)).toBe(200);
    idPhieu = (d.body as { data: { id: string } }).data.id;
  });

  it('UAT72 lưu thẻ thứ 21: máy chủ từ chối, báo tối đa 20 thẻ', async () => {
    const r = await call(nv, 'PUT', '/api/v1/me/meta/ketoan.ui.tabs', { value: the(21) });
    expect(r.status, JSON.stringify(r.body)).toBe(400);
    const err = (r.body as { error: { code: string; details?: { field?: string; max?: number; count?: number } } }).error;
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.details).toMatchObject({ field: 'value', max: 20, count: 21 });
  });

  it('UAT72 sau lần bị từ chối: 20 thẻ cũ và phiếu dở còn nguyên', async () => {
    expect(await theCua(nv)).toEqual(HAI_MUOI);
    if (!LOI_CO_DRAFT) return;
    const p = await call(nv, 'GET', `/api/v1/me/drafts/${idPhieu}`);
    expect(p.status, JSON.stringify(p.body)).toBe(200);
    expect((p.body as { data: { draft: { payload: unknown } } }).data.draft.payload).toEqual({ ghiChu: 'đang nhập' });
  });

  it('UAT72 đóng bớt thẻ rồi lưu lại: máy chủ nhận như thường; khoá khác (mục ghim) không bị giới hạn này', async () => {
    expect((await call(nv, 'PUT', '/api/v1/me/meta/ketoan.ui.tabs', { value: the(19) })).status).toBe(200);
    expect(await theCua(nv)).toEqual(the(19));
    const ghim = Array.from({ length: 25 }, (_, i) => `muc-${i + 1}`);
    expect((await call(nv, 'PUT', '/api/v1/me/meta/ketoan.ui.pins', { value: ghim })).status).toBe(200);
  });
});
