// [2026-12-24 02:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — khung dùng chung của các tệp test cổng ghi sổ Store Day (API + PostgreSQL thật)
/**
 * Cổng nguồn (StoreDaySourcePort) chưa có lớp cung cấp thật (BL-08 mức quầy, lane 4): khung cắm một NGUỒN MẪU đọc chứng từ thật trong sổ
 * (quầy = extra.counter, ca = extra.shift, hình thức = methodCode) và lịch dự kiến khai trong test. Không mock Kernel, không mock CSDL.
 */
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { registerStoreDaySource } from '../src/phan-he/ke-toan/dong-ngay/nguon.js';
import { slotKey, type Finding, type SourceSlot } from '../src/phan-he/ke-toan/dong-ngay/store-day.js';
import { call, saleDoc, type TestCtx } from './helpers.js';

export const NGAY = '2026-10-05';
export const SD = '/api/v1/ke-toan/store-day';

/** Lịch dự kiến theo tenant × cửa hàng × ngày (fixture producer của hợp đồng StoreDaySourcePort). */
export const expected = new Map<string, SourceSlot[]>();
export const k = (tenant: string, store: string, date: string) => `${tenant}|${store}|${date}`;
// [2026-12-24 06:40 PM Johnny Chu - Chu Hoàng Anh] BL-30-SUA — phát hiện của nguồn mẫu theo tenant × cửa hàng × ngày (khoản QR chờ báo có khai `pendingSince`)
export const findingsOf = new Map<string, Finding[]>();
registerStoreDaySource({
  expected: async (ref) => expected.get(k(ref.tenant, ref.store, ref.businessDate)) ?? [],
  receivedKeys: async (ref) => {
    const r = await sql<{ c: string | null; s: string | null; m: string | null }>`
      SELECT e.payload->'extra'->>'counter' AS c, e.payload->'extra'->>'shift' AS s, p->>'methodCode' AS m
        FROM accounting_events e JOIN branches b ON b.id = e.branch_id CROSS JOIN LATERAL jsonb_array_elements(coalesce(e.payload->'payments', '[]'::jsonb)) p
       WHERE e.tenant_id = ${ref.tenant} AND b.code = ${ref.store} AND e.doc_date = ${ref.businessDate} AND e.doc_key LIKE 'pos:%'`.execute(db);
    return new Set(r.rows.map((x) => slotKey({ counter: x.c ?? '', shift: x.s ?? '', method: x.m ?? '' })));
  },
  findings: async (ref) => findingsOf.get(k(ref.tenant, ref.store, ref.businessDate)) ?? [],
  watermark: async () => '',
});

export const tenantIdOf = async (c: TestCtx) => (await db.selectFrom('tenants').select('id').where('code', '=', c.tenantCode).executeTakeFirstOrThrow()).id;
export const ev = (tenant: string, key: string) => db.selectFrom('accounting_events').select(['id', 'status', 'version', 'posted_version', 'error_code', 'error_message'])
  .where('tenant_id', '=', tenant).where('doc_key', '=', key).executeTakeFirstOrThrow();
/** Số bút toán hiệu lực, dòng kho, dòng bán hàng của cả đơn vị (đếm trước / sau). */
export async function so(tenant: string) {
  const r = await sql<{ e: string; m: string; s: string; rev: string | null }>`
    SELECT (SELECT count(*) FROM ledger_entries WHERE tenant_id = ${tenant} AND status = 'posted' AND NOT is_reversal) AS e,
           (SELECT count(*) FROM inventory_movements WHERE tenant_id = ${tenant}) AS m,
           (SELECT count(*) FROM sales_lines WHERE tenant_id = ${tenant}) AS s,
           (SELECT sum(l.credit - l.debit) FROM ledger_lines l JOIN ledger_entries le ON le.id = l.entry_id WHERE le.tenant_id = ${tenant} AND l.account_code LIKE '511%') AS rev`.execute(db);
  const x = r.rows[0]!;
  return { entries: Number(x.e), moves: Number(x.m), sales: Number(x.s), revenue: Number(x.rev ?? 0) };
}
/** Phiếu bán của quầy × ca, thu tiền mặt đủ. */
export const bill = (n: number, o: { counter?: string; shift?: string; branch?: string; date?: string; version?: number; total?: number; paid?: number; method?: string } = {}) => {
  const total = o.total ?? 200000;
  const branch = o.branch ?? 'CN01';
  const no = `HD${String(n).padStart(5, '0')}`;
  return saleDoc({
    docKey: `pos:${branch}:${no}`, docNo: no, branchCode: branch, docDate: o.date ?? NGAY, version: o.version ?? 1, invoice: undefined,
    partner: { code: 'KHACHLE', name: 'Khách lẻ' },
    lines: [{ lineKey: 'l1', sku: 'SUA01', name: 'Sữa bột 900g', unit: 'Hộp', qty: 1, amountBeforeTax: Math.round(total / 1.08), taxCode: 'R08', taxAmount: total - Math.round(total / 1.08) }],
    payments: [{ methodCode: o.method ?? 'TM', amount: o.paid ?? total }],
    totals: { beforeTax: Math.round(total / 1.08), tax: total - Math.round(total / 1.08), total },
    extra: { counter: o.counter ?? 'Q01', shift: o.shift ?? 'CA1' },
  });
};
export const view = async (c: TestCtx, branch = 'CN01', date = NGAY) => (await call(c, 'GET', `${SD}?branchCode=${branch}&date=${date}`)).body.data;
export const close = (c: TestCtx, rev: number, o: { branch?: string; date?: string; watermark?: string } = {}) =>
  call(c, 'POST', `${SD}/close`, { branchCode: o.branch ?? 'CN01', date: o.date ?? NGAY, expectedRev: rev, ...(o.watermark ? { watermark: o.watermark } : {}) });
export const transfer = (c: TestCtx, o: { branch?: string; date?: string; run?: boolean; limit?: number } = {}) =>
  call(c, 'POST', `${SD}/transfer`, { branchCode: o.branch ?? 'CN01', date: o.date ?? NGAY, ...(o.run === false ? { run: false } : {}), ...(o.limit ? { limit: o.limit } : {}) });

export async function chuanBi(c: TestCtx, tenant: string) {
  // Đơn vị chạy đúng mặc định chủ chốt: POS ghi sổ sau khi chốt ngày (helper đặt "ngay" cho phép thử cũ).
  await sql`UPDATE tenants SET settings = settings #- '{pos,posting_mode}' WHERE id = ${tenant}`.execute(db);
  await call(c, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 02' });
  await call(c, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA01', name: 'Sữa bột 900g', unit: 'Hộp' }] });
}
