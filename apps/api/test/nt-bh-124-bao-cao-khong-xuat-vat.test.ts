// [2026-12-15 12:03 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: Báo cáo hàng không xuất VAT — US-HANG0-02 AC1–AC5, US-HANG0-06 AC1–AC5, US-HANG0-05 AC1–AC4 (đóng góp)
/**
 * Dữ liệu mẫu kỳ 11/2026, chi nhánh CN01, đủ cả dạng cũ (dòng `z: true`, phiếu số đuôi "Z", `extra.zLines` của đơn máy bán) lẫn dạng mới
 * (`xuatVat: false`):
 *   Bán  · BH01Z  (phiếu Z, dạng cũ)  SPA 2 Thùng CS01                  → 96 Hộp
 *        · BH02   (dạng mới)          SPA 10 Hộp CS01 xuatVat false     → 10 Hộp; dòng SPA 5 Hộp có xuất VAT không tính
 *        · POS01  (máy bán, zLines)   KM010 3 Cái không chính sách      → 3 Cái (Mã chính sách trống)
 *        · BH03   (dòng z: true)      SPC 1 Lốc (= 4 Hộp) không chính sách
 *        · BH04   đã huỷ              SPD xuatVat false                 → không tính
 *        · DB003  ngày CT 30/10, ngày giao 02/11, SPE 7                 → chỉ khi Tiêu chí = Ngày giao hàng
 *        · HDZ01Z chứng từ thật qua cửa nạp (ghi sổ 20/11)              → SUAZ 1 Hộp
 *   Mua  · MH01Z  (phiếu Z, dạng cũ)  KM022 1 Bộ                         → KM022 3 Bộ cùng MH02 (mặt hàng chưa khai hệ số)
 *        · MH02   (dạng mới)          KM022 2 Bộ xuatVat false; KM022 9 Bộ có xuất VAT không tính
 *        · MH03   đã huỷ / ĐH01 đơn đặt mua: SPD không tính
 *        · MH04   z: true, chương trình CM01: SPA 1 Thùng → 48 Hộp
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, saleDoc, setupTenant, type TestCtx } from './helpers.js';
import { MSG_KHONG_DU_LIEU, MSG_TU_NGAY_LON_HON, khongXuatVat, macDinhKy, quyVeNhoNhat, tongHop } from '../src/phan-he/thue/bao-cao-khong-xuat-vat.js';

const URL = '/api/v1/reports/khong-xuat-vat';
const KY = 'from=2026-11-01&to=2026-11-30';
type Row = { key: string; module: string; moduleLabel: string; policyCode: string; sku: string; baseUnit: string; qty: number };
type Group = { key: string; sku: string; policyCode: string; baseUnit: string; docs: { docNo: string; unit: string; qty: number; qtyBase: number; value: number }[]; total: { qtyBase: number; value: number } };

describe('NT-BH-124 — Báo cáo hàng không xuất VAT (US-HANG0-02, 05, 06)', () => {
  let ctx: TestCtx;
  let tenantId = '';
  const bid: Record<string, string> = {};
  let tokCn01 = '';

  const get = async (url: string, token = ctx.token) => {
    const r = await ctx.app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${token}` } });
    return { status: r.statusCode, body: r.json() as { data: any; error?: { message: string } } };
  };
  const rows = async (q: string) => {
    const r = await get(`${URL}?${q}`);
    expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(200);
    return r.body.data as { rows: Row[]; message?: string; from: string; to: string; dateBasis: string; dateBasisOptions: { value: string; label: string }[] };
  };
  const qty = (rs: Row[], key: string) => rs.find((r) => r.key === key)?.qty;

  const ev = async (o: { docNo: string; docDate: string; status?: string; branch?: string; payload: Record<string, unknown> }) => {
    const key = `test:${o.docNo}`;
    const status = o.status ?? 'posted';
    await sql`INSERT INTO accounting_events (tenant_id, doc_key, version, doc_type, branch_id, doc_no, doc_date, payload, status, total, created_by, posted_version)
              VALUES (${tenantId}, ${key}, 1, 'sale', ${bid[o.branch ?? 'CN01']}, ${o.docNo}, ${o.docDate}, ${JSON.stringify({ docType: 'sale', docNo: o.docNo, docDate: o.docDate, ...o.payload })}::jsonb,
                      ${status}, 0, 'test', ${status === 'posted' ? 1 : null})`.execute(db);
  };
  const pd = async (o: { docNo: string; docDate: string; kind?: string; status?: string; lines: Record<string, unknown>[]; extra?: Record<string, unknown> }) => {
    await sql`INSERT INTO purchase_documents (tenant_id, kind, status, doc_no, doc_date, branch_code, partner_code, total, data, created_by)
              VALUES (${tenantId}, ${o.kind ?? 'receipt'}, ${o.status ?? 'approved'}, ${o.docNo}, ${o.docDate}, 'CN01', 'NCC-124', 0,
                      ${JSON.stringify({ lines: o.lines, ...o.extra })}::jsonb, 'test')`.execute(db);
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Chi nhánh CN02' })).status).toBe(201);
    for (const b of (await call(ctx, 'GET', '/api/v1/branches')).body.data as { id: string; code: string }[]) bid[b.code] = String(b.id);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [
      { sku: 'SPA', name: 'Sữa A', unit: 'Hộp' }, { sku: 'KM022', name: 'Bộ quà KM022', unit: 'Bộ' }, { sku: 'KM010', name: 'Quà KM010', unit: 'Cái' },
      { sku: 'SPC', name: 'Sữa C', unit: 'Hộp' }, { sku: 'SPD', name: 'Sữa D', unit: 'Hộp' }, { sku: 'SPE', name: 'Sữa E', unit: 'Hộp' },
    ] })).status).toBeLessThan(300);
    // SPA: 1 Thùng = 48 Hộp; SPC: 1 Lốc = 4 Hộp; KM022 chỉ khai ĐVT Bộ ở mặt hàng, chưa có hệ số quy đổi.
    for (const [sku, unit, ratio] of [['SPA', 'Hộp', 1], ['SPA', 'Thùng', 48], ['SPC', 'Hộp', 1], ['SPC', 'Lốc', 4]] as const) {
      await sql`INSERT INTO product_units (tenant_id, sku, unit, ratio) VALUES (${tenantId}, ${sku}, ${unit}, ${ratio}) ON CONFLICT DO NOTHING`.execute(db);
    }
    await sql`DELETE FROM product_units WHERE tenant_id = ${tenantId} AND sku = 'KM022'`.execute(db);

    // Bán — phiếu Z dạng cũ (dòng không mang cờ, số đuôi Z), dạng mới xuatVat, máy bán zLines, dòng z: true, chứng từ huỷ, ngày giao khác ngày chứng từ.
    await ev({ docNo: 'BH01Z', docDate: '2026-11-03', payload: { sourceRef: { type: 'phieu-ban.doc' }, lines: [
      { lineKey: 'a', sku: 'SPA', unit: 'Thùng', qty: 2, amountBeforeTax: 960_000, policyRef: { key: 'CS01', version: 1, line: 'discount' } }] } });
    await ev({ docNo: 'BH02', docDate: '2026-11-10', payload: { sourceRef: { type: 'phieu-ban.doc' }, lines: [
      { lineKey: 'a', sku: 'SPA', unit: 'Hộp', qty: 10, amountBeforeTax: 200_000, xuatVat: false, policyRef: { key: 'CS01', version: 1 } },
      { lineKey: 'b', sku: 'SPA', unit: 'Hộp', qty: 5, amountBeforeTax: 100_000, policyRef: { key: 'CS01', version: 1 } }] } });
    await ev({ docNo: 'POS01', docDate: '2026-11-12', payload: { sourceRef: { type: 'pos.order' }, extra: { zLines: ['p1'] }, lines: [
      { lineKey: 'p1', sku: 'KM010', unit: 'Cái', qty: 3, unitQty: 3, unitRatio: 1, amountBeforeTax: 0, isGift: true },
      { lineKey: 'p2', sku: 'SPA', unit: 'Hộp', qty: 48, unitQty: 1, unitRatio: 48, amountBeforeTax: 950_000 }] } });
    await ev({ docNo: 'BH03', docDate: '2026-11-14', payload: { lines: [{ lineKey: 'a', sku: 'SPC', unit: 'Lốc', qty: 1, amountBeforeTax: 80_000, z: true }] } });
    await ev({ docNo: 'BH04', docDate: '2026-11-15', status: 'cancelled', payload: { lines: [{ lineKey: 'a', sku: 'SPD', unit: 'Hộp', qty: 6, amountBeforeTax: 60_000, xuatVat: false, policyRef: { key: 'CS02', version: 1 } }] } });
    await ev({ docNo: 'DB003', docDate: '2026-10-30', payload: { deliveryDate: '2026-11-02', lines: [{ lineKey: 'a', sku: 'SPE', unit: 'Hộp', qty: 7, amountBeforeTax: 70_000, xuatVat: false }] } });
    // Chứng từ thật qua cửa nạp: phiếu Z (đuôi "Z") — ngày hạch toán lấy từ bút toán.
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUAZ', name: 'Sữa Z', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUAZ', { taxOutCode: '8' })).status).toBe(200);
    const real = await ctx.app.inject({ method: 'POST', url: '/api/v1/documents', headers: { 'x-api-key': ctx.apiKey }, payload: saleDoc({
      docKey: 'pos:CN01:HDZ01Z', docNo: 'HDZ01Z', docDate: '2026-11-20', invoice: undefined,
      lines: [{ lineKey: 'l1', sku: 'SUAZ', name: 'Sữa Z', unit: 'Hộp', qty: 1, amountBeforeTax: 185185, taxCode: 'R08', taxAmount: 14815 }],
    }) as never });
    expect(real.statusCode, real.body).toBeLessThan(300);

    // Mua — phiếu Z dạng cũ, dạng mới xuatVat, phiếu huỷ, đơn đặt mua, dòng z: true có chương trình.
    await pd({ docNo: 'MH01Z', docDate: '2026-11-05', lines: [{ lineKey: 'a', sku: 'KM022', unit: 'Bộ', qty: 1, price: 50_000 }] });
    await pd({ docNo: 'MH02', docDate: '2026-11-06', lines: [
      { lineKey: 'a', sku: 'KM022', unit: 'Bộ', qty: 2, price: 50_000, xuatVat: false }, { lineKey: 'b', sku: 'KM022', unit: 'Bộ', qty: 9, price: 50_000 }] });
    await pd({ docNo: 'MH03', docDate: '2026-11-07', status: 'cancelled', lines: [{ lineKey: 'a', sku: 'SPD', unit: 'Hộp', qty: 4, price: 10_000, z: true }] });
    await pd({ docNo: 'DH01', docDate: '2026-11-07', kind: 'order', lines: [{ lineKey: 'a', sku: 'SPD', unit: 'Hộp', qty: 4, price: 10_000, xuatVat: false }] });
    await pd({ docNo: 'MH04', docDate: '2026-11-08', lines: [{ lineKey: 'a', sku: 'SPA', unit: 'Thùng', qty: 1, price: 900_000, discountAmt: 20_000, z: true, program: 'CM01' }] });

    // Người chỉ được phân quyền chi nhánh CN01 (US-HANG0-06 AC5).
    const u = (await call(ctx, 'POST', '/api/v1/users', { email: 'kt-cn01@nt124.local', fullName: 'KT CN01', role: 'viewer', password: 'Nt124@12345' })).body.data;
    const role = (await call(ctx, 'POST', '/api/v1/roles', { code: 'kt_cn01', label: 'KT CN01', kind: 'job', baseRole: 'viewer', reason: 'NT-BH-124' })).body.data;
    expect((await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role.id, reason: 'NT-BH-124', scopeType: 'branch', scopeId: bid.CN01 })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'NT-BH-124' })).status).toBeLessThan(300);
    tokCn01 = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'kt-cn01@nt124.local', password: 'Nt124@12345' } })).json().data.token;
    // Một chứng từ không xuất VAT ở CN02 — người CN01 không được thấy.
    await ev({ docNo: 'CN02-01Z', docDate: '2026-11-09', branch: 'CN02', payload: { lines: [{ lineKey: 'a', sku: 'SPD', unit: 'Hộp', qty: 2, amountBeforeTax: 20_000 }] } });
  });
  afterAll(async () => { await ctx?.app.close(); });

  describe('luật thuần', () => {
    it('dòng không xuất VAT: xuatVat false (mới) | z true | phiếu đuôi Z | khoá dòng trong zLines (cũ); còn lại là có xuất VAT', () => {
      expect(khongXuatVat({ xuatVat: false }, { docNo: 'BH1' })).toBe(true);
      expect(khongXuatVat({ z: true }, { docNo: 'BH1' })).toBe(true);
      expect(khongXuatVat({}, { docNo: 'BH1Z' })).toBe(true);
      expect(khongXuatVat({ lineKey: 'p1' }, { docNo: 'HD1', zLines: new Set(['p1']) })).toBe(true);
      expect(khongXuatVat({ lineKey: 'p2', xuatVat: true }, { docNo: 'HD1', zLines: new Set(['p1']) })).toBe(false);
    });
    it('quy đổi: 2 Thùng × 48 + 10 Hộp = 106 Hộp; mặt hàng chưa khai hệ số giữ ĐVT đã khai', () => {
      const units = new Map([['A', [{ unit: 'Hộp', ratio: 1 }, { unit: 'Thùng', ratio: 48 }]]]);
      const products = new Map([['A', { name: 'A', unit: 'Hộp' }], ['KM022', { name: 'KM022', unit: 'Bộ' }]]);
      const l = (sku: string, unit: string, qty: number, module: 'sale' | 'purchase' = 'sale', policyCode = 'CS01') =>
        ({ module, docNo: 'x', docDate: '2026-11-01', branchCode: 'CN01', source: '', sku, name: '', policyCode, unit, qty, value: 0 });
      expect(quyVeNhoNhat(units.get('A')!, { unit: 'Thùng', qty: 2 })).toBe(96);
      const rs = tongHop([l('A', 'Thùng', 2), l('A', 'Hộp', 10), l('KM022', 'Bộ', 1, 'purchase', ''), l('KM022', 'Bộ', 2, 'purchase', '')], units, products);
      expect(rs.map((r) => [r.moduleLabel, r.policyCode, r.sku, r.baseUnit, r.qty])).toEqual([['Mua hàng', '', 'KM022', 'Bộ', 3], ['Bán hàng', 'CS01', 'A', 'Hộp', 106]]);
    });
    it('kỳ mặc định: từ đầu tháng tới hôm nay (11/12/2026 → 01/12/2026–11/12/2026)', () => {
      expect(macDinhKy('2026-12-11')).toEqual({ from: '2026-12-01', to: '2026-12-11' });
    });
  });

  describe('US-HANG0-02 — tổng hợp', () => {
    it('AC1: mỗi dòng = Phân hệ, Mã chính sách, Mã hàng, ĐVT nhỏ nhất, Số lượng — cộng theo Phân hệ × Mã chính sách × Mã hàng', async () => {
      const d = await rows(`${KY}&dateBasis=posting&branchCodes=CN01`);
      expect(d.rows.map((r) => [r.moduleLabel, r.policyCode, r.sku, r.baseUnit, r.qty])).toEqual([
        ['Mua hàng', '', 'KM022', 'Bộ', 3],
        ['Mua hàng', 'CM01', 'SPA', 'Hộp', 48],
        ['Bán hàng', '', 'KM010', 'Cái', 3],
        ['Bán hàng', '', 'SPC', 'Hộp', 4],
        ['Bán hàng', '', 'SUAZ', 'Hộp', 1],
        ['Bán hàng', 'CS01', 'SPA', 'Hộp', 106],
      ]);
      expect(d.message).toBeUndefined();
    });
    it('AC2: SPA chính sách CS01 — đơn 1 bán 2 Thùng, đơn 2 bán 10 Hộp → 106 Hộp (dòng có xuất VAT 5 Hộp không tính)', async () => {
      const d = await rows(`${KY}&branchCodes=CN01`);
      expect(d.rows.find((r) => r.key === 'sale|CS01|SPA')).toMatchObject({ baseUnit: 'Hộp', qty: 106 });
    });
    it('AC3: KM022 chỉ khai ĐVT Bộ, chưa có hệ số — hai đơn mua 1 Bộ + 2 Bộ → Bộ, 3', async () => {
      const d = await rows(`${KY}&branchCodes=CN01`);
      expect(d.rows.find((r) => r.key === 'purchase||KM022')).toMatchObject({ baseUnit: 'Bộ', qty: 3 });
    });
    it('AC4: chỉ chứng từ thực tế còn hiệu lực — phiếu bán huỷ, phiếu mua huỷ, đơn đặt mua, chính sách không lên (không có dòng SPD)', async () => {
      const d = await rows(`${KY}&branchCodes=CN01`);
      expect(d.rows.filter((r) => r.sku === 'SPD')).toEqual([]);
    });
    it('AC5: đơn không áp chính sách → Mã chính sách trống', async () => {
      const d = await rows(`${KY}&branchCodes=CN01`);
      expect(d.rows.find((r) => r.sku === 'KM010')).toMatchObject({ module: 'sale', policyCode: '', qty: 3 });
    });
    it('chứng từ thật qua cửa nạp: ngày hạch toán lấy từ bút toán (20/11) — lọc 21/11–30/11 thì không còn', async () => {
      const le = (await sql<{ d: string }>`SELECT posting_date::text AS d FROM bizcity_read.ledger_entries WHERE tenant_id = ${tenantId} AND doc_no = 'HDZ01Z' AND status = 'posted'`.execute(db)).rows;
      expect(le.length).toBeGreaterThan(0);
      expect(le.every((x) => x.d === '2026-11-20')).toBe(true);
      expect(qty((await rows('from=2026-11-20&to=2026-11-20&dateBasis=posting&branchCodes=CN01')).rows, 'sale||SUAZ')).toBe(1);
      expect(qty((await rows('from=2026-11-21&to=2026-11-30&dateBasis=posting&branchCodes=CN01')).rows, 'sale||SUAZ')).toBeUndefined();
    });
  });

  describe('US-HANG0-06 — bộ lọc', () => {
    it('AC1: mặc định Tiêu chí = Ngày hạch toán, kỳ từ đầu tháng tới hôm nay; danh sách tiêu chí có 3 lựa chọn', async () => {
      const d = await rows('');
      const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
      expect({ from: d.from, to: d.to, dateBasis: d.dateBasis }).toEqual({ from: `${today.slice(0, 8)}01`, to: today, dateBasis: 'posting' });
      expect(d.dateBasisOptions.map((o) => o.label)).toEqual(['Ngày chứng từ', 'Ngày giao hàng', 'Ngày hạch toán']);
    });
    it('AC2: DB003 hạch toán 30/10, giao 02/11 — Tiêu chí Ngày giao hàng kỳ tháng 11 thì tính; Ngày hạch toán / Ngày chứng từ thì không', async () => {
      expect(qty((await rows(`${KY}&dateBasis=delivery&branchCodes=CN01`)).rows, 'sale||SPE')).toBe(7);
      expect(qty((await rows(`${KY}&dateBasis=posting&branchCodes=CN01`)).rows, 'sale||SPE')).toBeUndefined();
      expect(qty((await rows(`${KY}&dateBasis=document&branchCodes=CN01`)).rows, 'sale||SPE')).toBeUndefined();
      expect(qty((await rows('from=2026-10-01&to=2026-10-31&dateBasis=posting&branchCodes=CN01')).rows, 'sale||SPE')).toBe(7);
    });
    it('AC3: chi nhánh không có dòng không xuất VAT trong kỳ → câu báo đúng chữ', async () => {
      const d = await rows('from=2026-11-10&to=2026-11-30&branchCodes=CN02');
      expect(d.rows).toEqual([]);
      expect(d.message).toBe('Không có dữ liệu hàng không xuất VAT trong kỳ đã chọn.');
      expect(MSG_KHONG_DU_LIEU).toBe(d.message);
    });
    it('AC4: Từ ngày 30/11 > Đến ngày 01/11 → không chạy, báo đúng chữ', async () => {
      const r = await get(`${URL}?from=2026-11-30&to=2026-11-01`);
      expect(r.status).toBe(400);
      expect(r.body.error?.message).toBe('Từ ngày không được lớn hơn Đến ngày.');
      expect(MSG_TU_NGAY_LON_HON).toBe(r.body.error?.message);
      expect((await get(`${URL}/chi-tiet?from=2026-11-30&to=2026-11-01&keys=sale|CS01|SPA`)).status).toBe(400);
    });
    it('AC5: người chỉ được phân quyền CN01 — danh sách chi nhánh chỉ có CN01; không chọn = chỉ số CN01; chọn CN02 bị chặn', async () => {
      const q = await get('/api/v1/quyen-chi-nhanh', tokCn01);
      expect(q.body.data.branches).toEqual(['CN01']);
      const all = await get(`${URL}?${KY}`, tokCn01);
      expect(all.status, JSON.stringify(all.body).slice(0, 400)).toBe(200);
      expect((all.body.data.rows as Row[]).some((r) => r.sku === 'SPD')).toBe(false); // CN02-01Z không lọt vào
      expect(qty(all.body.data.rows, 'sale|CS01|SPA')).toBe(106);
      expect((await get(`${URL}?${KY}&branchCodes=CN02`, tokCn01)).status).toBe(403);
      // Chủ đơn vị (không giới hạn) xem CN02 thấy chứng từ đó.
      expect(qty((await rows(`${KY}&branchCodes=CN02`)).rows, 'sale||SPD')).toBe(2);
    });
  });

  describe('US-HANG0-05 — chi tiết chứng từ', () => {
    const chiTiet = async (keys: string[]) => {
      const r = await get(`${URL}/chi-tiet?${KY}&branchCodes=CN01&keys=${encodeURIComponent(keys.join(','))}`);
      expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
      return r.body.data.groups as Group[];
    };
    it('AC1: chọn dòng SPA / CS01 (106 Hộp) → danh sách chứng từ: Số chứng từ, Đơn vị tính, Số lượng, Giá trị', async () => {
      const [g] = await chiTiet(['sale|CS01|SPA']);
      expect(g!.docs.map((d) => [d.docNo, d.unit, d.qty, d.value])).toEqual([['BH01Z', 'Thùng', 2, 960_000], ['BH02', 'Hộp', 10, 200_000]]);
    });
    it('AC2: chi tiết giữ ĐVT theo chứng từ (2 Thùng, 10 Hộp), tổng quy đổi 106 Hộp khớp dòng tổng hợp', async () => {
      const [g] = await chiTiet(['sale|CS01|SPA']);
      expect(g!.docs.map((d) => d.qtyBase)).toEqual([96, 10]);
      expect(g!.total).toEqual({ qtyBase: 106, value: 1_160_000 });
      expect(g!.baseUnit).toBe('Hộp');
    });
    it('AC3: chọn cả SPA và KM010 → 2 nhóm, tiêu đề là mã hàng, mỗi nhóm một dòng cộng', async () => {
      const gs = await chiTiet(['sale|CS01|SPA', 'sale||KM010']);
      expect(gs.map((g) => [g.sku, g.total.qtyBase])).toEqual([['SPA', 106], ['KM010', 3]]);
      expect(gs[1]!.docs.map((d) => [d.docNo, d.unit, d.qty, d.value])).toEqual([['POS01', 'Cái', 3, 0]]);
    });
    it('AC4: bỏ chọn SPA → chỉ còn nhóm KM010', async () => {
      const gs = await chiTiet(['sale||KM010']);
      expect(gs.map((g) => g.sku)).toEqual(['KM010']);
    });
    it('phiếu mua: giá trị = SL × đơn giá − chiết khấu dòng; ĐVT theo phiếu (1 Thùng = 48 Hộp)', async () => {
      const [g] = await chiTiet(['purchase|CM01|SPA']);
      expect(g!.docs.map((d) => [d.docNo, d.unit, d.qty, d.qtyBase, d.value])).toEqual([['MH04', 'Thùng', 1, 48, 880_000]]);
    });
  });
});
