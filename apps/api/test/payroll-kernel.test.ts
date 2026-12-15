// [2026-12-09 03:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3: test Kernel nhận chứng từ payroll (kiểm ở cửa §4.3, định khoản §5)
/**
 * Bảng lương (docType payroll) qua cửa nạp:
 *   - đơn vị mới có sẵn khoá payroll_* từ gói nền vn-tt99-nen 1.2.0, 334 theo dõi nhân viên (Q044-5) — test chạy trên hệ thống tài khoản mẫu, không nới cờ;
 *   - đối tượng (Q044-9): cơ quan BHXH / công đoàn / thuế ở remitTo, đối tượng tạm ứng ở advancePartnerCode; thiếu thì sổ cái từ chối;
 *   - bút toán: chi phí theo nhóm chi phí, 334 theo từng nhân viên = thực lĩnh, BH / KPCĐ / TNCN đúng số;
 *   - cửa từ chối: thực lĩnh sai (IN-SUM-007), tổng sai (IN-SUM-001), nhân viên lạ / trùng, kỳ khác tháng chứng từ,
 *     bảng thứ hai cùng chi nhánh × kỳ (CONFLICT); thiếu khoá → lỗi định khoản, không đoán tài khoản.
 * Dữ liệu giả, mã nhân viên giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tenantId = '';

const PAYABLE = '33411';
const EXP_ADMIN = '64211';
const EXP_SELLING = '64111';
const BHXH = '33831';
const BHYT = '3384';
const BHTN = '3386';
const KPCD = '3382';
const PIT = '3335';
const ADVANCE = '1411';

const PACK_KEYS = {
  'payroll_payable': PAYABLE, 'payroll_expense_admin': EXP_ADMIN, 'payroll_expense_selling': EXP_SELLING,
  'payroll_ins_bhxh': BHXH, 'payroll_ins_bhyt': BHYT, 'payroll_ins_bhtn': BHTN, 'payroll_kpcd': KPCD, 'payroll_pit': PIT,
  'payroll_advance': ADVANCE,
};
const REMIT = { insurance: 'BHXH-PR', union: 'CD-PR', tax: 'CQT-PR' };

type Line = Record<string, unknown> & { gross: number; net: number; employeeContrib: Record<string, number>; employerContrib: Record<string, number> };

const line1 = (): Line => ({
  lineKey: 'l1', employeeCode: 'NV-PR1', costGroup: 'admin', orgUnitCode: undefined, gross: 20_000_000,
  employeeContrib: { bhxh: 1_600_000, bhyt: 300_000, bhtn: 200_000 }, employerContrib: { bhxh: 3_500_000, bhyt: 600_000, bhtn: 200_000, kpcd: 400_000 },
  pit: 500_000, advance: 0, otherDeductions: [], net: 17_400_000,
});
const line2 = (): Line => ({
  lineKey: 'l2', employeeCode: 'NV-PR2', costGroup: 'selling', gross: 10_000_000,
  employeeContrib: { bhxh: 800_000, bhyt: 150_000, bhtn: 100_000 }, employerContrib: { bhxh: 1_750_000, bhyt: 300_000, bhtn: 100_000, kpcd: 200_000 },
  pit: 0, advance: 0, otherDeductions: [], net: 8_950_000,
});

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
function payrollDoc(no: string, lines: Line[], over: Record<string, unknown> = {}) {
  const gross = sum(lines.map((l) => l.gross));
  const employer = sum(lines.map((l) => sum(Object.values(l.employerContrib))));
  return {
    docType: 'payroll', docKey: `nhan-su:CN01:${no}`, version: 1, branchCode: 'CN01', docNo: no, docDate: '2026-11-30', period: '2026-11',
    description: `Bảng lương ${no}`, lines, remitTo: REMIT,
    totals: { gross, employerContrib: employer, net: sum(lines.map((l) => l.net)), total: gross + employer }, ...over,
  };
}

const send = (doc: unknown) => ctx.app.inject({ method: 'POST', url: '/api/v1/documents', payload: doc as never, headers: { 'x-api-key': ctx.apiKey } });

async function lines(docNo: string) {
  return db.selectFrom('ledger_lines as l').innerJoin('ledger_entries as e', 'e.id', 'l.entry_id')
    .select(['l.account_code', 'l.debit', 'l.credit', 'l.dims', 'l.partner_id', 'e.id as entry_id'])
    .where('l.tenant_id', '=', tenantId).where('e.doc_no', '=', docNo).execute();
}
const net = (rows: Awaited<ReturnType<typeof lines>>, account: string, employee?: string) =>
  sum(rows.filter((r) => r.account_code === account && (!employee || (r.dims as Record<string, string> | null)?.employee === employee)).map((r) => Number(r.debit) - Number(r.credit)));

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
  // Nhân viên có sẵn ở DM04 (bảng lương không tự thêm nhân viên).
  for (const code of ['NV-PR1', 'NV-PR2', 'NV-PR3']) {
    await db.insertInto('dimensions').values({ tenant_id: tenantId, kind: 'employee', code, name: `Nhân viên thử ${code}` }).onConflict((oc) => oc.doNothing()).execute();
  }
  // Đối tượng giả: cơ quan nhận khoản phải nộp và một nhân viên ở danh mục đối tượng (cho tạm ứng).
  for (const [code, kind] of [[REMIT.insurance, 'other'], [REMIT.union, 'other'], [REMIT.tax, 'other'], ['NVDT-PR1', 'employee']] as const) {
    await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Đối tượng thử ${code}`, kind }).execute();
  }
  // Gói nền đã có khoá và cờ — kiểm, không tự khai (đơn vị mới dùng được ngay).
  const defs = (await call(ctx, 'GET', '/api/v1/posting/defaults')).body.data as { key: string; accountCode: string | null }[];
  expect(Object.fromEntries(defs.filter((d) => d.key.startsWith('payroll_')).map((d) => [d.key, d.accountCode]))).toMatchObject(PACK_KEYS);
  const acc = await db.selectFrom('accounts').select(['code', 'track_employee', 'track_partner']).where('tenant_id', '=', tenantId).where('code', 'in', [PAYABLE, BHXH, PIT]).execute();
  expect(Object.fromEntries(acc.map((a) => [a.code, [a.track_employee, a.track_partner]]))).toEqual({ [PAYABLE]: [true, false], [BHXH]: [false, true], [PIT]: [true, true] });
});
afterAll(async () => {
  await ctx.app.close();
});

describe('payroll — định khoản (00-MASTER-PLAN §5)', () => {
  it('chạy thử (dryRun, bước B3): trả bút toán dựng thử, không lưu chứng từ, không ghi sổ', async () => {
    const doc = payrollDoc('BL-00', [line1(), line2()], { period: '2026-04', docDate: '2026-04-30' });
    const dry = await ctx.app.inject({ method: 'POST', url: '/api/v1/documents/submit?dryRun=1', payload: { document: doc } as never, headers: { 'x-api-key': ctx.apiKey } });
    expect(dry.statusCode, dry.body).toBeLessThan(300);
    expect(dry.body).toContain(PAYABLE);
    expect(dry.body).toContain(BHXH);
    expect(await lines('BL-00')).toHaveLength(0);
    const ev = await db.selectFrom('accounting_events').select('id').where('tenant_id', '=', tenantId).where('doc_key', '=', doc.docKey).executeTakeFirst();
    expect(ev).toBeUndefined();
  });

  it('bảng hai người: một bút toán cân; 334 theo nhân viên = thực lĩnh; chi phí theo nhóm; BH, KPCĐ, TNCN đúng số', async () => {
    const res = await send(payrollDoc('BL-01', [line1(), line2()]));
    expect(res.statusCode, res.body).toBeLessThan(300);
    expect(res.json().data).toMatchObject({ status: 'posted' });
    const rows = await lines('BL-01');
    expect(new Set(rows.map((r) => String(r.entry_id))).size).toBe(1);
    expect(sum(rows.map((r) => Number(r.debit)))).toBe(sum(rows.map((r) => Number(r.credit))));
    expect(net(rows, PAYABLE, 'NV-PR1')).toBe(-17_400_000);
    expect(net(rows, PAYABLE, 'NV-PR2')).toBe(-8_950_000);
    expect(net(rows, PAYABLE)).toBe(-26_350_000);
    expect(net(rows, EXP_ADMIN)).toBe(20_000_000 + 4_700_000);
    expect(net(rows, EXP_SELLING)).toBe(10_000_000 + 2_350_000);
    expect(net(rows, BHXH)).toBe(-(1_600_000 + 3_500_000 + 800_000 + 1_750_000));
    expect(net(rows, BHYT)).toBe(-(300_000 + 600_000 + 150_000 + 300_000));
    expect(net(rows, BHTN)).toBe(-(200_000 + 200_000 + 100_000 + 100_000));
    expect(net(rows, KPCD)).toBe(-600_000);
    expect(net(rows, PIT)).toBe(-500_000);
    // Không gắn đối tượng đầu chứng từ (không mặc định Khách lẻ).
    const ev = await db.selectFrom('accounting_events').select(['partner_id', 'doc_type']).where('tenant_id', '=', tenantId).where('doc_key', '=', 'nhan-su:CN01:BL-01').executeTakeFirstOrThrow();
    expect(ev).toMatchObject({ partner_id: null, doc_type: 'payroll' });
    // Q044-9: dòng Có phải nộp mang đối tượng nhận; 334 không mang đối tượng.
    const pid = async (code: string) => String((await db.selectFrom('partners').select('id').where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirstOrThrow()).id);
    const partnerOf = (acc: string) => [...new Set(rows.filter((r) => r.account_code === acc).map((r) => (r.partner_id === null ? null : String(r.partner_id))))];
    for (const a of [BHXH, BHYT, BHTN]) expect(partnerOf(a)).toEqual([await pid(REMIT.insurance)]);
    expect(partnerOf(KPCD)).toEqual([await pid(REMIT.union)]);
    expect(partnerOf(PIT)).toEqual([await pid(REMIT.tax)]);
    expect(partnerOf(PAYABLE)).toEqual([null]);
  });

  it('bảng thứ hai cùng chi nhánh × kỳ → CONFLICT; huỷ bảng cũ (đảo bút toán) rồi nộp được', async () => {
    const dup = await send(payrollDoc('BL-02', [line1()]));
    expect(dup.statusCode, dup.body).toBe(409);
    const cancel = await call(ctx, 'POST', '/api/v1/documents/cancel', { docKey: 'nhan-su:CN01:BL-01', reason: 'Lập lại bảng lương thử' });
    expect(cancel.status, JSON.stringify(cancel.body)).toBeLessThan(300);
    expect(net(await lines('BL-01'), PAYABLE)).toBe(0);
    const again = await send(payrollDoc('BL-02', [line1()]));
    expect(again.statusCode, again.body).toBeLessThan(300);
  });

  it('thiếu khoá payroll_expense_production → lỗi định khoản nêu khoá, không đoán tài khoản', async () => {
    // Gói nền có sẵn khoá này — bỏ ở đơn vị thử để giả cảnh đơn vị chưa khai.
    await db.deleteFrom('posting_defaults').where('tenant_id', '=', tenantId).where('key', '=', 'payroll_expense_production').execute();
    const doc = payrollDoc('BL-03', [{ ...line2(), employeeCode: 'NV-PR3', costGroup: 'production' }], { period: '2026-08', docDate: '2026-08-31' });
    const res = await send(doc);
    expect(res.body).toMatch(/payroll_expense_production/);
    expect(await lines('BL-03')).toHaveLength(0);
  });

  it('tạm ứng trừ lương: Nợ 334 / Có 1411 — chiều nhân viên hai phía, đối tượng tạm ứng ở phía 1411', async () => {
    const l = { ...line1(), advance: 2_000_000, advancePartnerCode: 'NVDT-PR1', net: 15_400_000 };
    const res = await send(payrollDoc('BL-04', [l], { period: '2026-07', docDate: '2026-07-31' }));
    expect(res.statusCode, res.body).toBeLessThan(300);
    expect(res.json().data).toMatchObject({ status: 'posted' });
    const rows = await lines('BL-04');
    expect(net(rows, ADVANCE, 'NV-PR1')).toBe(-2_000_000);
    expect(net(rows, PAYABLE, 'NV-PR1')).toBe(-15_400_000);
    const adv = rows.filter((r) => r.account_code === ADVANCE);
    expect(adv.every((r) => r.partner_id !== null)).toBe(true);
  });

  it('chế độ "chờ duyệt" (mặc định của payroll): bảng lương vào hàng chờ, chưa ghi sổ', async () => {
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { payroll: 'approve' })).status).toBeLessThan(300);
    try {
      const res = await send(payrollDoc('BL-07', [line2()], { period: '2026-03', docDate: '2026-03-31' }));
      expect(res.statusCode, res.body).toBeLessThan(300);
      expect(res.json().data).toMatchObject({ status: 'pending' });
      expect(await lines('BL-07')).toHaveLength(0);
    } finally {
      expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { payroll: 'auto' })).status).toBeLessThan(300);
    }
  });

  it('thiếu đối tượng nhận BH (remitTo) trên tài khoản bắt buộc đối tượng → sổ cái từ chối, không ghi dòng nào', async () => {
    const res = await send(payrollDoc('BL-05', [line2()], { period: '2026-06', docDate: '2026-06-30', remitTo: { tax: REMIT.tax, union: REMIT.union } }));
    expect(res.body).toMatch(new RegExp(`${BHXH} bắt buộc phải chọn đối tượng`));
    expect(await lines('BL-05')).toHaveLength(0);
  });

  it('mã đối tượng không có trong danh mục → từ chối, nêu mã', async () => {
    const res = await send(payrollDoc('BL-06', [line2()], { period: '2026-05', docDate: '2026-05-31', remitTo: { ...REMIT, tax: 'CQT-KHONG-CO' } }));
    expect(res.body).toMatch(/CQT-KHONG-CO/);
    expect(await lines('BL-06')).toHaveLength(0);
  });
});

describe('payroll — kiểm ở cửa (00-MASTER-PLAN §4.3)', () => {
  it('thực lĩnh dòng sai → IN-SUM-007 (tiền kiểm) và cửa từ chối', async () => {
    const doc = payrollDoc('BL-10', [{ ...line1(), net: 17_000_000 }], { period: '2026-10', docDate: '2026-10-31' });
    const pf = await call(ctx, 'POST', '/api/v1/intake/preflight', { document: doc, post: false });
    expect(pf.body.data.findings.map((f: { code: string }) => f.code)).toContain('IN-SUM-007');
    expect((await send(doc)).statusCode).toBe(400);
  });

  it('tổng không khớp cộng dòng → IN-SUM-001', async () => {
    const doc = payrollDoc('BL-11', [line1()], { period: '2026-10', docDate: '2026-10-31' });
    doc.totals.gross += 1;
    const pf = await call(ctx, 'POST', '/api/v1/intake/preflight', { document: doc, post: false });
    expect(pf.body.data.findings.map((f: { code: string }) => f.code)).toContain('IN-SUM-001');
    expect((await send(doc)).statusCode).toBe(400);
  });

  it('nhân viên chưa có ở DM04 → từ chối, không tự thêm', async () => {
    const res = await send(payrollDoc('BL-12', [{ ...line1(), employeeCode: 'NV-KHONG-CO' }], { period: '2026-10', docDate: '2026-10-31' }));
    expect(res.statusCode).toBe(400);
    expect(res.body).toMatch(/NV-KHONG-CO/);
    const emp = await db.selectFrom('dimensions').select('code').where('tenant_id', '=', tenantId).where('kind', '=', 'employee').where('code', '=', 'NV-KHONG-CO').executeTakeFirst();
    expect(emp).toBeUndefined();
  });

  it('một nhân viên hai dòng → từ chối', async () => {
    const res = await send(payrollDoc('BL-13', [line1(), { ...line1(), lineKey: 'l1b' }], { period: '2026-10', docDate: '2026-10-31' }));
    expect(res.statusCode).toBe(400);
    expect(res.body).toMatch(/lặp lại/);
  });

  it('kỳ khác tháng ngày chứng từ → từ chối', async () => {
    const res = await send(payrollDoc('BL-14', [line1()], { period: '2026-09', docDate: '2026-10-31' }));
    expect(res.statusCode).toBe(400);
    expect(res.body).toMatch(/Kỳ lương/);
  });

  it('khuôn chặt: gửi partner / invoice cho bảng lương → từ chối ở L1', async () => {
    const res = await send(payrollDoc('BL-15', [line1()], { period: '2026-10', docDate: '2026-10-31', partner: { code: 'KHACH-LE', name: 'Khách lẻ' } }));
    expect(res.statusCode).toBe(400);
  });
});
