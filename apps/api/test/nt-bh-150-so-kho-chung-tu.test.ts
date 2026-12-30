/**
 * NT-BH-150 — Sổ kho theo chứng từ (GET /api/v1/purchase/stock-ledger/docs): chứng từ kho lập ở kế toán của chi nhánh, dòng theo kho,
 * chỉ số lượng — website shop local chép về sổ website đúng kho.
 * Chi nhánh N150 bốn kho: N150-BAN (kho bán, mặc định), N150-KKM (kho quà), N150-PHU (kho phụ), N150-CL (kho cách ly). Chi nhánh N151 riêng.
 */
// [2026-12-30 08:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-150: test sổ kho theo chứng từ cho website shop local (đóng góp)
import { createHmac } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../src/config/env.js';
import { db } from '../src/db/client.js';
import { loginWithWpTicket } from '../src/modules/auth/wp-sso.js';
import { call, nguoiViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

const URL_ = '/api/v1/purchase/stock-ledger/docs';
const KY = 'from=2026-12-01&to=2026-12-31';
const SKU = 'N150-SUA';
const SECRET = 'kiem-thu-nt-bh-150';
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');
const ticket = (claims: Record<string, unknown>) => {
  const now = Math.floor(Date.now() / 1000);
  const body = b64(JSON.stringify({ iat: now, exp: now + 60, ...claims }));
  return `${body}.${b64(createHmac('sha256', SECRET).update(body).digest())}`;
};
type Dong = { sku: string; warehouseCode: string; qty: number; kind: string; unit: string; branchCode: string };
type Phieu = { docKey: string; docType: string; docNo: string; docDate: string; branchCode: string; source: string; status: string; version: number; lines: Dong[] };

let ctx: TestCtx;
let kt: TestCtx;
let tid = '';
const ok = <T = any>(r: { status: number; body: any }): T => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data as T; };
const doc = async (q = `${KY}&branchCodes=N150`, who: TestCtx = ctx) => ok<Phieu[]>(await call(who, 'GET', `${URL_}?${q}`));
const gon = (p: Phieu | undefined) => p?.lines.map((l) => [l.warehouseCode, l.qty, l.kind]);
const tim = (ds: Phieu[], k: string) => ds.find((p) => p.docKey === k);

async function nhap(key: string, warehouseCode: string, qty: number, docDate = '2026-12-05', duyet = true) {
  const r = ok<{ docKey: string }>(await call(ctx, 'POST', '/api/v1/kho/phieu-nhap', { key, docDate, branchCode: 'N150', warehouseCode, purposeCode: 'NK-N150',
    lines: [{ lineKey: '1', sku: SKU, name: 'Sữa N150', unit: 'Hộp', qty, price: 10_000 }] }));
  if (duyet) ok(await call(kt, 'POST', '/api/v1/kho/phieu-nhap/duyet', { docKey: r.docKey }));
  return r.docKey;
}

beforeAll(async () => {
  ctx = await setupTenant();
  tid = (await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${ctx.tenantCode}`.execute(db)).rows[0]!.id;
  for (const b of ['N150', 'N151']) ok(await call(ctx, 'POST', '/api/v1/branches', { code: b, name: `Cửa hàng ${b}` }));
  for (const w of [{ code: 'N150-BAN', name: 'Kho bán', isDefault: true }, { code: 'N150-KKM', name: 'Kho quà' }, { code: 'N150-PHU', name: 'Kho phụ' }, { code: 'N150-CL', name: 'Kho cách ly' }]) {
    ok(await call(ctx, 'POST', '/api/v1/warehouses', { ...w, branchCode: 'N150' }));
  }
  ok(await call(ctx, 'POST', '/api/v1/warehouses', { code: 'N151-BAN', name: 'Kho bán', isDefault: true, branchCode: 'N151' }));
  ok(await call(ctx, 'PUT', `/api/v1/catalog/products/${SKU}?new=1`, { name: 'Sữa N150', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }, { unit: 'Thùng', ratio: 24 }] }));
  await sql`INSERT INTO stock_purposes (tenant_id, code, name, direction, account_code, is_active) VALUES
    (${tid}, 'NK-N150', 'Nhập khác thử', 'increase', '7118', true), (${tid}, 'XK-N150', 'Xuất khác thử', 'decrease', '8118', true) ON CONFLICT DO NOTHING`.execute(db);
  kt = await nguoiViTri(ctx, VI_TRI.keToanTruong);
}, 300_000);
afterAll(async () => { await ctx?.app.close(); });

describe('NT-BH-150 — sổ kho theo chứng từ cho website shop local', () => {
  let nkBan = '';
  let xkPhu = '';
  let kk = '';

  it('#1 phiếu nhập kho bán: một dòng +10 ở N150-BAN, ĐVT nhỏ nhất, nguồn kho', async () => {
    nkBan = await nhap('n150-nk-ban-0001', 'N150-BAN', 10);
    const p = tim(await doc(), nkBan)!;
    expect(p).toMatchObject({ docType: 'stock_adjustment', docDate: '2026-12-05', branchCode: 'N150', source: 'kho', status: 'posted' });
    expect(p.lines).toEqual([expect.objectContaining({ sku: SKU, unit: 'Hộp', branchCode: 'N150', warehouseCode: 'N150-BAN', qty: 10, kind: 'adjust_in' })]);
  });

  it('#2 phiếu xuất từ kho phụ: −2 ở N150-PHU (sau nhập 5 vào kho phụ)', async () => {
    await nhap('n150-nk-phu-0001', 'N150-PHU', 5);
    const r = ok<{ docKey: string }>(await call(ctx, 'POST', '/api/v1/kho/phieu-xuat', { key: 'n150-xk-phu-0001', docDate: '2026-12-06', branchCode: 'N150', purposeCode: 'XK-N150',
      lines: [{ lineKey: '1', sku: SKU, name: 'Sữa N150', unit: 'Hộp', qty: 2, warehouseCode: 'N150-PHU' }] }));
    ok(await call(kt, 'POST', '/api/v1/kho/phieu-xuat/duyet', { docKey: r.docKey }));
    xkPhu = r.docKey;
    expect(gon(tim(await doc(), xkPhu))).toEqual([['N150-PHU', -2, 'adjust_out']]);
  });

  it('#3 kiểm kê kho quà: thiếu 2 ở N150-KKM + 1 kém phẩm chất sang kho cách ly (hai chứng từ erp:kk:)', async () => {
    await nhap('n150-nk-kkm-0001', 'N150-KKM', 6);
    const c = ok<{ id: string }>(await call(ctx, 'POST', '/api/v1/kho/kiem-ke', { countDate: '2026-12-07', branchCode: 'N150', warehouseCode: 'N150-KKM', quarantineWarehouse: 'N150-CL',
      purpose: 'Kiểm kê kho quà', members: [{ name: 'Thủ kho', title: 'Thủ kho', represent: 'Kho' }],
      lines: [{ lineKey: 'a', sku: SKU, name: 'Sữa N150', unit: 'Hộp', bookQty: 6, countedQty: 4, poorQty: 1 }] }));
    ok(await call(ctx, 'POST', `/api/v1/kho/kiem-ke/${c.id}/ghi-nhan`, {}));
    kk = c.id;
    const ds = await doc();
    expect(gon(tim(ds, `erp:kk:${kk}:dc`))).toEqual([['N150-KKM', -2, 'adjust_out']]);
    const cl = tim(ds, `erp:kk:${kk}:cl`)!;
    expect(cl).toMatchObject({ docType: 'transfer', source: 'kiem-ke' });
    expect(gon(cl)).toEqual([['N150-KKM', -1, 'transfer_out'], ['N150-CL', 1, 'transfer_in']]);
    // tồn theo kho cộng từ các dòng trả về = tồn kế toán
    const ton = new Map<string, number>();
    for (const p of ds) for (const l of p.lines) ton.set(l.warehouseCode, (ton.get(l.warehouseCode) ?? 0) + l.qty);
    expect(Object.fromEntries(ton)).toEqual({ 'N150-BAN': 10, 'N150-PHU': 3, 'N150-KKM': 3, 'N150-CL': 1 });
    const so = (await sql<{ w: string; q: string }>`SELECT m.warehouse_code AS w, sum(m.qty)::text AS q FROM inventory_movements m JOIN branches b ON b.id = m.branch_id
      WHERE m.tenant_id = ${tid} AND b.code = 'N150' GROUP BY 1 ORDER BY 1`.execute(db)).rows;
    expect(Object.fromEntries(so.map((x) => [x.w, Number(x.q)]))).toEqual(Object.fromEntries(ton));
  });

  it('#4 phiếu chờ duyệt: có đầu phiếu, không dòng', async () => {
    const k = await nhap('n150-nk-cho-0001', 'N150-BAN', 7, '2026-12-08', false);
    const p = tim(await doc(), k)!;
    expect(p.status).not.toBe('posted');
    expect(p.lines).toEqual([]);
  });

  it('#5 huỷ phiếu xuất: status cancelled, không dòng; số bản tăng', async () => {
    const truoc = tim(await doc(), xkPhu)!;
    ok(await call(ctx, 'POST', '/api/v1/kho/phieu-xuat/huy', { docKey: xkPhu, reason: 'Lập nhầm' }));
    const sau = tim(await doc(), xkPhu)!;
    expect(sau.status).toBe('cancelled');
    expect(sau.lines).toEqual([]);
    expect(sau.version).toBeGreaterThanOrEqual(truoc.version);
  });

  it('#6 điều chỉnh phiếu nhập (10 → 9): phiếu cũ không còn dòng, phiếu điều chỉnh +9', async () => {
    const r = ok<{ docKey: string }>(await call(ctx, 'POST', '/api/v1/kho/phieu-nhap', { key: 'n150-nk-ban-0001-dc', docDate: '2026-12-05', branchCode: 'N150', warehouseCode: 'N150-BAN',
      purposeCode: 'NK-N150', adjustOf: { docKey: nkBan, reason: 'Đếm lại' }, lines: [{ lineKey: '1', sku: SKU, name: 'Sữa N150', unit: 'Hộp', qty: 9, price: 10_000 }] }));
    ok(await call(kt, 'POST', '/api/v1/kho/phieu-nhap/duyet', { docKey: r.docKey }));
    const ds = await doc();
    expect(tim(ds, nkBan)!.lines).toEqual([]);
    expect(gon(tim(ds, r.docKey))).toEqual([['N150-BAN', 9, 'adjust_in']]);
  });

  it('#7 không lẫn chi nhánh khác; không trả chứng từ website gửi sang (btsoft:); lọc nguồn', async () => {
    const k151 = (await call(ctx, 'POST', '/api/v1/kho/phieu-nhap', { key: 'n151-nk-ban-0001', docDate: '2026-12-05', branchCode: 'N151', purposeCode: 'NK-N150',
      lines: [{ lineKey: '1', sku: SKU, name: 'Sữa N150', unit: 'Hộp', qty: 4, price: 10_000 }] })).body.data.docKey as string;
    ok(await call(kt, 'POST', '/api/v1/kho/phieu-nhap/duyet', { docKey: k151 }));
    const web = await call(ctx, 'POST', '/api/v1/documents', { docType: 'stock_adjustment', docKey: 'btsoft:9:adjust:150', version: 1, branchCode: 'N150', docNo: 'DC-WEB-150',
      docDate: '2026-12-09', direction: 'increase', purposeCode: 'NK-N150', lines: [{ lineKey: '1', sku: SKU, name: 'Sữa N150', unit: 'Hộp', qty: 3, amount: 30_000, warehouseCode: 'N150-BAN' }],
      totals: { total: 30_000 } });
    expect(web.status, JSON.stringify(web.body).slice(0, 400)).toBeLessThan(300);
    const ds = await doc();
    expect(ds.map((p) => p.branchCode).every((b) => b === 'N150')).toBe(true);
    expect(tim(ds, k151)).toBeUndefined();
    expect(ds.some((p) => p.docKey.startsWith('btsoft:'))).toBe(false);
    expect((await doc(`${KY}&branchCodes=N151`)).map((p) => p.docKey)).toEqual([k151]);
    const chiKiemKe = await doc(`${KY}&branchCodes=N150&sources=kiem-ke`);
    expect(chiKiemKe.map((p) => p.docKey).sort()).toEqual([`erp:kk:${kk}:cl`, `erp:kk:${kk}:dc`]);
    expect((await doc(`from=2026-12-06&to=2026-12-06&branchCodes=N150`)).map((p) => p.docKey)).toEqual([xkPhu]);
  });

  it('#8 lỗi đầu vào: thiếu chi nhánh, nguồn lạ, khoảng ngày ngược / quá 366 ngày → 400', async () => {
    expect((await call(ctx, 'GET', `${URL_}?${KY}`)).status).toBe(400);
    expect((await call(ctx, 'GET', `${URL_}?${KY}&branchCodes=N150&sources=ban-hang`)).status).toBe(400);
    expect((await call(ctx, 'GET', `${URL_}?from=2026-12-31&to=2026-12-01&branchCodes=N150`)).status).toBe(400);
    expect((await call(ctx, 'GET', `${URL_}?from=2025-01-01&to=2026-12-31&branchCodes=N150`)).status).toBe(400);
  });

  it('#9 vé thu ngân: có mua-hang:stock-ledger-read đọc được (không cột tiền); chỉ pos:sell → 403', async () => {
    const old = env.WP_SSO_SECRET;
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = SECRET;
    try {
      const co = await loginWithWpTicket(ticket({ email: 'thu-ngan-150@example.test', name: 'Thu ngân 150', tenant: ctx.tenantCode, branch_code: 'N150', perms: ['mua-hang:stock-ledger-read'] }));
      const r = await call({ ...ctx, token: co.token }, 'GET', `${URL_}?${KY}&branchCodes=N150`);
      expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
      expect((r.body.data as Phieu[]).length).toBeGreaterThan(0);
      expect(JSON.stringify(r.body.data)).not.toMatch(/"(amount|price|total|value)"/);
      const khong = await loginWithWpTicket(ticket({ email: 'thu-ngan-150b@example.test', name: 'Thu ngân 150b', tenant: ctx.tenantCode, branch_code: 'N150', perms: ['pos:sell'] }));
      expect((await call({ ...ctx, token: khong.token }, 'GET', `${URL_}?${KY}&branchCodes=N150`)).status).toBe(403);
    } finally {
      (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = old;
    }
  });

  // [2026-12-30 02:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-151: nguồn tuỳ chọn ghep-ma — mặc định không trả, ghi rõ sources=ghep-ma mới trả (đóng góp)
  it('#10 (NT-BH-151) phiếu chuyển mã ghép mã hàng NCC: mặc định không trả; sources=ghep-ma trả mã tạm −, mã của mình + cùng kho', async () => {
    await sql`INSERT INTO stock_purposes (tenant_id, code, name, direction, account_code, is_active) VALUES (${tid}, 'GM-N150', 'Ghép mã thử', 'both', '1561', true) ON CONFLICT DO NOTHING`.execute(db);
    ok(await call(ctx, 'PUT', '/api/v1/catalog/products/N150-SUA2?new=1', { name: 'Sữa N150 mã mình', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] }));
    const gm = await call(ctx, 'POST', '/api/v1/documents', { docType: 'stock_adjustment', docKey: 'mua-hang.ghep-ma:150-1', version: 1, branchCode: 'N150', docNo: 'GM-150-1',
      docDate: '2026-12-10', direction: 'mixed', purposeCode: 'GM-N150', lines: [
        { lineKey: 'tam', sku: SKU, name: 'Sữa N150', unit: 'Hộp', qty: -2, amount: 20_000, warehouseCode: 'N150-BAN' },
        { lineKey: 'minh', sku: 'N150-SUA2', name: 'Sữa N150 mã mình', unit: 'Hộp', qty: 2, amount: 20_000, warehouseCode: 'N150-BAN' }],
      totals: { total: 40_000 } });
    expect(gm.status, JSON.stringify(gm.body).slice(0, 400)).toBeLessThan(300);
    expect(tim(await doc(), 'mua-hang.ghep-ma:150-1')).toBeUndefined();
    const chi = await doc(`${KY}&branchCodes=N150&sources=ghep-ma`);
    expect(chi.map((p) => p.docKey)).toEqual(['mua-hang.ghep-ma:150-1']);
    expect(chi[0]).toMatchObject({ docType: 'stock_adjustment', source: 'ghep-ma', status: 'posted' });
    expect(chi[0]!.lines.map((l) => [l.sku, l.warehouseCode, l.qty])).toEqual([[SKU, 'N150-BAN', -2], ['N150-SUA2', 'N150-BAN', 2]]);
    const ca = await doc(`${KY}&branchCodes=N150&sources=kho,ghep-ma`);
    expect(ca.some((p) => p.source === 'kho') && ca.some((p) => p.source === 'ghep-ma')).toBe(true);
  });
});
