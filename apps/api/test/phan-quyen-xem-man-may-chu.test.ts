// [2026-12-27 07:45 AM Nguyễn Văn Thủy] HT12-CHUAN — quyền xem màn gác ở MÁY CHỦ (cổng P11): người chưa giao vị trí bị 403; vai trò chỉ Cho đúng quyền xem màn
//   thì gọi được API của màn đó; lệnh dùng chung của kernel (ROUTE_GUARDS) thì bị Cấm quyền màn ⇒ 403 dù có quyền đọc chứng từ (đóng góp)
import { beforeAll, describe, expect, it } from 'vitest';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const tokens: Record<string, string> = {};
const ids: Record<string, string> = {};
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBeLessThan(300); return r.body.data; };
const as = (who: string, method: 'GET' | 'POST', url: string, payload?: unknown) => call(ctx, method, url, payload, { authorization: `Bearer ${tokens[who]}` });

/** Màn → quyền xem → API chính của màn. */
const CA: { man: string; quyen: string; url: string }[] = [
  { man: 'HT20 Lỗi hệ thống', quyen: 'he-thong:system-error-read', url: '/api/v1/system/loi' },
  { man: 'KH01 Kế hoạch thu chi', quyen: 'ke-toan:cash-plan-read', url: '/api/v1/cash-plans?from=2026-01&to=2026-12' },
  { man: 'KH01 Thực hiện kế hoạch', quyen: 'ke-toan:cash-plan-read', url: '/api/v1/reports/cash-plan-vs-actual?from=2026-01&to=2026-12' },
  { man: 'CN07 Đối chiếu công nợ', quyen: 'ke-toan:debt-confirmation-read', url: '/api/v1/reports/debt-confirmation?from=2026-01-01&to=2026-12-31' },
  { man: 'ACC99 Lập BCTC', quyen: 'ke-toan:financial-statement-read', url: '/api/v1/financial-statements' },
  { man: 'CN06 Chứng từ nguồn', quyen: 'ke-toan:debt-source-document-read', url: '/api/v1/reference-documents' },
  { man: 'MH07 Phân bổ', quyen: 'mua-hang:cost-allocation-read', url: '/api/v1/purchase/allocations/1' },
  { man: 'MH07 Giá vốn thực tế', quyen: 'mua-hang:cost-allocation-read', url: '/api/v1/purchase/real-cost/1' },
  { man: 'MH31 Đối chiếu hoá đơn', quyen: 'mua-hang:invoice-match-read', url: '/api/v1/purchase/invoices' },
  { man: 'CN01 Khoản công nợ', quyen: 'ke-toan:debt-matching-read', url: '/api/v1/debt-items' },
  { man: 'CN02 Phải thu', quyen: 'ke-toan:receivable-adjustment-read', url: '/api/v1/debt-items' },
  { man: 'CN03 Phải trả', quyen: 'ke-toan:payable-adjustment-read', url: '/api/v1/debt-items' },
  { man: 'CN04 Đặt cọc', quyen: 'ke-toan:debt-deposit-read', url: '/api/v1/debt-items' },
  { man: 'BT03 Cấn trừ', quyen: 'ke-toan:debt-offset-read', url: '/api/v1/debt-items' },
  { man: 'ACC14 Chứng từ chờ vào sổ', quyen: 'ke-toan:pending-document-read', url: '/api/v1/documents' },
];

async function nguoi(key: string, viTri?: string) {
  const email = `${key}@xmmc.local`;
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: key, role: 'staff', password: 'Xmmc@12345' }));
  ids[key] = String(u.id);
  if (viTri) ok(await ganViTri(ctx, ids[key]!, viTri));
  tokens[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Xmmc@12345' } })).json().data.token;
}
async function vai(code: string, kind: 'job' | 'restriction', rules: { permission: string; effect: 'allow' | 'deny' }[]) {
  const r = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/roles', { code, label: code, kind, ...(kind === 'job' ? { baseRole: 'staff' } : {}), reason: 'Vai trò thử quyền xem màn' }));
  for (const x of rules) ok(await call(ctx, 'POST', `/api/v1/roles/${r.id}/rules`, { ...x, reason: 'Luật thử quyền xem màn', confirmPassword: 'Test@123' }));
  return r.id;
}

beforeAll(async () => {
  ctx = await setupTenant();
  await nguoi('chua_giao');
  for (const [i, q] of [...new Set(CA.map((c) => c.quyen))].entries()) {
    await nguoi(`chi_${i}`);
    const id = await vai(`xem_man_${i}`, 'job', [{ permission: q, effect: 'allow' }]);
    ok(await call(ctx, 'POST', `/api/v1/users/${ids[`chi_${i}`]}/roles`, { tenantRoleId: id, reason: 'Gán thử', confirmPassword: 'Test@123' }));
    tokens[q] = tokens[`chi_${i}`]!;
  }
  // Kế toán tổng hợp (đọc mọi chứng từ) + vai trò hạn chế: Cấm xem màn Phải thu (CN02)
  await nguoi('ktth_cam', VI_TRI.keToanTongHop);
  const han = await vai('cam_phai_thu', 'restriction', [{ permission: 'ke-toan:receivable-adjustment-read', effect: 'deny' }]);
  ok(await call(ctx, 'POST', `/api/v1/users/${ids.ktth_cam}/roles`, { tenantRoleId: han, reason: 'Gán thử' }));
});

describe('Quyền xem màn gác ở máy chủ (P11)', () => {
  it.each(CA)('$man: chưa giao vị trí ⇒ 403', async ({ url }) => {
    expect((await as('chua_giao', 'GET', url)).status).toBe(403);
  });

  it.each(CA)('$man: chỉ có quyền xem màn ($quyen) ⇒ gọi được', async ({ quyen, url }) => {
    const r = await call(ctx, 'GET', url, undefined, { authorization: `Bearer ${tokens[quyen]}` });
    expect([401, 403], `${url} → ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`).not.toContain(r.status);
  });

  it('lệnh dùng chung của kernel: bị Cấm quyền màn ⇒ 403 dù vị trí có quyền đọc chứng từ', async () => {
    expect((await as('ktth_cam', 'GET', '/api/v1/debt-items')).status).toBe(403);
    expect((await as('ktth_cam', 'GET', '/api/v1/documents')).status).toBeLessThan(300);
  });

  it('HT20: đổi trạng thái mục lỗi cần quyền cấu hình (trước: ai đăng nhập cũng đổi được)', async () => {
    const r = await as('chua_giao', 'POST', '/api/v1/system/loi/trang-thai', { fp: '0123456789ab', status: 'bo_qua' });
    expect(r.status).toBe(403);
  });
});
