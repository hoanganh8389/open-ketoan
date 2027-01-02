// [2027-01-02 12:59 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — CRM-04: POS và Kiot không đổi khi Kernel biết thêm nguồn cake (API + PostgreSQL thật)
/**
 * Một kịch bản chạy hai lần: đơn vị chưa bật cake và đơn vị đang bật cake ở cùng chi nhánh, có đơn cake chờ xen giữa từng bước. Hai bản ghi phải giống nhau từng ký tự,
 * và giống bản ghi lấy từ mã TRƯỚC khi có `sources.ts` (MAU, sinh bằng `CRM04_GHI=1` trên origin/main lúc bắt đầu đợt 1).
 * Bản ghi gồm: mã HTTP và nguyên thân trả lời của từng lời gọi (chỉ thay mã số, giờ, requestId), chứng từ, bút toán, dòng kho, dòng ngày, lần chuyển.
 */
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerStoreDayScope } from '@ketoan/kernel';
import { db } from '../src/db/client.js';
import { posStoreDayScope } from '../src/phan-he/ke-toan/dong-ngay/pham-vi.js';
import { registerStoreDaySource } from '../src/phan-he/ke-toan/dong-ngay/nguon.js';
import type { SourceSlot } from '../src/phan-he/ke-toan/dong-ngay/store-day.js';
import { call, saleDoc, setupTenant, type TestCtx } from './helpers.js';
import { bill, chuanBi, close, ev, expected, k, NGAY, SD, tenantIdOf, transfer } from './bl-30-khung.js';

/** Băm của bản ghi 38 dòng lấy trên mã origin/main trước đợt 1 (đo hai lần, cùng kết quả). */
const MAU = '665082bbcc11d8e8ca39f71cdfe274019d7a9bdfd652c651dd00aa04f840d9be';

const BO_KHOA = new Set(['requestId', 'id', 'entryIds', 'eventId', 'receipt', 'duration', 'durationMs', 'intakeId', 'transferId', 'inboxId', 'traceId', 'tenant']);
/** Thay phần đổi theo lần chạy (mã số, giờ, uuid); giữ mọi chữ, mã lỗi, số tiền, thứ tự khoá. */
function gon(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(gon);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([a, b]) => [a, BO_KHOA.has(a) ? (Array.isArray(b) ? `<${b.length}>` : b == null ? null : '<id>') : gon(b)]));
  if (typeof v === 'string') return v.replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, '<giờ>').replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '<uuid>').replace(/lần chuyển \d+/g, 'lần chuyển <id>').replace(/intake\/\d+/g, 'intake/<id>').replace(/user:\d+/g, 'user:<id>');
  return v;
}

const kiot = (n: number, o: Record<string, unknown> = {}) => saleDoc({ sourceSystem: 'kiot', docKey: `kiot.sale:${n}`, docNo: `KT${n}`, docDate: NGAY, invoice: undefined, ...o });

async function kichBan(c: TestCtx, tenant: string, xen: () => Promise<void>): Promise<string[]> {
  const ghi: string[] = [];
  const goi = async (ten: string, p: Promise<{ status: number; body: unknown }>) => { const r = await p; ghi.push(`${ten} ${r.status} ${JSON.stringify(gon(r.body))}`); await xen(); };
  const gui = (ten: string, doc: unknown) => goi(ten, call(c, 'POST', '/api/v1/documents', doc));
  const huyTuNguon = async (ten: string, docKey: string) => goi(ten, c.app.inject({ method: 'POST', url: '/api/v1/documents/cancel', payload: { docKey, reason: 'nguồn báo huỷ' }, headers: { 'x-api-key': c.apiKey, 'idempotency-key': `huy-${docKey}` } }).then((r) => ({ status: r.statusCode, body: r.json() })));
  const ghiLe = async (ten: string, key: string) => goi(ten, call(c, 'POST', '/api/v1/documents/post', { ids: [(await ev(tenant, key)).id] }));
  const mode = async (m: string) => expect((await call(c, 'PUT', '/api/v1/settings/posting-modes', { sale: m, customer_payment: m })).status).toBe(200);
  expected.set(k(tenant, 'CN01', NGAY), [{ counter: 'Q01', shift: 'CA1', method: 'TM' } satisfies SourceSlot]);

  await gui('pos bán tiền mặt', bill(1));
  await gui('pos gửi lại', bill(1));
  await gui('pos gửi lại khác nội dung', bill(1, { total: 210000 }));
  await gui('pos bản 2', bill(1, { version: 2, total: 210000 }));
  await gui('pos lùi bản', bill(1));
  await gui('pos ghi nợ', { ...bill(2), payments: [{ methodCode: 'CONGNO', amount: 200000 }] });
  await gui('pos trả thiếu', bill(3, { paid: 50000 }));
  await gui('pos thu nợ', { docType: 'customer_payment', docKey: 'pos:CN01:TN1', version: 1, branchCode: 'CN01', docNo: 'TN1', docDate: NGAY, partner: { code: 'KHACHLE', name: 'Khách lẻ' }, methodCode: 'TM', lines: [{ lineKey: 'l1', amount: 150000, invoiceDocKey: 'pos:CN01:HD00002' }], totals: { total: 150000 } });
  await ghiLe('pos ghi lẻ trước chốt', 'pos:CN01:HD00001');
  await gui('pos bán 4', bill(4));
  await goi('pos huỷ trước chốt', call(c, 'POST', '/api/v1/documents/cancel', { docKey: 'pos:CN01:HD00004', reason: 'khách đổi ý' }));
  await gui('kiot tự động', kiot(1));
  await gui('kiot gửi lại', kiot(1));
  await gui('pos bán 8', bill(8));
  await huyTuNguon('pos nguồn huỷ', 'pos:CN01:HD00008');
  await huyTuNguon('kiot nguồn huỷ khi tự động', 'kiot.sale:1');
  await mode('approve');
  await gui('pos chế độ duyệt', bill(5));
  await gui('kiot chế độ duyệt', kiot(2));
  await ghiLe('kiot duyệt', 'kiot.sale:2');
  await gui('kiot sai khuôn', { ...kiot(3), branchCode: 'KHONGCO' });
  await huyTuNguon('kiot nguồn huỷ khi chờ duyệt', 'kiot.sale:2');
  await mode('auto');
  await goi('xem ngày', call(c, 'GET', `${SD}?branchCode=CN01&date=${NGAY}`));
  await goi('chuyển khi chưa đóng', transfer(c));
  await goi('đóng ngày', close(c, 0));
  await ghiLe('pos ghi lẻ sau chốt', 'pos:CN01:HD00001');
  await goi('chuyển sổ', transfer(c));
  await gui('pos bill muộn', bill(6));
  await goi('chuyển khi cần kiểm lại', transfer(c));
  await goi('pos huỷ sau chốt', call(c, 'POST', '/api/v1/documents/cancel', { docKey: 'pos:CN01:HD00005', reason: 'huỷ sau chốt' }));
  await goi('đóng lại', close(c, 1));
  await goi('lô', call(c, 'POST', '/api/v1/documents/batch', { documents: [bill(7, { date: '2026-10-06' }), kiot(4)] }));
  await goi('ngày sau khi xong', call(c, 'GET', `${SD}?branchCode=CN01&date=${NGAY}`));

  const doc = await sql`SELECT doc_key, doc_type, version, status, posted_version, error_code, error_message, total::text, source_system, cancel_requested_at IS NOT NULL AS xin_huy FROM accounting_events
    WHERE tenant_id = ${tenant} AND doc_key NOT LIKE 'cake%' ORDER BY doc_key`.execute(db);
  const so = await sql`SELECT e.doc_key, l.account_code, l.debit::text, l.credit::text, le.is_reversal, le.status, to_char(le.posting_date, 'YYYY-MM-DD') AS ngay FROM ledger_lines l JOIN ledger_entries le ON le.id = l.entry_id
    JOIN accounting_events e ON e.id = le.event_id WHERE le.tenant_id = ${tenant} ORDER BY e.doc_key, le.id, l.id`.execute(db);
  const kho = await sql`SELECT count(*)::int AS n FROM inventory_movements WHERE tenant_id = ${tenant}`.execute(db);
  const ngay = await sql`SELECT to_char(d.business_date, 'YYYY-MM-DD') AS ngay, d.trang_thai, d.rev, d.can_kiem_lai, d.lan_kiem, d.quyet_dinh, b.code FROM store_days d JOIN branches b ON b.id = d.branch_id
    WHERE d.tenant_id = ${tenant} AND coalesce(to_jsonb(d)->>'phan_ngay', '') = '' ORDER BY d.business_date`.execute(db);
  const lan = await sql`SELECT decision_rev, trang_thai, tong, da_ghi, loi, ly_do_dung, doi_soat FROM store_day_transfers t WHERE tenant_id = ${tenant} ORDER BY id`.execute(db);
  const sk = await sql`SELECT type, data - 'storeDayId' - 'branchId' AS data FROM event_outbox WHERE tenant_id = ${tenant} AND type = 'ke-toan.store-day.late' ORDER BY id`.execute(db);
  for (const [ten, r] of Object.entries({ doc, so, kho, ngay, lan, sk })) ghi.push(`${ten} ${JSON.stringify(gon(r.rows))}`);
  return ghi;
}

let A: TestCtx; let B: TestCtx;
type Nguon = { registerHeldSourceWindows: (s: string, fn: unknown) => void };
let nguon: Nguon | null = null;

beforeAll(async () => {
  // Biến để tệp chạy được cả trên mã cũ (chưa có sources.ts) lúc lấy MAU.
  const duong = '@ketoan/kernel/modules/store-day/sources';
  nguon = process.env.CRM04_GHI ? null : ((await import(/* @vite-ignore */ duong)) as Nguon);
  registerStoreDayScope(posStoreDayScope);
  A = await setupTenant(); await chuanBi(A, await tenantIdOf(A));
  if (!process.env.CRM04_GHI) { B = await setupTenant(); await chuanBi(B, await tenantIdOf(B)); }
});
afterAll(async () => {
  registerStoreDayScope(undefined); registerStoreDaySource(undefined);
  nguon?.registerHeldSourceWindows('cake', undefined);
  await A?.app.close(); await B?.app.close();
});

describe('CRM-04 POS và Kiot cùng kết quả từng ký tự khi Kernel biết thêm nguồn cake', () => {
  it('chưa bật cake: bằng bản ghi của mã trước đợt 1; bật cake, có đơn cake xen giữa: vẫn bằng', async () => {
    const a = await kichBan(A, await tenantIdOf(A), async () => undefined);
    const bam = createHash('sha256').update(a.join('\n')).digest('hex');
    if (process.env.CRM04_GHI) { console.log(a.join('\n')); console.log('MAU', bam, a.length); return; }
    const tb = await tenantIdOf(B);
    nguon!.registerHeldSourceWindows('cake', async (_t: unknown, tenant: string) => (String(tenant) === String(tb) ? [{ branchCode: 'CN01', from: '2026-10-01', until: null }] : null));
    let n = 0; const cho: string[] = [];
    const b = await kichBan(B, tb, async () => {
      n += 1;
      const r = await call(B, 'POST', '/api/v1/documents', saleDoc({ sourceSystem: 'cake', docKey: `cake.order:X${n}`, docNo: `CO${n}`, docDate: NGAY, invoice: undefined, payments: [] }));
      cho.push(String(r.body.data?.status));
    });
    expect(new Set(cho)).toEqual(new Set(['pending'])); // đơn cake thật sự đã vào cùng chi nhánh, cùng ngày
    expect(b).toEqual(a);
    expect(bam).toBe(MAU);
  }, 600_000);
});
