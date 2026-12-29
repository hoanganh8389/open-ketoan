// [2026-12-20 07:31 PM Johnny Chu - Chu Hoàng Anh] UIU-10 — phép kiểm phát hiện vi phạm quy tắc của Silk accounting.document-adjustment (R01–R08)
/**
 * Mỗi ca: dữ liệu đúng ⇒ phép kiểm sạch; dựng đúng một vi phạm ⇒ phép kiểm báo đúng mẫu; trả lại ⇒ sạch.
 * Vi phạm dựng trong giao dịch tắt trigger rồi huỷ giao dịch, nên không để lại dữ liệu hỏng. Dữ liệu giả lập.
 * Bản song song ở bộ kiểm chuẩn (tests/conformance/diagnostics) chạy trên cùng giao dịch và phải báo cùng mẫu (R-DIAG-9).
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { ADJUSTMENT_DIAGNOSTICS } from '../src/phan-he/mua-hang/dieu-chinh.diagnostics.js';
import { dsHoaDonThayThe } from '../src/phan-he/mua-hang/hoa-don-thay-the.js';
import { call, khaiKho, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';

const ROOT = path.resolve(import.meta.dirname, '../../..');
type Trx = typeof db;
interface Lane { code: string; run: (c: unknown) => Promise<{ examined: number; findings: { key: string }[] }> }
let ctx: TestCtx;
let tenantId = '';
let lanes: Lane[] = [];

/** Chạy phép kiểm của API và bản song song trên cùng một giao dịch; hai nơi phải báo cùng mẫu. */
async function kiem(trx: Trx, code: string): Promise<string[]> {
  const r = await CHECKS.find((c) => c.code === code)!.run(trx as never, { tenantId } as never) as { examined: number; count: number; sample: string[] };
  expect(r.examined, `${code} không xét dòng nào`).toBeGreaterThan(0);
  expect(r.sample).toHaveLength(r.count);
  // Bỏ LIMIT của bản song song: CSDL thử dùng chung, đơn vị khác có thể chiếm hết 200 dòng đầu.
  const lane = await lanes.find((c) => c.code === code)!.run({
    finding: (file: null, line: null, message: string, key: string) => ({ file, line, message, key }),
    db: { query: async (q: string) => (await sql.raw(q.replace(/LIMIT 200\s*$/, '')).execute(trx)).rows },
  });
  expect(lane.findings.map((f) => f.key).filter((k) => k.startsWith(`${ctx.tenantCode}:`)).map((k) => k.slice(ctx.tenantCode.length + 1)).sort()).toEqual([...r.sample].sort());
  return r.sample;
}
const sach = (code: string) => db.transaction().execute((trx) => kiem(trx as unknown as Trx, code));
const HUY = new Error('huỷ giao dịch dựng vi phạm');
/** Dựng vi phạm, lấy kết quả kiểm rồi huỷ giao dịch. */
async function dung(code: string, viPham: (trx: Trx) => Promise<unknown>): Promise<string[]> {
  let out: string[] = [];
  await db.transaction().execute(async (trx) => {
    await sql`SET LOCAL session_replication_role = replica`.execute(trx);
    await viPham(trx as unknown as Trx);
    out = await kiem(trx as unknown as Trx, code);
    throw HUY;
  }).catch((e: unknown) => { if (e !== HUY) throw e; });
  return out;
}
const naps = async () => {
  for (const f of ['quy-tac-silk.diag.mjs']) lanes.push(...(await import(pathToFileURL(path.join(ROOT, 'tests/conformance/diagnostics', f)).href)).checks as Lane[]);
  ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
};
const CHECKS = ADJUSTMENT_DIAGNOSTICS;

const NCC = 'NCC-PKDC';
const SKU = 'PKDC1';
interface Doc { id: string; docNo: string; status: string }
const line = (qty: number) => ({ lineKey: 'a', sku: SKU, name: 'Hàng thử', unit: 'Hộp', qty, price: 100_000, taxCode: 'V08', lineType: 'buy' });
const luu = async (b: Record<string, unknown>): Promise<Doc> => {
  const r = await call(ctx, 'POST', '/api/v1/purchase/documents', { branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, ...b });
  expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(201);
  return r.body.data;
};
const ghiSo = async (id: string): Promise<Doc> => {
  const r = await call(ctx, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
  expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(200);
  return r.body.data;
};
const nhap = async (qty: number, docDate: string, them: Record<string, unknown> = {}) =>
  ghiSo((await luu({ kind: 'receipt', outsideOrder: { reason: 'Phép thử' }, docDate, lines: [line(qty)], ...them })).id);
const lapDc = async (id: string, reason: string): Promise<Doc> => {
  const r = await call(ctx, 'POST', `/api/v1/purchase/documents/${id}/adjust`, { reason });
  expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(200);
  return r.body.data;
};
const datTrangThai = (trx: Trx, id: string, status: string) => sql`UPDATE purchase_documents SET status = ${status} WHERE id = ${id}`.execute(trx);

let goc: Doc; // đã được điều chỉnh
let giua: Doc; // phiếu điều chỉnh lần 1, đang hiệu lực
let cuoi: Doc; // phiếu điều chỉnh lần 2, còn nháp
let huy: Doc;
beforeAll(async () => {
  await naps();
  await khaiKho(ctx);
  await call(ctx, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC điều chỉnh', kind: 'supplier' });
  await call(ctx, 'PUT', `/api/v1/catalog/products/${SKU}?new=true`, { name: 'Hàng thử', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
  goc = await nhap(10, '2026-11-03');
  giua = await ghiSo((await lapDc(goc.id, 'Giao thêm')).id);
  cuoi = await lapDc(giua.id, 'Kiểm lại lần hai');
  huy = await nhap(2, '2026-11-04');
  expect((await call(ctx, 'POST', `/api/v1/purchase/documents/${huy.id}/cancel`, { reason: 'Lập nhầm' })).status).toBe(200);
}, 120_000);
afterAll(async () => { await ctx.app.close(); });

describe('R01, R03, R04 — trạng thái phiếu khớp sổ', () => {
  it('đã ghi sổ, điều chỉnh, huỷ đúng đường ⇒ sạch', async () => { expect(await sach('PURCHASE_ADJUST_LEDGER')).toEqual([]); });

  it('R01: phiếu đã ghi sổ bị đưa về nháp, hoặc bị xoá ⇒ PURCHASE_ADJUST_LEDGER báo', async () => {
    expect(await dung('PURCHASE_ADJUST_LEDGER', async (trx) => {
      await datTrangThai(trx, giua.id, 'draft');
      await sql`UPDATE accounting_events SET status = 'cancelled' WHERE tenant_id = ${tenantId} AND doc_key IN (SELECT k->>'docKey' FROM purchase_documents p, jsonb_array_elements(p.links) k WHERE p.id = ${giua.id})`.execute(trx);
    })).toEqual([`${giua.docNo}:ve-nhap`]);
    const khoa = (await sql<{ k: string }>`SELECT k->>'docKey' AS k FROM purchase_documents p, jsonb_array_elements(p.links) k WHERE p.id = ${giua.id}`.execute(db)).rows.map((r) => r.k);
    expect(khoa.length).toBeGreaterThan(0);
    expect(await dung('PURCHASE_ADJUST_LEDGER', (trx) => sql`DELETE FROM purchase_documents WHERE id = ${giua.id}`.execute(trx))).toEqual(khoa.map((k) => `${k}:phieu-da-xoa`).sort());
  });

  it('R03: ghi sổ phiếu điều chỉnh mà phiếu trước chưa đảo ⇒ báo con-but-toan', async () => {
    expect(await dung('PURCHASE_ADJUST_LEDGER', (trx) => sql`UPDATE accounting_events SET status = 'posted' WHERE tenant_id = ${tenantId}
      AND 'ledger.event:' || doc_key IN (SELECT to_ref FROM document_links WHERE tenant_id = ${tenantId} AND role = 'ledger' AND from_ref = ${`mua-hang.document:${goc.id}`})`.execute(trx))).toEqual([`${goc.docNo}:con-but-toan`]);
  });

  it('R04: phiếu huỷ mà bút toán còn, hoặc phiếu còn hiệu lực mà bút toán đã đảo ⇒ báo đúng loại', async () => {
    const doi = (trx: Trx, id: string, status: string) => sql`UPDATE accounting_events SET status = ${status} WHERE tenant_id = ${tenantId}
      AND 'ledger.event:' || doc_key IN (SELECT to_ref FROM document_links WHERE tenant_id = ${tenantId} AND role = 'ledger' AND from_ref = ${`mua-hang.document:${id}`})`.execute(trx);
    expect(await dung('PURCHASE_ADJUST_LEDGER', (trx) => doi(trx, huy.id, 'posted'))).toEqual([`${huy.docNo}:con-but-toan`]);
    expect(await dung('PURCHASE_ADJUST_LEDGER', (trx) => doi(trx, giua.id, 'cancelled'))).toEqual([`${giua.docNo}:mat-but-toan`]);
    expect(await sach('PURCHASE_ADJUST_LEDGER')).toEqual([]);
  });

  it('R04: phiếu nhập kho có trước vẫn giữ bút toán khi huỷ chứng từ mua ⇒ không báo nhầm', async () => {
    const kt = await nguoiViTri(ctx);
    const nk = await call(ctx, 'POST', '/api/v1/kho/phieu-nhap', { key: 'pkdc-nk-0001', docDate: '2026-11-10', branchCode: 'CN01', purposeCode: 'NHAP-CHO-MUA', partnerCode: NCC, lines: [{ lineKey: '1', sku: SKU, name: 'Hàng thử', unit: 'Hộp', qty: 10, price: 90_000 }] });
    expect(nk.status, JSON.stringify(nk.body)).toBe(200);
    const docKey = nk.body.data.docKey as string;
    expect((await call(kt, 'POST', '/api/v1/kho/phieu-nhap/duyet', { docKey })).status).toBe(200);
    const mua = await nhap(10, '2026-11-11', { stockReceiptKey: docKey, outsideOrder: { reason: 'Hàng về trước' } });
    expect(await sach('PURCHASE_ADJUST_LEDGER')).toEqual([]);

    // R07: phiếu điều chỉnh lập ở Kho cho phiếu nhập đã có chứng từ mua
    const banSao = (trx: Trx) => sql`INSERT INTO accounting_events SELECT (jsonb_populate_record(e, jsonb_build_object('id', 9000000000000001, 'doc_key', e.doc_key || '-dc', 'doc_no', 'DC-KHO', 'status', 'pending',
      'payload', e.payload || jsonb_build_object('extra', jsonb_build_object('adjustOf', jsonb_build_object('docKey', e.doc_key, 'docNo', e.doc_no)))))).* FROM accounting_events e WHERE e.tenant_id = ${tenantId} AND e.doc_key = ${docKey}`.execute(trx);
    expect(await dung('RECEIPT_ADJUST_BYPASS', banSao)).toEqual([`DC-KHO>${mua.docNo}`]);
    // chứng từ mua đã huỷ thì điều chỉnh ở Kho là đúng đường
    expect(await dung('RECEIPT_ADJUST_BYPASS', async (trx) => { await banSao(trx); await sql`UPDATE business_documents SET status = 'cancelled' WHERE tenant_id = ${tenantId} AND doc_ref = ${`mua-hang.document:${mua.id}`}`.execute(trx); })).toEqual([]);

    expect((await call(ctx, 'POST', `/api/v1/purchase/documents/${mua.id}/cancel`, { reason: 'Lập nhầm' })).status).toBe(200);
    expect(await sach('PURCHASE_ADJUST_LEDGER')).toEqual([]);
  });
});

describe('R02, R06, R08 — chuỗi điều chỉnh', () => {
  it('chuỗi lập đúng ⇒ sạch', async () => { expect(await sach('PURCHASE_ADJUST_CHAIN')).toEqual([]); });

  it('R02: hai phiếu điều chỉnh cho một phiếu; phiếu điều chỉnh không ghi lý do ⇒ báo', async () => {
    const keys = await dung('PURCHASE_ADJUST_CHAIN', (trx) => sql`UPDATE purchase_documents SET data = jsonb_set(data, '{adjustOf,id}', to_jsonb(${goc.id}::text)) WHERE id = ${cuoi.id}`.execute(trx));
    expect(keys).toEqual([`${cuoi.docNo}:dut-chuoi`, `${goc.docNo}:nhieu-phieu-dieu-chinh`].sort());
    expect(await dung('PURCHASE_ADJUST_CHAIN', (trx) => sql`UPDATE purchase_documents SET data = jsonb_set(data, '{adjustOf,reason}', '" "') WHERE id = ${cuoi.id}`.execute(trx))).toEqual([`${cuoi.docNo}:thieu-ly-do`]);
  });

  it('R06: phiếu trước và phiếu điều chỉnh cùng hiệu lực (hàng nhận tính hai lần) ⇒ báo cung-hieu-luc', async () => {
    expect(await dung('PURCHASE_ADJUST_CHAIN', (trx) => datTrangThai(trx, cuoi.id, 'approved'))).toEqual([`${cuoi.docNo}:cung-hieu-luc`]);
    expect(await dung('PURCHASE_ADJUST_CHAIN', (trx) => datTrangThai(trx, goc.id, 'approved'))).toEqual([`${giua.docNo}:cung-hieu-luc`]);
  });

  it('R06: tiến độ đơn đặt cộng cả phiếu điều chỉnh còn nháp ⇒ PURCHASE_ORDER_PROGRESS báo số đơn', async () => {
    const don = await ghiSo((await luu({ kind: 'order', docDate: '2026-12-01', lines: [line(20)] })).id);
    const p = await ghiSo((await luu({ kind: 'receipt', docDate: '2026-12-02', refIds: [don.id], lines: [line(8)] })).id);
    const d = await lapDc(p.id, 'Thực nhận 20 hộp');
    const cur = (await call(ctx, 'GET', `/api/v1/purchase/documents/${d.id}`)).body.data.doc;
    expect((await call(ctx, 'PUT', `/api/v1/purchase/documents/${d.id}`, { ...cur, lines: cur.lines.map((l: Record<string, unknown>) => ({ ...l, qty: 20 })) })).status).toBe(200);
    expect(await sach('PURCHASE_ORDER_PROGRESS')).toEqual([]);
    const tienDo = async () => (await sql<{ s: string }>`SELECT status AS s FROM business_documents WHERE tenant_id = ${tenantId} AND doc_ref = ${`mua-hang.document:${don.id}`}`.execute(db)).rows[0]!.s;
    expect(await tienDo()).toBe('in_progress');
    expect(await dung('PURCHASE_ORDER_PROGRESS', (trx) => sql`UPDATE business_documents SET status = 'done' WHERE tenant_id = ${tenantId} AND doc_ref = ${`mua-hang.document:${don.id}`}`.execute(trx))).toEqual([don.docNo]);
    await ghiSo(d.id);
    expect(await tienDo()).toBe('done');
    expect(await sach('PURCHASE_ORDER_PROGRESS')).toEqual([]);
  });

  it('R08: phiếu trước bị mất khỏi lịch sử, hoặc phiếu gốc ghi sai ⇒ báo dut-chuoi', async () => {
    expect(await dung('PURCHASE_ADJUST_CHAIN', (trx) => sql`UPDATE purchase_documents SET data = data - 'adjustedBy' WHERE id = ${giua.id}`.execute(trx))).toEqual([`${cuoi.docNo}:dut-chuoi`]);
    expect(await dung('PURCHASE_ADJUST_CHAIN', (trx) => sql`UPDATE purchase_documents SET data = jsonb_set(data, '{adjustOf,rootId}', '"999"') WHERE id = ${cuoi.id}`.execute(trx))).toEqual([`${cuoi.docNo}:dut-chuoi`]);
    expect(await sach('PURCHASE_ADJUST_CHAIN')).toEqual([]);
  });
});

describe('R05 — hoá đơn thay thế đưa về phiếu điều chỉnh', () => {
  it('hoá đơn thay thế đã nhận mà phiếu nhập còn theo hoá đơn gốc ⇒ INVOICE_REPLACEMENT_OPEN báo; xử lý xong ⇒ hết; khớp dsHoaDonThayThe', async () => {
    const hd = (no: string, related: Record<string, unknown> = {}) => sql<{ id: string }>`INSERT INTO supplier_invoices (tenant_id, partner_code, invoice_series, invoice_no, invoice_date, total, data)
      VALUES (${tenantId}, ${NCC}, 'C26TPK', ${no}, '2026-11-20', 1080000, ${JSON.stringify(related)}::jsonb) RETURNING id`.execute(db).then((r) => r.rows[0]!.id);
    const gocId = await hd('0000200');
    const p = await nhap(10, '2026-11-20', { invoices: [{ no: '200', serial: 'C26TPK', date: '2026-11-20', supplierInvoiceId: gocId }] });
    expect(await dung('INVOICE_REPLACEMENT_OPEN', async (trx) => { await sql`UPDATE supplier_invoices SET data = '{"related":{"no":"999"}}' WHERE id = ${gocId}`.execute(trx); })).toEqual([]);
    const moiId = await hd('201', { related: { kind: '1', no: '200', series: 'C26TPK' } });
    const theoMan = async () => (await dsHoaDonThayThe(db as never, tenantId)).filter((x) => x.trangThai === 'chua_xu_ly').flatMap((x) => x.phieuGoc.map((g) => `${x.label}>${g.docNo}`));
    expect(await sach('INVOICE_REPLACEMENT_OPEN')).toEqual([`C26TPK-201>${p.docNo}`]);
    expect(await theoMan()).toEqual([`C26TPK-201>${p.docNo}`]);
    const x = await call(ctx, 'POST', `/api/v1/purchase/invoices/${moiId}/xu-ly-thay-the`, { receiptId: p.id });
    expect(x.status, JSON.stringify(x.body).slice(0, 500)).toBe(200);
    expect(await sach('INVOICE_REPLACEMENT_OPEN')).toEqual([]);
    expect(await theoMan()).toEqual([]);
  });
});
