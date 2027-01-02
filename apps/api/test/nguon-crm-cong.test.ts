// [2027-01-02 01:13 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — CRM-01, 02, 06, 07, 08, 09, 14 phần đợt 1: cổng theo nguồn, chạy API + PostgreSQL thật
/**
 * Đợt 1 chưa có cấu hình thật: test tự đăng ký hàm đọc khoảng ngày của nguồn `cake` theo từng đơn vị. Không mock Kernel, không mock CSDL.
 * Đóng phần ngày Open CRM gọi thẳng hàm Kernel (API đóng phần ngày và bảng kê là đợt 3).
 */
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '@bizcity/platform/db/client';
import { registerStoreDayScope } from '@ketoan/kernel';
import { ingestDocumentSchema } from '@ketoan/contracts';
import { postDocumentIn, submitDocumentIn } from '@ketoan/kernel/modules/documents/document.service';
import { declareHeldSource, heldSourceOf, registerHeldSourceWindows, type SourceWindow } from '@ketoan/kernel/modules/store-day/sources';
import { lockDay, TRANSFER_SETTING } from '@ketoan/kernel/modules/store-day/gate';
import { dayWatermark, readDay, saveDay } from '@ketoan/kernel/modules/store-day/day';
import { docsOfDay, grantTransfer, runTransfer } from '@ketoan/kernel/modules/store-day/transfer';
import { db } from '../src/db/client.js';
import { posStoreDayScope } from '../src/phan-he/ke-toan/dong-ngay/pham-vi.js';
import { registerStoreDaySource } from '../src/phan-he/ke-toan/dong-ngay/nguon.js';
import { call, saleDoc, setupTenant, type TestCtx } from './helpers.js';
import { bill, chuanBi, close, ev, expected, k, so, tenantIdOf, transfer } from './bl-30-khung.js';

const D5 = '2026-10-05'; const D6 = '2026-10-06';
const MO: SourceWindow[] = [{ branchCode: 'CN01', from: '2026-10-01', until: null }];
/** Khoảng ngày theo đơn vị; không có mục = chưa bật (null); hàm = tự làm (cấu hình hỏng). */
const cua = new Map<string, SourceWindow[] | ((trx: Db) => Promise<never>)>();
const docCauHinh = () => registerHeldSourceWindows('cake', async (trx, tenant) => { const w = cua.get(String(tenant)); return typeof w === 'function' ? w(trx) : w ?? null; });

const KHACH = { code: 'KHCAKE1', name: 'Khách đơn online' };
const hang = (tong: number) => {
  const truoc = Math.round(tong / 1.08);
  return { lines: [{ lineKey: 'l1', sku: 'SUA01', name: 'Sữa bột 900g', unit: 'Hộp', qty: 1, amountBeforeTax: truoc, taxCode: 'R08', taxAmount: tong - truoc }], totals: { beforeTax: truoc, tax: tong - truoc, total: tong } };
};
/** Đơn COD 324.000đ: lúc bàn giao chưa thu đồng nào. */
const don = (ma: string, o: Record<string, unknown> & { tong?: number } = {}) => {
  const { tong = 324000, ...over } = o;
  return saleDoc({ sourceSystem: 'cake', docKey: `cake.order:${ma}`, docNo: `CO${ma}`, docDate: D5, invoice: undefined, partner: KHACH, payments: [], ...hang(tong), ...over });
};
const thu = (ma: string, maDon: string, o: Record<string, unknown> = {}) => ({
  docType: 'customer_payment', sourceSystem: 'cake', docKey: `cake.receipt:${ma}`, version: 1, branchCode: 'CN01', docNo: `CR${ma}`, docDate: D6, partner: KHACH, methodCode: 'TM',
  lines: [{ lineKey: 'l1', amount: 324000, invoiceDocKey: `cake.order:${maDon}` }], totals: { total: 324000 }, ...o,
});
const tra = (ma: string, maDon: string, o: Record<string, unknown> = {}) => ({
  docType: 'sale_return', sourceSystem: 'cake', docKey: `cake.return:${ma}`, version: 1, branchCode: 'CN01', docNo: `CT${ma}`, docDate: D5, partner: KHACH, originalDocKey: `cake.order:${maDon}`, ...hang(108000), ...o,
});

const no131 = async (tenant: string) => Number((await sql<{ v: string | null }>`SELECT sum(l.debit - l.credit)::text AS v FROM ledger_lines l JOIN ledger_entries le ON le.id = l.entry_id
  WHERE le.tenant_id = ${tenant} AND l.account_code LIKE '131%'`.execute(db)).rows[0]?.v ?? 0);
const dem = async (tenant: string, mau: string) => Number((await sql<{ n: string }>`SELECT count(*)::text AS n FROM accounting_events WHERE tenant_id = ${tenant} AND doc_key LIKE ${mau}`.execute(db)).rows[0]!.n);
const demKhach = async (tenant: string, ma: string) => Number((await sql<{ n: string }>`SELECT count(*)::text AS n FROM partners WHERE tenant_id = ${tenant} AND code = ${ma}`.execute(db)).rows[0]!.n);
interface Dong { phan: string; ngay: string; tt: string; rev: number; lai: boolean; lan: number }
const dongNgay = async (tenant: string) => (await sql<Dong>`SELECT phan_ngay AS phan, to_char(business_date, 'YYYY-MM-DD') AS ngay, trang_thai AS tt, rev, can_kiem_lai AS lai, jsonb_array_length(lan_kiem) AS lan
  FROM store_days WHERE tenant_id = ${tenant} ORDER BY business_date, phan_ngay`.execute(db)).rows;
const butToan = async (tenant: string, docKey: string) => (await sql<{ tk: string; no: string; co: string }>`SELECT l.account_code AS tk, sum(l.debit)::int::text AS no, sum(l.credit)::int::text AS co
  FROM ledger_lines l JOIN ledger_entries le ON le.id = l.entry_id JOIN accounting_events e ON e.id = le.event_id WHERE e.tenant_id = ${tenant} AND e.doc_key = ${docKey} AND NOT le.is_reversal AND le.status = 'posted'
  GROUP BY 1 ORDER BY 1`.execute(db)).rows.map((r) => `${r.tk.slice(0, 3)} ${r.no}/${r.co}`);

const auth = (tenantId: string) => ({ tenantId, actor: 'user:dong-ngay', actorName: 'Người đóng ngày (test)', kind: 'user', role: null, roles: [], permissions: new Set() }) as never;
/** Một giao dịch đã gắn đơn vị, như việc nền của sản phẩm. */
const trong = <T>(tenant: string, fn: (trx: Db) => Promise<T>): Promise<T> => db.transaction().execute(async (trx) => {
  await sql`SELECT set_config('bizcity.tenant_id', ${tenant}, true)`.execute(trx);
  return fn(trx as unknown as Db);
});
const dong = (tenant: string, cn: string, ngay: string) => trong(tenant, async (trx) => {
  const row = await lockDay(trx, tenant, cn, ngay, 'cake');
  const rec = (await readDay(trx, tenant, cn, ngay, 'cake'))!;
  await saveDay(trx, row.id, { state: 'da-dong', rev: row.rev + 1, needsReevaluation: false, checks: rec.checks, decisions: [...rec.decisions, { rev: row.rev + 1, type: 'close', by: 'user:dong-ngay' }] });
});
const chuyen = (tenant: string, cn: string, ngay: string) => trong(tenant, async (trx) => runTransfer(trx, auth(tenant), await grantTransfer(trx, auth(tenant), cn, ngay, 'cake')));
const nhan = (c: TestCtx, doc: unknown) => call(c, 'POST', '/api/v1/documents', doc);
const ghiLe = async (c: TestCtx, tenant: string, keys: string[], repost = false) =>
  call(c, 'POST', '/api/v1/documents/post', { ids: await Promise.all(keys.map(async (x) => (await ev(tenant, x)).id)), repost });

const mo: TestCtx[] = [];
/** Một đơn vị mới, mặc định bật cake ở CN01 từ 01/10. */
async function donVi(w: SourceWindow[] | null = MO): Promise<{ c: TestCtx; t: string; cn01: string }> {
  const c = await setupTenant(); mo.push(c);
  const t = await tenantIdOf(c); await chuanBi(c, t);
  if (w) cua.set(t, w);
  const cn01 = (await sql<{ id: string }>`SELECT id::text AS id FROM branches WHERE tenant_id = ${t} AND code = 'CN01'`.execute(db)).rows[0]!.id;
  return { c, t, cn01 };
}

beforeAll(() => { docCauHinh(); });
afterAll(async () => {
  registerHeldSourceWindows('cake', undefined); registerStoreDayScope(undefined); registerStoreDaySource(undefined);
  for (const c of mo) await c.app.close();
});

describe('CRM-01, CRM-02 đơn COD và phiếu thu chờ tới khi đóng đúng phần ngày của mình', () => {
  it('tự động: đơn 324.000đ chưa thu và phiếu thu hôm sau đều SD-HOLD, 0 bút toán; đóng 05/01 ghi đơn, nợ 324.000đ; đóng ngày sau nợ về 0', async () => {
    const { c, t, cn01 } = await donVi();
    const truoc = await so(t);
    const r = await nhan(c, don('A'));
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.status).toBe('pending');
    expect((await nhan(c, thu('T', 'A'))).body.data.status).toBe('pending');
    for (const key of ['cake.order:A', 'cake.receipt:T']) expect(await ev(t, key)).toMatchObject({ status: 'pending', posted_version: null, error_code: 'SD-HOLD' });
    expect(await so(t)).toEqual(truoc);
    expect(await dongNgay(t)).toEqual([{ phan: 'cake', ngay: D5, tt: 'chua-dong', rev: 0, lai: false, lan: 1 }, { phan: 'cake', ngay: D6, tt: 'chua-dong', rev: 0, lai: false, lan: 1 }]);

    await dong(t, cn01, D5);
    expect(await chuyen(t, cn01, D5)).toMatchObject({ status: 'da-ghi-du', total: 1, posted: 1, reconciliation: { ok: true } });
    const ct = await butToan(t, 'cake.order:A');
    expect(ct).toEqual(expect.arrayContaining(['131 324000/0', '511 0/300000', '333 0/24000']));
    expect(await no131(t)).toBe(324000); // phiếu thu còn chờ ở phần ngày 06/10
    expect((await ev(t, 'cake.receipt:T')).status).toBe('pending');

    await dong(t, cn01, D6);
    expect(await chuyen(t, cn01, D6)).toMatchObject({ status: 'da-ghi-du', total: 1, posted: 1 });
    expect(await no131(t)).toBe(0);
  });

  it('một lần chuyển ghi đơn bán trước, rồi phiếu trả, rồi phiếu thu, dù nhận theo thứ tự ngược', async () => {
    const { c, t, cn01 } = await donVi();
    for (const d of [thu('T', 'A', { docDate: D5 }), tra('R', 'A'), don('A')]) { const r = await nhan(c, d); expect(r.body.data?.status, JSON.stringify(r.body)).toBe('pending'); }
    await dong(t, cn01, D5);
    expect(await chuyen(t, cn01, D5)).toMatchObject({ status: 'da-ghi-du', total: 3, posted: 3, failed: 0 });
    const thuTu = (await sql<{ k: string }>`SELECT e.doc_key AS k FROM ledger_entries le JOIN accounting_events e ON e.id = le.event_id WHERE le.tenant_id = ${t} GROUP BY e.doc_key ORDER BY min(le.id)`.execute(db)).rows.map((x) => x.k);
    expect(thuTu).toEqual(['cake.order:A', 'cake.return:R', 'cake.receipt:T']);
    const noiGoc = (await sql<{ n: string }>`SELECT count(*)::text AS n FROM ledger_links WHERE tenant_id = ${t}`.execute(db)).rows[0]!.n;
    expect(Number(noiGoc)).toBeGreaterThan(0); // phiếu trả nối được về bút toán của đơn gốc
  });
});

describe('CRM-06 gửi lại 100 lần', () => {
  it('50 lần tuần tự, 50 lần song song, trước và sau khi ghi: một chứng từ, một bộ bút toán', async () => {
    const { c, t, cn01 } = await donVi();
    expect((await nhan(c, don('A'))).body.data.status).toBe('pending');
    for (let i = 0; i < 25; i++) expect((await nhan(c, don('A'))).body.data.status).toBe('unchanged');
    expect((await Promise.all(Array.from({ length: 25 }, () => nhan(c, don('A'))))).every((r) => r.body.data?.status === 'unchanged')).toBe(true);
    expect((await ev(t, 'cake.order:A')).error_code).toBe('SD-HOLD');
    await dong(t, cn01, D5); await chuyen(t, cn01, D5);
    const sau = await so(t);
    for (let i = 0; i < 25; i++) expect((await nhan(c, don('A'))).body.data.status).toBe('unchanged');
    expect((await Promise.all(Array.from({ length: 25 }, () => nhan(c, don('A'))))).every((r) => r.body.data?.status === 'unchanged')).toBe(true);
    expect(await so(t)).toEqual(sau);
    expect(await dem(t, 'cake.%')).toBe(1);
    expect((await ev(t, 'cake.order:A')).status).toBe('posted');
    expect((await dongNgay(t))[0]).toMatchObject({ tt: 'da-dong', lai: false }); // gửi lại đúng bản không phải dữ liệu muộn
  });

  it('20 lần gửi song song lần đầu: một chứng từ, một dòng ngày', async () => {
    const { c, t } = await donVi();
    await Promise.all(Array.from({ length: 20 }, () => nhan(c, don('S'))));
    expect(await dem(t, 'cake.%')).toBe(1);
    expect(await dongNgay(t)).toHaveLength(1);
    expect((await so(t)).entries).toBe(0);
  });
});

describe('CRM-07 không đường nào ghi được đơn cake chưa đóng ngày (BL-30-CONG-GHI-SO §1)', () => {
  it('G1 ghi lẻ, ghi nhiều, ghi lại; G2, G3 nhận một, nhận lô; G4, G6 module nộp, kể cả kèm ghi ngay; giả lần chuyển', async () => {
    const { c, t, cn01 } = await donVi();
    const truoc = await so(t);
    await nhan(c, don('A')); await nhan(c, thu('T', 'A'));
    const lo = await call(c, 'POST', '/api/v1/documents/batch', { documents: [don('B'), tra('R', 'B')] });
    expect(lo.body.data.map((x: { status: string }) => x.status)).toEqual(['pending', 'pending']);
    const nop = await call(c, 'POST', '/api/v1/documents/submit', { document: don('C') });
    expect(nop.body.data?.status, JSON.stringify(nop.body)).toBe('pending');
    const keys = ['cake.order:A', 'cake.receipt:T', 'cake.order:B', 'cake.return:R', 'cake.order:C'];
    for (const repost of [false, true]) {
      const r = await ghiLe(c, t, keys, repost);
      expect(r.body.data.posted, JSON.stringify(r.body)).toBe(0);
      expect(r.body.data.errors).toHaveLength(5);
      expect(r.body.data.errors.every((e: { message: string }) => e.message.includes('STORE_DAY_TRANSFER_REQUIRED'))).toBe(true);
    }
    // Module đòi ghi ngay một chứng từ mới: từ chối, không lưu
    await expect(trong(t, (trx) => postDocumentIn(trx, auth(t), ingestDocumentSchema.parse(don('M')), { post: true }))).rejects.toThrow('STORE_DAY_TRANSFER_REQUIRED');
    expect(await dem(t, 'cake.order:M')).toBe(0);
    // Đặt biến giao dịch của một lần chuyển không có thật
    await expect(trong(t, async (trx) => {
      await sql`SELECT set_config(${TRANSFER_SETTING}, '999999999', true)`.execute(trx);
      return submitDocumentIn(trx, auth(t), don('G'));
    })).rejects.toThrow('STORE_DAY_TRANSFER_REQUIRED');
    // Ngày đã đóng vẫn không ghi lẻ
    await dong(t, cn01, D5);
    expect((await ghiLe(c, t, ['cake.order:A'])).body.data).toMatchObject({ posted: 0 });
    expect(await so(t)).toEqual(truoc);
    // Chưa đóng thì không cấp được lần chuyển
    await expect(chuyen(t, cn01, D6)).rejects.toThrow('STORE_DAY_NOT_CLOSED');
  });
});

describe('CRM-07 G8 nộp lại từ bể chờ', () => {
  it('chứng từ bị từ chối lúc nguồn tắt, bật nguồn rồi nộp lại từ bể chờ: vẫn chờ đóng ngày, không ghi', async () => {
    const { c, t } = await donVi(null);
    const r = await nhan(c, don('A'));
    expect(r.status).toBe(409);
    const id = r.body.error.intake.id as string;
    cua.set(t, MO);
    const n = await call(c, 'POST', `/api/v1/intake/${id}/resubmit`, { reason: 'nguồn đã bật' });
    expect(n.status, JSON.stringify(n.body)).toBe(200);
    expect(await ev(t, 'cake.order:A')).toMatchObject({ status: 'pending', error_code: 'SD-HOLD' });
    expect((await so(t)).entries).toBe(0);
  });
});

describe('CRM-08 cấu hình: không bao giờ ghi', () => {
  it('chưa đăng ký hàm đọc / chưa bật / sai chi nhánh / ngoài khoảng ngày: 409 RETAIL_SOURCE_NOT_ACTIVE, không lưu chứng từ, khách hay ngày', async () => {
    const { c, t } = await donVi(null);
    const tuChoi = async (doc: unknown, reason: string) => {
      const r = await nhan(c, doc);
      expect(r.status, JSON.stringify(r.body)).toBe(409);
      expect(r.body.error.code).toBe('CONFLICT');
      expect(r.body.error.details.retailSource).toMatchObject({ code: 'RETAIL_SOURCE_NOT_ACTIVE', reason, source: 'cake', message: expect.any(String), hint: expect.any(String), help_code: `retail_source_not_active_${reason}` });
    };
    registerHeldSourceWindows('cake', undefined);
    await tuChoi(don('A'), 'off'); await tuChoi(thu('T', 'A'), 'off'); await tuChoi(tra('R', 'A'), 'off');
    docCauHinh();
    await tuChoi(don('A'), 'off');
    cua.set(t, []); await tuChoi(don('A'), 'off');
    cua.set(t, [{ branchCode: 'CN01', from: D5, until: D6 }]);
    await tuChoi(don('A', { branchCode: 'CN02' }), 'branch');
    await tuChoi(don('A', { docDate: '2026-10-04' }), 'before');
    await tuChoi(don('A', { docDate: '2026-10-07' }), 'after');
    expect(await dem(t, 'cake.%')).toBe(0);
    expect(await demKhach(t, KHACH.code)).toBe(0);
    expect(await dongNgay(t)).toEqual([]);
    expect((await so(t)).entries).toBe(0);
    expect((await nhan(c, don('A'))).body.data.status).toBe('pending'); // trong khoảng thì nhận
    const lo = await call(c, 'POST', '/api/v1/documents/batch', { documents: [don('B', { branchCode: 'CN02' }), don('C')] });
    expect(lo.body.data.map((x: { status: string }) => x.status)).toEqual(['error', 'pending']);
    expect(await dem(t, 'cake.order:B')).toBe(0);
  });

  it('cấu hình hỏng (câu SQL lỗi, sai khuôn): giữ chờ và báo, không ghi, không mất chứng từ', async () => {
    const { c, t } = await donVi();
    cua.set(t, async (trx) => { await sql`SELECT * FROM bang_khong_co`.execute(trx); throw new Error('không tới đây'); });
    expect((await nhan(c, don('A'))).body.data?.status).toBe('pending');
    cua.set(t, [{ branchCode: 'CN01', from: 'hôm nay', until: null }]);
    expect((await nhan(c, don('B'))).body.data?.status).toBe('pending');
    for (const x of ['A', 'B']) {
      const e = await ev(t, `cake.order:${x}`);
      expect(e).toMatchObject({ status: 'pending', error_code: 'SD-HOLD' });
      expect(e.error_message).toContain('Cấu hình nguồn cake');
    }
    expect((await so(t)).entries).toBe(0);
  });

  it('tắt nguồn khi còn đơn chờ: đơn cũ không được nhả ra, vẫn đóng và chuyển được', async () => {
    const { c, t, cn01 } = await donVi();
    await nhan(c, don('A'));
    cua.delete(t);
    expect((await nhan(c, don('B'))).status).toBe(409);
    expect((await ghiLe(c, t, ['cake.order:A'])).body.data.errors[0].message).toContain('STORE_DAY_TRANSFER_REQUIRED');
    expect((await ev(t, 'cake.order:A')).status).toBe('pending');
    await dong(t, cn01, D5);
    expect(await chuyen(t, cn01, D5)).toMatchObject({ status: 'da-ghi-du', posted: 1 });
  });
});

describe('CRM-09 quầy và Open CRM cùng chi nhánh, cùng ngày', () => {
  it('đóng ngày quầy không kéo đơn cake vào sổ; đơn cake muộn không đụng ngày quầy; mốc dữ liệu hai phần tách nhau', async () => {
    registerStoreDayScope(posStoreDayScope);
    const { c, t, cn01 } = await donVi();
    expected.set(k(t, 'CN01', D5), [{ counter: 'Q01', shift: 'CA1', method: 'TM' }]);
    await nhan(c, bill(1)); await nhan(c, don('A'));
    const mocQuay = await trong(t, (trx) => dayWatermark(trx, t, cn01, D5));
    const mocCake = await trong(t, (trx) => dayWatermark(trx, t, cn01, D5, '', 'cake'));
    expect(mocCake).not.toBe(mocQuay);
    const d = await close(c, 0); expect(d.status, JSON.stringify(d.body)).toBe(200);
    const l = await transfer(c);
    expect(l.body.data).toMatchObject({ status: 'da-ghi-du', total: 1, posted: 1 });
    expect(l.body.data.docs.map((x: { docKey: string }) => x.docKey)).toEqual(['pos:CN01:HD00001']);
    expect((await ev(t, 'cake.order:A')).status).toBe('pending');
    const quay = (await dongNgay(t)).find((x) => x.phan === '');
    await nhan(c, don('B'));
    expect((await dongNgay(t)).find((x) => x.phan === '')).toEqual(quay);
    const docs = await trong(t, (trx) => docsOfDay(trx, t, cn01, D5, 'cake'));
    expect(docs.pending.map((x) => x.docKey)).toEqual(['cake.order:A', 'cake.order:B']);

    // Phần ngày cake đóng rồi, đơn tới muộn: chờ SD-LATE, phần cake phải kiểm lại, lần chuyển dừng; quầy không đổi
    await dong(t, cn01, D5); await chuyen(t, cn01, D5);
    const sau = await so(t);
    expect((await nhan(c, don('C'))).body.data.status).toBe('pending');
    expect(await ev(t, 'cake.order:C')).toMatchObject({ status: 'pending', error_code: 'SD-LATE' });
    expect((await dongNgay(t)).find((x) => x.phan === 'cake')).toMatchObject({ tt: 'da-dong', lai: true, lan: 2 });
    expect((await dongNgay(t)).find((x) => x.phan === '')).toEqual(quay);
    expect(await so(t)).toEqual(sau);
    await expect(chuyen(t, cn01, D5)).rejects.toThrow('STORE_DAY_DECISION_STALE');
    const sk = (await sql<{ data: Record<string, unknown> }>`SELECT data FROM event_outbox WHERE tenant_id = ${t} AND type = 'ke-toan.store-day.late'`.execute(db)).rows;
    expect(sk.map((x) => x.data.dayPart)).toEqual(['cake']);
    // Đóng lại: lần chuyển mới lấy đúng chứng từ muộn
    await dong(t, cn01, D5);
    expect((await chuyen(t, cn01, D5)).docs.map((x) => x.docKey)).toEqual(['cake.order:C']);
    registerStoreDayScope(undefined);
  });

  it('sửa đơn đã ghi sổ: sổ giữ bản cũ tới lần chuyển mới, rồi đảo và ghi bản mới', async () => {
    const { c, t, cn01 } = await donVi();
    await nhan(c, don('A')); await dong(t, cn01, D5); await chuyen(t, cn01, D5);
    expect((await nhan(c, don('A', { version: 2, tong: 540000 }))).body.data.status).toBe('pending');
    expect(await ev(t, 'cake.order:A')).toMatchObject({ error_code: 'SD-LATE', version: 2, posted_version: 1 });
    expect(await no131(t)).toBe(324000);
    await dong(t, cn01, D5);
    expect(await chuyen(t, cn01, D5)).toMatchObject({ status: 'da-ghi-du', posted: 1 });
    expect(await no131(t)).toBe(540000);
  });
});

describe('CRM-14 mã chứng từ, loại, nguồn không khớp nhau', () => {
  it('400 VALIDATION_ERROR nêu trường, không lưu — cả khi nguồn đang bật lẫn đang tắt', async () => {
    const { c, t } = await donVi();
    const sai: [string, unknown, string][] = [
      ['tiền tố lạ của cake', don('x', { docKey: 'cake.quote:1' }), 'docKey'],
      ['không có loại', don('x', { docKey: 'cake:1' }), 'docKey'],
      ['viết hoa', don('x', { docKey: 'CAKE.order:1' }), 'docKey'],
      ['thiếu mã', don('x', { docKey: 'cake.order:' }), 'docKey'],
      ['phiếu thu mang tiền tố đơn', thu('x', 'A', { docKey: 'cake.order:9' }), 'docType'],
      ['đơn mang tiền tố phiếu trả', don('x', { docKey: 'cake.return:9' }), 'docType'],
      ['nguồn khác', don('x', { sourceSystem: 'pos' }), 'sourceSystem'],
      ['không khai nguồn', don('x', { sourceSystem: undefined }), 'sourceSystem'],
      ['nguồn cake mang mã pos', don('x', { docKey: 'pos:CN01:HD9' }), 'docKey'],
    ];
    for (const bat of [true, false]) {
      if (!bat) cua.delete(t);
      for (const [ten, doc, truong] of sai) {
        const r = await nhan(c, doc);
        expect(r.status, `${ten}: ${JSON.stringify(r.body)}`).toBe(400);
        expect(r.body.error.code).toBe('VALIDATION_ERROR');
        expect(r.body.error.message).toContain(truong);
      }
    }
    expect(await dem(t, '%')).toBe(0);
    expect(await dongNgay(t)).toEqual([]);
  });

  it('chứng từ không dính cake thì không thuộc nguồn nào; khai nguồn chồng nhau thì không nạp được', () => {
    for (const d of [{ docKey: 'pos:CN01:1', docType: 'sale' }, { docKey: 'kiot.sale:1', docType: 'sale', sourceSystem: 'kiot' }, { docKey: 'cakeshop:1', docType: 'sale' }, { docKey: 'PNK001', docType: 'purchase' }]) expect(heldSourceOf(d)).toBeNull();
    const khai = (o: object) => () => declareHeldSource({ source: 'thu', prefixes: { 'thu.don:': 'sale' }, dayPart: 'thu', hold: 'all', ...o } as never);
    expect(khai({ source: 'cake', prefixes: { 'cake.x:': 'sale' } })).toThrow('mã nguồn đã khai');
    expect(khai({ dayPart: 'cake' })).toThrow('phần ngày');
    expect(khai({ dayPart: '' })).toThrow('phần ngày');
    expect(khai({ prefixes: { 'cake.order:': 'sale' } })).toThrow('tiền tố');
    expect(khai({ prefixes: { 'thu.a:': 'sale', 'thu.a:b:': 'sale_return' } })).toThrow('chồng');
  });
});
