// [2026-11-13 08:00 PM kiennt] NT-HT-003 — phân hệ Kế toán / Tài sản / Thuế đăng ký màn × thao tác; lệnh lõi gác qua lenh, lệnh phân hệ gác tại chỗ (đóng góp)
// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * Kiểm (NT-HT-003):
 * - danh mục quyền (GET /api/v1/permissions) có quyền của ba phân hệ;
 * - Kế toán trưởng (vị trí nắm cả ba phân hệ) làm như cũ: phiếu kế toán (lõi /vouchers docType manual), thẻ tài sản (lõi /assets), tờ khai GTGT (phân hệ Thuế);
 * - vai trò hạn chế Cấm đúng một quyền chi tiết ở mỗi phân hệ → chặn đúng thao tác đó, thao tác bên cạnh vẫn làm được;
 * - Người chỉ xem (Kiểm soát nội bộ) không ghi được.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx, permissionCatalog } from './helpers.js';

let ctx: TestCtx;
const tokens: Record<string, string> = {};
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const as = (who: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown) => call(ctx, method, url, payload, { authorization: `Bearer ${tokens[who]}` });

const pkt = (n: number) => ({ docType: 'manual', branchCode: 'CN01', docDate: '2026-10-05', description: `Phiếu kế toán thử ${n}`, lines: [{ debitAccount: '1111', creditAccount: '7118', amount: 1000 + n }] });
const thu = () => ({ docType: 'receipt', branchCode: 'CN01', docDate: '2026-10-05', description: 'Phiếu thu thử', lines: [{ debitAccount: '1111', creditAccount: '5158', amount: 1000, cashflowCode: '33' }] });
let seq = 0;
const taiSan = () => ({
  code: `TS-PQ${++seq}`, name: 'Máy thử phân quyền', kind: 'fixed_asset', categoryCode: 'PQ-MAY', branchCode: 'CN01', startDate: '2026-10-01',
  originalCost: 12000000, usefulLifeMonths: 12, assetAccount: '2112', depreciationAccount: '2141', expenseAccount: '6424',
});
const loaiTs = () => ({ code: `PQ-L${++seq}`, name: 'Loại thử phân quyền', kind: 'fixed_asset', assetAccount: '2112', depreciationAccount: '2141', expenseAccount: '6424' });
const toKhai = (period: number) => ({ periodKind: 'month', year: 2026, period, status: 'draft', manual: {} });
const tndn = { year: 2026, status: 'draft', manual: {} };

async function user(key: string, viTri: string) {
  const email = `${key}@pqkt.local`;
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: key, role: 'staff', password: 'Pqkt@12345' }));
  ok(await ganViTri(ctx, String(u.id), viTri));
  tokens[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Pqkt@12345' } })).json().data.token;
  return String(u.id);
}

beforeAll(async () => {
  ctx = await setupTenant();
  ok(await call(ctx, 'POST', '/api/v1/asset-categories', { code: 'PQ-MAY', name: 'Máy thử', kind: 'fixed_asset', assetAccount: '2112', depreciationAccount: '2141', expenseAccount: '6424' }));
  await user('ketoan', VI_TRI.keToanTruong);
  await user('xem', VI_TRI.kiemSoat);
  const han = await user('han', VI_TRI.keToanTruong);
  const r = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/roles', { code: 'han_che_kt', label: 'han_che_kt', kind: 'restriction', reason: 'Vai trò thử Kế toán' }));
  for (const permission of ['ke-toan:journal-voucher-create', 'tai-san:asset-card-create', 'thue:vat-return-save']) {
    ok(await call(ctx, 'POST', `/api/v1/roles/${r.id}/rules`, { permission, effect: 'deny', reason: 'Luật thử Kế toán' }));
  }
  ok(await call(ctx, 'POST', `/api/v1/users/${han}/roles`, { tenantRoleId: r.id, reason: 'Gán thử' }));
});

describe('Kế toán / Tài sản / Thuế — màn × thao tác', () => {
  it('danh mục quyền có quyền của ba phân hệ', async () => {
    const ds = await permissionCatalog(ctx);
    expect(['ke-toan:journal-voucher-create','ke-toan:period-lock','tai-san:asset-card-create','tai-san:depreciation-calculate','thue:vat-return-save','thue:authority-invoice-read'].filter((k) => !ds.has(k))).toEqual([]);
  });


  it('Kế toán: phiếu kế toán, thẻ tài sản, loại tài sản, tờ khai GTGT, tờ khai TNDN như cũ', async () => {
    ok(await as('ketoan', 'POST', '/api/v1/vouchers', pkt(1)));
    ok(await as('ketoan', 'POST', '/api/v1/assets', taiSan()));
    ok(await as('ketoan', 'POST', '/api/v1/asset-categories', loaiTs()));
    ok(await as('ketoan', 'PUT', '/api/v1/vat-returns', toKhai(9)));
    ok(await as('ketoan', 'PUT', '/api/v1/cit-returns', tndn));
    const me = (ok(await as('ketoan', 'GET', '/api/v1/auth/me')) as { permissions: string[] }).permissions;
    expect(me).toEqual(expect.arrayContaining(['ke-toan:journal-voucher-create', 'tai-san:asset-card-create', 'thue:vat-return-save']));
  });

  it('Cấm "lập phiếu kế toán": lập phiếu kế toán 403 (đúng thông báo màn); phiếu thu vẫn lập được; sửa phiếu kế toán vẫn được', async () => {
    const r = await as('han', 'POST', '/api/v1/vouchers', pkt(2));
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).toContain('ke-toan:journal-voucher-create'); // câu báo nêu tên quyền + mã quyền bị thiếu
    ok(await as('han', 'POST', '/api/v1/vouchers', thu()));
    const v = ok(await as('ketoan', 'POST', '/api/v1/vouchers', pkt(3))) as { id: string };
    // Không bị gác bởi thao tác "Sửa" (có thể vẫn 403 vì luật chỉ người lập được sửa phiếu nhập tay — luật cũ, không phải màn)
    const sua = await as('han', 'PUT', `/api/v1/vouchers/${v.id}`, { ...pkt(3), description: 'Sửa' });
    expect(JSON.stringify(sua.body)).not.toContain('ke-toan:journal-voucher-update');
  });

  it('Cấm "thêm thẻ tài sản": thêm thẻ 403; thêm loại tài sản vẫn được', async () => {
    expect((await as('han', 'POST', '/api/v1/assets', taiSan())).status).toBe(403);
    ok(await as('han', 'POST', '/api/v1/asset-categories', loaiTs()));
  });

  it('Cấm "lưu tờ khai GTGT": lưu 403; tờ khai TNDN vẫn lưu được', async () => {
    expect((await as('han', 'PUT', '/api/v1/vat-returns', toKhai(8))).status).toBe(403);
    ok(await as('han', 'PUT', '/api/v1/cit-returns', tndn));
    const me = (ok(await as('han', 'GET', '/api/v1/auth/me')) as { permissions: string[] }).permissions;
    expect(me).not.toContain('thue:vat-return-save');
    expect(me).toContain('thue:vat-return-supplement');
  });

  it('Người chỉ xem (Kiểm soát nội bộ): xem được danh sách phiếu kế toán; không lập phiếu, không thêm tài sản, không lưu tờ khai, không khoá kỳ', async () => {
    ok(await as('xem', 'GET', '/api/v1/documents?docType=manual'));
    expect((await as('xem', 'POST', '/api/v1/vouchers', pkt(4))).status).toBe(403);
    expect((await as('xem', 'POST', '/api/v1/assets', taiSan())).status).toBe(403);
    expect((await as('xem', 'PUT', '/api/v1/vat-returns', toKhai(7))).status).toBe(403);
    expect((await as('xem', 'POST', '/api/v1/periods', { year: 2026 })).status).toBe(403);
    const me = (ok(await as('xem', 'GET', '/api/v1/auth/me')) as { permissions: string[] }).permissions;
    expect(me).toEqual(expect.arrayContaining(['ke-toan:journal-voucher-read', 'tai-san:asset-card-read', 'thue:vat-return-read']));
    expect(me).not.toContain('ke-toan:journal-voucher-create');
  });
});
