/**
 * Chi lương, tạm ứng lương, nộp BH / KPCĐ / thuế TNCN từ bảng lương (PHASE-044 B5, S044-7).
 *
 * - Mỗi phiếu là một chứng từ manual_journal gửi sổ qua ctx.port(LEDGER).submit, một dòng theo lý do loại journal: cặp Nợ (334 / 338x / 3335)
 *   – Có (tiền mặt / ngân hàng) do kế toán khai ở lý do; lý do mặc định theo cài đặt bizcity.nhan_su.reason_*, người lập chọn lý do khác được
 *   (vd chi tiền mặt / chuyển khoản là hai lý do). Module không viết số tài khoản (D044-6: dùng chứng từ có sẵn, không thêm loại mới).
 * - Tạm ứng lương và chi lương mang `employee` (mã DM04) ở đầu phiếu: Kernel ghi chiều nhân viên lên dòng sổ, 334 theo dõi từng người.
 *   Tạm ứng ghi Nợ 334 (00 §8.1 B5, không dùng 141); bảng lương trừ tạm ứng khi tính (thực lĩnh − tạm ứng = còn phải chi).
 * - Nộp cơ quan mang `partner` = mã cơ quan (cài đặt remit_*), mã phải có sẵn ở danh mục đối tượng (module không tự thêm).
 * - Số phải chi / phải nộp còn lại tính từ bảng lương đã ghi sổ trừ phiếu còn hiệu lực; chi quá → chặn. Chi đủ mọi người → bảng "đã chi lương".
 * - Huỷ phiếu = huỷ chứng từ trong sổ (đảo bút toán), giữ bản ghi (ECP-13).
 */
// [2026-12-11 10:40 AM khanhtd] PHASE-044 — B5 (S044-7): phiếu tạm ứng, chi lương, nộp cơ quan, huỷ phiếu, đối chiếu 334 (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { LEDGER } from '@ketoan/ledger-port';
import { settingText, type SettingName } from './cai-dat.js';
import { REMIT_LABEL, buildPaymentDoc, remitDue, salaryDue, type LineResult, type RemitKind } from './domain/so-sach.js';
import { assertBranch, oneBlock, scopeOf, vnToday } from './service.js';
import { getEmployee, getRun, openRun, postingLines, runLines, setRunState, type RunRow, type Tx } from './store.js';
import { settlementOf } from './store-qt.js';
import {
  advancesOf, cancelPayment, getPayment, insertPayment, listPayments, paidOfRun, partnerExists, setLedgerStatus, toPayment,
  type PaymentKind,
} from './store-chi.js';

const REASON: Record<Exclude<PaymentKind, 'advance' | 'salary'>, SettingName> = {
  bhxh: 'reasonPayBhxh', bhyt: 'reasonPayBhyt', bhtn: 'reasonPayBhtn', kpcd: 'reasonPayKpcd', pit: 'reasonPayPit',
};
const REMIT: Record<RemitKind, SettingName> = { bhxh: 'remitInsurance', bhyt: 'remitInsurance', bhtn: 'remitInsurance', kpcd: 'remitUnion', pit: 'remitTax' };

const c = (n: number) => Math.round(n * 100);
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Lý do của phiếu: người lập chọn, không thì theo cài đặt; không có → chặn (không đoán lý do). */
function reasonOf(picked: string | undefined, fromSettings: string | null, what: string, setting: SettingName) {
  const r = picked?.trim() || fromSettings;
  if (!r) throw oneBlock('reasonCode', 'NS_CHI_REASON_MISSING', `Chưa chọn lý do chi cho "${what}" và chưa khai lý do mặc định (cài đặt ${setting}) — lý do loại journal Nợ phải trả / Có tiền, khai ở Lý do – tài khoản (ACC18)`);
  return r;
}

type PaymentDoc = ReturnType<typeof buildPaymentDoc>;
type Pending = { id: string; doc: PaymentDoc };

/**
 * Gửi các phiếu đã lưu vào sổ rồi ghi trạng thái sổ lên phiếu. Gọi sổ đứng NGOÀI ctx.data.module (vai trò CSDL của module không đọc được bảng
 * nhân mà trigger sổ cần) nhưng cùng giao dịch của runtime: sổ từ chối thì cả action huỷ, phiếu không còn (mẫu modules/phieu-ban/api/order-service.ts).
 */
// [2026-12-11 02:45 PM khanhtd] PHASE-044 — B5: tách gọi sổ ra ngoài ctx.data.module (đóng góp)
async function post(ctx: ActionContext, pending: readonly Pending[]) {
  const done: { id: string; status: string }[] = [];
  for (const p of pending) {
    const res = await ctx.port(LEDGER).submit(p.doc);
    if (res.status === 'error') {
      throw Errors.validation(`Sổ không nhận phiếu: ${res.error?.message ?? 'lỗi định khoản'} — kiểm lý do chi ở Lý do – tài khoản (ACC18) và cài đặt NSU09`,
        { findings: [{ code: res.error?.code ?? 'NS_CHI_REJECTED', title: res.error?.message ?? 'Sổ không nhận phiếu', level: 'block' }] });
    }
    done.push({ id: p.id, status: res.status });
  }
  return done;
}

// ── Tạm ứng lương ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type AdvanceInput = { employeeId: string; period: string; payDate: string; amount: number; reasonCode?: string; note?: string };

export async function chiTamUng(ctx: ActionContext, i: AdvanceInput) {
  const reason = reasonOf(i.reasonCode, await settingText(ctx, 'reasonSalaryPayment'), 'tạm ứng lương', 'reasonSalaryPayment');
  const pending = await ctx.data.module(async (tx): Promise<Pending> => {
    const emp = await getEmployee(tx, i.employeeId, true);
    if (!emp) throw Errors.notFound(`hồ sơ nhân viên ${i.employeeId}`);
    assertBranch(ctx, emp.branch_code);
    if (!emp.is_active) throw oneBlock('employeeId', 'NS_CHI_EMPLOYEE_INACTIVE', `Nhân viên ${emp.code} đang ngừng dùng`);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(i.period)) throw oneBlock('period', 'NS_BL_PERIOD', 'Kỳ lương không đúng dạng YYYY-MM');
    if (!isDay(i.payDate)) throw oneBlock('payDate', 'NS_CHI_DATE', 'Ngày chi không đúng dạng YYYY-MM-DD');
    const run = await openRun(tx, i.period, emp.branch_code);
    if (run) {
      const head = await getRun(tx, run.id);
      if (head && head.status !== 'draft') {
        throw oneBlock('period', 'NS_CHI_RUN_LOCKED', `Bảng lương kỳ ${i.period} của ${emp.branch_code} đã gửi duyệt / ghi sổ — tạm ứng mới thuộc kỳ sau, hoặc trả bảng về nháp`);
      }
    }
    const { id, docKey } = await insertPayment(tx, ctx.tenant.id, {
      kind: 'advance', period: i.period, branchCode: emp.branch_code, runId: null, employeeId: emp.id, partnerCode: null,
      reasonCode: reason, payDate: i.payDate, amount: i.amount, note: (i.note ?? '').trim(), docNo: `TU-${i.period}`,
    }, ctx.actor.id);
    const p = (await getPayment(tx, id))!;
    return { id, doc: buildPaymentDoc({
      docKey, docNo: p.doc_no, branchCode: emp.branch_code, payDate: i.payDate, reasonCode: reason, amount: i.amount,
      description: `Tạm ứng lương kỳ ${i.period} — ${emp.code}`, employee: { code: emp.code, name: emp.full_name },
    }) };
  });
  const [done] = await post(ctx, [pending]);
  return ctx.data.module(async (tx) => {
    await setLedgerStatus(tx, done!.id, done!.status);
    return toPayment((await getPayment(tx, done!.id))!);
  });
}

// ── Bảng lương: còn phải chi / phải nộp ──────────────────────────────────────────────────────────────────────────────────────────

type Due = {
  salary: { employeeId: string; employeeCode: string; net: number; manualAdvance: number; recordedAdvance: number; settlement: number; paid: number; due: number }[];
  remit: { kind: RemitKind; label: string; total: number; paid: number; due: number }[];
};

async function dueOf(tx: Tx, run: RunRow): Promise<Due> {
  const lines = await postingLines(tx, run.id);
  // Tạm ứng lương chỉ trừ vào bảng lương tháng; đợt thưởng (B8) không trừ tạm ứng
  const adv = run.kind === 'salary' ? await advancesOf(tx, run.period, run.branch_code) : new Map<string, number>();
  // [2026-12-13 05:50 PM khanhtd] PHASE-044 — B9: quyết toán thuế năm đã ghi sổ bù trừ vào bảng lương tháng kỳ bù trừ (đóng góp)
  // Thiếu (dương) trừ vào số còn phải chi, thừa (âm) cộng vào; thuế phải nộp của bảng cộng thêm số thiếu / bớt số thừa (cùng 3335).
  const settle = run.kind === 'salary' ? await settlementOf(tx, run.period, run.branch_code) : new Map<string, number>();
  const paid = await paidOfRun(tx, run.id);
  const paidSalary = new Map(paid.filter((p) => p.kind === 'salary').map((p) => [p.employee_id!, p.total]));
  const manual = new Map((await runLines(tx, run.id)).map((l) => [l.employee_id, Number((l.inputs as { advance?: number }).advance ?? 0)]));
  const salary = lines.map((l) => {
    const net = Number(l.net);
    const ma = manual.get(l.employee_id) ?? 0;
    const ra = adv.get(l.employee_id) ?? 0;
    const pd = paidSalary.get(l.employee_id) ?? 0;
    const st = settle.get(l.employee_id) ?? 0;
    return { employeeId: l.employee_id, employeeCode: l.employee_code, net, manualAdvance: ma, recordedAdvance: ra, settlement: st, paid: pd, due: salaryDue(net, ma, ra + st, pd) };
  });
  const totals = remitDue(lines.map((l) => l.result as unknown as LineResult));
  const inRun = new Set(lines.map((l) => l.employee_id));
  totals.pit = (c(totals.pit) + [...settle.entries()].filter(([e]) => inRun.has(e)).reduce((a, [, d]) => a + c(d), 0)) / 100;
  const remit = (Object.keys(totals) as RemitKind[]).map((k) => {
    const p = paid.filter((x) => x.kind === k).reduce((a, x) => a + x.total, 0);
    return { kind: k, label: REMIT_LABEL[k], total: totals[k], paid: p, due: (c(totals[k]) - c(p)) / 100 };
  });
  return { salary, remit };
}

async function postedRun(ctx: ActionContext, tx: Tx, runId: string, lock = false): Promise<RunRow> {
  const run = await getRun(tx, runId, lock);
  if (!run) throw Errors.notFound(`bảng lương ${runId}`);
  assertBranch(ctx, run.branch_code);
  if (run.status !== 'posted' && run.status !== 'paid') {
    throw Errors.conflict(`Bảng lương kỳ ${run.period} chưa ghi sổ — ghi sổ bảng lương rồi mới chi / nộp`, { cause: 'state', status: run.status });
  }
  return run;
}

export async function conPhaiChi(ctx: ActionContext, runId: string) {
  return ctx.data.module(async (tx) => {
    const run = await getRun(tx, runId);
    if (!run) throw Errors.notFound(`bảng lương ${runId}`);
    assertBranch(ctx, run.branch_code);
    const payments = (await listPayments(tx, { runId, branches: null, all: true })).map(toPayment);
    return { runId, period: run.period, branchCode: run.branch_code, status: run.status, ...(await dueOf(tx, run)), payments };
  });
}

/** Đổi trạng thái bảng theo số còn phải chi lương: hết → paid; còn → posted. */
async function syncPaid(tx: Tx, run: RunRow, actor: string) {
  const fresh = (await getRun(tx, run.id))!;
  const left = (await dueOf(tx, fresh)).salary.some((s) => c(s.due) > 0);
  const want = left ? 'posted' : 'paid';
  if (fresh.status !== want) await setRunState(tx, fresh.id, fresh.row_version, ['posted', 'paid'], { status: want }, actor);
}

// ── Chi lương ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type SalaryInput = { runId: string; payDate: string; reasonCode?: string; employeeIds?: string[]; note?: string };

/** Chi lương cho các nhân viên chọn (mặc định: mọi người còn phải chi), mỗi người một phiếu đúng số còn phải chi. */
export async function chiLuong(ctx: ActionContext, i: SalaryInput) {
  const reason = reasonOf(i.reasonCode, await settingText(ctx, 'reasonSalaryPayment'), 'chi lương', 'reasonSalaryPayment');
  const { run, pending } = await ctx.data.module(async (tx) => {
    const run = await postedRun(ctx, tx, i.runId, true);
    if (!isDay(i.payDate)) throw oneBlock('payDate', 'NS_CHI_DATE', 'Ngày chi không đúng dạng YYYY-MM-DD');
    const due = (await dueOf(tx, run)).salary;
    const want = i.employeeIds?.length ? new Set(i.employeeIds) : null;
    if (want) {
      const stray = [...want].find((id) => !due.some((d) => d.employeeId === id));
      if (stray) throw oneBlock('employeeIds', 'NS_BL_LINE_UNKNOWN', `Nhân viên ${stray} không có trong bảng lương này`);
    }
    const pick = due.filter((d) => (!want || want.has(d.employeeId)));
    const over = pick.find((d) => c(d.due) < 0);
    if (over) throw oneBlock('employeeIds', 'NS_CHI_OVERPAID', `${over.employeeCode}: đã chi / tạm ứng vượt thực lĩnh ${-over.due} — huỷ phiếu thừa hoặc thu lại`);
    const todo = pick.filter((d) => c(d.due) > 0);
    if (!todo.length) throw oneBlock('employeeIds', 'NS_CHI_NOTHING', 'Không còn ai phải chi lương trong bảng này');
    const pending: Pending[] = [];
    for (const d of todo) {
      const emp = (await getEmployee(tx, d.employeeId))!;
      const { id, docKey } = await insertPayment(tx, ctx.tenant.id, {
        kind: 'salary', period: run.period, branchCode: run.branch_code, runId: run.id, employeeId: d.employeeId, partnerCode: null,
        reasonCode: reason, payDate: i.payDate, amount: d.due, note: (i.note ?? '').trim(), docNo: `CL-${run.period}`,
      }, ctx.actor.id);
      const p = (await getPayment(tx, id))!;
      pending.push({ id, doc: buildPaymentDoc({
        docKey, docNo: p.doc_no, branchCode: run.branch_code, payDate: i.payDate, reasonCode: reason, amount: d.due,
        description: `Chi lương kỳ ${run.period} — ${emp.code}`, employee: { code: emp.code, name: emp.full_name },
      }) });
    }
    return { run, pending };
  });
  const done = await post(ctx, pending);
  return ctx.data.module(async (tx) => {
    const out = [];
    for (const d of done) {
      await setLedgerStatus(tx, d.id, d.status);
      out.push(toPayment((await getPayment(tx, d.id))!));
    }
    await syncPaid(tx, run, ctx.actor.id);
    return { payments: out, count: out.length };
  });
}

// ── Nộp BH / KPCĐ / thuế ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export type RemitInput = { runId: string; kind: RemitKind; payDate: string; reasonCode?: string; amount?: number; note?: string };

export async function nopCoQuan(ctx: ActionContext, i: RemitInput) {
  const reason = reasonOf(i.reasonCode, await settingText(ctx, REASON[i.kind]), REMIT_LABEL[i.kind], REASON[i.kind]);
  const partner = await settingText(ctx, REMIT[i.kind]);
  const pending = await ctx.data.module(async (tx): Promise<Pending> => {
    const run = await postedRun(ctx, tx, i.runId, true);
    if (!partner) throw oneBlock('kind', 'NS_CHI_REMIT_MISSING', `Chưa khai mã cơ quan nhận cho "${REMIT_LABEL[i.kind]}" — vào Cài đặt nhân sự – lương (NSU09)`);
    if (!(await partnerExists(tx, partner))) throw oneBlock('kind', 'NS_CHI_REMIT_UNKNOWN', `Mã đối tượng ${partner} chưa có (hoặc ngừng dùng) ở danh mục đối tượng — thêm ở danh mục trước`);
    if (!isDay(i.payDate)) throw oneBlock('payDate', 'NS_CHI_DATE', 'Ngày nộp không đúng dạng YYYY-MM-DD');
    const row = (await dueOf(tx, run)).remit.find((r) => r.kind === i.kind)!;
    const amount = i.amount ?? row.due;
    if (!(amount > 0)) throw oneBlock('amount', 'NS_CHI_NOTHING', `${REMIT_LABEL[i.kind]}: không còn số phải nộp của bảng này`);
    if (c(amount) > c(row.due)) throw oneBlock('amount', 'NS_CHI_OVERPAID', `${REMIT_LABEL[i.kind]}: nộp ${amount} vượt số còn phải nộp ${row.due}`);
    const { id, docKey } = await insertPayment(tx, ctx.tenant.id, {
      kind: i.kind, period: run.period, branchCode: run.branch_code, runId: run.id, employeeId: null, partnerCode: partner,
      reasonCode: reason, payDate: i.payDate, amount, note: (i.note ?? '').trim(), docNo: `NOP-${i.kind.toUpperCase()}-${run.period}`,
    }, ctx.actor.id);
    const p = (await getPayment(tx, id))!;
    return { id, doc: buildPaymentDoc({
      docKey, docNo: p.doc_no, branchCode: run.branch_code, payDate: i.payDate, reasonCode: reason, amount,
      description: `${REMIT_LABEL[i.kind]} kỳ ${run.period} — chi nhánh ${run.branch_code}`, partnerCode: partner,
    }) };
  });
  const [done] = await post(ctx, [pending]);
  return ctx.data.module(async (tx) => {
    await setLedgerStatus(tx, done!.id, done!.status);
    return toPayment((await getPayment(tx, done!.id))!);
  });
}

// ── Danh sách, huỷ ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dsPhieuChi(ctx: ActionContext, i: { runId?: string; period?: string; kind?: PaymentKind; employeeId?: string; all?: boolean; branchCodes?: string }) {
  const asked = i.branchCodes ? i.branchCodes.split(',').map((s) => s.trim()).filter(Boolean) : null;
  return ctx.data.module(async (tx) => {
    const items = (await listPayments(tx, { ...i, branches: scopeOf(ctx, asked) })).map(toPayment);
    return { items, count: items.length };
  });
}

export async function huyPhieuChi(ctx: ActionContext, i: { id: string; reason: string }) {
  const p = await ctx.data.module(async (tx) => {
    const p = await getPayment(tx, i.id, true);
    if (!p) throw Errors.notFound(`phiếu chi ${i.id}`);
    assertBranch(ctx, p.branch_code);
    if (p.status !== 'active') throw Errors.conflict('Phiếu đã huỷ', { cause: 'state' });
    if (p.kind === 'advance') {
      const open = await openRun(tx, p.period, p.branch_code);
      const head = open ? await getRun(tx, open.id) : null;
      if (head && head.status !== 'draft') throw oneBlock('id', 'NS_CHI_RUN_LOCKED', `Bảng lương kỳ ${p.period} đã gửi duyệt / ghi sổ và đã trừ tạm ứng này — trả bảng về nháp trước`);
    }
    return p;
  });
  const res = await ctx.port(LEDGER).cancel(p.doc_key, i.reason);
  return ctx.data.module(async (tx) => {
    await cancelPayment(tx, p.id, i.reason, res.cancelled ? 'cancelled' : res.requested ? 'cancel_requested' : p.ledger_status, ctx.actor.id);
    if (p.run_id && p.kind === 'salary') await syncPaid(tx, (await getRun(tx, p.run_id, true))!, ctx.actor.id);
    return toPayment((await getPayment(tx, p.id))!);
  });
}

/**
 * Đối chiếu: số còn phải trả từng người theo module; kèm số dư sổ theo chiều nhân viên khi người xem nhập tài khoản phải trả người lao động
 * (ctx.port(LEDGER).query — module không tự biết số tài khoản, người dùng chọn tài khoản để đối chiếu).
 */
export async function doiChieu334(ctx: ActionContext, i: { runId: string; account?: string }) {
  const data = await conPhaiChi(ctx, i.runId);
  if (!i.account) return { ...data, ledger: null };
  const to = vnToday();
  const ledger: Record<string, number> = {};
  for (const s of data.salary) {
    const rows = await ctx.port(LEDGER).query({ to, accounts: [i.account], branchCodes: [data.branchCode], dimension: { employee: s.employeeCode }, groupBy: ['account'] });
    ledger[s.employeeCode] = -rows.reduce((a, r) => a + r.closing, 0); // tài khoản phải trả: số dư Có dương
  }
  return { ...data, ledger, account: i.account, matched: data.salary.every((s) => c(ledger[s.employeeCode] ?? 0) === c(s.due)) };
}
