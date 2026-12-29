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
 * - Chi lương còn lại của bảng chỉ đi qua lệnh chi duyệt hai cấp (G02, api/lenh-chi.ts); phiếu chi lương sinh khi lệnh "đã chuyển".
 * - Huỷ phiếu = huỷ chứng từ trong sổ (đảo bút toán), giữ bản ghi (ECP-13).
 */
// [2026-12-11 10:40 AM khanhtd] PHASE-044 — B5 (S044-7): phiếu tạm ứng, chi lương, nộp cơ quan, huỷ phiếu, đối chiếu 334 (đóng góp)
// [2026-12-16 01:45 PM khanhtd] PHASE-044 — G02 (S044-15): bỏ chi lương trực tiếp — chi lương còn lại chỉ qua lệnh chi; xuất hàm dùng chung cho api/lenh-chi.ts (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { LEDGER } from '@ketoan/ledger-port';
import { advanceMax, bankHold, settingText, type SettingName } from './cai-dat.js';
import { advanceBasis } from './cong-tam-ung.js';
import { advanceCap, bankHoldBlocks, bankHoldUntil, type BankHold } from './domain/tam-ung.js';
import { REMIT_LABEL, buildPaymentDoc, paidByRemit, remitDue, salaryDue, type LineResult, type RemitKind } from './domain/so-sach.js';
import { assertBranch, oneBlock, scopeOf, vnToday } from './service.js';
import { getEmployee, getRun, openRun, postingLines, runLines, setRunState, type EmployeeRow, type RunRow, type Tx } from './store.js';
import { settlementOf } from './store-qt.js';
import {
  advanceOfEmployee, advancesOf, cancelPayment, contractPayOn, getPayment, hasApprovedTermination, insertPayment, listPayments, paidOfRun,
  partnerExists, setLedgerStatus, toPayment, type PaymentKind, type PayMethod,
} from './store-chi.js';
import { orderOfPayment } from './store-lenh-chi.js';
import { remitOfPayment, unitOfBranch } from './store-bh.js';
import { benefitByEmployee } from './store-tt.js';

const REASON: Record<Exclude<PaymentKind, 'advance' | 'salary'>, SettingName> = {
  bhxh: 'reasonPayBhxh', bhyt: 'reasonPayBhyt', bhtn: 'reasonPayBhtn', kpcd: 'reasonPayKpcd', union_fee: 'reasonPayUnionFee', pit: 'reasonPayPit',
};
const REMIT: Record<RemitKind, SettingName> = { bhxh: 'remitInsurance', bhyt: 'remitInsurance', bhtn: 'remitInsurance', kpcd: 'remitUnion', union_fee: 'remitUnionFee', pit: 'remitTax' };

export const c = (n: number) => Math.round(n * 100);
export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Lý do của phiếu: người lập chọn, không thì theo cài đặt; không có → chặn (không đoán lý do). */
export function reasonOf(picked: string | undefined, fromSettings: string | null, what: string, setting: SettingName) {
  const r = picked?.trim() || fromSettings;
  if (!r) throw oneBlock('reasonCode', 'NS_CHI_REASON_MISSING', `Chưa chọn lý do chi cho "${what}" và chưa khai lý do mặc định (cài đặt ${setting}) — lý do loại journal Nợ phải trả / Có tiền, khai ở Lý do – tài khoản (ACC18)`);
  return r;
}

type PaymentDoc = ReturnType<typeof buildPaymentDoc>;
export type Pending = { id: string; doc: PaymentDoc };

/**
 * Gửi các phiếu đã lưu vào sổ rồi ghi trạng thái sổ lên phiếu. Gọi sổ đứng NGOÀI ctx.data.module (vai trò CSDL của module không đọc được bảng
 * nhân mà trigger sổ cần) nhưng cùng giao dịch của runtime: sổ từ chối thì cả action huỷ, phiếu không còn (mẫu modules/phieu-ban/api/order-service.ts).
 */
// [2026-12-11 02:45 PM khanhtd] PHASE-044 — B5: tách gọi sổ ra ngoài ctx.data.module (đóng góp)
export async function post(ctx: ActionContext, pending: readonly Pending[]) {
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

export type AdvanceInput = { employeeId: string; period: string; payDate: string; amount: number; method?: PayMethod; reasonCode?: string; note?: string };
export type AdvanceManyInput = {
  period: string; payDate: string; method?: PayMethod; reasonCode?: string; note?: string; items: { employeeId: string; amount: number }[];
  /** Bảng tạm ứng của một chi nhánh: mọi người phải thuộc chi nhánh này (NS_CHI_ADV_BRANCH). */
  branchCode?: string;
};

export type Finding = { field: string; code: string; title: string; level: 'block' };

/**
 * Kiểm chi chuyển khoản vào số tài khoản trên hồ sơ (G03): thiếu số → NS_CHI_BANK_MISSING; ngày đổi số nằm trong số ngày chặn trước ngày chi →
 * NS_CHI_BANK_HOLD. Tiền mặt (ngoại lệ) không kiểm.
 */
// [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03 (S044-16): chặn chi chuyển khoản khi thiếu số tài khoản / vừa đổi số tài khoản (đóng góp)
export function bankFindings(emp: EmployeeRow, method: PayMethod, payDate: string, hold: BankHold, field: string): Finding[] {
  if (method !== 'bank') return [];
  if (!emp.bank_account?.trim()) {
    return [{ field, code: 'NS_CHI_BANK_MISSING', title: `${emp.code}: chưa có số tài khoản đã duyệt trên hồ sơ — thêm số tài khoản (chờ duyệt) hoặc chi tiền mặt`, level: 'block' }];
  }
  if (bankHoldBlocks(emp.bank_changed_on, payDate, hold)) {
    return [{ field, code: 'NS_CHI_BANK_HOLD', title: `${emp.code}: số tài khoản vừa đổi ngày ${emp.bank_changed_on} — chi chuyển khoản được từ ngày ${bankHoldUntil(emp.bank_changed_on!, hold)} (cài đặt NSU09)`, level: 'block' }];
  }
  return [];
}

export const throwFindings = (f: Finding[], many: string) => {
  if (f.length) throw Errors.validation(f.length === 1 ? f[0]!.title : many, { findings: f });
};

/**
 * Tạm ứng cho một hoặc nhiều người cùng kỳ, cùng ngày chi (G07). Kiểm hết rồi mới ghi: một dòng sai thì không phiếu nào được lập.
 * - Kỳ đã gửi duyệt bảng lương của chi nhánh → NS_CHI_RUN_LOCKED; hồ sơ nghỉ việc đã duyệt → NS_CHI_TERMINATED.
 * - Tạm ứng trong kỳ (đã có + lần này) ≤ công hưởng lương tới ngày chi × đơn giá ngày (NS_CHI_ADV_OVER_WORKED) và ≤ trần mỗi người mỗi kỳ
 *   (cài đặt advance_max, NS_CHI_ADV_OVER_MAX); kỳ chưa có bảng công và chưa nhập công ở bảng lương nháp → NS_CHI_ADV_NO_TIMESHEET; không có hợp đồng hiệu lực ở ngày chi → NS_CHI_ADV_NO_CONTRACT.
 * - Chuyển khoản: kiểm số tài khoản (G03).
 * Mỗi người một phiếu manual_journal (chiều nhân viên ở đầu phiếu) — lõi chưa có chiều nhân viên theo dòng (G01, đề xuất A).
 */
// [2026-12-16 09:32 AM khanhtd] PHASE-044 — G07 (S044-20): tạm ứng nhiều người, chặn vượt công đã làm, chặn người có quyết định nghỉ việc (đóng góp)
async function advance(ctx: ActionContext, i: AdvanceManyInput, single: boolean) {
  const reason = reasonOf(i.reasonCode, await settingText(ctx, 'reasonSalaryPayment'), 'tạm ứng lương', 'reasonSalaryPayment');
  const hold = await bankHold(ctx);
  const max = await advanceMax(ctx);
  const method: PayMethod = i.method ?? 'bank';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(i.period)) throw oneBlock('period', 'NS_BL_PERIOD', 'Kỳ lương không đúng dạng YYYY-MM');
  if (!isDay(i.payDate)) throw oneBlock('payDate', 'NS_CHI_DATE', 'Ngày chi không đúng dạng YYYY-MM-DD');
  if (!i.items.length) throw oneBlock('items', 'NS_CHI_NOTHING', 'Chưa chọn nhân viên tạm ứng');
  const seen = new Set<string>();
  const dup = i.items.find((x) => (seen.has(x.employeeId) ? true : (seen.add(x.employeeId), false)));
  if (dup) throw oneBlock('items', 'NS_CHI_ADV_DUP', `Nhân viên ${dup.employeeId} có hai dòng trong lần tạm ứng — gộp thành một dòng`);

  const pending = await ctx.data.module(async (tx): Promise<Pending[]> => {
    const f: Finding[] = [];
    const rows: { emp: EmployeeRow; amount: number }[] = [];
    const locked = new Map<string, boolean>();
    const worked = new Map<string, Awaited<ReturnType<typeof advanceBasis>>>();
    for (const [k, it] of i.items.entries()) {
      const at = (name: string) => (single ? name : `items[${k}].${name}`);
      const emp = await getEmployee(tx, it.employeeId, true);
      if (!emp) throw Errors.notFound(`hồ sơ nhân viên ${it.employeeId}`);
      assertBranch(ctx, emp.branch_code);
      if (i.branchCode && emp.branch_code !== i.branchCode) {
        f.push({ field: at('employeeId'), code: 'NS_CHI_ADV_BRANCH', title: `${emp.code} thuộc chi nhánh ${emp.branch_code}, không thuộc bảng tạm ứng của ${i.branchCode}`, level: 'block' });
        continue;
      }
      if (!emp.is_active) { f.push({ field: at('employeeId'), code: 'NS_CHI_EMPLOYEE_INACTIVE', title: `Nhân viên ${emp.code} đang ngừng dùng`, level: 'block' }); continue; }
      if (await hasApprovedTermination(tx, emp.id)) {
        f.push({ field: at('employeeId'), code: 'NS_CHI_TERMINATED', title: `${emp.code} có hồ sơ nghỉ việc đã duyệt — không tạm ứng; tiền còn lại trả ở bảng quyết toán nghỉ việc`, level: 'block' });
        continue;
      }
      if (!locked.has(emp.branch_code)) {
        const run = await openRun(tx, i.period, emp.branch_code);
        const head = run ? await getRun(tx, run.id) : null;
        locked.set(emp.branch_code, !!head && head.status !== 'draft');
      }
      if (locked.get(emp.branch_code)) {
        f.push({ field: single ? 'period' : at('employeeId'), code: 'NS_CHI_RUN_LOCKED', title: `Bảng lương kỳ ${i.period} của ${emp.branch_code} đã gửi duyệt / ghi sổ — tạm ứng mới thuộc kỳ sau, hoặc trả bảng về nháp`, level: 'block' });
        continue;
      }
      if (!worked.has(emp.branch_code)) worked.set(emp.branch_code, await advanceBasis(tx, i.period, emp.branch_code, i.payDate, hold.holidays));
      const w = worked.get(emp.branch_code);
      if (!w || (w.manual && !w.byEmp.has(emp.id))) {
        f.push({ field: single ? 'period' : at('employeeId'), code: 'NS_CHI_ADV_NO_TIMESHEET', title: `Kỳ ${i.period} của ${emp.branch_code} chưa có bảng công, chưa nhập công của ${emp.code} — lập bảng công (NSU06), hoặc nhập công ở bảng lương nháp (NSU04) rồi bấm Tính lại`, level: 'block' });
        continue;
      }
      const pay = await contractPayOn(tx, emp.id, i.payDate);
      if (!pay) { f.push({ field: at('employeeId'), code: 'NS_CHI_ADV_NO_CONTRACT', title: `${emp.code} không có hợp đồng đang hiệu lực ngày ${i.payDate}`, level: 'block' }); continue; }
      const days = w.byEmp.get(emp.id) ?? 0;
      const cap = advanceCap({ ...pay, standardDays: w.standardDays, workedDays: days });
      const before = await advanceOfEmployee(tx, emp.id, i.period);
      if (c(before) + c(it.amount) > c(cap)) {
        f.push({ field: at('amount'), code: 'NS_CHI_ADV_OVER_WORKED', level: 'block',
          title: `${emp.code}: tạm ứng ${before ? `${before} đã có + ` : ''}${it.amount} vượt ${cap} (${days} công đã làm tới ${i.payDate} × lương ngày) — còn tạm ứng được ${Math.max(0, (c(cap) - c(before)) / 100)}` });
        continue;
      }
      if (max > 0 && c(before) + c(it.amount) > c(max)) {
        f.push({ field: at('amount'), code: 'NS_CHI_ADV_OVER_MAX', level: 'block',
          title: `${emp.code}: tạm ứng ${before ? `${before} đã có + ` : ''}${it.amount} vượt trần ${max} mỗi người mỗi kỳ (cài đặt NSU09) — còn tạm ứng được ${Math.max(0, (c(max) - c(before)) / 100)}` });
        continue;
      }
      f.push(...bankFindings(emp, method, i.payDate, hold, at('employeeId')));
      rows.push({ emp, amount: it.amount });
    }
    throwFindings(f, `Có ${f.length} dòng tạm ứng chưa đúng — xem từng dòng được đánh dấu`);
    const out: Pending[] = [];
    for (const { emp, amount } of rows) {
      const { id, docKey } = await insertPayment(tx, ctx.tenant.id, {
        kind: 'advance', period: i.period, branchCode: emp.branch_code, runId: null, employeeId: emp.id, partnerCode: null,
        reasonCode: reason, payDate: i.payDate, amount, note: (i.note ?? '').trim(), docNo: `TU-${i.period}`, method,
      }, ctx.actor.id);
      const p = (await getPayment(tx, id))!;
      out.push({ id, doc: buildPaymentDoc({
        docKey, docNo: p.doc_no, branchCode: emp.branch_code, payDate: i.payDate, reasonCode: reason, amount,
        description: `Tạm ứng lương kỳ ${i.period} — ${emp.code}`, employee: { code: emp.code, name: emp.full_name },
      }) });
    }
    return out;
  });
  const done = await post(ctx, pending);
  return ctx.data.module(async (tx) => {
    const out = [];
    for (const d of done) {
      await setLedgerStatus(tx, d.id, d.status);
      out.push(toPayment((await getPayment(tx, d.id))!));
    }
    return out;
  });
}

export async function chiTamUng(ctx: ActionContext, i: AdvanceInput) {
  const { employeeId, amount, ...rest } = i;
  const [p] = await advance(ctx, { ...rest, items: [{ employeeId, amount }] }, true);
  return p!;
}

export async function chiTamUngNhieu(ctx: ActionContext, i: AdvanceManyInput) {
  const payments = await advance(ctx, i, false);
  return { payments, count: payments.length, total: payments.reduce((a, p) => a + c(p.amount), 0) / 100 };
}

// ── Bảng lương: còn phải chi / phải nộp ──────────────────────────────────────────────────────────────────────────────────────────

type Due = {
  salary: { employeeId: string; employeeCode: string; net: number; manualAdvance: number; recordedAdvance: number; settlement: number; benefit: number; paid: number; due: number }[];
  remit: { kind: RemitKind; label: string; total: number; paid: number; due: number }[];
};

export async function dueOf(tx: Tx, run: RunRow): Promise<Due> {
  const lines = await postingLines(tx, run.id);
  // Tạm ứng lương chỉ trừ vào bảng lương tháng; đợt thưởng (B8) không trừ tạm ứng
  const adv = run.kind === 'salary' ? await advancesOf(tx, run.period, run.branch_code) : new Map<string, number>();
  // [2026-12-13 05:50 PM khanhtd] PHASE-044 — B9: quyết toán thuế năm đã ghi sổ bù trừ vào bảng lương tháng kỳ bù trừ (đóng góp)
  // Thiếu (dương) trừ vào số còn phải chi, thừa (âm) cộng vào; thuế phải nộp của bảng cộng thêm số thiếu / bớt số thừa (cùng 3335).
  const settle = run.kind === 'salary' ? await settlementOf(tx, run.period, run.branch_code) : new Map<string, number>();
  // [2026-12-17 03:04 PM khanhtd] PHASE-044 — G12 / NT-NS-006: trợ cấp BHXH trả thay đã ghi sổ kèm bảng cộng vào số còn phải chi (đóng góp)
  const benefit = run.kind === 'salary' ? await benefitByEmployee(tx, run.id) : new Map<string, number>();
  const paid = await paidOfRun(tx, run.id);
  const paidSalary = new Map(paid.filter((p) => p.kind === 'salary').map((p) => [p.employee_id!, p.total]));
  const manual = new Map((await runLines(tx, run.id)).map((l) => [l.employee_id, Number((l.inputs as { advance?: number }).advance ?? 0)]));
  const salary = lines.map((l) => {
    const net = Number(l.net);
    const ma = manual.get(l.employee_id) ?? 0;
    const ra = adv.get(l.employee_id) ?? 0;
    const pd = paidSalary.get(l.employee_id) ?? 0;
    const st = settle.get(l.employee_id) ?? 0;
    const bn = benefit.get(l.employee_id) ?? 0;
    return { employeeId: l.employee_id, employeeCode: l.employee_code, net, manualAdvance: ma, recordedAdvance: ra, settlement: st, benefit: bn, paid: pd,
      due: salaryDue(net, ma, ra + st, pd, bn) };
  });
  const totals = remitDue(lines.map((l) => l.result as unknown as LineResult));
  const inRun = new Set(lines.map((l) => l.employee_id));
  totals.pit = (c(totals.pit) + [...settle.entries()].filter(([e]) => inRun.has(e)).reduce((a, [, d]) => a + c(d), 0)) / 100;
  // [2026-12-18 09:55 AM khanhtd] PHASE-044 — G24 / NT-NS-010: số đã nộp tách theo loại, phiếu KPCĐ gộp cũ chia sang đoàn phí (đóng góp)
  const paidBy = paidByRemit(totals, paid);
  const remit = (Object.keys(totals) as RemitKind[]).map((k) => {
    const p = paidBy[k];
    return { kind: k, label: REMIT_LABEL[k], total: totals[k], paid: p, due: (c(totals[k]) - c(p)) / 100 };
  });
  return { salary, remit };
}

export async function postedRun(ctx: ActionContext, tx: Tx, runId: string, lock = false): Promise<RunRow> {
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
export async function syncPaid(tx: Tx, run: RunRow, actor: string) {
  const fresh = (await getRun(tx, run.id))!;
  const left = (await dueOf(tx, fresh)).salary.some((s) => c(s.due) > 0);
  const want = left ? 'posted' : 'paid';
  if (fresh.status !== want) await setRunState(tx, fresh.id, fresh.row_version, ['posted', 'paid'], { status: want }, actor);
}

// ── Chi lương: chỉ qua lệnh chi (G02, api/lenh-chi.ts) ───────────────────────────────────────────────────────────────────────────────

// ── Nộp BH / KPCĐ / thuế ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export type RemitInput = { runId: string; kind: RemitKind; payDate: string; reasonCode?: string; amount?: number; note?: string };

export async function nopCoQuan(ctx: ActionContext, i: RemitInput) {
  // [2026-12-21 08:05 PM khanhtd] PHASE-044 — G24 / NT-NS-010: kế toán chốt tách riêng đoàn phí và KPCĐ, không mượn lý do nộp KPCĐ; nơi nhận đoàn phí khai riêng được (đóng góp)
  const fromSettings = await settingText(ctx, REASON[i.kind]);
  const reason = reasonOf(i.reasonCode, fromSettings, REMIT_LABEL[i.kind], REASON[i.kind]);
  const partner = (await settingText(ctx, REMIT[i.kind])) ?? (i.kind === 'union_fee' ? await settingText(ctx, 'remitUnion') : null);
  const pending = await ctx.data.module(async (tx): Promise<Pending> => {
    const run = await postedRun(ctx, tx, i.runId, true);
    // [2026-12-16 03:19 PM khanhtd] PHASE-044 — G05: chi nhánh đã thuộc đơn vị BHXH thì nộp BHXH / BHYT / BHTN theo đơn vị × tháng, không nộp lẻ (đóng góp)
    if (i.kind === 'bhxh' || i.kind === 'bhyt' || i.kind === 'bhtn') {
      const unit = await unitOfBranch(tx, run.branch_code);
      if (unit) throw oneBlock('kind', 'NS_BH_USE_UNIT', `Chi nhánh ${run.branch_code} thuộc đơn vị BHXH ${unit.code} — nộp BH ở màn Nộp BH theo đơn vị (NSU17), một phiếu gộp cho cả đơn vị`);
    }
    if (!partner) throw oneBlock('kind', 'NS_CHI_REMIT_MISSING', `Chưa khai mã cơ quan nhận cho "${REMIT_LABEL[i.kind]}" — vào Cài đặt nhân sự – lương (NSU09)`);
    if (!(await partnerExists(tx, partner))) throw oneBlock('kind', 'NS_CHI_REMIT_UNKNOWN', `Mã đối tượng ${partner} chưa có (hoặc ngừng dùng) ở danh mục đối tượng — thêm ở danh mục trước`);
    if (!isDay(i.payDate)) throw oneBlock('payDate', 'NS_CHI_DATE', 'Ngày nộp không đúng dạng YYYY-MM-DD');
    const row = (await dueOf(tx, run)).remit.find((r) => r.kind === i.kind)!;
    const amount = i.amount ?? row.due;
    if (!(amount > 0)) throw oneBlock('amount', 'NS_CHI_NOTHING', `${REMIT_LABEL[i.kind]}: không còn số phải nộp của bảng này`);
    if (c(amount) > c(row.due)) throw oneBlock('amount', 'NS_CHI_OVERPAID', `${REMIT_LABEL[i.kind]}: nộp ${amount} vượt số còn phải nộp ${row.due}`);
    const { id, docKey } = await insertPayment(tx, ctx.tenant.id, {
      kind: i.kind, period: run.period, branchCode: run.branch_code, runId: run.id, employeeId: null, partnerCode: partner,
      reasonCode: reason, payDate: i.payDate, amount, note: (i.note ?? '').trim(), docNo: `NOP-${i.kind === 'union_fee' ? 'DP' : i.kind.toUpperCase()}-${run.period}`,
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
    // [2026-12-16 03:19 PM khanhtd] PHASE-044 — G05: dòng của phiếu nộp BH gộp chỉ huỷ cùng cả phiếu (đóng góp)
    if (await remitOfPayment(tx, p.id)) throw oneBlock('id', 'NS_BH_GROUPED', `Phiếu ${p.doc_no} thuộc phiếu nộp BH gộp theo đơn vị — huỷ cả phiếu ở màn Nộp BH theo đơn vị (NSU17)`);
    // [2026-12-17 01:58 PM khanhtd] PHASE-044 — G13 / NT-NS-004: phiếu chi lương sinh từ lệnh chi không huỷ lẻ — ngân hàng trả về thì huỷ cả lệnh (đóng góp)
    const ord = await orderOfPayment(tx, p.id);
    if (ord) throw oneBlock('id', 'NS_LC_USE_BOUNCE', `Phiếu ${p.doc_no} thuộc lệnh chi ${ord.doc_no} — ngân hàng trả về thì bấm "Ngân hàng trả về" ở Duyệt lệnh chi (NSU16) để huỷ cả lệnh`);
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
