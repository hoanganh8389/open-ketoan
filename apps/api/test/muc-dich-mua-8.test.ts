/**
 * [2026-12-04 09:05 PM Nguyễn Văn Thủy] HD — đủ 8 mục đích mua: chứng từ khởi tạo NHÁP, duyệt mới ghi sổ; bút toán thật = bút toán dự kiến của hộp
 * Tuỳ chọn lập chứng từ MH22 (tài liệu 40 B2) (đóng góp)
 *   - 3 mục đích nhập kho: phiếu nhập mua có purposeCode → Nợ TK kho (loại kho / ACC41), 1331 / Có TK phải trả.
 *   - 5 mục đích không nhập kho: chứng từ nghiệp vụ khác nháp chờ duyệt → Nợ TK của mục đích, 1331 / Có TK phải trả.
 *   - 08/12/2026: mọi mục đích mua đều nhập kho (không còn purpose_not_stock); mục đích lạ bị chặn (purpose_invalid).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

interface MucDich { code: string; name: string; direction: string; accountCode: string | null; toStock?: boolean }
let t: TestCtx;
let tid = '';
let ds: MucDich[] = [];
let phaiTra = '';
let tkKho = '';
const NCC = 'NCC-MD8';
const SKU = 'MD8-SP01';
const ack = { warnAck: { reason: 'thử mục đích', codes: ['ITEM-HINT-001', 'ITEM-HINT-003'] } };

const soCai = async (docNo: string) => {
  const r = await sql<{ account_code: string; debit: string; credit: string }>`SELECT l.account_code, sum(l.debit)::text AS debit, sum(l.credit)::text AS credit
    FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id WHERE e.tenant_id = ${tid}::bigint AND e.doc_no = ${docNo} GROUP BY 1 ORDER BY 1`.execute(db);
  return Object.fromEntries(r.rows.map((x) => [x.account_code, [Number(x.debit), Number(x.credit)]]));
};

beforeAll(async () => {
  t = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thử 8 mục đích', kind: 'supplier' });
  const p = await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=1`, { name: 'Hàng thử mục đích', unit: 'Hộp', taxInCode: 'V08', taxOutCode: 'R08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }], ...ack });
  expect(p.status, JSON.stringify(p.body)).toBe(200);
  ds = (await call(t, 'GET', '/api/v1/posting/purposes')).body.data as MucDich[];
  const md = (await call(t, 'GET', '/api/v1/posting/defaults')).body.data as { key: string; accountCode: string | null }[];
  phaiTra = md.find((x) => x.key === 'payable')!.accountCode!;
  tkKho = md.find((x) => x.key === 'inventory')!.accountCode!;
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('8 mục đích mua: nháp → duyệt → bút toán đúng', () => {
  it('đủ 8 mục đích mua được gieo; 3 nhập kho không mang TK, 5 còn lại có TK', () => {
    const mua = ds.filter((x) => x.direction === 'purchase');
    expect(mua.map((x) => x.code).sort()).toEqual(['MUA-CCDC', 'MUA-CCDC-KHO', 'MUA-CPTT', 'MUA-DV-BH', 'MUA-DV-QL', 'MUA-HH', 'MUA-TSCD', 'MUA-TSCD-VH', 'MUA-VT']);
    for (const x of mua) expect(Boolean(x.toStock), x.code).toBe(!x.accountCode);
  });

  it.each(['MUA-HH'])('%s: phiếu nhập nháp, duyệt ghi Nợ TK kho + 1331 / Có phải trả', async (code) => {
    const s = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'receipt', docDate: '2026-10-20', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, purposeCode: code,
      invoice: { no: `MD-${code}`, date: '2026-10-20' }, outsideOrder: { reason: 'thử' },
      lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng thử', unit: 'Hộp', qty: 10, price: 100_000, taxCode: 'V08', lineType: 'buy' }],
    });
    expect(s.status, JSON.stringify(s.body)).toBe(201);
    expect(s.body.data.status).toBe('draft');
    expect(s.body.data.purposeCode).toBe(code);
    const id = String(s.body.data.id);
    expect(await soCai(String(s.body.data.docNo))).toEqual({});
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${id}/submit`, {})).status).toBe(200);
    const a = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
    expect(a.status, JSON.stringify(a.body).slice(0, 600)).toBe(200);
    const sc = await soCai(String(s.body.data.docNo));
    expect(sc[tkKho]).toEqual([1_000_000, 0]);
    expect(sc[phaiTra]?.[1]).toBe(1_080_000);
    expect(Object.entries(sc).find(([k]) => k.startsWith('133'))?.[1]).toEqual([80_000, 0]);
  }, 60_000);

  // [2026-12-07 10:40 PM Nguyễn Văn Thủy] HT — tài liệu 45: kho không quyết định TK; mục đích nhập kho nhóm 152 / 153 khác TK kho của ACC41 (1561)
  // bị chặn rõ khi duyệt cho tới khi kế toán chốt TK kho theo nguồn tồn — không lặng lẽ ghi 1561 (đóng góp)
  it.each(['MUA-VT', 'MUA-CCDC-KHO'])('%s: chờ kế toán chốt TK kho — duyệt bị chặn purpose_stock_account, sổ trống', async (code) => {
    const s = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'receipt', docDate: '2026-10-20', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, purposeCode: code,
      invoice: { no: `MD-${code}`, date: '2026-10-20' }, outsideOrder: { reason: 'thử' },
      lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng thử', unit: 'Hộp', qty: 10, price: 100_000, taxCode: 'V08', lineType: 'buy' }],
    });
    expect(s.status, JSON.stringify(s.body)).toBe(201);
    const id = String(s.body.data.id);
    await call(t, 'POST', `/api/v1/purchase/documents/${id}/submit`, {});
    const a = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
    expect(a.status).toBe(409);
    expect(JSON.stringify(a.body)).toContain('purpose_stock_account');
    expect(await soCai(String(s.body.data.docNo))).toEqual({});
  }, 60_000);

  it.each(['MUA-CCDC', 'MUA-TSCD', 'MUA-CPTT', 'MUA-DV-BH', 'MUA-DV-QL'])('%s: chứng từ nháp chờ duyệt (chưa bút toán), duyệt ghi Nợ TK mục đích + 1331 / Có phải trả', async (code) => {
    const md = ds.find((x) => x.code === code)!;
    const docNo = `MD8-${code}`.slice(0, 20);
    const voucher = {
      docType: 'manual', branchCode: 'CN01', docDate: '2026-10-21', docNo, description: `${md.name} theo hoá đơn MD-${code}`, partnerCode: NCC,
      lines: [{ debitAccount: md.accountCode, creditAccount: phaiTra, amount: 2_000_000, partnerCode: NCC, creditPartnerCode: NCC, taxCode: 'V08', taxAmount: 160_000,
        invoiceNo: `MD-${code}`, invoiceDate: '2026-10-21', invoicePartnerName: 'NCC thử 8 mục đích', invoicePartnerTaxCode: '0109999998' }],
    };
    const r = await call(t, 'POST', '/api/v1/vouchers/import', { dryRun: false, vouchers: [{ rows: [1], voucher }] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.vouchers[0].ok, JSON.stringify(r.body.data.vouchers[0])).toBe(true);
    expect(await soCai(docNo)).toEqual({});
    const list = (await call(t, 'GET', '/api/v1/documents?docType=manual&status=pending&pageSize=100')).body.data as { id: string; docNo: string }[];
    const ok = await call(t, 'POST', `/api/v1/vouchers/${list.find((d) => d.docNo === docNo)!.id}/approve`, {});
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    const sc = await soCai(docNo);
    expect(sc[md.accountCode!]).toEqual([2_000_000, 0]);
    expect(sc[phaiTra]).toEqual([0, 2_160_000]);
    expect(Object.entries(sc).find(([k]) => k.startsWith('133'))?.[1]).toEqual([160_000, 0]);
  }, 60_000);

  it('phiếu nhập mang mục đích không nhập kho hoặc mục đích lạ: bị chặn khi kiểm tra', async () => {
    const base = { kind: 'receipt', docDate: '2026-10-22', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, outsideOrder: { reason: 'thử' },
      lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng thử', unit: 'Hộp', qty: 1, price: 100_000, taxCode: 'V08', lineType: 'buy' }] };
    const codes = async (purposeCode: string) => ((await call(t, 'POST', '/api/v1/purchase/analyze', { ...base, purposeCode })).body.data.checks as { code: string }[]).map((c) => c.code);
    // [2026-12-08 11:40 AM Nguyễn Văn Thủy] MH — mọi mục đích mua đều nhập kho (dùng ngay thì xuất kho sau): không còn chặn purpose_not_stock (đóng góp)
    expect(await codes('MUA-TSCD')).not.toContain('purpose_not_stock');
    expect(await codes('KHONG-CO')).toContain('purpose_invalid');
    expect(await codes('MUA-VT')).not.toContain('purpose_not_stock');
  }, 60_000);
});
