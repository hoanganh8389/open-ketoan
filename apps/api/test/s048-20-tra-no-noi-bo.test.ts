// [2026-12-24 05:10 AM Nguyễn Văn Thủy] S048-20 — trả nợ nội bộ ở phiếu chuyển tiền (internalPurpose = settlement), L3-01 bù trừ có biên bản: ca L3-C01, UAT52 (đóng góp)
// [2026-12-26 05:15 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * PHASE-048 · 24 §2 (phương án A, chốt 20/12): phiếu chuyển tiền giữa hai đơn vị công nợ khác nhau
 *   - không gửi internalPurpose / 'funding' = cấp tiền:  bên chuyển Nợ 13681 / Có tiền;  bên nhận Nợ tiền / Có 33681  (như cũ)
 *   - 'settlement' = trả nợ nội bộ đang có:              bên chuyển Nợ 33681 / Có tiền;  bên nhận Nợ tiền / Có 13681
 * Lý do trên chứng từ vẫn không đổi tài khoản (nghiệp vụ 24 §4, test cash-internal).
 * Bù trừ hai chiều (L3-01, M10 vùng 3): không tự cấn trừ; chỉ lập khi có số biên bản bù trừ.
 *
 * Dữ liệu giả lập (tên chỉ để dễ đọc): HO, NA, HT ba nhóm giá vốn DV-HO, DV-NA, DV-HT (chính sách mặc định cost_group);
 * CN01 và CN09 không gán nhóm → cùng đơn vị.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { unresolvedMessage } from '@ketoan/kernel/modules/posting/internal-unit';
import { call, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';

const M = 1_000_000;
let ctx: TestCtx;
let tenantId: string;
let acc: Record<string, string>;

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  for (const [code, group] of [['HO', 'DV-HO'], ['NA', 'DV-NA'], ['HT', 'DV-HT'], ['PT', 'DV-PT'], ['CN09', '']] as const) {
    const r = await call(ctx, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}`, ...(group ? { accountingUnitCode: group } : {}) });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
  }
  acc = Object.fromEntries((await sql<{ key: string; a: string }>`SELECT key, account_code AS a FROM posting_defaults WHERE tenant_id = ${tenantId}::bigint AND account_code <> ''`.execute(db)).rows.map((r) => [r.key, r.a]));
}, 120_000);
afterAll(async () => { await ctx.app.close(); });

const cash = async (key: string, from: string, to: string, total: number, over: Record<string, unknown> = {}) => {
  const r = await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'cash_transfer', docKey: key, docNo: key, branchCode: from, toBranchCode: to, docDate: '2026-11-05', fromMethodCode: 'TM', toMethodCode: 'TM', status: 'received', totals: { total }, ...over,
  });
  expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted');
  return r.body.data;
};

/** Dòng sổ còn hiệu lực của chứng từ: "chi nhánh tài khoản[đối tượng] Nợ/Có số tiền". */
async function lines(key: string) {
  const res = await sql<{ branch: string; account: string; partner: string | null; debit: string; credit: string }>`
    SELECT br.code AS branch, l.account_code AS account, p.code AS partner, l.debit, l.credit
      FROM accounting_events d JOIN ledger_entries e ON e.event_id = d.id
      JOIN ledger_lines l ON l.entry_id = e.id
      JOIN branches br ON br.id = e.branch_id LEFT JOIN partners p ON p.id = l.partner_id
     WHERE d.tenant_id = ${tenantId} AND d.doc_key = ${key} AND e.status = 'posted' AND NOT e.is_reversal
     ORDER BY br.code, l.line_no`.execute(db);
  return res.rows.map((r) => `${r.branch} ${r.account}${r.partner ? `[${r.partner}]` : ''} ${Number(r.debit) ? `Nợ ${Number(r.debit)}` : `Có ${Number(r.credit)}`}`);
}
/** Mỗi chi nhánh: tổng Nợ − tổng Có của cả sổ (phải bằng 0). */
async function lechTheoChiNhanh() {
  const r = await sql<{ branch: string; d: string }>`SELECT br.code AS branch, SUM(l.debit - l.credit)::text AS d FROM ledger_lines l JOIN branches br ON br.id = l.branch_id
    WHERE l.tenant_id = ${tenantId} GROUP BY br.code`.execute(db);
  return Object.fromEntries(r.rows.map((x) => [x.branch, Number(x.d)]));
}
const pairs = async (to = '2026-11-30') => {
  const r = await call(ctx, 'GET', `/api/v1/reports/internal-pairs?to=${to}`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data;
};
const row = (d: any, a: string, b: string) => d.rows.find((x: any) => x.unitCode === a && x.counterUnitCode === b) ?? d.rows.find((x: any) => x.unitCode === b && x.counterUnitCode === a);
const detail = async (unit: string, counter: string, to = '2026-11-30') => {
  const r = await call(ctx, 'GET', `/api/v1/reports/internal-pairs/detail?to=${to}&unit=${unit}&counter=${counter}`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data;
};
const chieu = (d: any, creditor: string, debtor: string) => d.directions.find((x: any) => x.creditor === creditor && x.debtor === debtor);

describe('S048-20 — trả nợ nội bộ ở phiếu chuyển tiền', () => {
  it('L3-C01 Nợ 100 triệu, trả 40 triệu: chiều đó còn 60 triệu, chiều ngược lại không đổi, sổ hai bên cân', async () => {
    await cash('C01-CAP', 'HO', 'NA', 100 * M); // HO cấp NA 100 (không gửi mục đích = cấp vốn)
    await cash('C01-NGUOC', 'NA', 'HO', 30 * M, { internalPurpose: 'funding' }); // chiều ngược: NA cấp HO 30
    await cash('C01-TRA', 'NA', 'HO', 40 * M, { internalPurpose: 'settlement' }); // NA trả HO 40 trong khoản 100
    expect(await lines('C01-CAP')).toEqual([`HO ${acc.internal_receivable}[CN-NA] Nợ ${100 * M}`, `HO 1111 Có ${100 * M}`, `NA 1111 Nợ ${100 * M}`, `NA ${acc.internal_payable}[CN-HO] Có ${100 * M}`]);
    expect(await lines('C01-TRA')).toEqual([`HO 1111 Nợ ${40 * M}`, `HO ${acc.internal_receivable}[CN-NA] Có ${40 * M}`, `NA ${acc.internal_payable}[CN-HO] Nợ ${40 * M}`, `NA 1111 Có ${40 * M}`]);
    const ct = await detail('DV-HO', 'DV-NA');
    expect(chieu(ct, 'DV-HO', 'DV-NA')).toMatchObject({ gross: 100 * M, settled: 40 * M, remaining: 60 * M, counterRemaining: 60 * M, diff: 0 });
    expect(chieu(ct, 'DV-NA', 'DV-HO')).toMatchObject({ gross: 30 * M, settled: 0, remaining: 30 * M, counterRemaining: 30 * M, diff: 0 });
    expect(row(await pairs(), 'DV-HO', 'DV-NA')).toMatchObject({ status: 'khop_con_mo', exceptionCount: 0 });
    const lech = await lechTheoChiNhanh();
    expect(lech.HO).toBe(0);
    expect(lech.NA).toBe(0);
  });

  it('trả nợ trong cùng đơn vị: mục đích không đổi tài khoản, vẫn qua tiền đang chuyển', async () => {
    await cash('C01-CUNG', 'CN01', 'CN09', 5 * M, { internalPurpose: 'settlement' });
    expect(await lines('C01-CUNG')).toEqual([`CN01 ${acc.cash_in_transit}[CN-CN09] Nợ ${5 * M}`, `CN01 1111 Có ${5 * M}`, `CN09 1111 Nợ ${5 * M}`, `CN09 ${acc.cash_in_transit}[CN-CN01] Có ${5 * M}`]);
  });

  it('trả nợ khi bên nhận chưa nhận tiền: chỉ ghi bên trả, bên nhận ghi khi xác nhận', async () => {
    await cash('C01-SENT', 'PT', 'HO', 2 * M, { internalPurpose: 'settlement', status: 'sent' });
    expect(await lines('C01-SENT')).toEqual([`PT ${acc.internal_payable}[CN-HO] Nợ ${2 * M}`, `PT 1111 Có ${2 * M}`]);
  });

  it('câu lỗi thiếu ánh xạ đơn vị công nợ chỉ sang TI16, không còn DM02 (Q4b)', () => {
    const base = { state: 'unresolved' as const, policy: 'mapping' as const, policyVersion: 1, fromUnit: null, toUnit: null, mappingVersions: [null, null] as [null, null], date: '2026-11-05' };
    expect(unresolvedMessage({ ...base, reason: 'to_unmapped' }, 'NA1', 'HT1')).toMatch(/TI16/);
    expect(unresolvedMessage({ ...base, reason: 'to_unmapped' }, 'NA1', 'HT1')).not.toMatch(/DM02/);
  });
});

describe('L3-01 — trả nợ, bù trừ nội bộ (phần ghi của BL-02)', () => {
  const BT = '/api/v1/ke-toan/cong-no-noi-bo/bu-tru';
  it('UAT52 Trả 40 triệu cho một chiều: còn 60 và 100. Bù trừ không có biên bản bị từ chối.', async () => {
    await cash('U52-1', 'HO', 'HT', 100 * M); // HO cấp HT 100
    await cash('U52-2', 'HT', 'HO', 100 * M); // HT cấp HO 100
    await cash('U52-TRA', 'HT', 'HO', 40 * M, { internalPurpose: 'settlement' }); // HT trả HO 40 → chiều HO thu HT còn 60
    let ct = await detail('DV-HO', 'DV-HT');
    expect(chieu(ct, 'DV-HO', 'DV-HT')).toMatchObject({ remaining: 60 * M, counterRemaining: 60 * M });
    expect(chieu(ct, 'DV-HT', 'DV-HO')).toMatchObject({ remaining: 100 * M, counterRemaining: 100 * M });
    // không tự cấn trừ: số thuần 40 nhưng hai chiều vẫn mở
    expect(row(await pairs(), 'DV-HO', 'DV-HT')).toMatchObject({ status: 'khop_con_mo', offset: 0 });

    const body = { branchCode: 'HO', counterBranchCode: 'HT', amount: 60 * M, docDate: '2026-11-25' };
    const thieu = await call(ctx, 'POST', BT, body);
    expect(thieu.status, JSON.stringify(thieu.body)).toBe(400);
    expect(JSON.stringify(thieu.body)).toMatch(/biên bản/);
    const trong = await call(ctx, 'POST', BT, { ...body, minutesNo: '   ' });
    expect(trong.status, JSON.stringify(trong.body)).toBe(400);
    // vượt phần còn mở của một chiều cũng bị từ chối
    const vuot = await call(ctx, 'POST', BT, { ...body, amount: 70 * M, minutesNo: 'BB-01/2026' });
    expect(vuot.status, JSON.stringify(vuot.body)).toBe(400);
    // nhân viên kế toán không có quyền bù trừ
    const kt = await nguoiViTri(ctx, 'vitri_ke_toan_cong_no'); // KTTH nền có ke-toan:internal-offset-create — thử bằng vị trí kế toán không giữ quyền này
    expect((await call(kt, 'POST', BT, { ...body, minutesNo: 'BB-01/2026' })).status).toBe(403);

    const ok = await call(ctx, 'POST', BT, { ...body, minutesNo: 'BB-01/2026' });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.data.vouchers).toHaveLength(2);
    ct = await detail('DV-HO', 'DV-HT');
    expect(chieu(ct, 'DV-HO', 'DV-HT')).toMatchObject({ remaining: 0, counterRemaining: 0 });
    expect(chieu(ct, 'DV-HT', 'DV-HO')).toMatchObject({ remaining: 40 * M, counterRemaining: 40 * M });
    expect(row(await pairs(), 'DV-HO', 'DV-HT')).toMatchObject({ status: 'khop_con_mo', offset: 60 * M, counterOffset: 60 * M });
    const lech = await lechTheoChiNhanh();
    expect(lech.HO).toBe(0);
    expect(lech.HT).toBe(0);
  });
});
