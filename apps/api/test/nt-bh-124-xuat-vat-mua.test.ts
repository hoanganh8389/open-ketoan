// [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: ô "Xuất VAT" trên dòng đơn đặt mua / phiếu mua / chính sách mua và phiếu chuyển kho (đóng góp)
// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * Đặc tả kế toán 11/12 — phía MUA và CHUYỂN KHO:
 *  - US-HANG0-01 AC1 (mặc định có tích), AC3 (dòng bỏ tích không lên hoá đơn / bảng kê đầu vào), AC6 (khoá khi đã có hoá đơn + ghi sổ / kỳ đã
 *    kê khai GTGT), AC7 (vẫn nhập kho, công nợ như thường);
 *  - US-HANG0-03 AC5 (đơn mua kế thừa chính sách mua), AC6 (sửa chính sách không đổi đơn đã lưu, đơn mới theo bản mới);
 *  - US-HANG0-04 (quyền thue:vat-flag-clear: có quyền đổi được; không quyền → 403 câu của đặc tả; không quyền vẫn nhận kế thừa);
 *  - mặc định theo ô Khai thuế của mặt hàng; phiếu nhập lập từ đơn kế thừa dòng đơn;
 *  - chuyển kho: cột Z → Xuất VAT (bỏ tích = tách sang phiếu chuyển kho Z), phiếu chuyển kho Z mọi dòng false;
 *  - migration 0247: dữ liệu cũ `z: true` → `xuatVat: false`, chứng từ không hoá đơn mọi dòng false.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';
import * as luatThue from '../src/phan-he/thue/xuat-vat.js';
import * as luatMua from '../src/phan-he/mua-hang/xuat-vat-mua.js';

const MSG_QUYEN = 'Bạn không có quyền thay đổi Xuất VAT. Vui lòng liên hệ quản trị hệ thống.';
const MSG_KHOA = 'Không thể thay đổi Xuất VAT do chứng từ đã xuất hóa đơn/kê khai thuế.';

let t: TestCtx;
let kt: TestCtx; // kế toán bị Cấm quyền thue:vat-flag-clear
let tid = '';
const NCC = 'NCC-XV124';
const A = '912400001', B = '912400002', C = '912400003', K = '912400004', Z = '912400005Z'; // K: mặt hàng Không khai thuế; Z: mã đuôi Z (không gửi thuế)
const AZ = `${A}Z`, BZ = `${B}Z`; // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — hàng không hoá đơn dùng mã đuôi Z của A / B (docs/nghiep-vu/72) (đóng góp)
const homNay = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
type Line = { lineKey: string; sku: string; qty: number; xuatVat?: boolean; chinhSachXuatVat?: string; refLineKey?: string };
type Doc = { id: string; docNo: string; status: string; kind: string; invoicePlan?: { mode: string }; refIds?: string[]; lines: Line[]; totals: { beforeTax: number; total: number } };
let n = 0;
const dong = (o: Record<string, unknown>) => ({ lineKey: `x${++n}`, sku: A, name: `Hàng ${String(o.sku ?? A)}`, unit: 'Hộp', qty: 1, price: 100_000, taxCode: 'V08', lineType: 'buy', lotNo: 'XV1', expDate: '2028-06-30', ...o });
const goc = { docDate: '2026-11-10', branchCode: 'CN-NA', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {} };
const phieu = (o: Record<string, unknown>) => ({ kind: 'receipt', ...goc, outsideOrder: { reason: 'Phép thử Xuất VAT' }, ...o });
const don = (o: Record<string, unknown>) => ({ kind: 'order', ...goc, docDate: homNay, ...o });
const luu = async (c: TestCtx, b: Record<string, unknown>, id?: string) => call(c, id ? 'PUT' : 'POST', id ? `/api/v1/purchase/documents/${id}` : '/api/v1/purchase/documents', b);
const luuOk = async (c: TestCtx, b: Record<string, unknown>, id?: string) => { const r = await luu(c, b, id); expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data as Doc; };
const duyet = async (id: string) => { const r = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`); expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBe(200); return r.body.data as Doc; };
const xv = (d: Doc) => d.lines.map((l) => [l.sku, l.xuatVat]);

beforeAll(async () => {
  t = await setupTenant();
  const s = await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#' });
  expect(s.status, JSON.stringify(s.body).slice(0, 300)).toBe(200);
  tid = (await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${t.tenantCode}`.execute(db)).rows[0]!.id;
  for (const sku of [A, B, C, K, Z, AZ, BZ]) {
    const r = await call(t, 'PUT', `/api/v1/catalog/products/${sku}?new=1`, { name: `Hàng ${sku}`, unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }], ...(sku === K ? { declareTax: false } : {}) });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  }
  expect((await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thử Xuất VAT', kind: 'supplier', taxCode: '0109000124' })).status).toBeLessThan(300);
  // Kế toán: Bộ phận Mua hàng (lập phiếu mua, chính sách mua) kiêm Kế toán trưởng (duyệt xuất chuyển kho, có thue:vat-flag-clear)
  //   + vai trò hạn chế Cấm "Bỏ tích Xuất VAT"
  const email = 'kt-xv124@ketoan.local';
  const u = await call(t, 'POST', '/api/v1/users', { email, fullName: 'Kế toán không quyền Xuất VAT', role: 'staff', password: 'Xv124@12345' });
  expect(u.status, JSON.stringify(u.body)).toBe(201);
  for (const v of [VI_TRI.muaHang, VI_TRI.keToanTruong]) {
    const vt = await ganViTri(t, String(u.body.data.id), v);
    expect(vt.status, JSON.stringify(vt.body)).toBeLessThan(300);
  }
  const role = await call(t, 'POST', '/api/v1/roles', { code: 'cam_xuat_vat', label: 'Cấm bỏ tích Xuất VAT', kind: 'restriction', reason: 'Phép thử NT-BH-124' });
  expect(role.status, JSON.stringify(role.body)).toBeLessThan(300);
  const rule = await call(t, 'POST', `/api/v1/roles/${role.body.data.id}/rules`, { permission: 'thue:vat-flag-clear', effect: 'deny', reason: 'Phép thử NT-BH-124' });
  expect(rule.status, JSON.stringify(rule.body)).toBeLessThan(300);
  expect((await call(t, 'POST', `/api/v1/users/${u.body.data.id}/roles`, { tenantRoleId: role.body.data.id, reason: 'Gán thử' })).status).toBeLessThan(300);
  const login = await t.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: t.tenantCode, email, password: 'Xv124@12345' } });
  kt = { ...t, token: (login.json() as { data: { token: string } }).data.token };
}, 180_000);
afterAll(async () => { await t.app.close(); });

describe('NT-BH-124 — luật chép ở phân hệ Mua trùng bản của phân hệ Thuế', () => {
  it('quyền, câu báo, luật dòng đổi giống hệt', () => {
    expect([luatMua.XUAT_VAT_PERMISSION, luatMua.MSG_XUAT_VAT_KHONG_QUYEN, luatMua.MSG_XUAT_VAT_DA_KHOA]).toEqual([luatThue.XUAT_VAT_PERMISSION, luatThue.MSG_XUAT_VAT_KHONG_QUYEN, luatThue.MSG_XUAT_VAT_DA_KHOA]);
    expect(MSG_QUYEN).toBe(luatThue.MSG_XUAT_VAT_KHONG_QUYEN); expect(MSG_KHOA).toBe(luatThue.MSG_XUAT_VAT_DA_KHOA);
    const sau = [{ lineKey: 'a' }, { lineKey: 'b', xuatVat: false }, { lineKey: 'c', xuatVat: true }, { lineKey: 'd', xuatVat: false }];
    const truoc = [{ lineKey: 'a', xuatVat: false }, { lineKey: 'b', xuatVat: false }];
    const md = (l: { lineKey: string }) => l.lineKey !== 'd';
    expect(luatMua.dongDoiXuatVat(sau, truoc, md).map((l) => l.lineKey)).toEqual(luatThue.dongDoiXuatVat(sau, truoc, md).map((l) => l.lineKey));
    expect(luatMua.dongDoiXuatVat(sau, truoc, md).map((l) => l.lineKey)).toEqual(['a']);
  });
});

describe('NT-BH-124 — US-HANG0-01 phía mua: mặc định, tách hàng không xuất VAT, hoá đơn đầu vào', () => {
  it('AC1 dòng mới không gửi ô → lưu Xuất VAT có tích; mặt hàng bỏ tích Khai thuế → mặc định bỏ tích; mã đuôi Z giữ nghĩa cũ (có tích); phân tích phiếu trả mặc định', async () => {
    const sp = (await sql<{ sku: string; send_to_tax: boolean; declare_tax: boolean }>`SELECT sku, send_to_tax, declare_tax FROM products WHERE tenant_id = ${tid} AND sku IN (${K}, ${Z}) ORDER BY sku`.execute(db)).rows;
    expect(sp.map((x) => [x.sku, x.send_to_tax, x.declare_tax])).toEqual([[K, true, false], [Z, false, false]]);
    const d = await luuOk(t, phieu({ invoice: { no: '124000', date: '2026-11-10' }, lines: [dong({ sku: A }), dong({ sku: K }), dong({ sku: Z })] }));
    // [2026-12-31 09:21 AM Nguyễn Văn Thủy] MA-Z — theo mã hàng: mã thường = có tích (kể cả mặt hàng bỏ tích Khai thuế), mã đuôi Z = bỏ tích (đóng góp)
    expect(xv(d)).toEqual([[A, true], [K, true], [Z, false]]);
    const a = await call(t, 'POST', '/api/v1/purchase/analyze', phieu({ lines: [dong({ lineKey: 'm1', sku: A }), dong({ lineKey: 'm2', sku: K }), dong({ lineKey: 'm3', sku: A, xuatVat: false })] }));
    expect(a.status, JSON.stringify(a.body).slice(0, 300)).toBe(200);
    expect(a.body.data.xuatVatMacDinh).toEqual({ m1: true, m2: true, m3: true });
  });

  let main: Doc; let zDoc: Doc;
  it('AC3 + AC7 phiếu mua dòng B bỏ tích: chưa tách thì chặn duyệt; tách → phiếu số + "Z" không hoá đơn, mọi dòng false', async () => {
    main = await luuOk(t, phieu({ invoice: { no: '124001', date: '2026-11-10' }, lines: [dong({ sku: A, qty: 10 }), dong({ sku: BZ, qty: 4, xuatVat: false })] }));
    expect(xv(main)).toEqual([[A, true], [BZ, false]]);
    const a = await call(t, 'POST', `/api/v1/purchase/documents/${main.id}/approve`);
    expect(a.status).toBe(409); expect(a.body.error.message).toMatch(/bỏ tích Xuất VAT.*chưa tách/);
    const r = await call(t, 'POST', `/api/v1/purchase/documents/${main.id}/split-z`);
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
    main = r.body.data.main; zDoc = r.body.data.z;
    expect(zDoc.docNo).toBe(`${main.docNo}Z`);
    expect(zDoc.invoicePlan?.mode).toBe('none');
    expect(xv(zDoc)).toEqual([[BZ, false]]);
    expect(xv(main)).toEqual([[A, true]]);
  });
  it('AC3 duyệt cả hai: hoá đơn đầu vào 124001 (bảng kê / tờ khai đầu vào) chỉ có hàng A; hàng B vẫn nhập kho (không hoá đơn) — AC7', async () => {
    main = await duyet(main.id); zDoc = await duyet(zDoc.id);
    const tax = (await sql<{ sku: string; amount: string }>`SELECT l.sku, sum(l.amount_before_tax)::text AS amount FROM tax_invoices i JOIN tax_invoice_lines l ON l.tax_invoice_id = i.id
      WHERE i.tenant_id = ${tid} AND i.direction = 'input' AND i.status <> 'cancelled' AND l.sku IN (${A}, ${BZ}) GROUP BY l.sku`.execute(db)).rows;
    expect(tax.map((x) => [x.sku, Number(x.amount)])).toEqual([[A, 1_000_000]]);
    const kho = (await sql<{ sku: string; hoa_don: string; qty: string }>`SELECT m.sku, m.hoa_don, sum(m.qty)::text AS qty FROM inventory_movements m JOIN accounting_events e ON e.id = m.event_id
      WHERE m.tenant_id = ${tid} AND e.doc_no IN (${main.docNo}, ${zDoc.docNo}) GROUP BY m.sku, m.hoa_don ORDER BY m.sku`.execute(db)).rows;
    expect(kho.map((x) => [x.sku, x.hoa_don, Number(x.qty)])).toEqual([[A, 'co_hoa_don', 10], [BZ, 'khong_hoa_don', 4]]);
    expect(zDoc.totals.total).toBe(432_000); // vẫn ghi giá trị mua, công nợ như thường (BR-04)
  });
  it('phiếu ô Hoá đơn = Z: mọi dòng lưu false dù gửi true (không xét quyền — theo ô Hoá đơn)', async () => {
    const d = await luuOk(kt, phieu({ docDate: '2026-11-11', invoicePlan: { mode: 'none' }, lines: [dong({ sku: A, xuatVat: true }), dong({ sku: B })] }));
    expect(xv(d)).toEqual([[A, false], [B, false]]);
  });
});

describe('NT-BH-124 — US-HANG0-03 kế thừa chính sách mua, US-HANG0-04 quyền', () => {
  let polId = '';
  const pol = (xuatVat: boolean | undefined) => ({ code: 'CM01-XV124', kind: 'item_discount', name: 'Chính sách mua thử Xuất VAT', scope: { partnerCode: NCC },
    rule: { items: [{ sku: C, ...(xuatVat === false ? { xuatVat: false } : { pct: 2 }) }, { sku: A, pct: 1 }] } });
  it('BR-06 chính sách mua: người không quyền không thêm được mã bỏ tích (403); có quyền thì được — dòng bỏ tích để trống % được', async () => {
    const r0 = await call(kt, 'POST', '/api/v1/purchase/policies', pol(false));
    expect(r0.status).toBe(403); expect(r0.body.error.message).toBe(MSG_QUYEN);
    const r = await call(t, 'POST', '/api/v1/purchase/policies', pol(false));
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(201);
    polId = r.body.data.id;
  });
  let dB1: Doc;
  // [2026-12-31 09:21 AM Nguyễn Văn Thủy] MA-Z — BỎ (31/12): Xuất VAT không chỉnh tay nữa, theo mã hàng (mã đuôi Z = không xuất VAT); không còn quyền / khoá / kế thừa chính sách cho ô này (đóng góp)
  it.skip('AC5 + US-04 AC4 đơn mua áp CM01: dòng C mặc định bỏ tích, ghi mã chính sách; người không quyền vẫn nhận kế thừa', async () => {
    dB1 = await luuOk(kt, don({ lines: [dong({ sku: C, lotNo: undefined, expDate: undefined }), dong({ sku: A, lotNo: undefined, expDate: undefined })] }));
    expect(xv(dB1)).toEqual([[C, false], [A, true]]);
    expect(dB1.lines.map((l) => l.chinhSachXuatVat)).toEqual(['CM01-XV124', 'CM01-XV124']);
  });
  // [2026-12-31 09:21 AM Nguyễn Văn Thủy] MA-Z — BỎ (31/12): Xuất VAT không chỉnh tay nữa, theo mã hàng (mã đuôi Z = không xuất VAT); không còn quyền / khoá / kế thừa chính sách cho ô này (đóng góp)
  it.skip('US-04 AC5 / AC3 người không quyền tích lại dòng kế thừa bỏ tích hoặc bỏ tích dòng có tích → 403 câu của đặc tả; sửa việc khác vẫn lưu được', async () => {
    const tichLai = await luu(kt, { ...don({}), lines: dB1.lines.map((l) => (l.sku === C ? { ...l, xuatVat: true } : l)) }, dB1.id);
    expect(tichLai.status).toBe(403); expect(tichLai.body.error.message).toBe(MSG_QUYEN);
    const boTich = await luu(kt, { ...don({}), lines: dB1.lines.map((l) => (l.sku === A ? { ...l, xuatVat: false } : l)) }, dB1.id);
    expect(boTich.status).toBe(403); expect(boTich.body.error.message).toBe(MSG_QUYEN);
    const moi = await luu(kt, phieu({ docDate: '2026-11-12', lines: [dong({ sku: A, xuatVat: false })] }));
    expect(moi.status).toBe(403); expect(moi.body.error.message).toBe(MSG_QUYEN);
    const sl = await luuOk(kt, { ...don({ note: 'đổi SL' }), lines: dB1.lines.map((l) => ({ ...l, qty: 3 })) }, dB1.id);
    expect(xv(sl)).toEqual([[C, false], [A, true]]);
  });
  // [2026-12-31 09:21 AM Nguyễn Văn Thủy] MA-Z — BỎ (31/12): Xuất VAT không chỉnh tay nữa, theo mã hàng (mã đuôi Z = không xuất VAT); không còn quyền / khoá / kế thừa chính sách cho ô này (đóng góp)
  it.skip('US-03 AC3 / US-04 AC2 người có quyền tích lại dòng kế thừa → lưu; chính sách vẫn bỏ tích', async () => {
    const dB2 = await luuOk(t, don({ lines: [dong({ sku: C, lotNo: undefined, expDate: undefined })] }));
    expect(xv(dB2)).toEqual([[C, false]]);
    const sua = await luuOk(t, { ...don({}), lines: dB2.lines.map((l) => ({ ...l, xuatVat: true })) }, dB2.id);
    expect(xv(sua)).toEqual([[C, true]]);
    const p = (await call(t, 'GET', '/api/v1/purchase/policies')).body.data as { id: string; rule: { items: { sku: string; xuatVat?: boolean }[] } }[];
    expect(p.find((x) => x.id === polId)?.rule.items.find((i) => i.sku === C)?.xuatVat).toBe(false);
  });
  // [2026-12-31 09:21 AM Nguyễn Văn Thủy] MA-Z — BỎ (31/12): Xuất VAT không chỉnh tay nữa, theo mã hàng (mã đuôi Z = không xuất VAT); không còn quyền / khoá / kế thừa chính sách cho ô này (đóng góp)
  it.skip('phiếu nhập lập từ đơn (refLineKey) kế thừa dòng đơn — người không quyền lập được', async () => {
    const lc = dB1.lines.find((l) => l.sku === C)!;
    const r = await luuOk(kt, phieu({ docDate: homNay, refIds: [dB1.id], outsideOrder: undefined, invoice: { no: '124009', date: homNay },
      lines: [dong({ sku: C, qty: 3, refLineKey: lc.lineKey, xuatVat: false, chinhSachXuatVat: lc.chinhSachXuatVat })] }));
    expect(xv(r)).toEqual([[C, false]]);
    expect(r.lines[0]!.chinhSachXuatVat).toBe('CM01-XV124');
  });
  // [2026-12-31 09:21 AM Nguyễn Văn Thủy] MA-Z — BỎ (31/12): Xuất VAT không chỉnh tay nữa, theo mã hàng (mã đuôi Z = không xuất VAT); không còn quyền / khoá / kế thừa chính sách cho ô này (đóng góp)
  it.skip('AC6 sửa chính sách (tích lại mã C): đơn đã lưu giữ bỏ tích; đơn lập sau theo bản mới — có tích', async () => {
    const r = await call(t, 'PUT', `/api/v1/purchase/policies/${polId}`, { ...pol(undefined), effectiveFrom: homNay });
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
    const cu = (await call(t, 'GET', `/api/v1/purchase/documents/${dB1.id}`)).body.data.doc as Doc;
    expect(xv(cu)).toEqual([[C, false], [A, true]]);
    const moi = await luuOk(kt, don({ lines: [dong({ sku: C, lotNo: undefined, expDate: undefined })] }));
    expect(xv(moi)).toEqual([[C, true]]);
  });
});

describe('NT-BH-124 — US-HANG0-01 AC6 phía mua: khoá ô Xuất VAT khi kỳ đã kê khai GTGT', () => {
  // [2026-12-31 09:21 AM Nguyễn Văn Thủy] MA-Z — BỎ (31/12): Xuất VAT không chỉnh tay nữa, theo mã hàng (mã đuôi Z = không xuất VAT); không còn quyền / khoá / kế thừa chính sách cho ô này (đóng góp)
  it.skip('phiếu tháng 10 (đã lưu tờ khai GTGT chính thức tháng 10): đổi ô → 409 câu của đặc tả; sửa việc khác vẫn được', async () => {
    const d = await luuOk(t, phieu({ docDate: '2026-10-15', invoice: { no: '124010', date: '2026-10-15' }, lines: [dong({ sku: A, qty: 2 })] }));
    await sql`INSERT INTO vat_returns (tenant_id, period_kind, year, period, scope, status, "values", updated_by)
      VALUES (${tid}, 'month', 2026, 10, '', 'final', '{}'::jsonb, 'phép thử')`.execute(db);
    const doi = await luu(t, phieu({ docDate: '2026-10-15', invoice: { no: '124010', date: '2026-10-15' }, lines: d.lines.map((l) => ({ ...l, xuatVat: false })) }), d.id);
    expect(doi.status).toBe(409); expect(doi.body.error.message).toBe(MSG_KHOA);
    const khac = await luuOk(t, phieu({ docDate: '2026-10-15', note: 'ghi chú', invoice: { no: '124010', date: '2026-10-15' }, lines: d.lines }), d.id);
    expect(xv(khac)).toEqual([[A, true]]);
    // Tờ khai tháng khác không khoá
    const d11 = await luuOk(t, phieu({ docDate: '2026-11-20', invoice: { no: '124011', date: '2026-11-20' }, lines: [dong({ sku: A })] }));
    expect(xv(await luuOk(t, phieu({ docDate: '2026-11-20', invoice: { no: '124011', date: '2026-11-20' }, lines: d11.lines.map((l) => ({ ...l, xuatVat: false })) }), d11.id))).toEqual([[A, false]]);
  });
});

describe('NT-BH-124 — chuyển kho: cột Z → Xuất VAT', () => {
  type Ck = { id: string; docNo: string; reasonCode?: string; lines: { sku: string; qty: number; xuatVat?: boolean }[] };
  const ck = (lines: Record<string, unknown>[], o: Record<string, unknown> = {}) => ({ docDate: '2026-11-20', fromBranchCode: 'CN-NA', toBranchCode: 'CN-ND', mode: 'draft', ...o,
    lines: lines.map((l, i) => ({ lineKey: `k${i}`, sku: A, name: 'Hàng A', unit: 'Hộp', ...l })) });
  it('dòng bỏ tích lưu false, dòng tích không mang trường; chưa tách thì không duyệt xuất; tách → phiếu CK…Z mọi dòng false', async () => {
    const r = await call(t, 'POST', '/api/v1/kho/transfers', ck([{ qty: 2 }, { qty: 1, xuatVat: false, sku: AZ }, { qty: 1, xuatVat: true }]));
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBeLessThan(300);
    const main = r.body.data as Ck;
    expect(main.lines.map((l) => l.xuatVat)).toEqual([undefined, false, undefined]);
    const ship = await call(kt, 'POST', `/api/v1/kho/transfers/${main.id}/ship`, { receiveNow: true });
    expect(ship.status).toBe(400); expect(ship.body.error.message).toMatch(/bỏ tích Xuất VAT.*chưa tách/);
    const s = await call(t, 'POST', `/api/v1/kho/transfers/${main.id}/split-z`);
    expect(s.status, JSON.stringify(s.body).slice(0, 400)).toBe(200);
    expect(s.body.data.z.docNo).toBe(`${s.body.data.main.docNo}Z`);
    expect(s.body.data.z.reasonCode).toBe('KHONG-HD');
    expect((s.body.data.z as Ck).lines.map((l) => [l.qty, l.xuatVat])).toEqual([[1, false]]);
    expect((s.body.data.main as Ck).lines.map((l) => l.xuatVat)).toEqual([undefined, undefined]);
  });
  it('phiếu chuyển kho Z (KHONG-HD) mọi dòng false; đổi sang lý do thường thì dòng về có hoá đơn', async () => {
    // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — phiếu Z mã thường → chặn; phiếu Z dùng mã đuôi Z; đổi lý do thường thì đổi về mã thường (đóng góp)
    const sai = await call(t, 'POST', '/api/v1/kho/transfers', ck([{ qty: 1 }], { reasonCode: 'KHONG-HD' }));
    expect(sai.status).toBe(400); expect(sai.body.error.message).toMatch(/chỉ được chứa mã hàng đuôi Z/);
    const r = await call(t, 'POST', '/api/v1/kho/transfers', ck([{ qty: 1, sku: AZ }, { qty: 2, sku: AZ }], { reasonCode: 'KHONG-HD' }));
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBeLessThan(300);
    const d = r.body.data as Ck;
    expect(d.lines.map((l) => l.xuatVat)).toEqual([false, false]);
    const u = await call(t, 'PUT', `/api/v1/kho/transfers/${d.id}`, { ...ck([{ qty: 1 }, { qty: 2 }]), lines: d.lines.map(({ xuatVat: _x, ...l }) => ({ ...l, sku: A })), reasonCode: undefined });
    expect(u.status, JSON.stringify(u.body).slice(0, 400)).toBeLessThan(300);
    // Hàng A đã có chứng từ mua có hoá đơn → lý do không tự thành KHONG-HD
    expect((u.body.data as Ck).reasonCode ?? null).toBe(null);
    expect((u.body.data as Ck).lines.map((l) => l.xuatVat)).toEqual([undefined, undefined]);
  });
});

describe('NT-BH-124 — migration 0247 đổi dữ liệu cũ (cột Z)', () => {
  it('dòng z: true → xuatVat: false, bỏ khoá z; chứng từ không hoá đơn / chuyển kho Z mọi dòng false; phiếu Nhận hoá đơn sau giữ nguyên; chạy lại không đổi', async () => {
    const thuong = await luuOk(t, phieu({ docDate: '2026-11-25', invoice: { no: '124020', date: '2026-11-25' }, lines: [dong({ sku: A }), dong({ sku: B })] }));
    const khongHd = await luuOk(t, phieu({ docDate: '2026-11-25', invoicePlan: { mode: 'none' }, lines: [dong({ sku: A }), dong({ sku: B })] }));
    const sau = await luuOk(t, phieu({ docDate: '2026-11-25', invoicePlan: { mode: 'later' }, lines: [dong({ sku: A })] }));
    // Đưa về dạng cũ: dòng 2 của phiếu thường mang z: true, mọi dòng bỏ xuatVat
    const cu = (lines: Line[], z: number[]) => JSON.stringify(lines.map(({ xuatVat: _x, ...l }, i) => (z.includes(i) ? { ...l, z: true } : l)));
    await sql`UPDATE purchase_documents SET data = jsonb_set(data, '{lines}', ${cu(thuong.lines, [1])}::jsonb) WHERE id = ${thuong.id}`.execute(db);
    await sql`UPDATE purchase_documents SET data = jsonb_set(data, '{lines}', ${cu(khongHd.lines, [])}::jsonb) WHERE id = ${khongHd.id}`.execute(db);
    await sql`UPDATE purchase_documents SET data = jsonb_set(data, '{lines}', ${cu(sau.lines, [])}::jsonb) WHERE id = ${sau.id}`.execute(db);
    const t1 = (await call(t, 'POST', '/api/v1/kho/transfers', { docDate: '2026-11-25', fromBranchCode: 'CN-NA', toBranchCode: 'CN-ND', mode: 'draft', lines: [{ lineKey: 'a', sku: A, name: 'A', unit: 'Hộp', qty: 1 }, { lineKey: 'b', sku: A, name: 'A', unit: 'Hộp', qty: 1 }] })).body.data as { id: string };
    const t2 = (await call(t, 'POST', '/api/v1/kho/transfers', { docDate: '2026-11-25', fromBranchCode: 'CN-NA', toBranchCode: 'CN-ND', mode: 'draft', reasonCode: 'KHONG-HD', lines: [{ lineKey: 'a', sku: AZ, name: 'A', unit: 'Hộp', qty: 1 }] })).body.data as { id: string };
    await sql`UPDATE stock_transfer_docs SET lines = '[{"lineKey":"a","sku":"${sql.raw(A)}","qty":1},{"lineKey":"b","sku":"${sql.raw(A)}","qty":1,"z":true}]'::jsonb WHERE id = ${t1.id}::bigint`.execute(db);
    await sql`UPDATE stock_transfer_docs SET lines = '[{"lineKey":"a","sku":"${sql.raw(A)}","qty":1}]'::jsonb WHERE id = ${t2.id}::bigint`.execute(db);

    const file = readFileSync(fileURLToPath(new URL('../../../db/migrations/0247_xuat_vat_dong.sql', import.meta.url)), 'utf8');
    const dongMua = async (id: string) => ((await sql<{ lines: Record<string, unknown>[] }>`SELECT data->'lines' AS lines FROM purchase_documents WHERE id = ${id}`.execute(db)).rows[0]!.lines);
    const dongCk = async (id: string) => ((await sql<{ lines: Record<string, unknown>[] }>`SELECT lines FROM stock_transfer_docs WHERE id = ${id}::bigint`.execute(db)).rows[0]!.lines);
    for (let lan = 0; lan < 2; lan++) {
      await sql.raw(file).execute(db);
      expect((await dongMua(thuong.id)).map((l) => [l.xuatVat, 'z' in l])).toEqual([[undefined, false], [false, false]]);
      expect((await dongMua(khongHd.id)).map((l) => l.xuatVat)).toEqual([false, false]);
      expect((await dongMua(sau.id)).map((l) => l.xuatVat)).toEqual([undefined]);
      expect((await dongCk(t1.id)).map((l) => [l.xuatVat, 'z' in l])).toEqual([[undefined, false], [false, false]]);
      expect((await dongCk(t2.id)).map((l) => l.xuatVat)).toEqual([false]);
    }
  });
});
