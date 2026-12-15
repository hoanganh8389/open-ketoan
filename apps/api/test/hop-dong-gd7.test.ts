// [2026-11-29 08:30 PM Nguyễn Văn Thủy] HD — GĐ7 tài liệu 30: theo dõi thực hiện hợp đồng (đóng góp)
/**
 * MH35 theo đơn vị đăng ký: khung (phân bổ, hạn mức) cạnh số thực hiện từng đơn vị, đơn vị có phiếu mà chưa đăng ký vẫn hiện.
 * Chờ duyệt: hợp đồng / phụ lục / đăng ký đang chờ. Việc cần làm: kỳ thanh toán quá hạn, chờ duyệt.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx, khaiKho } from './helpers.js';

let t: TestCtx;
let kt = '';
const NCC = 'NCC-G7';
const SKU = 'G7-A';
const as = (token: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => t.app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${token}` } }).then((r) => ({ status: r.statusCode, body: r.json() }));
const nhap = (branchCode: string, qty: number) => ({ kind: 'receipt', docDate: '2026-11-10', branchCode, partnerCode: NCC, contractCode: 'HD-G7', priceIncludesVat: false, outsideOrder: { reason: 'Thử' },
  lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng A', unit: 'Hộp', qty, price: 100_000, taxCode: 'V08', lineType: 'buy' }] });

beforeAll(async () => {
  t = await setupTenant();
  await khaiKho(t); // hàng hoá bắt buộc phân kho (09/12)
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC GĐ7', kind: 'supplier' });
  await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=true`, { name: 'Hàng A', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  await call(t, 'POST', '/api/v1/branches', { code: 'CN-G7', name: 'CN G7' });
  await khaiKho(t, 'CN-G7');
  await call(t, 'POST', '/api/v1/users', { email: 'nv-g7@ketoan.local', fullName: 'Nhân viên', role: 'accountant', password: 'KeToan@123' });
  kt = (await t.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: t.tenantCode, email: 'nv-g7@ketoan.local', password: 'KeToan@123' } })).json().data.token;
  expect((await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-G7', isNew: true, contract: { partnerCode: NCC, status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', value: 10_000_000 } })).status).toBe(200);
  const dk = await call(t, 'PUT', '/api/v1/purchase/contract-applications', { contractCode: 'HD-G7', branchCode: 'CN01', allocatedValue: 1_000_000, creditLimit: 5_000_000 });
  await call(t, 'POST', `/api/v1/purchase/contract-applications/${dk.body.data.id}/submit`, {});
  await call(t, 'POST', `/api/v1/purchase/contract-applications/${dk.body.data.id}/approve`, {});
  for (const [cn, qty] of [['CN01', 5], ['CN-G7', 2]] as const) {
    const r = await call(t, 'POST', '/api/v1/purchase/documents', nhap(cn, qty));
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`, {})).status, JSON.stringify(r.body).slice(0, 200)).toBeLessThan(300);
  }
}, 90_000);
afterAll(async () => { await t.app.close(); });

describe('GĐ7 — theo dõi thực hiện hợp đồng', () => {
  it('theo đơn vị đăng ký: khung + đã nhận + % đã dùng; đơn vị chưa đăng ký có phiếu vẫn hiện', async () => {
    const r = await call(t, 'GET', '/api/v1/purchase/contract-execution-units?from=2026-11-01&to=2026-11-30');
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
    const rows = r.body.data as { branchCode: string; registered: boolean; allocated: number | null; received: number; usedPct: number | null; creditLimit: number | null; debt: number }[];
    const cn1 = rows.find((x) => x.branchCode === 'CN01')!;
    expect(cn1).toMatchObject({ registered: true, allocated: 1_000_000, received: 500_000, usedPct: 50, creditLimit: 5_000_000 });
    expect(cn1.debt).toBeGreaterThan(0);
    expect(rows.find((x) => x.branchCode === 'CN-G7')).toMatchObject({ registered: false, received: 200_000, usedPct: null });
  });

  it('chờ duyệt: hợp đồng + phụ lục + đăng ký; việc cần làm đếm đủ và báo kỳ thanh toán quá hạn', async () => {
    await as(kt, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-G7-CHO', isNew: true, contract: { partnerCode: NCC, status: 'draft' } });
    await as(kt, 'POST', '/api/v1/purchase/contracts/submit', { code: 'HD-G7-CHO' });
    const pl = await as(kt, 'PUT', '/api/v1/purchase/contracts/appendices', { contractCode: 'HD-G7', kind: 'gia-tri', effectiveDate: '2026-11-20', reason: 'Tăng giá trị', changes: [{ field: 'value', value: 12_000_000 }] });
    await as(kt, 'POST', '/api/v1/purchase/contracts/appendices/submit', { id: pl.body.data.id });
    const dk = await as(kt, 'PUT', '/api/v1/purchase/contract-applications', { contractCode: 'HD-G7', branchCode: 'CN-G7' });
    await as(kt, 'POST', `/api/v1/purchase/contract-applications/${dk.body.data.id}/submit`, {});
    const ds = (await call(t, 'GET', '/api/v1/purchase/contract-pending')).body.data as { kind: string; contractCode: string }[];
    expect(ds.map((x) => x.kind).sort()).toEqual(['appendix', 'application', 'contract']);
    expect((await call(t, 'PUT', '/api/v1/contracts/HD-G7/schedules', { schedules: [{ seq: 1, dueDate: '2026-11-05', amount: 3_000_000, taxAmount: 0, description: 'Kỳ 1' }] })).status).toBeLessThan(300);
    const todo = (await call(t, 'GET', '/api/v1/purchase/todo?asOf=2026-11-29')).body.data.items as { key: string; count: number; amount?: number }[];
    expect(todo.find((x) => x.key === 'contract_pending')?.count).toBe(3);
    expect(todo.find((x) => x.key === 'contract_period_overdue')).toMatchObject({ count: 1, amount: 3_000_000 });
  });
});
