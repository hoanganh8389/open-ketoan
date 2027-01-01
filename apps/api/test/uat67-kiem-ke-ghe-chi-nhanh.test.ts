// [2027-01-01 09:53 AM Võ Hoàng] BL-23 — UAT67 ca hồi quy: lệnh ghi kiểm kê khai `seat: 'optional'` gọi không kèm ghế không được mượn quyền ghi của ghế chi nhánh khác (đóng góp)
/**
 * Lỗ hổng đã gặp (UAT67 đỏ 2/4 trên main, 01/01/2027): Lan có ghế "Thủ kho" (xem + lập + sửa kiểm kê) ở CN02 và ghế "Xem kho" (chỉ xem)
 * ở CN03. Lệnh ghi kiểm kê khai `seat: 'optional'` (5a9060ed8, NT-KHO-020) nên gọi không kèm ghế thì lõi lấy quyền từ mọi ghế của Lan;
 * handler không đối chiếu chi nhánh ⇒ Lan lập được biên bản ở CN03. Sửa: handler chỉ cho ghi ở chi nhánh thuộc `ctx.branchScope`
 * (chi nhánh của các ghế mang đúng quyền ghi đó), xét cả `branchCode` trong thân lẫn chi nhánh của biên bản theo mã.
 * Số liệu giả: CN02, CN03.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tok = '';
const bid: Record<string, string> = {};
const bb: Record<string, string> = {};
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const ngay = (d: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(Date.now() + d * 86_400_000));
const draft = (cn: string, purpose: string) => ({ countDate: ngay(0), branchCode: cn, purpose });
const lan = (method: 'POST' | 'PUT', url: string, payload: unknown) => call(ctx, method, url, payload, { authorization: `Bearer ${tok}` });
const tuChoiThieuQuyen = (r: { status: number; body: unknown }) => {
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(403);
  expect(JSON.stringify(r.body)).not.toContain('BRANCH_OUT_OF_SCOPE');
};

beforeAll(async () => {
  ctx = await setupTenant();
  for (const code of ['CN02', 'CN03']) ok(await call(ctx, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}` }));
  for (const b of ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
  const vaiTro = async (code: string, label: string, quyen: string[]) => {
    const v = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/roles', { code, label, kind: 'job', baseRole: 'staff', reason: 'Vai trò thử' })) as { id: string };
    for (const p of quyen) ok(await call(ctx, 'POST', `/api/v1/roles/${v.id}/rules`, { permission: p, effect: 'allow', reason: 'Luật thử' }));
    return v.id;
  };
  const thuKho = await vaiTro('thu_kho', 'Thủ kho', ['kho:stock-count-read', 'kho:stock-count-create', 'kho:stock-count-update']);
  const xemKho = await vaiTro('xem_kho', 'Xem kho', ['kho:stock-count-read']);
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email: 'lan@uat67-ghe.local', fullName: 'Lan', role: 'staff', password: 'Uat67@12345' })) as { id: string };
  ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: thuKho, scopeType: 'branch', scopeId: bid.CN02, validFrom: ngay(-30), reason: 'Ghế thủ kho CN02' }));
  ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: xemKho, scopeType: 'branch', scopeId: bid.CN03, validFrom: ngay(-30), reason: 'Ghế xem kho CN03' }));
  for (const cn of ['CN02', 'CN03']) bb[cn] = String((ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/kho/kiem-ke', draft(cn, `Kiểm kê ${cn} (giả)`))) as { id: string }).id);
  tok = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'lan@uat67-ghe.local', password: 'Uat67@12345' } })).json().data.token;
});

describe('BL-23 UAT67 — lệnh ghi kiểm kê không mượn ghế chi nhánh khác', () => {
  it('không kèm ghế, không header chi nhánh: lập ở CN03 (chỉ xem) bị từ chối vì thiếu quyền; lập ở CN02 (thủ kho) vẫn được', async () => {
    tuChoiThieuQuyen(await lan('POST', '/api/v1/kho/kiem-ke', draft('CN03', 'Lập ở nơi chỉ xem (giả)')));
    ok(await lan('POST', '/api/v1/kho/kiem-ke', draft('CN02', 'Lập ở nơi thủ kho (giả)')));
  });

  it('sửa biên bản CN03 (chi nhánh của biên bản ngoài ghế có quyền sửa) bị từ chối, kể cả khi thân ghi CN02', async () => {
    tuChoiThieuQuyen(await lan('PUT', `/api/v1/kho/kiem-ke/${bb.CN03}`, draft('CN02', 'Chuyển biên bản CN03 sang CN02 (giả)')));
    tuChoiThieuQuyen(await lan('PUT', `/api/v1/kho/kiem-ke/${bb.CN03}`, draft('CN03', 'Sửa biên bản CN03 (giả)')));
  });

  it('sửa biên bản CN02 sang CN03 bị từ chối; sửa tại chỗ ở CN02 vẫn được', async () => {
    tuChoiThieuQuyen(await lan('PUT', `/api/v1/kho/kiem-ke/${bb.CN02}`, draft('CN03', 'Chuyển biên bản CN02 sang CN03 (giả)')));
    ok(await lan('PUT', `/api/v1/kho/kiem-ke/${bb.CN02}`, draft('CN02', 'Sửa tại CN02 (giả)')));
  });

  it('Chủ đơn vị (không giới hạn chi nhánh) vẫn lập được ở mọi chi nhánh', async () => {
    ok(await call(ctx, 'POST', '/api/v1/kho/kiem-ke', draft('CN03', 'Chủ đơn vị lập ở CN03 (giả)')));
  });
});
