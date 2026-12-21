// [2026-12-19 07:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — P0 test đơn vị công nợ nội bộ tách khỏi nhóm giá vốn (T01–T04, T06, T08–T10)
/**
 * PHASE-048 P0 — đơn vị công nợ nội bộ (0260, tài liệu 19). Dữ liệu giả lập; nhãn T01–T11 theo bảng nghiệm thu của đề xuất
 * "Tách đơn vị công nợ nội bộ khỏi nhóm giá vốn" (19 §7). Ba đơn vị kiểm thử:
 *   M  bật chính sách bizcity.ke_toan.internal_unit_boundary = mapping từ 01/01/2026, có ánh xạ internal_unit.
 *   L  giữ mặc định cost_group: cùng cây, cùng chứng từ, cùng ánh xạ — kết quả phải như trước P0.
 *   R  đối soát cặp (T08) theo căn cứ cost_group như 0257.
 * Cây chung của M và L:
 *   T-NA, T-HT       nút đại diện đơn vị công nợ (Nghệ An, Hà Tĩnh)
 *   S-NA1  GV-VUNG   → T-NA      S-HT1  GV-VUNG   → T-HT (từ 20/11 → T-NA)
 *   S-NA2  GV-RIENG  → T-NA      S-Y, S-Z, S-W  không nhóm giá vốn, chưa ánh xạ
 *   T01  S-NA1 → S-HT1: cùng nhóm giá vốn, KHÁC đơn vị công nợ → M phải thu nội bộ hàng; L hàng đang chuyển.
 *   T02  S-NA1 → S-NA2: khác nhóm giá vốn, CÙNG đơn vị công nợ → M hàng đang chuyển; L phải thu nội bộ.
 *   T03  chiều ngược S-HT1 → S-NA1 (khác), S-NA2 → S-NA1 (cùng): hai chiều đúng cấu hình.
 *   T04  S-Y → S-Z hai bên trống, S-NA1 → S-W một bên trống: M không định khoản, có lý do, khoá kỳ bị chặn; khai ánh xạ rồi
 *        tính lại → định khoản đúng một lần. Lùi ngày ánh xạ (trùng hiệu lực) bị chặn.
 *   T06  phiếu một đầu: xuất 15/11, đổi ánh xạ 20/11, nhận 25/11 → cả hai đầu theo ngày xuất, tính lại vẫn vậy.
 *   T08  đối soát có chiều (R): trả qua trả lại; một phía; +5 / −5 theo chứng từ.
 *   T09  (phần CSDL) ánh xạ trỏ đơn vị của tenant khác bị chặn.
 *   T10  gửi lại cùng sự kiện, tính lại giá vốn: không sinh trùng.
 *   ánh xạ  thừa kế theo cha tại ngày, "khai rõ không thuộc", vòng lặp, kiểm kê chỉ đọc.
 * T05 (nhận 60 + 38) ở document-framework-048-w4.test.ts; T07 và T12–T25 ở document-framework-048-p0-doi-soat.test.ts.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { INVENTORY_DIAGNOSTICS } from '@ketoan/kernel/modules/inventory/inventory.diagnostics';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

type T = { ctx: TestCtx; id: string; ids: Map<string, string>; acc: { transit: string; recv: string; pay: string } };
const ok = <X = unknown>(r: { status: number; body: any }) => { expect([200, 201], JSON.stringify(r.body)).toContain(r.status); return r.body.data as X; };
const posted = (r: { status: number; body: any }) => expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted');
const KEY = 'bizcity.ke_toan.internal_unit_boundary';

async function tenant(): Promise<T> {
  const ctx = await setupTenant();
  const id = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  const defs = (ok<{ key: string; accountCode: string | null }[]>(await call(ctx, 'GET', '/api/v1/posting/defaults')));
  const pick = (k: string) => defs.find((d) => d.key === k)?.accountCode ?? '';
  return { ctx, id, ids: new Map(), acc: { transit: pick('goods_in_transit'), recv: pick('internal_receivable_goods') || pick('internal_receivable'), pay: pick('internal_payable') } };
}
async function branches(t: T, list: { code: string; group?: string }[]) {
  for (const b of list) {
    const r = await call(t.ctx, 'POST', '/api/v1/branches', { code: b.code, name: `Chi nhánh ${b.code}`, ...(b.group ? { accountingUnitCode: b.group } : {}) });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
  }
  const rows = await db.selectFrom('branches').select(['id', 'code']).where('tenant_id', '=', t.id as never).execute();
  for (const r of rows) t.ids.set(r.code, String(r.id));
}
const putUnit = (t: T, ref: string, unit: string | null, from: string) =>
  sql`SELECT bizcity_put_link_version(${t.id}::bigint, 'internal_unit', ${t.ids.get(ref)}::bigint, ${unit ? t.ids.get(unit) : null}::bigint, ${from}::date)`.execute(db);
const unitAt = async (t: T, code: string, day: string) =>
  (await sql<{ unit: string | null; basis: string }>`SELECT b.code AS unit, r.basis FROM bizcity_internal_unit_at(${t.id}::bigint, ${t.ids.get(code)}::bigint, ${day}::date) r
    LEFT JOIN branches b ON b.id = r.unit_id`.execute(db)).rows[0];
const purchase = (t: T, key: string, branch: string, sku: string, qty: number, amount: number) => call(t.ctx, 'POST', '/api/v1/documents', {
  docType: 'purchase', docKey: key, branchCode: branch, docNo: key, docDate: '2026-11-01', partner: { code: 'NCC-P0' },
  lines: [{ lineKey: '1', sku, qty, amountBeforeTax: amount, taxCode: 'V08', taxAmount: 0 }], totals: { beforeTax: amount, tax: 0, total: amount },
});
const transfer = (t: T, key: string, over: Record<string, unknown>, qty = 10, amount = 0, sku = 'P0A') => call(t.ctx, 'POST', '/api/v1/documents', {
  docType: 'transfer', docKey: key, docNo: key, docDate: '2026-11-10', lines: [{ lineKey: 'l1', sku, qty, amount }], totals: { total: amount }, ...over,
});
const costing = async (t: T) => ok<{ branches: { branchCode: string; status: string; total: number }[]; unresolvedUnits?: { branchCode: string; counterCode: string | null; kind: string; reason: string; date: string; qty: number }[] }>(
  await call(t.ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-11' }));
/** Dòng giá vốn tháng trên hai tài khoản trung gian: chi nhánh × tài khoản × đối tượng → Nợ − Có, cộng mọi bút toán (bản bị đảo + bút toán đảo = 0). */
async function cogsLines(t: T) {
  const r = await sql<{ b: string; a: string; p: string | null; n: string }>`
    SELECT b.code AS b, l.account_code AS a, p.code AS p, sum(l.debit - l.credit)::text AS n
      FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id JOIN branches b ON b.id = l.branch_id LEFT JOIN partners p ON p.id = l.partner_id
     WHERE l.tenant_id = ${t.id}::bigint AND e.doc_type = 'cogs' AND l.account_code IN (${t.acc.transit}, ${t.acc.recv}, ${t.acc.pay})
     GROUP BY 1, 2, 3 HAVING sum(l.debit - l.credit) <> 0 ORDER BY 1, 2, 3`.execute(db);
  return r.rows.map((x) => `${x.b} ${x.a === t.acc.transit ? 'transit' : x.a === t.acc.pay ? 'pay' : 'recv'}${x.p ? ` ${x.p}` : ''} ${Number(x.n)}`);
}
// [2026-12-20 09:02 AM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-19: bên nhận ghi phải trả nội bộ nên hai chiều S-NA1 ↔ S-HT1 tách hai tài khoản, không bù trừ trên phải thu
/** Bốn dòng mong đợi của cặp S-NA1 ↔ S-HT1 (chính sách mapping): nguoc = giá trị chiều S-HT1 → S-NA1; hiệu hai chiều vẫn bằng số của đơn vị L. */
const haiChieu = (l: string[]) => {
  const nguoc = Number(l.find((x) => x.startsWith('S-HT1 recv CN-S-NA1 '))?.split(' ')[3] ?? NaN);
  expect(nguoc).toBeGreaterThan(0);
  return [`S-HT1 recv CN-S-NA1 ${nguoc}`, `S-HT1 pay CN-S-NA1 ${-(A.ht + nguoc)}`, `S-NA1 recv CN-S-HT1 ${A.ht + nguoc}`, `S-NA1 pay CN-S-HT1 ${-nguoc}`];
};
const unresolvedCheck = INVENTORY_DIAGNOSTICS.find((c) => c.code === 'INTERNAL_UNIT_UNRESOLVED')!;
const diag = (t: T) => db.transaction().execute((trx) => unresolvedCheck.run(trx as never, { tenantId: t.id, from: '2026-11-01', to: '2026-11-30' } as never)) as Promise<{ count: number; sample: string[] }>;

const TREE = [{ code: 'T-NA' }, { code: 'T-HT' }, { code: 'S-NA1', group: 'GV-VUNG' }, { code: 'S-HT1', group: 'GV-VUNG' }, { code: 'S-NA2', group: 'GV-RIENG' }, { code: 'S-Y' }, { code: 'S-Z' }, { code: 'S-W' }];
async function seedTree(t: T) {
  await branches(t, TREE);
  for (const [ref, unit] of [['S-NA1', 'T-NA'], ['S-HT1', 'T-HT'], ['S-NA2', 'T-NA']] as const) await putUnit(t, ref, unit, '2026-01-01');
  posted(await purchase(t, `${t.ctx.tenantCode}:NM1`, 'S-NA1', 'P0A', 100, 1_000_000));
  posted(await purchase(t, `${t.ctx.tenantCode}:NM2`, 'S-Y', 'P0A', 10, 100_000));
  posted(await transfer(t, 'P0-X1', { branchCode: 'S-NA1', toBranchCode: 'S-HT1' }));              // T01
  posted(await transfer(t, 'P0-X2', { branchCode: 'S-NA1', toBranchCode: 'S-NA2' }));              // T02
  posted(await transfer(t, 'P0-X3', { branchCode: 'S-Y', toBranchCode: 'S-Z' }, 2));               // T04 hai bên trống
  posted(await transfer(t, 'P0-X6', { branchCode: 'S-NA1', toBranchCode: 'S-W' }, 1));             // T04 một bên trống
  posted(await transfer(t, 'P0-X4', { branchCode: 'S-HT1', toBranchCode: 'S-NA1', docDate: '2026-11-12' }, 3));   // T03 chiều ngược, khác
  posted(await transfer(t, 'P0-X5', { branchCode: 'S-NA2', toBranchCode: 'S-NA1', docDate: '2026-11-12' }, 2));   // T03 chiều ngược, cùng
  // T06: phiếu một đầu, ánh xạ S-HT1 đổi giữa ngày xuất và ngày nhận.
  posted(await transfer(t, 'G6-OUT', { branchCode: 'S-NA1', leg: 'out', toBranchCode: 'S-HT1', docDate: '2026-11-15', extra: { transferGroup: 'G6' } }, 5));
  await putUnit(t, 'S-HT1', 'T-NA', '2026-11-20');
  posted(await transfer(t, 'G6-IN', { branchCode: 'S-HT1', leg: 'in', fromBranchCode: 'S-NA1', docDate: '2026-11-25', extra: { transferGroup: 'G6' } }, 5));
}

let M: T, L: T, R: T;
/** Giá trị theo cặp lấy từ L: ht = S-NA1 ↔ S-HT1 (X1 + G6 − X4), rieng = S-NA1 ↔ S-NA2 (X2 − X5), w = S-NA1 → S-W (X6). */
let A = { ht: 0, rieng: 0, w: 0 };
beforeAll(async () => {
  M = await tenant();
  L = await tenant();
  R = await tenant();
  const set = await call(M.ctx, 'PUT', `/api/v1/settings/values/${KEY}`, { value: 'mapping', validFrom: '2026-01-01', reason: 'P0: tách đơn vị công nợ khỏi nhóm giá vốn (kiểm thử)' });
  expect(set.status, JSON.stringify(set.body)).toBe(200);
  await seedTree(M);
  await seedTree(L);
  await costing(L);
  // Số tiền lấy từ L (bình quân tháng chung nhóm, không tròn): chính sách chỉ đổi TÀI KHOẢN / ĐỐI TƯỢNG, không đổi giá trị.
  const l = await cogsLines(L);
  const amt = (p: string) => Number(l.find((x) => x.startsWith(`${p} `))?.slice(p.length + 1) ?? NaN);
  A = { ht: amt('S-NA1 transit'), rieng: amt('S-NA1 recv CN-S-NA2'), w: amt('S-NA1 recv CN-S-W') };
}, 300_000);
afterAll(async () => {
  for (const t of [M, L, R]) await t?.ctx.app.close();
});

describe('PHASE-048 P0 — đơn vị công nợ nội bộ', () => {
  it('chính sách: M = mapping từ 01/01/2026, L = cost_group (mặc định)', async () => {
    const m = ok<{ value: string }>(await call(M.ctx, 'GET', `/api/v1/settings/values/${KEY}?date=2026-11-10`));
    const l = ok<{ value: string; source: unknown }>(await call(L.ctx, 'GET', `/api/v1/settings/values/${KEY}?date=2026-11-10`));
    expect(m.value).toBe('mapping');
    expect(l).toMatchObject({ value: 'cost_group', source: 'default' });
  });

  it('T04 (phần 1): hai bên trống / một bên trống không bị coi là cùng đơn vị — không định khoản, báo unresolvedUnits có lý do, phép kiểm chặn khoá kỳ', async () => {
    const c = await costing(M);
    expect(c.unresolvedUnits?.map((u) => [u.branchCode, u.kind, u.counterCode, u.reason, u.qty]).sort()).toEqual([
      ['S-NA1', 'transfer_out', 'S-W', 'to_none', -1],
      ['S-W', 'transfer_in', 'S-NA1', 'from_none', 1],
      ['S-Y', 'transfer_out', 'S-Z', 'from_none', -2],
      ['S-Z', 'transfer_in', 'S-Y', 'from_none', 2],
    ]);
    const lines = await cogsLines(M);
    expect(lines.filter((x) => /^S-[YZW] /.test(x) || x.includes('CN-S-W'))).toEqual([]);
    const d = await diag(M);
    expect(d.count).toBe(4);
    expect(d.sample.every((s) => /^(S-[YZ]:2026-11-10:from_none:P0-X3|S-NA1:2026-11-10:to_none:P0-X6|S-W:2026-11-10:from_none:P0-X6)$/.test(s)), JSON.stringify(d.sample)).toBe(true);
    const lock = await call(M.ctx, 'POST', '/api/v1/periods/locks', { year: 2026, month: 11, branchCode: 'S-Y' });
    expect(lock.status, JSON.stringify(lock.body)).toBe(409);
    expect(JSON.stringify(lock.body)).toContain('INTERNAL_UNIT_UNRESOLVED');
  });

  it('T01 + T02 + T03 + T06: M định khoản theo đơn vị công nợ, không theo nhóm giá vốn; phiếu một đầu theo ngày xuất', async () => {
    const lines = await cogsLines(M);
    // Phải thu nội bộ hàng S-NA1 ↔ S-HT1: X1 xuất 100.000 + G6 xuất 50.000 (nhận 25/11, SAU khi S-HT1 sang T-NA, vẫn theo ngày xuất 15/11)
    //   − X4 chiều ngược. Hàng đang chuyển S-NA1 ↔ S-NA2 (cùng T-NA, khác nhóm giá vốn): X2 − X5. Số tiền đúng bằng L (T01: giá trị giữ nguyên).
    expect(A.ht).toBeGreaterThan(0);
    expect(A.rieng).toBeGreaterThan(0);
    expect(A.w).toBeGreaterThan(0);
    expect([...lines].sort()).toEqual([
      ...haiChieu(lines),
      `S-NA1 transit ${A.rieng}`,
      `S-NA2 transit ${-A.rieng}`,
    ].sort());
  });

  it('không bật chính sách: L (cost_group) giữ nguyên cách cũ — cùng nhóm giá vốn là một đơn vị, hai bên trống là một đơn vị', async () => {
    const c = await costing(L);
    expect(c.unresolvedUnits).toBeUndefined();
    const lines = await cogsLines(L);
    // Tính lại L lần hai: không đổi (bản cũ đảo + bản mới).
    // Cách cũ: cùng nhóm giá vốn (kể cả hai bên trống) = hàng đang chuyển; khác nhóm (kể cả nhóm ↔ trống) = phải thu nội bộ.
    expect(lines).toEqual([
      `S-HT1 transit ${-A.ht}`,
      `S-NA1 recv CN-S-NA2 ${A.rieng}`,
      `S-NA1 recv CN-S-W ${A.w}`,
      `S-NA1 transit ${A.ht}`,
      `S-NA2 recv CN-S-NA1 ${-A.rieng}`,
      `S-W recv CN-S-NA1 ${-A.w}`,
      'S-Y transit 20000',
      'S-Z transit -20000',
    ]);
    expect((await diag(L)).count).toBe(0);
  });

  it('T04 (phần 2) + T10: khai ánh xạ rồi tính lại → định khoản đúng một lần, phép kiểm hết lỗi; gửi lại sự việc, tính lại lần nữa không trùng', async () => {
    await putUnit(M, 'S-Y', 'T-HT', '2026-01-01');
    await putUnit(M, 'S-Z', 'T-HT', '2026-01-01');
    await putUnit(M, 'S-W', 'T-NA', '2026-01-01');
    const c = await costing(M);
    expect(c.unresolvedUnits).toBeUndefined();
    const once = await cogsLines(M);
    expect([...once].sort()).toEqual([
      ...haiChieu(once),
      `S-NA1 transit ${A.rieng + A.w}`,
      `S-NA2 transit ${-A.rieng}`,
      `S-W transit ${-A.w}`,
      'S-Y transit 20000',
      'S-Z transit -20000',
    ].sort());
    // T01: giá vốn tháng từng chi nhánh của M bằng L (cùng đầu vào) — chính sách không đổi giá bình quân / giá trị tồn.
    const totals = async (t: T) => (await sql<{ b: string; n: string }>`SELECT b.code AS b, sum(l.debit)::text AS n FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
      JOIN branches b ON b.id = e.branch_id WHERE e.tenant_id = ${t.id}::bigint AND e.doc_type = 'cogs' GROUP BY 1 ORDER BY 1`.execute(db)).rows.map((r) => `${r.b} ${Number(r.n)}`);
    expect(await totals(M)).toEqual(await totals(L));
    // T10: gửi lại đúng sự việc P0-X1 → không thêm sự việc / bút toán.
    const ev = async () => (await sql<{ n: number }>`SELECT count(*)::int AS n FROM ledger_entries WHERE tenant_id = ${M.id}::bigint`.execute(db)).rows[0]!.n;
    const before = await ev();
    const again = await transfer(M, 'P0-X1', { branchCode: 'S-NA1', toBranchCode: 'S-HT1' });
    expect([200, 201], JSON.stringify(again.body)).toContain(again.status);
    expect(await ev()).toBe(before);
    expect((await diag(M)).count).toBe(0);
    await costing(M);
    expect(await cogsLines(M)).toEqual(once);
    const n = await sql<{ n: number }>`SELECT count(*)::int AS n FROM ledger_entries WHERE tenant_id = ${M.id}::bigint AND doc_type = 'cogs' AND status = 'posted' AND NOT is_reversal`.execute(db);
    const br = await sql<{ n: number }>`SELECT count(DISTINCT (event_id, branch_id))::int AS n FROM ledger_entries WHERE tenant_id = ${M.id}::bigint AND doc_type = 'cogs' AND status = 'posted' AND NOT is_reversal`.execute(db);
    expect(n.rows[0]!.n).toBe(br.rows[0]!.n); // [2026-12-21 10:00 AM Nguyễn Văn Thủy] giá vốn trên từng phiếu: một bút toán giá vốn còn hiệu lực mỗi (phiếu, chi nhánh) (đóng góp)
  });

  it('ánh xạ + T04 (trùng hiệu lực) + T09 (khác tenant): thừa kế theo cha tại ngày, vòng lặp, chặn khác tenant, chặn lùi ngày, kiểm kê chỉ đọc', async () => {
    await branches(M, [{ code: 'S-NA1C' }, { code: 'C1' }, { code: 'C2' }]);
    await db.transaction().execute(async (trx) => {
      await sql`SELECT set_config('ketoan.valid_from', '2026-01-01', true)`.execute(trx);
      await sql`UPDATE branches SET unit_parent_id = ${M.ids.get('S-NA1')}::bigint WHERE id = ${M.ids.get('S-NA1C')}::bigint`.execute(trx);
    });
    expect(await unitAt(M, 'S-NA1C', '2026-11-10')).toEqual({ unit: 'T-NA', basis: 'inherited' });
    expect(await unitAt(M, 'S-NA1', '2026-11-10')).toEqual({ unit: 'T-NA', basis: 'direct' });
    // Đổi theo ngày: S-HT1 thuộc T-HT tới 19/11, T-NA từ 20/11.
    expect(await unitAt(M, 'S-HT1', '2026-11-19')).toEqual({ unit: 'T-HT', basis: 'direct' });
    expect(await unitAt(M, 'S-HT1', '2026-11-20')).toEqual({ unit: 'T-NA', basis: 'direct' });
    // Khai rõ "không thuộc đơn vị nào": unmapped, không thừa kế tiếp lên cha.
    await putUnit(M, 'S-NA1C', null, '2026-12-01');
    expect(await unitAt(M, 'S-NA1C', '2026-12-05')).toEqual({ unit: null, basis: 'unmapped' });

    // Vòng lặp trong lịch sử cha (dữ liệu hỏng): trả cycle, không treo.
    let cycle: string | null = null;
    try {
      await sql`SELECT bizcity_put_link_version(${M.id}::bigint, 'unit_parent', ${M.ids.get('C1')}::bigint, ${M.ids.get('C2')}::bigint, '2026-02-01'::date)`.execute(db);
      await sql`SELECT bizcity_put_link_version(${M.id}::bigint, 'unit_parent', ${M.ids.get('C2')}::bigint, ${M.ids.get('C1')}::bigint, '2026-02-01'::date)`.execute(db);
      cycle = (await unitAt(M, 'C1', '2026-11-10'))!.basis;
    } catch (e) {
      cycle = `chặn khi ghi: ${(e as Error).message}`;
    }
    expect(cycle).toMatch(/^(cycle|chặn khi ghi: .+)$/);

    // T09: trỏ đơn vị của tenant khác → chặn.
    await expect(sql`SELECT bizcity_put_link_version(${M.id}::bigint, 'internal_unit', ${M.ids.get('S-Z')}::bigint, ${L.ids.get('T-NA')}::bigint, '2026-12-10'::date)`.execute(db))
      .rejects.toThrow();
    // T04: lùi ngày trước phiên bản mới nhất (trùng hiệu lực) → chặn (giữ lịch sử, không ghi đè).
    await expect(putUnit(M, 'S-HT1', 'T-HT', '2026-11-01')).rejects.toThrow();

    const audit = await sql<{ branch_code: string; unit_code: string | null; unit_basis: string; cost_group: string; findings: string[] }>`
      SELECT branch_code, unit_code, unit_basis, cost_group, findings FROM bizcity_internal_unit_audit(${M.id}::bigint, '2026-11-10'::date)`.execute(db);
    const by = new Map(audit.rows.map((r) => [r.branch_code, r]));
    expect(by.get('S-NA1')).toMatchObject({ unit_code: 'T-NA', unit_basis: 'direct', cost_group: 'GV-VUNG' });
    expect(by.get('S-HT1')).toMatchObject({ unit_code: 'T-HT', unit_basis: 'direct', cost_group: 'GV-VUNG' });
    expect(by.get('S-NA1C')).toMatchObject({ unit_code: 'T-NA', unit_basis: 'inherited' });
    expect(by.get('T-NA')!.findings).toContain('chua-gan:none');
    expect(by.get('T-NA')!.findings).toContain('nhieu-goc');
  });
});

describe('PHASE-048 P0 — T08 đối soát cặp có chiều', () => {
  type D = { unit_code: string; counter_unit_code: string; receivable: number; payable: number; counter_receivable: number; counter_payable: number; net_diff: number; state: string; detail_state: string };
  const detail = async (): Promise<D[]> => (await sql<Record<string, string>>`SELECT * FROM bizcity_internal_pair_detail(${R.id}::bigint, '2026-11-30'::date, 'cost_group')`.execute(db)).rows
    .map((x) => ({ ...x, receivable: Number(x.receivable), payable: Number(x.payable), counter_receivable: Number(x.counter_receivable), counter_payable: Number(x.counter_payable), net_diff: Number(x.net_diff) }) as D);
  const exceptions = async () => (await sql<Record<string, string>>`SELECT link_key, unit_code, counter_unit_code, diff, kind FROM bizcity_internal_pair_exceptions(${R.id}::bigint, '2026-11-30'::date, 'cost_group')`.execute(db)).rows
    .map((x) => `${x.link_key} ${x.unit_code}/${x.counter_unit_code} ${Number(x.diff)} ${x.kind}`);
  const cash = (key: string, from: string, to: string, total: number, over: Record<string, unknown> = {}) => call(R.ctx, 'POST', '/api/v1/documents', {
    docType: 'cash_transfer', docKey: key, docNo: key, branchCode: from, toBranchCode: to, docDate: '2026-11-02', fromMethodCode: 'TM', toMethodCode: 'CK', status: 'received', totals: { total }, ...over,
  });

  beforeAll(async () => {
    await branches(R, [{ code: 'A', group: 'DV-A' }, { code: 'B', group: 'DV-B' }, { code: 'C', group: 'DV-C' }]);
  });

  it('cấp 100 rồi trả lại 100: số thuần hai phía 0 nhưng phải thu / phải trả gộp còn nguyên → matched_open, không matched_settled', async () => {
    posted(await cash('R-1', 'A', 'B', 100_000_000));
    posted(await cash('R-2', 'B', 'A', 100_000_000));
    const [p] = await detail();
    expect(p).toMatchObject({ unit_code: 'DV-A', counter_unit_code: 'DV-B', net_diff: 0, state: 'matched_open', detail_state: 'khop_theo_chung_tu' });
    expect(p!.receivable - p!.payable).toBe(0);
    expect(p!.receivable + p!.payable).toBeGreaterThan(0);
    // Hàm cũ của 0257 (chữ ký giữ nguyên) nay cũng không còn báo "đã tất toán" từ số thuần 0.
    const old = (await sql<{ state: string; balance: string }>`SELECT state, balance::text FROM bizcity_internal_pair_reconciliation(${R.id}::bigint, '2026-11-30'::date)`.execute(db)).rows;
    expect(old).toEqual([{ state: 'matched_open', balance: '0.00' }]);
  });

  it('một phía: A chuyển cho C chưa nhận → one_sided, có ngoại lệ theo chứng từ', async () => {
    posted(await cash('R-3', 'A', 'C', 7_000_000, { status: 'sent' }));
    const ac = (await detail()).find((d) => d.counter_unit_code === 'DV-C')!;
    expect(ac).toMatchObject({ unit_code: 'DV-A', state: 'one_sided', detail_state: 'co_ngoai_le' });
    expect(await exceptions()).toContain('R-3 DV-A/DV-C 7000000 one_sided');
  });

  it('+5 / −5 theo chứng từ: tổng cặp khớp nhưng chi tiết có hai nhóm lệch → co_ngoai_le, không tự kết luận', async () => {
    posted(await purchase(R, 'R-NM', 'A', 'P0R', 10, 1_000_000));
    posted(await transfer(R, 'R-G1-OUT', { branchCode: 'A', leg: 'out', toBranchCode: 'B', docDate: '2026-11-05', extra: { transferGroup: 'R-G1' } }, 1, 100_000, 'P0R'));
    posted(await transfer(R, 'R-G1-IN', { branchCode: 'B', leg: 'in', fromBranchCode: 'A', docDate: '2026-11-06', extra: { transferGroup: 'R-G1' } }, 1, 105_000, 'P0R'));
    posted(await transfer(R, 'R-G2-OUT', { branchCode: 'A', leg: 'out', toBranchCode: 'B', docDate: '2026-11-05', extra: { transferGroup: 'R-G2' } }, 1, 100_000, 'P0R'));
    posted(await transfer(R, 'R-G2-IN', { branchCode: 'B', leg: 'in', fromBranchCode: 'A', docDate: '2026-11-06', extra: { transferGroup: 'R-G2' } }, 1, 95_000, 'P0R'));
    const ab = (await detail()).find((d) => d.counter_unit_code === 'DV-B')!;
    expect(ab).toMatchObject({ net_diff: 0, state: 'matched_open', detail_state: 'co_ngoai_le' });
    const ex = (await exceptions()).filter((x) => x.startsWith('R-G'));
    expect(ex.sort()).toEqual(['R-G1 DV-A/DV-B -5000 mismatch', 'R-G2 DV-A/DV-B 5000 mismatch']);
  });
});
