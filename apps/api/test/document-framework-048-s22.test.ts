// [2026-12-20 09:31 AM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-22: ca T32–T38 màn khai đơn vị công nợ nội bộ
/**
 * S048-22 — khai đơn vị công nợ nội bộ (TI16), ca T32–T38 ở PHASE-048 · 25 §4. Cây dùng chung:
 *   HO (công ty, MST 0312345678) ─ K-TONG (kho tổng) · S-HO · CN-NA (0312345678-001) ─ S-NA1, S-NA2 · CN-HT (không MST) ─ S-HT1 · PNK (pháp nhân khác)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { closeDb, db } from '../src/db/client.js';
import { suggestUnits, type InternalUnitRow } from '../src/modules/co-cau/don-vi-cong-no.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const URL = '/api/v1/co-cau/internal-units';
const KEY = 'bizcity.ke_toan.internal_unit_boundary';
const MST = '0312345678';
interface T { ctx: TestCtx; id: string }
const ok = <X = unknown>(r: { status: number; body: any }) => { expect([200, 201], JSON.stringify(r.body)).toContain(r.status); return r.body.data as X; };
const doc = async (t: T, date = '2027-01-01') => ok<{ policy: string; rows: InternalUnitRow[] }>(await call(t.ctx, 'GET', `${URL}?date=${date}`));
const map = async (t: T, date?: string) => Object.fromEntries((await doc(t, date)).rows.map((r) => [r.code, r.unitCode]));
const save = (t: T, items: Record<string, string | null>, validFrom = '2027-01-01') =>
  call(t.ctx, 'PUT', URL, { validFrom, reason: 'Khai lần đầu (kiểm thử)', items: Object.entries(items).map(([branchCode, unitCode]) => ({ branchCode, unitCode })) });
const soDong = async (t: T) => Number((await sql<{ n: string }>`SELECT count(*) AS n FROM org_link_versions WHERE tenant_id = ${t.id}::bigint AND scope = 'internal_unit'`.execute(db)).rows[0]!.n);

async function tenant(): Promise<T> {
  const ctx = await setupTenant();
  const id = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  // Đơn vị mẫu của seed (nếu có) ngừng dùng để cây chỉ còn một gốc.
  const cu = (await db.selectFrom('branches').select('code').where('tenant_id', '=', id as never).execute()).map((b) => b.code);
  ok(await call(ctx, 'PUT', '/api/v1/tenant', { name: 'Công ty kiểm thử', taxCode: MST }));
  const add = async (code: string, parentCode: string | null, taxCode = '') => ok(await call(ctx, 'POST', '/api/v1/co-cau/units', { code, name: `Đơn vị ${code}`, parentCode, taxCode }));
  await add('HO', null, MST);
  await add('K-TONG', 'HO'); await add('S-HO', 'HO');
  await add('CN-NA', 'HO', `${MST}-001`); await add('S-NA1', 'CN-NA'); await add('S-NA2', 'CN-NA');
  await add('CN-HT', 'HO'); await add('S-HT1', 'CN-HT');
  await add('PNK', 'HO', '0109999999');
  for (const c of cu) ok(await call(ctx, 'PATCH', `/api/v1/co-cau/units/${c}`, { parentCode: 'HO' }));
  return { ctx, id };
}
const FULL = { HO: 'HO', 'CN-NA': 'CN-NA', PNK: null };

let A: T, B: T;
beforeAll(async () => { A = await tenant(); B = await tenant(); }, 300_000);
afterAll(async () => { await closeDb(); });

describe('S048-22 — đề xuất (thuần)', () => {
  const n = (code: string, parentCode: string | null, ownTaxId = '', taxId = ownTaxId || MST) => ({ code, parentCode, ownTaxId, taxId });
  it('nhiều gốc: chọn gốc mang đúng MST công ty; không phân biệt được thì để trống', () => {
    const hai = [n('G1', null, MST), n('G2', null), n('S', 'G2')];
    expect(suggestUnits(hai, MST).get('S')).toEqual({ unitCode: 'G1', reason: 'company' });
    expect(suggestUnits([n('G1', null), n('G2', null)], MST).get('G2')).toEqual({ unitCode: null, reason: 'many-roots' });
  });
  it('không biết MST công ty: vẫn theo gốc duy nhất, không suy từ MST', () => {
    expect(suggestUnits([n('G', null, '', ''), n('S', 'G', '', '')], '').get('S')).toEqual({ unitCode: 'G', reason: 'company' });
  });
  it('vòng lặp cha con không treo', () => {
    expect(suggestUnits([n('X', 'Y'), n('Y', 'X')], MST).get('X')?.unitCode).toBeNull();
  });
});

describe('S048-22 — đọc và khai', () => {
  it('T32 đề xuất theo cây: chi nhánh có MST phụ thuộc, cấp dưới của nó, phần còn lại theo công ty, pháp nhân khác để trống', async () => {
    const r = Object.fromEntries((await doc(A)).rows.map((x) => [x.code, `${x.suggestedUnitCode}/${x.suggestedReason}`]));
    expect(r).toMatchObject({
      HO: 'HO/company', 'K-TONG': 'HO/company', 'S-HO': 'HO/company', 'CN-NA': 'CN-NA/branch-tax-id', 'S-NA1': 'CN-NA/parent-branch',
      'CN-HT': 'HO/company', 'S-HT1': 'HO/company', PNK: 'null/other-legal-entity',
    });
    expect((await doc(A)).rows.every((x) => x.findings.includes('not-declared'))).toBe(true);
    expect(await soDong(A)).toBe(0);   // đề xuất không tự lưu
  });

  it('T34 + T35 từ chối cả lần gửi: pháp nhân khác, trỏ dây chuyền, mã lạ, mã gửi hai lần', async () => {
    const phapNhan = await save(A, { HO: 'HO' });                       // PNK kế thừa HO
    expect(phapNhan.status).toBe(400);
    expect(JSON.stringify(phapNhan.body)).toContain('PNK → HO');
    const dayChuyen = await save(A, { ...FULL, 'S-HT1': 'CN-HT' });     // CN-HT vẫn thuộc HO
    expect(dayChuyen.status).toBe(400);
    expect(JSON.stringify(dayChuyen.body)).toContain('CN-HT');
    const la = await save(A, { ...FULL, 'KHONG-CO': 'HO' });
    expect(la.status).toBe(400);
    expect(JSON.stringify(la.body)).toContain('KHONG-CO');
    const hai = await call(A.ctx, 'PUT', URL, { validFrom: '2027-01-01', reason: 'Khai trùng mã', items: [{ branchCode: 'HO', unitCode: 'HO' }, { branchCode: 'HO', unitCode: null }] });
    expect(hai.status).toBe(400);
    expect(await soDong(A)).toBe(0);
  });

  it('T33 lưu rồi đọc lại theo ngày, kế thừa theo cây, có dấu vết', async () => {
    expect(ok(await save(A, FULL))).toEqual({ saved: 3, unchanged: 0, validFrom: '2027-01-01' });
    expect(await map(A)).toMatchObject({ HO: 'HO', 'K-TONG': 'HO', 'S-HO': 'HO', 'CN-NA': 'CN-NA', 'S-NA1': 'CN-NA', 'S-NA2': 'CN-NA', 'CN-HT': 'HO', 'S-HT1': 'HO', PNK: null });
    expect(Object.values(await map(A, '2026-12-31')).every((x) => x === null)).toBe(true);
    const sau = (await doc(A)).rows;
    expect(sau.flatMap((r) => r.findings)).toEqual([]);
    expect(sau.find((r) => r.code === 'PNK')?.basis).toBe('unmapped');
    const nk = (await sql<{ n: string }>`SELECT count(*) AS n FROM audit_logs WHERE tenant_id = ${A.id}::bigint AND action = 'core.co-cau.internal-units-save' AND result_ok`.execute(db)).rows[0]!.n;
    expect(Number(nk)).toBe(1);
    expect(ok(await save(A, FULL))).toEqual({ saved: 0, unchanged: 3, validFrom: '2027-01-01' });   // gửi lại không thêm phiên bản
    expect(await soDong(A)).toBe(3);
  });

  it('T35 ngày sớm hơn lần khai gần nhất bị từ chối; cửa hàng chuyển chi nhánh = phiên bản mới từ ngày chuyển', async () => {
    const lui = await save(A, { HO: null }, '2026-12-01');
    expect(lui.status).toBe(400);
    expect(JSON.stringify(lui.body)).toContain('HO (01/01/2027)');
    ok(await save(A, { 'S-NA2': 'HO' }, '2027-03-01'));
    expect((await map(A, '2027-02-28'))['S-NA2']).toBe('CN-NA');
    expect((await map(A, '2027-03-01'))['S-NA2']).toBe('HO');
    // Bỏ đơn vị mà nơi khác còn trỏ trực tiếp tới ở ngày sau → từ chối.
    const bo = await save(A, { HO: null }, '2027-02-01');
    expect(bo.status).toBe(400);
  });

  it('T37 quyền: người không có settings:write bị từ chối cả đọc lẫn ghi; đơn vị sử dụng khác không thấy', async () => {
    ok(await call(A.ctx, 'POST', '/api/v1/users', { email: 'xem@ketoan.local', fullName: 'Người xem', password: 'Test@123456', role: 'staff' }));
    const login = await A.ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: A.ctx.tenantCode, email: 'xem@ketoan.local', password: 'Test@123456' } });
    const xem: T = { id: A.id, ctx: { ...A.ctx, token: login.json().data.token as string } };
    expect((await call(xem.ctx, 'GET', `${URL}?date=2027-01-01`)).status).toBe(403);
    expect((await save(xem, FULL)).status).toBe(403);
    expect(Object.values(await map(B)).every((x) => x === null)).toBe(true);
  });
});

describe('S048-22 — với phiếu chuyển kho', () => {
  const nhap = (t: T, key: string, branch: string, docDate: string) => call(t.ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: key, branchCode: branch, docNo: key, docDate, partner: { code: 'NCC-S22' },
    lines: [{ lineKey: '1', sku: 'S22', qty: 100, amountBeforeTax: 1_000_000, taxCode: 'V08', taxAmount: 0 }], totals: { beforeTax: 1_000_000, tax: 0, total: 1_000_000 },
  });
  const chuyen = async (t: T, key: string, tu: string, toi: string, docDate: string) => {
    const r = await call(t.ctx, 'POST', '/api/v1/documents', { docType: 'transfer', docKey: key, docNo: key, docDate, branchCode: tu, toBranchCode: toi, lines: [{ lineKey: 'l1', sku: 'S22', qty: 1, amount: 10_000 }], totals: { total: 10_000 } });
    expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted');
    return (await sql<{ a: string }>`SELECT string_agg(DISTINCT l.account_code, ',' ORDER BY l.account_code) AS a FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id JOIN accounting_events v ON v.id = e.event_id WHERE v.tenant_id = ${t.id}::bigint AND v.doc_key = ${key}`.execute(db)).rows[0]!.a;
  };

  it('T38 chính sách cost_group: khai xong, tài khoản của phiếu chuyển không đổi', async () => {
    ok(await nhap(B, 'S22-N1', 'S-NA1', '2026-11-01'));
    const truoc = await chuyen(B, 'S22-C1', 'S-NA1', 'S-HT1', '2026-11-10');
    // Quan hệ cha của cây thử chỉ có từ hôm nay (unit_parent ghi ngày đổi), nên ngày 11/2026 khai thẳng cho hai cửa hàng.
    ok(await save(B, { ...FULL, 'S-NA1': 'CN-NA', 'S-HT1': 'HO' }, '2026-11-01'));
    expect((await doc(B, '2026-11-10')).policy).toBe('cost_group');
    expect(await chuyen(B, 'S22-C2', 'S-NA1', 'S-HT1', '2026-11-11')).toBe(truoc);
  });

  it('T36 đã có phiếu ghi theo mapping: đổi khai báo làm đổi quyết định thì từ chối, chọn ngày sau phiếu thì lưu được', async () => {
    const set = await call(B.ctx, 'PUT', `/api/v1/settings/values/${KEY}`, { value: 'mapping', validFrom: '2026-11-15', reason: 'S048-22: bật trên đơn vị thử' });
    expect(set.status, JSON.stringify(set.body)).toBe(200);
    await chuyen(B, 'S22-M1', 'S-NA1', 'S-HT1', '2026-11-20');
    const doi = await save(B, { 'S-HT1': 'CN-NA' }, '2026-11-18');
    expect(doi.status).toBe(409);
    expect(JSON.stringify(doi.body)).toContain('S22-M1');
    expect((await map(B, '2026-11-20'))['S-HT1']).toBe('HO');
    ok(await save(B, { 'S-NA2': 'HO' }, '2026-11-18'));      // không dính phiếu nào
    ok(await save(B, { 'S-HT1': 'CN-NA' }, '2026-11-21'));
    expect((await map(B, '2026-11-21'))['S-HT1']).toBe('CN-NA');
  });
});
