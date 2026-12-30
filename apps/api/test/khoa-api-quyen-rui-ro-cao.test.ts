// [2026-12-20 07:05 PM Johnny Chu - Chu Hoàng Anh] ATR-05b — khoá API phạm vi documents:write không được duyệt chính sách mua hàng (quyền rủi ro cao, R-USER-13)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

const NCC = 'NCC-KHOA';

describe('Khoá API không làm được việc rủi ro cao', () => {
  let t: TestCtx;
  let id = '';
  let key = '';
  const get = async () => (await call(t, 'GET', '/api/v1/purchase/policies')).body.data.find((p: { id: unknown }) => String(p.id) === id);
  const approve = (headers: Record<string, string>) => t.app.inject({ method: 'POST', url: `/api/v1/purchase/policies/${id}/lifecycle`, payload: { action: 'approve' }, headers });

  beforeAll(async () => {
    t = await setupTenant();
    await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thử khoá API', kind: 'supplier' });
    const p = await call(t, 'POST', '/api/v1/purchase/policies', { code: 'CS-KHOA', kind: 'trade_discount', name: 'CS-KHOA', scope: { partnerCode: NCC }, validFrom: '2026-10-01', priority: 0, rule: { pct: 5 }, docStatus: 'draft' });
    expect(p.status, JSON.stringify(p.body).slice(0, 400)).toBe(201);
    id = String(p.body.data.id);
    const k = await call(t, 'POST', '/api/v1/api-keys', { name: 'Khoá chứng từ', scopes: ['documents:write'] });
    expect(k.status).toBe(201);
    key = k.body.data.key as string;
  }, 90_000);
  afterAll(async () => { await t.app.close(); });

  it('khoá documents:write duyệt chính sách → 403, chính sách vẫn Nháp', async () => {
    const r = await approve({ 'x-api-key': key });
    expect(r.statusCode, r.body.slice(0, 300)).toBe(403);
    expect((await get()).docStatus).toBe('draft');
  });

  it('vai riêng chỉ cho documents:write (không cho Duyệt) → 403', async () => {
    const role = (await call(t, 'POST', '/api/v1/roles', { code: 'chi_nap', label: 'Chỉ nạp chứng từ', kind: 'job', reason: 'Thử quyền duyệt' })).body.data.id;
    expect((await call(t, 'POST', `/api/v1/roles/${role}/rules`, { permission: 'documents:write', effect: 'allow', reason: 'Thử quyền duyệt' })).status).toBe(201);
    const u = String((await call(t, 'POST', '/api/v1/users', { email: 'chi-nap@ketoan.local', fullName: 'Chỉ nạp', role: 'staff', password: 'Xem@12345' })).body.data.id);
    expect((await call(t, 'POST', `/api/v1/users/${u}/roles`, { tenantRoleId: role, reason: 'Thử quyền duyệt' })).status).toBe(201);
    const login = await t.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: t.tenantCode, email: 'chi-nap@ketoan.local', password: 'Xem@12345' } });
    const r = await approve({ authorization: `Bearer ${login.json().data.token}` });
    expect(r.statusCode, r.body.slice(0, 300)).toBe(403);
    expect((await get()).docStatus).toBe('draft');
  });

  it('người có quyền (chủ đơn vị) vẫn duyệt được', async () => {
    // [2026-12-30 01:35 PM Nguyễn Văn Thủy] VONG-DOI — có khâu duyệt: Trình duyệt rồi qua khâu, tới Duyệt cuối (đóng góp)
    expect((await call(t, 'POST', `/api/v1/purchase/policies/${id}/lifecycle`, { action: 'submit' })).status).toBe(200);
    expect((await approve({ authorization: `Bearer ${t.token}` })).statusCode).toBe(200);
    const r = await approve({ authorization: `Bearer ${t.token}` });
    expect(r.statusCode, r.body.slice(0, 300)).toBe(200);
    expect((await get()).docStatus).toBe('approved');
  });
});
