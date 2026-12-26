// [2026-12-21 10:30 AM kiennt] BL-17 — việc đúng ghế, đúng phía: chuyển kho, nộp tiền; số đếm bằng số dòng; việc không ai làm được (đóng góp)
// [2026-12-26 05:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * BL-17 — HÀNG VIỆC THEO GHẾ. Công tắc `bizcity.authz.branch_scope` bật. Kho tổng PT gửi hàng / tiền sang cửa hàng SD.
 * Lan là thủ kho chỉ ở SD; lúc đầu PT chưa có thủ kho nào (chỉ có chủ đơn vị — không tính là ghế).
 *   UAT30: việc ở PT không ai làm được → hiện ở "Việc đang mở không ai làm được"; thêm thủ kho tại PT → việc rời danh sách đó
 *          và vào đúng hàng việc của người mới, đúng phía (duyệt xuất ở bên xuất, nhận hàng / nhận tiền ở bên nhận).
 *   UAT33: với mọi vai, số đếm của từng nhóm = số dòng của nhóm; nhóm "Quá hạn" chỉ là bộ lọc, không cộng vào tổng.
 * Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const D = (n: number) => new Date(Date.UTC(2026, 9, n)).toISOString().slice(0, 10);
const bid: Record<string, string> = {};
const tok: Record<string, string> = {};
const MK = 'GheViec@12345';
type T = { id: string; docNo: string };
type Task = { key: string; source: string; docNo: string; action: string; branchCode: string; path: string; dueAt: string | null; createdBy: string | null };
type Groups = Record<'todo' | 'approve' | 'waiting' | 'returned' | 'overdue', Task[]>;
type Mine = { tasks: Groups; counts: Record<keyof Groups | 'total', number> };
type Unassigned = { items: (Task & { permission: string; reason: string })[] };
const ok = <R>(r: { status: number; body: { data: R } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBeLessThan(300); return r.body.data; };
const as = (u: string, url: string) => call(ctx, 'GET', url, undefined, { authorization: `Bearer ${tok[u]}` });
const line = (qty: number) => [{ lineKey: 'a', sku: 'GV-SUA', name: 'Sữa thử ghế', unit: 'hộp', qty }];
const chuyenKho = async (n: number, draft: boolean) =>
  ok(await call<{ data: T }>(ctx, 'POST', '/api/v1/kho/transfers', { docDate: D(n), fromBranchCode: 'PT', toBranchCode: 'SD', ...(draft ? { mode: 'draft' } : {}), lines: line(1) }));

async function nguoi(key: string, cn: string) {
  const email = `${key}@ghe-viec.local`;
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: `Thủ kho ${cn}`, role: 'staff', password: MK }));
  ok(await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { role: 'vitri-ke-toan-tong-hop', scope: { type: 'branch', id: bid[cn] }, reason: `Thủ kho tại ${cn} (thử)`, confirmPassword: 'Test@123' }));
  tok[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: MK } })).json().data.token;
}
const mine = async (u?: string) => ok<Mine>(u ? await as(u, '/api/v1/queue/mine') : await call(ctx, 'GET', '/api/v1/queue/mine'));
const unassigned = async () => ok<Unassigned>(await call(ctx, 'GET', '/api/v1/queue/unassigned')).items;
const keys = (ts: Task[]) => ts.map((t) => t.key);

let nhap: T, daXuat: T;
beforeAll(async () => {
  ctx = await setupTenant();
  for (const code of ['PT', 'SD']) ok(await call(ctx, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}` }));
  for (const b of ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
  for (const [code, cn] of [['PT-HH', 'PT'], ['SD-HH', 'SD']]) ok(await call(ctx, 'POST', '/api/v1/warehouses', { code, branchCode: cn, name: `Kho ${cn}`, isDefault: true }));
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NM-GV1', branchCode: 'PT', docNo: 'NM-GV1', docDate: D(1), partner: { code: 'NCC-GV', name: 'NCC' },
    lines: [{ lineKey: 'l1', sku: 'GV-SUA', name: 'Sữa thử ghế', unit: 'hộp', qty: 100, lotNo: 'L1', expDate: '2027-12-31', amountBeforeTax: 10000000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 10000000, tax: 0, total: 10000000 },
  }));
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'cash_transfer', docKey: 'NT-GV1', docNo: 'NT-GV1', branchCode: 'PT', toBranchCode: 'SD', docDate: D(2),
    fromMethodCode: 'TM', toMethodCode: 'CK', status: 'sent', totals: { total: 500000 },
  }));
  await nguoi('lan', 'SD');
  ok(await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn theo chi nhánh (thử)' }));
  nhap = await chuyenKho(5, true);
  daXuat = await chuyenKho(6, false);
});
afterAll(async () => { await ctx.app.close(); });

describe('BL-17 — việc đúng ghế, đúng phía', () => {
  it('UAT30 (a): PT chưa có thủ kho → "Duyệt xuất" phiếu nháp ở PT nằm trong việc không ai làm được; việc bên nhận SD thì không', async () => {
    const ds = await unassigned();
    const duyet = ds.find((x) => x.key === `stock_transfer:${nhap.id}:ship`);
    expect(duyet, JSON.stringify(ds)).toMatchObject({ branchCode: 'PT', source: 'stock_transfer', action: 'Duyệt xuất', path: '/kho/chuyen-kho' });
    expect(duyet!.reason).toContain('PT');
    expect(keys(ds)).not.toContain(`stock_transfer:${daXuat.id}:receive`);
    expect(ds.some((x) => x.source === 'cash_transfer')).toBe(false);
  });

  it('UAT30 (b): Lan (chỉ SD) thấy đúng phía nhận: nhận hàng, xác nhận đã nhận tiền; không thấy duyệt xuất ở PT', async () => {
    const m = await mine('lan');
    expect(keys(m.tasks.todo)).toContain(`stock_transfer:${daXuat.id}:receive`);
    expect(m.tasks.todo.some((x) => x.source === 'cash_transfer' && x.branchCode === 'SD' && x.path === '/quy/phieu-chuyen-tien')).toBe(true);
    const all = Object.values(m.tasks).flat();
    expect(keys(all)).not.toContain(`stock_transfer:${nhap.id}:ship`);
  });

  it('UAT30 (c): thêm thủ kho tại PT → việc rời danh sách không ai làm được, vào "Chờ duyệt" của người mới', async () => {
    await nguoi('binh', 'PT');
    expect(keys(await unassigned())).not.toContain(`stock_transfer:${nhap.id}:ship`);
    const m = await mine('binh');
    expect(keys(m.tasks.approve)).toContain(`stock_transfer:${nhap.id}:ship`);
    expect(keys(Object.values(m.tasks).flat())).not.toContain(`stock_transfer:${daXuat.id}:receive`);
  });

  it('UAT33: với mọi vai, số đếm từng nhóm = số dòng; Quá hạn là bộ lọc, không cộng vào tổng', async () => {
    for (const u of [undefined, 'lan', 'binh']) {
      const m = await mine(u);
      for (const g of ['todo', 'approve', 'waiting', 'returned', 'overdue'] as const) expect(m.counts[g], `${u ?? 'chủ'} · ${g}`).toBe(m.tasks[g].length);
      expect(m.counts.total).toBe(m.counts.todo + m.counts.approve + m.counts.waiting + m.counts.returned);
      expect(m.tasks.overdue.every((t) => t.dueAt !== null)).toBe(true);
    }
  });
});
