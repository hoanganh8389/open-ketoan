// [2026-12-06 10:00 PM Nguyễn Văn Thủy] VD — 0212 / 0213: thu, chi, chuyển tiền, tài sản vào sổ chứng từ chung có vòng đời + liên kết (docs/nghiep-vu/41) (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let t: string;

const doc = (ref: string) => db.selectFrom('business_documents').selectAll().where('tenant_id', '=', t).where('doc_ref', '=', ref).executeTakeFirst();
const links = (ref: string) => db.selectFrom('document_links').select(['to_ref', 'role']).where('tenant_id', '=', t).where('from_ref', '=', ref).orderBy('role').orderBy('to_ref').execute();
const eventId = async (docKey: string) => String((await db.selectFrom('accounting_events').select('id').where('tenant_id', '=', t).where('doc_key', '=', docKey).executeTakeFirstOrThrow()).id);

beforeAll(async () => {
  ctx = await setupTenant();
  t = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 02' });
});
afterAll(async () => { await ctx.app.close(); });

describe('Thu, chi vào sổ chứng từ chung (0212)', () => {
  it('phiếu thu lập thẳng: finance.receipt Hoàn tất, có người duyệt, nối sự việc kế toán', async () => {
    const r = await call(ctx, 'POST', '/api/v1/vouchers', { docType: 'receipt', branchCode: 'CN01', docDate: '2026-11-20', description: 'Thu khác', lines: [{ debitAccount: '1111', creditAccount: '5158', amount: 120000 }] });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const id = await eventId(r.body.data.docKey);
    const d = await doc(`quy.receipt:${id}`);
    expect(d).toMatchObject({ module: 'quy', doc_type: 'finance.receipt', title: 'Phiếu thu', status: 'done', status_raw: 'posted', branch_code: 'CN01' });
    expect(Number(d!.total)).toBe(120000);
    expect(d!.approved_by).not.toBe('');
    expect(await links(`quy.receipt:${id}`)).toEqual([{ to_ref: `ledger.event:${r.body.data.docKey}`, role: 'ledger' }]);
  });

  it('phiếu chi nháp → Chờ duyệt; duyệt → Hoàn tất, người duyệt điền', async () => {
    const imp = await call(ctx, 'POST', '/api/v1/vouchers/import', { dryRun: false, vouchers: [{ rows: [1], voucher: { docType: 'payment', branchCode: 'CN01', docDate: '2026-11-21', description: 'Chi khác', lines: [{ debitAccount: '5158', creditAccount: '1111', amount: 50000 }] } }] });
    expect(imp.body.data?.saved, JSON.stringify(imp.body)).toBe(1);
    const ev = await db.selectFrom('accounting_events').select(['id', 'doc_no']).where('tenant_id', '=', t).where('doc_type', '=', 'payment').where('doc_no', '=', imp.body.data.vouchers[0].docNo).executeTakeFirstOrThrow();
    const ref = `quy.payment:${ev.id}`;
    expect(await doc(ref)).toMatchObject({ doc_type: 'finance.cash_payment', status: 'pending', status_raw: 'pending', approved_by: '' });
    const ok = await call(ctx, 'POST', `/api/v1/vouchers/${ev.id}/approve`, {});
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    const d = await doc(ref);
    expect(d).toMatchObject({ status: 'done', status_raw: 'posted' });
    expect(d!.approved_by).not.toBe('');
    expect(d!.approved_at).not.toBeNull();
  });
});

describe('Chuyển tiền nội bộ: xác nhận nhận tiền là bước vòng đời (0212, bỏ cash_transfer_confirmations)', () => {
  it('đã chuyển khác chi nhánh → Đang thực hiện; xác nhận → Hoàn tất; bỏ xác nhận → về Đang thực hiện', async () => {
    const r = await call(ctx, 'POST', '/api/v1/documents', { docType: 'cash_transfer', docKey: 'CT-SCT', branchCode: 'CN01', toBranchCode: 'CN02', docNo: 'CT-SCT', docDate: '2026-11-22', fromMethodCode: 'TM', toMethodCode: 'TM', status: 'sent', totals: { total: 300000 } });
    expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted');
    const id = await eventId('CT-SCT');
    const ref = `quy.transfer:${id}`;
    expect(await doc(ref)).toMatchObject({ doc_type: 'finance.transfer', status: 'in_progress', status_raw: 'waiting_receipt', approved_by: '' });
    expect((await call(ctx, 'POST', `/api/v1/documents/${id}/confirm-receipt`, { note: 'Đã đếm' })).status).toBe(200);
    const done = await doc(ref);
    expect(done).toMatchObject({ status: 'done', status_raw: 'posted' });
    expect(done!.approved_by).not.toBe('');
    const ev = await db.selectFrom('accounting_events').select('receipt_confirmation').where('id', '=', id).executeTakeFirstOrThrow();
    expect(ev.receipt_confirmation).toMatchObject({ amount: 300000, toBranchCode: 'CN02', note: 'Đã đếm' });
    expect((await call(ctx, 'DELETE', `/api/v1/documents/${id}/confirm-receipt`)).status).toBe(200);
    expect(await doc(ref)).toMatchObject({ status: 'in_progress', approved_by: '' });
    const tbl = await sql<{ r: string | null }>`SELECT to_regclass('public.cash_transfer_confirmations')::text AS r`.execute(db);
    expect(tbl.rows[0]!.r).toBeNull();
  });
});

describe('Phiếu tài sản (0213)', () => {
  async function asset(code: string): Promise<string> {
    // [2026-12-10 04:20 PM Johnny Chu - Chu Hoàng Anh] ADR-0017 — K2: thẻ unit phải có đơn vị ở lõi (khoá ngoại 0229) ⇒ cùng câu lệnh đăng ký item_serials (cách ly, chưa gắn mặt hàng)
    const r = await sql<{ id: string }>`WITH a AS (INSERT INTO assets (tenant_id, code, name, kind, branch_id, start_date, original_cost, useful_life_months, depreciation_account, expense_account, asset_account)
      SELECT ${t}, ${code}, ${'Máy ' + code}, 'fixed_asset', b.id, '2026-07-01', 12000000, 24, '2141', '6424', '2112' FROM branches b WHERE b.tenant_id = ${t} AND b.code = 'CN01' RETURNING id, tenant_id, seri_item_id),
      s AS (INSERT INTO item_serials (seri_item_id, tenant_id, created_by) SELECT seri_item_id, tenant_id, 'test:so-chung-tu' FROM a)
      SELECT id FROM a`.execute(db);
    return String(r.rows[0]!.id);
  }
  const event = async (assetId: string, kind: string, no: string) => String((await sql<{ id: string }>`INSERT INTO asset_events (tenant_id, asset_id, kind, event_date, doc_no, payload)
    VALUES (${t}, ${assetId}, ${kind}, '2026-11-25', ${no}, '{}'::jsonb) RETURNING id`.execute(db)).rows[0]!.id);

  it('cùng loại + cùng số phiếu = một chứng từ nhiều dòng; xoá hết dòng → Huỷ (giữ dòng sổ)', async () => {
    const a = await asset('TS-SCT-1');
    const b = await asset('TS-SCT-2');
    const e1 = await event(a, 'transfer', 'DC 01');
    await event(b, 'transfer', 'DC 01');
    const ref = 'tai-san.transfer:DC-01';
    const d = await doc(ref);
    expect(d).toMatchObject({ module: 'tai-san', doc_type: 'asset.transfer', title: 'Điều chuyển tài sản', doc_no: 'DC 01', status: 'done', status_raw: 'recorded' });
    expect(d!.meta).toMatchObject({ lines: 2, assets: ['TS-SCT-1', 'TS-SCT-2'] });
    expect(Number(d!.total)).toBe(24000000);
    expect((await db.selectFrom('asset_events').select('doc_ref').where('id', '=', e1).executeTakeFirstOrThrow()).doc_ref).toBe(ref);
    await sql`DELETE FROM asset_events WHERE tenant_id = ${t} AND doc_ref = ${ref}`.execute(db);
    expect(await doc(ref)).toMatchObject({ status: 'cancelled', status_raw: 'retired' });
  });

  it('không số phiếu: mỗi dòng một chứng từ S<id>', async () => {
    const a = await asset('TS-SCT-3');
    const e = await event(a, 'audit', '');
    expect(await doc(`tai-san.count:S${e}`)).toMatchObject({ doc_type: 'asset.count', title: 'Kiểm kê tài sản' });
  });
});

describe('Sửa tay số trích là cột của asset_depreciations (0213, bỏ asset_depreciation_overrides)', () => {
  it('sửa tay trước khi tính: dòng amount NULL giữ số sửa; tính tháng dùng số sửa và giữ lại; bỏ sửa thì xoá cột', async () => {
    const add = await call(ctx, 'POST', '/api/v1/assets', { code: 'OV01', name: 'Biển hiệu', kind: 'fixed_asset', branchCode: 'CN01', startDate: '2026-07-01',
      originalCost: 12000000, usefulLifeMonths: 12, assetAccount: '2112', depreciationAccount: '2141', expenseAccount: '6424' });
    expect(add.status, JSON.stringify(add.body)).toBe(201);
    const id = String((await db.selectFrom('assets').select('id').where('tenant_id', '=', t).where('code', '=', 'OV01').executeTakeFirstOrThrow()).id);
    const row = () => db.selectFrom('asset_depreciations').selectAll().where('asset_id', '=', id).where('year', '=', 2026).where('month', '=', 7).executeTakeFirst();
    expect((await call(ctx, 'PUT', '/api/v1/assets/OV01/override', { period: '2026-07', amount: 600000, reason: 'Tháng đầu dùng nửa tháng' })).status).toBe(200);
    expect(await row()).toMatchObject({ amount: null, override_reason: 'Tháng đầu dùng nửa tháng' });
    expect(Number((await row())!.override_amount)).toBe(600000);
    { const rr = await call(ctx, 'POST', '/api/v1/assets/depreciation', { period: '2026-07' }); expect(rr.status, JSON.stringify(rr.body)).toBe(200); }
    const r1 = await row();
    expect(Number(r1!.amount)).toBe(600000);
    expect(Number(r1!.override_amount)).toBe(600000);
    // Tính lại tháng: số sửa tay không mất.
    expect((await call(ctx, 'POST', '/api/v1/assets/depreciation', { period: '2026-07' })).status).toBe(200);
    expect(Number((await row())!.amount)).toBe(600000);
    expect((await call(ctx, 'PUT', '/api/v1/assets/OV01/override', { period: '2026-07', amount: null })).status).toBe(200);
    expect(await row()).toMatchObject({ override_amount: null, override_reason: '' });
    expect((await call(ctx, 'POST', '/api/v1/assets/depreciation', { period: '2026-07' })).status).toBe(200);
    expect(Number((await row())!.amount)).toBe(1000000);
    // Khấu hao kỳ là chứng từ asset.depreciation.
    const dep = await db.selectFrom('business_documents').select(['doc_type', 'status']).where('tenant_id', '=', t).where('doc_type', '=', 'asset.depreciation').execute();
    expect(dep.length).toBeGreaterThan(0);
  });
});

describe('Hành trình chứng từ: cây cha – con (journey)', () => {
  it('đơn đặt → phiếu nhập (lập từ) → phiếu thu sinh từ sự việc kế toán phiếu nhập trỏ tới (sinh từ); lọc theo một chứng từ vẫn kéo đủ cha / con', async () => {
    const ins = async (kind: string, no: string, refIds: string[] = []) => String((await sql<{ id: string }>`INSERT INTO purchase_documents (tenant_id, kind, status, doc_no, doc_date, branch_code, partner_code, total, ref_ids, created_by)
      VALUES (${t}, ${kind}, 'approved', ${no}, '2026-11-26', 'CN01', 'NCC-A', 500000, ${sql.raw(`ARRAY[${refIds.join(',')}]::bigint[]`)}, 'user:1') RETURNING id`.execute(db)).rows[0]!.id);
    const order = await ins('order', 'DDH-HT-1');
    const rec = await ins('receipt', 'PN-HT-1', [order]);
    const v = await call(ctx, 'POST', '/api/v1/vouchers', { docType: 'receipt', branchCode: 'CN01', docDate: '2026-11-26', description: 'Thu', lines: [{ debitAccount: '1111', creditAccount: '5158', amount: 1000 }] });
    expect(v.status, JSON.stringify(v.body)).toBe(201);
    await sql`INSERT INTO document_links (tenant_id, from_ref, to_ref, role, created_by) VALUES (${t}, ${`mua-hang.document:${rec}`}, ${`ledger.event:${v.body.data.docKey}`}, 'ledger', 'test')`.execute(db);
    const vRef = `quy.receipt:${await eventId(v.body.data.docKey)}`;
    const j = await call(ctx, 'GET', `/api/v1/business-documents/journey?docRef=${encodeURIComponent(`mua-hang.document:${rec}`)}`);
    expect(j.status, JSON.stringify(j.body)).toBe(200);
    const refs = j.body.data.items.map((d: { docRef: string }) => d.docRef);
    expect(refs).toEqual(expect.arrayContaining([`mua-hang.document:${order}`, `mua-hang.document:${rec}`, vRef]));
    expect(j.body.data.edges).toEqual(expect.arrayContaining([
      { parent: `mua-hang.document:${order}`, child: `mua-hang.document:${rec}`, role: 'source' },
      { parent: `mua-hang.document:${rec}`, child: vRef, role: 'ledger' },
    ]));
    expect(j.body.data.seeds).toEqual([`mua-hang.document:${rec}`]);
  });
});

// [2026-12-07 03:00 AM Nguyễn Văn Thủy] VD — bước 5 lộ trình: số việc dở của trang Quy trình đếm từ sổ chứng từ chung (đóng góp)
describe('Số việc dở theo loại chứng từ (trang Quy trình)', () => {
  it('đếm chờ duyệt / đang thực hiện theo loại; bỏ qua khoá sai khuôn; kỳ khấu hao trả về; danh sách nhận nhiều loại', async () => {
    const imp = await call(ctx, 'POST', '/api/v1/vouchers/import', { dryRun: false, vouchers: [{ rows: [1], voucher: { docType: 'payment', branchCode: 'CN01', docDate: '2026-11-25', description: 'Chi chờ duyệt', lines: [{ debitAccount: '5158', creditAccount: '1111', amount: 70000 }] } }] });
    expect(imp.body.data?.saved, JSON.stringify(imp.body)).toBe(1);
    const r = await call(ctx, 'GET', `/api/v1/business-documents/counts?docTypes=${encodeURIComponent("finance.cash_payment,finance.transfer,asset.increase@tool,x';drop")}&depreciation=1`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const { counts, depreciation } = r.body.data;
    expect(Object.keys(counts).sort()).toEqual(['asset.increase@tool', 'finance.cash_payment', 'finance.transfer']);
    expect(counts['finance.cash_payment'].pending).toBe(1);
    expect(counts['finance.cash_payment'].done).toBeUndefined();
    expect(counts['finance.transfer'].in_progress).toBe(1);
    expect(depreciation.period).toMatch(/^\d{4}-\d{2}$/);
    expect(Array.isArray(depreciation.missing)).toBe(true);
    const off = await call(ctx, 'GET', '/api/v1/business-documents/counts?docTypes=finance.transfer&depreciation=0');
    expect(off.body.data.depreciation).toBeNull();
    const list = await call(ctx, 'GET', '/api/v1/business-documents?docType=finance.cash_payment,finance.transfer&from=2000-01-01&limit=50');
    expect(new Set(list.body.data.items.map((d: { docType: string }) => d.docType))).toEqual(new Set(['finance.cash_payment', 'finance.transfer']));
  });
});
