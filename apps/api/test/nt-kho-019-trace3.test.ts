/**
 * NT-KHO-019 — Trace 3: VnUid nội bộ (chốt 27/12/2026). Dữ liệu mục 4 của phiếu: SUA (Hộp, Thùng = 24 Hộp), lô LO-A01 tồn 240 hộp ở kho K1; tạo 8 thùng;
 * bán 82 hộp, chỉ quét 3 thùng → tồn 158, còn 5 thùng VnUid (120 hộp), 38 hộp chưa có VnUid. Số "ca n" = dòng n của mục 6.
 */
// [2026-12-27 07:59 PM khanhtd] NGHIEM-THU — NT-KHO-019: test tích hợp theo ví dụ và các ca lệch chuẩn (đóng góp)
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import nen from '../../../modules/phan-quyen/vai-tro-nen.json' with { type: 'json' };
import manifest from '../../../modules/trace3/bizcity.module.json' with { type: 'json' };
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia } from './pos-nhap-ton.js';

const DIR = fileURLToPath(new URL('../../../modules/trace3/', import.meta.url));
const M = '/api/v1/m/trace3';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = { status: number; body: any };

describe('NT-KHO-019 — Trace 3', () => {
  let ctx: TestCtx, app: FastifyInstance, tenantId = '', k = 0;
  const tok: Record<string, string> = {}, bid: Record<string, string> = {};
  const req = async (who: string | null, method: 'GET' | 'POST', url: string, payload?: unknown): Promise<R> => {
    const r = await app.inject({ method, url, ...(payload ? { payload: payload as never } : {}), headers: { authorization: `Bearer ${who ? tok[who] : ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `kho-019-${++k}-${Date.now()}` }) } });
    return { status: r.statusCode, body: r.json() };
  };
  const ok = (r: R) => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data; };
  const bad = (r: R, status: number, reason?: string) => { expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(status); if (reason) expect(JSON.stringify(r.body.error)).toContain(reason); return r.body.error.message as string; };
  const get = (url: string, query: Record<string, string> = {}, who: string | null = null) => req(who, 'GET', `${M}${url}?${new URLSearchParams(query)}`);
  const tao = (o: Record<string, unknown> = {}, who: string | null = null) => req(who, 'POST', `${M}/lan-tao`, { requestId: randomUUID(), scope: 'lot', branchCode: 'CH02', warehouseCode: 'K1', sku: 'SUA', lotNo: 'LO-A01', expDate: '2027-12-31', unit: 'Thùng', qty: 1, ...o });
  const quet = (docKey: string, code: string, who: string | null = null, qty?: number) => req(who, 'POST', `${M}/quet`, { docKey, code, ...(qty === undefined ? {} : { qty }) });
  const codesOf = async (batchId: string): Promise<string[]> => ok(await get('/uid', { batchId })).items.map((x: { code: string }) => x.code).reverse();
  const lo = async (sku = 'SUA', lotNo = 'LO-A01', warehouseCode = 'K1') => ok(await get('/pham-vi/lot', { branchCode: 'CH02', warehouseCode, sku })).lines.find((l: { lotNo: string }) => l.lotNo === lotNo);
  const trangThai = async (code: string) => { const u = ok(await get(`/uid/${code}`)); return [u.status, u.warehouseCode]; };
  const ton = async (sku: string, wh = 'K1') => Number((await sql<{ q: string | null }>`SELECT sum(qty) AS q FROM bizcity_read.stock_on_hand WHERE tenant_id = ${tenantId} AND warehouse_code = ${wh} AND sku = ${sku}`.execute(db)).rows[0]?.q ?? 0);
  const phieu = async (docType: string, docKey: string, lines: [sku: string, qty: number, wh?: string, lot?: string][], extra: Record<string, unknown> = {}) => {
    const gia = docType === 'purchase' ? 1000 : 2000;
    const ls = lines.map(([sku, qty, warehouseCode = 'K1', lotNo], i) => ({ lineKey: `l${i + 1}`, sku, name: sku, unit: 'Hộp', qty, amountBeforeTax: qty * gia, taxCode: 'V08', taxAmount: qty * gia * 0.08, warehouseCode, ...(lotNo ? { lotNo, expDate: '2027-12-31' } : {}) }));
    const beforeTax = ls.reduce((s, l) => s + l.amountBeforeTax, 0), tax = beforeTax * 0.08;
    const r = await call(ctx, 'POST', '/api/v1/documents', { docType, docKey, docNo: docKey, docDate: '2026-12-01', branchCode: 'CH02', partner: { code: docType === 'purchase' ? 'NCC1' : 'KH1', name: docType === 'purchase' ? 'NCC mẫu' : 'Khách mẫu' }, lines: ls, totals: { beforeTax, tax, total: beforeTax + tax }, ...extra });
    expect(r.body?.data?.status, JSON.stringify(r.body).slice(0, 500)).toBe('posted');
    return docKey;
  };
  const huyPhieu = async (docKey: string) => expect((await call(ctx, 'POST', '/api/v1/documents/cancel', { docKey, reason: 'Khách đổi ý' })).status).toBeLessThan(300);
  const demSo = async () => (await sql<{ e: string; m: string; l: string }>`SELECT (SELECT count(*) FROM ledger_entries WHERE tenant_id = ${tenantId})::text AS e, (SELECT count(*) FROM inventory_movements WHERE tenant_id = ${tenantId})::text AS m,
    (SELECT count(*) FROM ledger_lines l JOIN ledger_entries x ON x.id = l.entry_id WHERE x.tenant_id = ${tenantId})::text AS l`.execute(db)).rows[0];
  const nguoi = async (key: string, quyen: string[], scope?: string) => {
    const email = `${key}@kho019.local`;
    const u = ok(await req(null, 'POST', '/api/v1/users', { email, fullName: key, role: 'staff', password: 'Kho019@12345' }));
    const r = ok(await req(null, 'POST', '/api/v1/roles', { code: `kho019_${key}`, label: key, kind: 'job', baseRole: 'staff', reason: 'NT-KHO-019' }));
    for (const permission of quyen) ok(await req(null, 'POST', `/api/v1/roles/${r.id}/rules`, { permission, effect: 'allow', reason: 'NT-KHO-019' }));
    ok(await req(null, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: r.id, reason: 'NT-KHO-019', ...(scope ? { scopeType: 'branch', scopeId: bid[scope] } : {}) }));
    tok[key] = (await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Kho019@12345' } })).json().data.token;
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('trace3', path.join(DIR, 'migrations'), { reads: manifest.data.reads });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-kho-019', trx as never); });
    app = await buildApp();
    for (const b of [{ code: 'CH02', name: 'Kho tổng' }, { code: 'CH03', name: 'Cửa hàng 03' }]) expect((await call(ctx, 'POST', '/api/v1/branches', b)).status).toBe(201);
    for (const b of ok(await req(null, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
    const skus = ['SUA', 'SUB', 'SUC', 'SUD', 'SUE', 'SUF', 'SUV'];
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: skus.map((sku) => ({ sku, name: `Sữa hộp mẫu ${sku}`, unit: 'Hộp' })) })).status).toBeLessThan(300);
    for (const [code, branchCode, isDefault] of [['K1', 'CH02', true], ['K2', 'CH02', false], ['K3', 'CH03', true]] as const) expect((await call(ctx, 'POST', '/api/v1/warehouses', { code, branchCode, name: code, isDefault })).status).toBe(201);
    await khaiGia(tenantId, skus.flatMap((s) => [[s, 'Hộp', 2000], [s, 'Thùng', 48_000, 24]] as [string, string, number, number?][]));
    await phieu('purchase', 'PN-A', [['SUA', 240, 'K1', 'LO-A01'], ['SUB', 48, 'K1', 'LO-B01'], ['SUB', 48, 'K1', 'LO-B02'], ['SUC', 48], ['SUD', 48, 'K1', 'LO-D01'], ['SUE', 24, 'K1', 'LO-E01'], ['SUF', 48, 'K1', 'LO-F01']]);
    const tatCa = ['trace3:uid-read', 'trace3:uid-create', 'trace3:uid-scan', 'trace3:uid-cancel'];
    await nguoi('kho02', tatCa, 'CH02'); await nguoi('kho03', tatCa, 'CH03'); await nguoi('chixem', ['trace3:uid-read']); await nguoi('khong', ['catalog:read']);
  });
  afterAll(async () => { await app?.close(); await ctx?.app.close(); });

  let thung: string[] = [];
  it('ví dụ mục 4–5: 240 hộp → 8 thùng VnUid, còn tạo được 2; bấm lặp vẫn 8; không ghi sổ, không đổi tồn', async () => {
    const truoc = await demSo();
    expect(await lo()).toMatchObject({ stock: 240, tagged: 0, available: 240 });
    const requestId = randomUUID();
    const [a, b] = await Promise.all([tao({ qty: 8, requestId }), tao({ qty: 8, requestId })]);
    expect(ok(a).batch).toMatchObject({ qty: 8, baseQty: 192, unit: 'Thùng', ratio: 24, lotNo: 'LO-A01', inStock: 8 });
    expect(ok(b).batch.id).toBe(ok(a).batch.id);
    thung = await codesOf(ok(a).batch.id);
    expect(new Set(thung).size).toBe(8);
    const l = await lo();
    expect(l).toMatchObject({ stock: 240, tagged: 192, available: 48 });
    expect(l.units.find((u: { unit: string }) => u.unit === 'Thùng').max).toBe(2);
    expect(await ton('SUA')).toBe(240);
    expect(await demSo()).toEqual(truoc);
  });

  it('ví dụ: xuất 82 hộp, quét 3 thùng → tồn 158, còn 5 thùng / 120 hộp có VnUid / 38 hộp chưa; tra lô thấy phiếu và khách', async () => {
    await phieu('sale', 'BH-1', [['SUA', 82]]);
    const so = await demSo();
    for (const c of thung.slice(0, 3)) expect(ok(await quet('BH-1', c)).kind).toBe('out');
    expect(await demSo()).toEqual(so);
    expect(await ton('SUA')).toBe(158);
    expect(await lo()).toMatchObject({ stock: 158, tagged: 120, available: 38 });
    const ds = ok(await get('/uid', { q: 'LO-A01' })).items as { status: string; doc: { docNo: string } | null }[];
    expect(ds.filter((u) => u.status === 'in_stock')).toHaveLength(5);
    expect(ds.filter((u) => u.status === 'out').map((u) => u.doc?.docNo)).toEqual(['BH-1', 'BH-1', 'BH-1']);
    const t = ok(await get('/lo/SUA/LO-A01'));
    expect(t.docs).toMatchObject([{ docNo: 'PN-A', qty: 240, partnerName: 'NCC mẫu' }, { docNo: 'BH-1', qty: -82, partnerName: 'Khách mẫu', uids: 3 }]);
    expect(ok(await get('/phieu/BH-1'))).toMatchObject({ lines: [{ qty: 82, scannedQty: 72, scannedUids: 3, direction: 'out' }] });
    expect(ok(await get('/phieu', { dir: 'scan', from: '2026-12-01', to: '2026-12-31' })).items[0]).toMatchObject({ docNo: 'BH-1', outQty: 82, scanned: 3 });
  });

  it('ca 1, 2, 3, 4, 15: số VnUid sai, quá tồn, đơn vị chưa khai, lô không số, VNUID', async () => {
    for (const qty of [0, -1, 1.5]) bad(await tao({ qty }), 400);
    expect(bad(await tao({ qty: 2 }), 400, 'QTY_OVER_STOCK')).toContain('tối đa 1 Thùng');
    bad(await tao({ unit: 'Pallet' }), 400, 'UNIT_NO_RATIO');
    bad(await tao({ sku: 'SUC', lotNo: '' }), 400, 'LOT_REQUIRED');
    expect(bad(await tao({ kind: 'vnuid' }), 400, 'VNUID_NOT_AVAILABLE')).toContain('VnUid nội bộ');
  });

  it('ca 5 + TR-04: tạo theo mặt hàng cho hàng có lô (màn cảnh báo bằng tracksLot); VnUid không lô vẫn trừ vào phần của từng lô', async () => {
    expect(ok(await get('/pham-vi/item', { branchCode: 'CH02', warehouseCode: 'K1', sku: 'SUB' })).lines).toMatchObject([{ stock: 96, available: 96, tracksLot: true }]);
    expect(ok(await tao({ scope: 'item', sku: 'SUB', qty: 3 })).batch).toMatchObject({ lotNo: '', qty: 3 });
    expect(await lo('SUB', 'LO-B01')).toMatchObject({ stock: 48, available: 24 });
    bad(await tao({ sku: 'SUB', lotNo: 'LO-B01', qty: 2 }), 400, 'QTY_OVER_STOCK');
    expect(ok(await get('/pham-vi/item', { branchCode: 'CH02', warehouseCode: 'K1', sku: 'SUC' })).lines[0].tracksLot).toBe(false);
  });

  it('theo đợt nhập: liệt kê dòng của phiếu, giữ số phiếu và nhà cung cấp; huỷ VnUid thì tạo lại được', async () => {
    const pv = async () => ok(await get('/pham-vi/receipt', { branchCode: 'CH02', warehouseCode: 'K1', docKey: 'PN-A' }));
    const d = (await pv()).lines.find((l: { sku: string }) => l.sku === 'SUD');
    expect(d).toMatchObject({ lotNo: 'LO-D01', available: 48 });
    const b = ok(await tao({ scope: 'receipt', docKey: 'PN-A', sku: 'SUD', lotNo: 'LO-D01', qty: 2 })).batch;
    expect(b).toMatchObject({ receiptDocNo: 'PN-A', supplierName: 'NCC mẫu' });
    bad(await tao({ scope: 'receipt', docKey: 'PN-A', sku: 'SUD', lotNo: 'LO-D01', qty: 1 }), 400, 'QTY_OVER_STOCK');
    // ca 6: in lại giữ nguyên mã, đếm lần in. ca 7: huỷ có lý do, không xoá, không dùng lại.
    const [c1, c2] = await codesOf(b.id) as [string, string];
    for (let i = 0; i < 2; i++) ok(await req(null, 'POST', `${M}/uid/in`, { codes: [c1, c2] }));
    expect(ok(await get(`/uid/${c1}`))).toMatchObject({ code: c1, printCount: 2, receiptDocNo: 'PN-A', supplierName: 'NCC mẫu' });
    bad(await req(null, 'POST', `${M}/uid/huy`, { codes: [c1], reason: '' }), 400);
    ok(await req(null, 'POST', `${M}/uid/huy`, { codes: [c1], reason: 'Tem rách' }));
    const u = ok(await get(`/uid/${c1}`));
    expect(u.status).toBe('cancelled');
    expect(u.history.map((h: { kind: string }) => h.kind)).toEqual(['create', 'print', 'print', 'cancel']);
    bad(await req(null, 'POST', `${M}/uid/in`, { codes: [c1] }), 409, 'UID_CANCELLED');
    expect((await pv()).lines.find((l: { sku: string }) => l.sku === 'SUD').available).toBe(24);
    await expect(sql`DELETE FROM mod_trace3.uid_events`.execute(db)).rejects.toThrow();
  });

  it('ca 9, 10: từ chối VnUid đã xuất, đã huỷ, khác kho, khác hàng, khác lô, vượt số lượng, sai khuôn, không có', async () => {
    bad(await quet('BH-1', thung[0]!), 409, 'UID_SCANNED');
    expect(bad(await quet('BH-1', thung[4]!), 409, 'OVER_DOC_QTY')).toContain('số lượng lẻ');
    const b2 = (await codesOf(ok(await tao({ sku: 'SUB', lotNo: 'LO-B02', qty: 1 })).batch.id))[0]!;
    await phieu('sale', 'BH-2', [['SUA', 24], ['SUB', 24, 'K1', 'LO-B01']]);
    expect(bad(await quet('BH-2', thung[0]!), 409, 'UID_ALREADY_OUT')).toContain('BH-1');
    bad(await quet('BH-2', b2), 409, 'LOT_NOT_IN_DOC');
    const c = (await codesOf(ok(await tao({ scope: 'item', sku: 'SUC', qty: 1 })).batch.id))[0]!;
    bad(await quet('BH-2', c), 409, 'ITEM_NOT_IN_DOC');
    ok(await req(null, 'POST', `${M}/uid/huy`, { codes: [c], reason: 'Tạo nhầm' }));
    await phieu('sale', 'BH-3', [['SUC', 24]]);
    bad(await quet('BH-3', c), 409, 'UID_ENDED');
    bad(await quet('BH-3', 'T3KHONGCO'), 400, 'UID_MALFORMED');
    bad(await quet('BH-3', 'T300000000000'.padEnd(14, '0')), 404);
    bad(await quet('KHONG-CO', thung[4]!), 404);
  });

  it('C3 (chốt 27/12): hàng lẻ dùng VnUid của thùng — một thùng xuất lẻ nhiều phiếu, khách trả lẻ, huỷ phiếu giữa chừng', async () => {
    await phieu('purchase', 'PN-L', [['SUA', 24, 'K1', 'LO-L01']]);
    const [c] = await codesOf(ok(await tao({ lotNo: 'LO-L01', qty: 1 })).batch.id) as [string];
    const con = async () => { const u = ok(await get(`/uid/${c}`)); return [u.status, u.remaining]; };
    const l01 = () => lo('SUA', 'LO-L01');
    await phieu('sale', 'BL-1', [['SUA', 5, 'K1', 'LO-L01']]); await phieu('sale', 'BL-2', [['SUA', 10, 'K1', 'LO-L01']]);
    expect(bad(await quet('BL-1', c), 409, 'OVER_DOC_QTY')).toContain('số lượng lẻ');
    for (const q of [0, -1, 1.00001]) bad(await quet('BL-1', c, null, q), 400);
    expect(ok(await quet('BL-1', c, null, 5))).toMatchObject({ kind: 'out', qty: 5, remaining: 19 });
    expect(await con()).toEqual(['opened', 19]);
    bad(await quet('BL-1', c, null, 1), 409, 'UID_SCANNED');
    expect(ok(await quet('BL-2', c, null, 10))).toMatchObject({ remaining: 9 });
    expect(await l01()).toMatchObject({ stock: 9, tagged: 9, available: 0 });
    const t = ok(await get('/lo/SUA/LO-L01'));
    expect(t.docs.map((d: { docNo: string; uids: number }) => [d.docNo, d.uids])).toEqual([['PN-L', 0], ['BL-1', 1], ['BL-2', 1]]);
    expect(ok(await get('/phieu/BL-2')).uids).toMatchObject([{ code: c, scannedQty: 10, remaining: 9 }]);
    await huyPhieu('BL-1');
    expect(await con()).toEqual(['opened', 14]);
    expect(ok(await get(`/uid/${c}`)).history.map((h: { kind: string; qty: number; voided: string | null }) => [h.kind, h.qty, h.voided])).toEqual([['create', 24, null], ['out', 5, 'doc_gone'], ['out', 10, null]]);
    await phieu('sale', 'BL-3', [['SUA', 20, 'K1', 'LO-L01']]);
    expect(bad(await quet('BL-3', c, null, 15), 409, 'QTY_OVER_UID')).toContain('chỉ còn 14');
    expect(ok(await quet('BL-3', c))).toMatchObject({ qty: 14, remaining: 0 });
    expect(await con()).toEqual(['out', 0]);
    await phieu('sale_return', 'TL-1', [['SUA', 3, 'K1', 'LO-L01']]);
    expect(ok(await quet('TL-1', c, null, 3))).toMatchObject({ kind: 'in', qty: 3, remaining: 3 });
    expect(await con()).toEqual(['opened', 3]);
    ok(await req(null, 'POST', `${M}/uid/huy`, { codes: [c], reason: 'Tem mờ' }));
    expect(await con()).toEqual(['cancelled', 0]);
  });

  it('hai người cùng xuất lẻ một thùng: tổng không vượt số còn lại; chuyển lẻ sang kho khác thì mỗi kho giữ một phần', async () => {
    await phieu('purchase', 'PN-M', [['SUF', 24, 'K1', 'LO-M01']]);
    const [c] = await codesOf(ok(await tao({ sku: 'SUF', lotNo: 'LO-M01', qty: 1 })).batch.id) as [string];
    const r = await call(ctx, 'POST', '/api/v1/documents', { docType: 'transfer', docKey: 'CK-L', docNo: 'CK-L', docDate: '2026-12-02', branchCode: 'CH02', toBranchCode: 'CH02', status: 'received', totals: { beforeTax: 0, tax: 0, total: 0 },
      lines: [{ lineKey: 'l1', sku: 'SUF', name: 'SUF', unit: 'Hộp', qty: 6, warehouseCode: 'K1', toWarehouseCode: 'K2', lotNo: 'LO-M01', expDate: '2027-12-31' }] });
    expect(r.body?.data?.status, JSON.stringify(r.body).slice(0, 500)).toBe('posted');
    ok(await quet('CK-L', c, null, 6));
    expect(ok(await get(`/uid/${c}`))).toMatchObject({ status: 'opened', remaining: 24, holdings: [{ warehouseCode: 'K1', qty: 18 }, { warehouseCode: 'K2', qty: 6 }] });
    await phieu('sale', 'BM-1', [['SUF', 6, 'K2', 'LO-M01']]);
    ok(await quet('BM-1', c));
    bad(await req(null, 'POST', `${M}/quet/bo`, { docKey: 'CK-L', code: c, reason: 'Bỏ sai thứ tự' }), 409, 'LATER_SCAN');
    await phieu('sale', 'BM-2', [['SUF', 10, 'K1', 'LO-M01']]); await phieu('sale', 'BM-3', [['SUF', 8, 'K1', 'LO-M01']]);
    const hai = await Promise.all([quet('BM-2', c, null, 10), quet('BM-3', c, null, 8)]);
    expect(hai.map((x) => x.status)).toEqual([200, 200]);
    expect(ok(await get(`/uid/${c}`))).toMatchObject({ status: 'out', remaining: 0, holdings: [] });
  });

  it('chốt 27/12: vị trí nền gộp Quản lý kho / Thủ kho không có quyền huỷ; từ Giám đốc chi nhánh trở lên có', () => {
    expect(nen.items.filter((x) => x.permissions.includes('trace3:uid-cancel')).map((x) => x.code)).toEqual(['vitri_giam_doc_chi_nhanh']);
  });

  it('ca 12: huỷ phiếu đã quét → VnUid về trong kho ngay, xuất lại được, lịch sử còn đủ; bỏ quét nhầm có lý do', async () => {
    await phieu('sale', 'BH-HUY', [['SUA', 24]]);
    ok(await quet('BH-HUY', thung[3]!));
    expect(await trangThai(thung[3]!)).toEqual(['out', 'K1']);
    await huyPhieu('BH-HUY');
    const u = ok(await get(`/uid/${thung[3]}`));
    expect(u).toMatchObject({ status: 'in_stock', docGone: true, goneDocNo: 'BH-HUY' });
    ok(await quet('BH-2', thung[3]!));
    expect(ok(await get(`/uid/${thung[3]}`)).history.map((h: { kind: string; reason: string | null }) => [h.kind, h.reason])).toEqual([['create', null], ['out', null], ['out', null]]);
    bad(await req(null, 'POST', `${M}/quet/bo`, { docKey: 'BH-2', code: thung[3], reason: '' }), 400);
    ok(await req(null, 'POST', `${M}/quet/bo`, { docKey: 'BH-2', code: thung[3], reason: 'Quét nhầm thùng' }));
    expect(await trangThai(thung[3]!)).toEqual(['in_stock', 'K1']);
    bad(await req(null, 'POST', `${M}/quet/bo`, { docKey: 'BH-2', code: thung[3], reason: 'Lần nữa' }), 409, 'NOT_SCANNED');
  });

  it('ca 13: khách trả thùng đã xuất → nhận lại theo phiếu trả, nối tiếp lịch sử; phiếu trả bị huỷ → lại là đã xuất', async () => {
    await phieu('sale_return', 'TH-1', [['SUA', 24]]);
    bad(await quet('TH-1', thung[4]!), 409, 'UID_IN_STOCK');
    expect(ok(await quet('TH-1', thung[0]!)).kind).toBe('in');
    expect(await trangThai(thung[0]!)).toEqual(['in_stock', 'K1']);
    expect(ok(await get(`/uid/${thung[0]}`)).history.map((h: { kind: string }) => h.kind)).toEqual(['create', 'out', 'in']);
    await huyPhieu('TH-1');
    expect(await trangThai(thung[0]!)).toEqual(['out', 'K1']);
  });

  it('chuyển kho: VnUid theo hàng sang kho nhận; phiếu của kho khác thì không nhận', async () => {
    await phieu('purchase', 'PN-F2', [['SUF', 24, 'K2', 'LO-F01']]);
    const [f1, f2] = await codesOf(ok(await tao({ sku: 'SUF', lotNo: 'LO-F01', qty: 2 })).batch.id) as [string, string];
    await phieu('sale', 'BH-K2', [['SUF', 24, 'K2']]);
    expect(bad(await quet('BH-K2', f1), 409, 'OTHER_WAREHOUSE')).toContain('K2');
    const r = await call(ctx, 'POST', '/api/v1/documents', { docType: 'transfer', docKey: 'CK-1', docNo: 'CK-1', docDate: '2026-12-02', branchCode: 'CH02', toBranchCode: 'CH02', status: 'received', totals: { beforeTax: 0, tax: 0, total: 0 },
      lines: [{ lineKey: 'l1', sku: 'SUF', name: 'SUF', unit: 'Hộp', qty: 24, warehouseCode: 'K1', toWarehouseCode: 'K2' }] });
    expect(r.body?.data?.status, JSON.stringify(r.body).slice(0, 500)).toBe('posted');
    expect(ok(await quet('CK-1', f1)).kind).toBe('move');
    expect(await trangThai(f1)).toEqual(['in_stock', 'K2']);
    bad(await quet('CK-1', f2), 409, 'OVER_DOC_QTY');
    expect(ok(await get('/lo/SUF/LO-F01')).docs.find((d: { docNo: string }) => d.docNo === 'CK-1')).toMatchObject({ qty: 0, movedQty: 24, uids: 1 });
  });

  it('ca 8, 11: xuất không quét vẫn ghi sổ; lô có VnUid nhiều hơn tồn vào danh sách cần đối chiếu', async () => {
    ok(await tao({ sku: 'SUE', lotNo: 'LO-E01', qty: 1 }));
    expect(ok(await get('/doi-chieu')).items.filter((x: { sku: string }) => x.sku === 'SUE')).toEqual([]);
    await phieu('sale', 'BH-E', [['SUE', 10]]);
    expect(ok(await get('/doi-chieu')).items.filter((x: { sku: string }) => x.sku === 'SUE')).toMatchObject([{ level: 'item', stock: 14, tagged: 24, excess: 10 }, { level: 'lot', lotNo: 'LO-E01', excess: 10 }]);
  });

  it('ca 14: hai người cùng tạo cho phần tồn cuối, cùng xuất một VnUid → chỉ một người thành công', async () => {
    await phieu('purchase', 'PN-C2', [['SUC', 24, 'K2']]);
    const hai = await Promise.all([1, 2].map(() => tao({ scope: 'item', sku: 'SUC', warehouseCode: 'K2', qty: 1 })));
    expect(hai.map((r) => r.status < 300).sort()).toEqual([false, true]);
    const code = (await codesOf(ok(hai.find((r) => r.status < 300)!).batch.id))[0]!;
    await phieu('purchase', 'PN-C3', [['SUC', 48, 'K2']]);
    await phieu('sale', 'BH-C2', [['SUC', 24, 'K2']]); await phieu('sale', 'BH-C3', [['SUC', 24, 'K2']]);
    const quetHai = await Promise.all([quet('BH-C2', code), quet('BH-C3', code)]);
    expect(quetHai.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('ca 16: thiếu quyền, khác chi nhánh, khác đơn vị', async () => {
    bad(await get('/uid', {}, 'khong'), 403); bad(await tao({}, 'khong'), 403); bad(await tao({}, 'chixem'), 403);
    bad(await req('chixem', 'POST', `${M}/uid/huy`, { codes: [thung[4]], reason: 'thử quyền' }), 403); bad(await quet('BH-2', thung[4]!, 'chixem'), 403);
    expect(ok(await get(`/uid/${thung[4]}`, {}, 'chixem')).code).toBe(thung[4]);
    expect(ok(await get(`/uid/${thung[4]}`, { branchCode: 'CH02' }, 'kho02')).code).toBe(thung[4]);
    for (const r of [await get(`/uid/${thung[4]}`, {}, 'kho03'), await tao({}, 'kho03'), await quet('BH-2', thung[4]!, 'kho03'), await req('kho03', 'POST', `${M}/uid/in`, { codes: [thung[4]] }), await get('/uid', { branchCodes: 'CH02' }, 'kho03')]) bad(r, 403);
    expect(ok(await get('/uid', { branchCodes: 'CH03' }, 'kho03')).items).toEqual([]);
    expect(ok(await get('/doi-chieu', { branchCodes: 'CH03' }, 'kho03')).items).toEqual([]);
    const khac = await setupTenant();
    try {
      const h = { authorization: `Bearer ${khac.token}` };
      expect((await app.inject({ method: 'GET', url: `${M}/uid/${thung[4]}`, headers: h })).statusCode).toBe(404);
      expect((await app.inject({ method: 'GET', url: `${M}/uid`, headers: h })).json().data.items).toEqual([]);
    } finally { await khac.app.close(); }
  });

  it('ví dụ mục 4–5 (chốt C3): bán 82 hộp, quét 3 thùng và 10 hộp lẻ của thùng thứ tư → tồn 158, có VnUid 110, chưa có 48', async () => {
    await phieu('purchase', 'PN-V', [['SUV', 240, 'K1', 'LO-V01']]);
    const t = await codesOf(ok(await tao({ sku: 'SUV', lotNo: 'LO-V01', qty: 8 })).batch.id);
    await phieu('sale', 'BH-V', [['SUV', 82, 'K1', 'LO-V01']]);
    for (const c of t.slice(0, 3)) ok(await quet('BH-V', c));
    expect(ok(await quet('BH-V', t[3]!, null, 10))).toMatchObject({ remaining: 14 });
    expect(await lo('SUV', 'LO-V01')).toMatchObject({ stock: 158, tagged: 110, available: 48 });
  });
});
