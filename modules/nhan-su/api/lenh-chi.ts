/**
 * Lệnh chi lương (PHASE-044 G02, tài liệu nghiệp vụ lương §5.1 bước 3–5; phiếu NT-NS-001; quyết định 16/12/2026).
 *
 * - Chi lương còn lại của bảng đã ghi sổ chỉ đi qua lệnh chi: một lệnh gộp cho cả bảng, kèm bảng kê từng người (Q4). Mỗi bảng tối đa một lệnh
 *   chưa chuyển (NS_LC_OPEN). Số chi từng dòng ≤ số còn phải chi (NS_CHI_OVERPAID).
 * - Dòng chuyển khoản cần số tài khoản đã duyệt và không vừa đổi trong số ngày cài đặt (G03: NS_CHI_BANK_MISSING / NS_CHI_BANK_HOLD); số tài
 *   khoản được chép vào dòng lúc lập. Dòng tiền mặt (ngoại lệ) bắt buộc lý do (NS_LC_CASH_NOTE) và lý do định khoản tiền mặt (NS_LC_CASH_REASON).
 * - Luồng khai ở `vòng đời nhan-su.lenh-chi ở modules/phan-quyen/permissions/nhan-su.json`: gửi duyệt → kế toán trưởng duyệt cấp 1 → chủ đơn vị duyệt cấp 2 → "đã chuyển" (ghi sổ).
 *   Lõi chặn người lập tự duyệt; module chặn thêm người duyệt cấp 1 duyệt tiếp cấp 2 (NS_LC_SOD — như bảng lương, obs-0005).
 * - "Đã chuyển" kiểm lại số còn phải chi và số tài khoản (khác số trên lệnh → NS_LC_BANK_CHANGED), rồi sinh phiếu chi lương từng dòng
 *   (mỗi người một chứng từ manual_journal, chiều nhân viên ở đầu phiếu) — lõi chưa có chiều nhân viên theo dòng (G01, obs-0006).
 */
// [2026-12-16 01:55 PM khanhtd] PHASE-044 — G02 (S044-15): lệnh chi lương duyệt hai cấp, ghi sổ khi đã chuyển (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { LEDGER } from '@ketoan/ledger-port';
import { bankHoldDays, settingText, soCapDuyet } from './cai-dat.js';
import { bankFindings, c, dueOf, isDay, post, postedRun, reasonOf, syncPaid, throwFindings, type Finding, type Pending } from './chi-luong.js';
import { buildPaymentDoc } from './domain/so-sach.js';
import { ORDER_FLOW, planStep } from './quy-trinh.js';
import { assertBranch, oneBlock, scopeOf, vnToday, chiNhanhHoi } from './service.js';
import { getEmployee, getRun, type EmployeeRow, type RunRow, type Tx } from './store.js';
import { cancelPayment, getPayment, insertPayment, setLedgerStatus, toPayment, type PayMethod } from './store-chi.js';
import {
  getOrder, insertOrder, linkPayment, listOrders, openOrderOf, orderLines, replaceLines, setOrder, splitBounced, stateOf, toOrder, toOrderLine, updateHead,
  type OrderHead, type OrderLineValues, type OrderRow, type OrderStatus,
} from './store-lenh-chi.js';

const label = (s: string) => ORDER_FLOW.label(s);
const view = async (tx: Tx, o: OrderRow) => ({ ...toOrder(o, label), lines: (await orderLines(tx, o.id)).map(toOrderLine) });

// ── Gợi ý bảng kê ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Số còn phải chi từng người của bảng đã ghi sổ kèm số tài khoản và kết quả kiểm chuyển khoản ở ngày chi: màn lập lệnh chi dựng bảng kê từ đây,
 * dòng bị chặn chuyển khoản thì bỏ chọn sẵn (hoặc chuyển sang tiền mặt).
 */
export async function goiYLenhChi(ctx: ActionContext, i: { id: string; payDate?: string }) {
  const payDate = i.payDate && isDay(i.payDate) ? i.payDate : vnToday();
  const holdDays = await bankHoldDays(ctx);
  return ctx.data.module(async (tx) => {
    const run = await postedRun(ctx, tx, i.id);
    const open = await openOrderOf(tx, run.id);
    const rows = [];
    for (const d of (await dueOf(tx, run)).salary) {
      const emp = (await getEmployee(tx, d.employeeId))!;
      const check = bankFindings(emp, 'bank', payDate, holdDays, 'employeeId');
      rows.push({
        employeeId: d.employeeId, employeeCode: d.employeeCode, employeeName: emp.full_name, bankAccount: emp.bank_account, bankName: emp.bank_name,
        net: d.net, advance: (c(d.manualAdvance) + c(d.recordedAdvance)) / 100, settlement: d.settlement, benefit: d.benefit, paid: d.paid, due: d.due,
        bankCheck: check[0] ? { code: check[0].code, title: check[0].title } : null,
      });
    }
    return { runId: run.id, period: run.period, branchCode: run.branch_code, payDate, openOrder: open ? toOrder(open, label) : null, lines: rows };
  });
}

// ── Lập / sửa ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type OrderLineInput = { employeeId: string; amount: number; method?: PayMethod; cashNote?: string };
export type OrderInput = { payDate: string; reasonCode?: string; cashReasonCode?: string; note?: string; lines: OrderLineInput[] };

/** Kiểm đầu lệnh (ngày, lý do chuyển khoản, lý do tiền mặt khi có dòng tiền mặt). */
async function headOf(ctx: ActionContext, i: OrderInput): Promise<OrderHead> {
  if (!isDay(i.payDate)) throw oneBlock('payDate', 'NS_CHI_DATE', 'Ngày chi không đúng dạng YYYY-MM-DD');
  const reasonCode = reasonOf(i.reasonCode, await settingText(ctx, 'reasonSalaryPayment'), 'chi lương', 'reasonSalaryPayment');
  const hasCash = i.lines.some((l) => l.method === 'cash');
  const cashReasonCode = i.cashReasonCode?.trim() || null;
  if (hasCash && !cashReasonCode) {
    throw oneBlock('cashReasonCode', 'NS_LC_CASH_REASON', 'Lệnh có dòng chi tiền mặt — chọn lý do chi tiền mặt (Nợ phải trả người lao động / Có tiền mặt, khai ở Lý do – tài khoản ACC18)');
  }
  return { payDate: i.payDate, reasonCode, cashReasonCode: hasCash ? cashReasonCode : null, note: (i.note ?? '').trim() };
}

/** Kiểm bảng kê với số còn phải chi và hồ sơ: một dòng sai thì không lưu gì; lỗi gắn `lines[k].<trường>`. */
async function checkLines(tx: Tx, run: RunRow, i: OrderInput, holdDays: number): Promise<OrderLineValues[]> {
  if (!i.lines.length) throw oneBlock('lines', 'NS_CHI_NOTHING', 'Bảng kê chưa có ai — chọn ít nhất một người còn phải chi');
  const due = new Map((await dueOf(tx, run)).salary.map((d) => [d.employeeId, d]));
  const seen = new Set<string>();
  const bad: Finding[] = [];
  const out: OrderLineValues[] = [];
  for (const [k, l] of i.lines.entries()) {
    const at = (f: string) => `lines[${k}].${f}`;
    const d = due.get(l.employeeId);
    if (seen.has(l.employeeId)) { bad.push({ field: at('employeeId'), code: 'NS_LC_DUP', title: `Nhân viên ${d?.employeeCode ?? l.employeeId} có hai dòng trong lệnh chi — gộp thành một dòng`, level: 'block' }); continue; }
    seen.add(l.employeeId);
    if (!d) { bad.push({ field: at('employeeId'), code: 'NS_BL_LINE_UNKNOWN', title: `Nhân viên ${l.employeeId} không có trong bảng lương này`, level: 'block' }); continue; }
    if (c(l.amount) > c(d.due)) { bad.push({ field: at('amount'), code: 'NS_CHI_OVERPAID', title: `${d.employeeCode}: chi ${l.amount} vượt số còn phải chi ${d.due}`, level: 'block' }); continue; }
    const method: PayMethod = l.method ?? 'bank';
    const cashNote = l.cashNote?.trim() || null;
    if (method === 'cash' && !cashNote) { bad.push({ field: at('cashNote'), code: 'NS_LC_CASH_NOTE', title: `${d.employeeCode}: chi tiền mặt là ngoại lệ — ghi lý do`, level: 'block' }); continue; }
    const emp = (await getEmployee(tx, l.employeeId))!;
    const bf = bankFindings(emp, method, i.payDate, holdDays, at('method'));
    if (bf.length) { bad.push(...bf); continue; }
    out.push({ employeeId: l.employeeId, amount: l.amount, method, cashNote: method === 'cash' ? cashNote : null,
      bankAccount: method === 'bank' ? emp.bank_account : null, bankName: method === 'bank' ? emp.bank_name : null });
  }
  throwFindings(bad, `Có ${bad.length} dòng chưa đưa vào lệnh chi được — xem từng dòng; bỏ người đó hoặc chuyển sang tiền mặt có lý do`);
  return out;
}

/** Lệnh chi lại (`retryOf`) chỉ gồm người của lệnh bị ngân hàng trả về; người khác đi lệnh riêng. */
// [2026-12-21 07:54 PM khanhtd] PHASE-044 — G13 / NT-NS-004: chi lần hai chỉ thao tác trên lệnh không chuyển được (kế toán trả lời 21/12) (đóng góp)
async function assertRetry(tx: Tx, retryOf: string | null, runId: string, lines: readonly OrderLineInput[]) {
  if (!retryOf) return;
  const from = await getOrder(tx, retryOf);
  if (!from || from.run_id !== runId || from.status !== 'bounced') throw oneBlock('retryOf', 'NS_LC_RETRY_STATE', 'Chỉ chi lại được lệnh ngân hàng trả về của đúng bảng lương này');
  const known = new Set((await orderLines(tx, from.id)).map((l) => l.employee_id));
  const k = lines.findIndex((l) => !known.has(l.employeeId));
  if (k >= 0) throw oneBlock(`lines[${k}].employeeId`, 'NS_LC_RETRY_ONLY', `Lệnh chi lại chỉ gồm người của lệnh ${from.doc_no} — người khác lập lệnh chi riêng`);
}

export async function lapLenhChi(ctx: ActionContext, i: OrderInput & { runId: string; retryOf?: string }) {
  const head = await headOf(ctx, i);
  const holdDays = await bankHoldDays(ctx);
  return ctx.data.module(async (tx) => {
    const run = await postedRun(ctx, tx, i.runId, true);
    const open = await openOrderOf(tx, run.id);
    if (open) throw oneBlock('runId', 'NS_LC_OPEN', `Bảng lương kỳ ${run.period} đang có lệnh chi ${open.doc_no} (${label(stateOf(open)).toLowerCase()}) — sửa / chuyển / huỷ lệnh đó trước`);
    const lines = await checkLines(tx, run, i, holdDays);
    await assertRetry(tx, i.retryOf ?? null, run.id, i.lines);
    const id = await insertOrder(tx, ctx.tenant.id, run, head, ctx.actor.id, i.retryOf ?? null);
    await replaceLines(tx, ctx.tenant.id, id, lines);
    return view(tx, (await getOrder(tx, id))!);
  });
}

async function lockOrder(ctx: ActionContext, tx: Tx, id: string, version: number): Promise<OrderRow> {
  const o = await getOrder(tx, id, true);
  if (!o) throw Errors.notFound(`lệnh chi ${id}`);
  assertBranch(ctx, o.branch_code);
  if (o.row_version !== version) throw Errors.conflict(`Lệnh chi ${o.doc_no} vừa được người khác sửa — tải lại`, { cause: 'version' });
  return o;
}

/** Sửa lệnh nháp (sau khi lập hoặc bị trả lại): thay đầu lệnh và toàn bộ bảng kê. */
export async function suaLenhChi(ctx: ActionContext, i: OrderInput & { id: string; version: number }) {
  const head = await headOf(ctx, i);
  const holdDays = await bankHoldDays(ctx);
  return ctx.data.module(async (tx) => {
    const o = await lockOrder(ctx, tx, i.id, i.version);
    if (o.status !== 'draft') throw Errors.conflict(`Lệnh chi ${o.doc_no} đang ở trạng thái "${label(stateOf(o)).toLowerCase()}" — chỉ sửa được lệnh nháp (trả lại người lập trước)`, { cause: 'state', status: o.status });
    const run = await postedRun(ctx, tx, o.run_id, true);
    const lines = await checkLines(tx, run, i, holdDays);
    await assertRetry(tx, o.retry_of, run.id, i.lines);
    if (!(await updateHead(tx, o.id, i.version, head, ctx.actor.id))) throw Errors.conflict(`Lệnh chi ${o.doc_no} vừa được người khác sửa — tải lại`, { cause: 'version' });
    await replaceLines(tx, ctx.tenant.id, o.id, lines);
    return view(tx, (await getOrder(tx, o.id))!);
  });
}

// ── Luồng duyệt ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

type VerbIn = { id: string; version: number; reason?: string };

/** Hỏi lõi chuyển `verb` (trạng thái, quyền theo cấp, người lập tự duyệt → NS_LC_SOD). */
// [2026-12-30 02:24 AM Nguyễn Văn Thủy] TRINH-DUYET — số cấp theo chính sách chung DUYET.NHAN-SU.LENH-CHI (tổng tiền lệnh chi, chi nhánh); chưa phát hành → 2 cấp như trước (đóng góp)
function plan(ctx: ActionContext, o: OrderRow, verb: string, reason?: string, levels = 2) {
  return planStep(ctx, ORDER_FLOW, verb, { id: o.id, status: stateOf(o), createdBy: o.created_by, levelsRequired: levels },
    { subject: `Lệnh chi ${o.doc_no}`, reason, sodCode: 'NS_LC_SOD' });
}

async function apply(ctx: ActionContext, tx: Tx, o: OrderRow, from: OrderStatus[], patch: Parameters<typeof setOrder>[4]) {
  if (!(await setOrder(tx, o.id, o.row_version, from, patch, ctx.actor.id))) throw Errors.conflict(`Lệnh chi ${o.doc_no} vừa được người khác sửa — tải lại`, { cause: 'version' });
  return view(tx, (await getOrder(tx, o.id))!);
}

export async function guiDuyetLenhChi(ctx: ActionContext, i: VerbIn) {
  return ctx.data.module(async (tx) => {
    const o = await lockOrder(ctx, tx, i.id, i.version);
    plan(ctx, o, 'gui-duyet');
    return apply(ctx, tx, o, ['draft'], { status: 'submitted', submitted_by: ctx.actor.id, submitted_at: 'now', returned_reason: null });
  });
}

/** Duyệt: cấp chưa cuối ghi người duyệt cấp 1 (vẫn chờ duyệt); cấp cuối → đã duyệt, người duyệt phải khác người đã duyệt cấp trước (NS_LC_SOD). Số cấp theo chính sách DUYET.NHAN-SU.LENH-CHI. */
export async function duyetLenhChi(ctx: ActionContext, i: VerbIn) {
  return ctx.data.module(async (tx) => {
    const o = await lockOrder(ctx, tx, i.id, i.version);
    const step = plan(ctx, o, 'duyet', undefined, await soCapDuyet(ctx, ORDER_FLOW.spec.type, { amount: Number(o.total), branchCode: o.branch_code }, 2));
    if (step.to === 'approved1') return apply(ctx, tx, o, ['submitted'], { approved1_by: ctx.actor.id, approved1_at: 'now' });
    if (o.approved1_by === ctx.actor.id) throw Errors.forbidden(`Bạn đã duyệt cấp 1 lệnh chi ${o.doc_no} — người duyệt cấp 2 phải là người khác [NS_LC_SOD]`);
    return apply(ctx, tx, o, ['submitted'], { status: 'approved', approved_by: ctx.actor.id, approved_at: 'now' });
  });
}

export async function traLaiLenhChi(ctx: ActionContext, i: VerbIn & { reason: string }) {
  return ctx.data.module(async (tx) => {
    const o = await lockOrder(ctx, tx, i.id, i.version);
    plan(ctx, o, 'tra-lai', i.reason);
    return apply(ctx, tx, o, ['submitted', 'approved'], {
      status: 'draft', returned_reason: i.reason.trim(), approved1_by: null, approved1_at: null, approved_by: null, approved_at: null,
    });
  });
}

export async function huyLenhChi(ctx: ActionContext, i: VerbIn & { reason: string }) {
  return ctx.data.module(async (tx) => {
    const o = await lockOrder(ctx, tx, i.id, i.version);
    plan(ctx, o, 'huy', i.reason);
    return apply(ctx, tx, o, ['draft'], { status: 'cancelled', cancelled_reason: i.reason.trim() });
  });
}

// ── Đã chuyển: ghi sổ ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

type Linked = Pending & { lineId: string };

/** Kiểm lại từng dòng ở lúc chuyển (số còn phải chi, số tài khoản trên hồ sơ, chặn sau khi đổi) rồi lập phiếu chi lương — chưa gửi sổ. */
async function preparePayments(ctx: ActionContext, tx: Tx, o: OrderRow, run: RunRow, holdDays: number): Promise<Linked[]> {
  const due = new Map((await dueOf(tx, run)).salary.map((d) => [d.employeeId, d]));
  const lines = await orderLines(tx, o.id);
  const bad: Finding[] = [];
  const emps = new Map<string, EmployeeRow>();
  for (const [k, l] of lines.entries()) {
    const at = `lines[${k}].employeeId`;
    const d = due.get(l.employee_id);
    if (!d || c(Number(l.amount)) > c(d.due)) { bad.push({ field: at, code: 'NS_CHI_OVERPAID', title: `${l.employee_code}: số còn phải chi đã đổi (${d?.due ?? 0}) — nhỏ hơn số trên lệnh ${l.amount}; trả lại lệnh để sửa`, level: 'block' }); continue; }
    const emp = (await getEmployee(tx, l.employee_id))!;
    emps.set(l.employee_id, emp);
    if (l.method === 'bank' && (emp.bank_account ?? '') !== (l.bank_account ?? '')) {
      bad.push({ field: at, code: 'NS_LC_BANK_CHANGED', title: `${l.employee_code}: số tài khoản trên hồ sơ đã đổi sau khi lập lệnh — trả lại lệnh để lập lại bảng kê`, level: 'block' });
      continue;
    }
    bad.push(...bankFindings(emp, l.method, o.pay_date, holdDays, at));
  }
  throwFindings(bad, `Có ${bad.length} dòng không chuyển được — trả lại lệnh để sửa`);
  const out: Linked[] = [];
  for (const l of lines) {
    const emp = emps.get(l.employee_id)!;
    const reason = l.method === 'cash' ? o.cash_reason_code! : o.reason_code;
    const amount = Number(l.amount);
    const { id, docKey } = await insertPayment(tx, ctx.tenant.id, {
      kind: 'salary', period: run.period, branchCode: run.branch_code, runId: run.id, employeeId: l.employee_id, partnerCode: null,
      reasonCode: reason, payDate: o.pay_date, amount, note: l.cash_note ?? '', docNo: `CL-${run.period}`, method: l.method,
    }, ctx.actor.id);
    const p = (await getPayment(tx, id))!;
    out.push({ id, lineId: l.id, doc: buildPaymentDoc({
      docKey, docNo: p.doc_no, branchCode: run.branch_code, payDate: o.pay_date, reasonCode: reason, amount,
      description: `Chi lương kỳ ${run.period} — ${emp.code} (lệnh ${o.doc_no})`, employee: { code: emp.code, name: emp.full_name },
    }) });
  }
  return out;
}

/** Ngân hàng đã chuyển (hoặc đã chi tiền mặt): ghi sổ từng dòng, gắn phiếu vào bảng kê, lệnh → đã chuyển; chi đủ thì bảng → đã chi lương. */
export async function daChuyenLenhChi(ctx: ActionContext, i: VerbIn) {
  const holdDays = await bankHoldDays(ctx);
  const { o, run, pending } = await ctx.data.module(async (tx) => {
    const o = await lockOrder(ctx, tx, i.id, i.version);
    plan(ctx, o, 'da-chuyen');
    const run = await postedRun(ctx, tx, o.run_id, true);
    return { o, run, pending: await preparePayments(ctx, tx, o, run, holdDays) };
  });
  const done = await post(ctx, pending);
  return ctx.data.module(async (tx) => {
    const payments = [];
    for (const [k, d] of done.entries()) {
      await setLedgerStatus(tx, d.id, d.status);
      await linkPayment(tx, pending[k]!.lineId, d.id);
      payments.push(toPayment((await getPayment(tx, d.id))!));
    }
    const fresh = (await getOrder(tx, o.id, true))!;
    const out = await apply(ctx, tx, fresh, ['approved'], { status: 'transferred', transferred_by: ctx.actor.id, transferred_at: 'now' });
    await syncPaid(tx, (await getRun(tx, run.id, true))!, ctx.actor.id);
    return { ...out, payments };
  });
}

// ── Ngân hàng trả về: cả lệnh hoặc một số người (G13) ──────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-17 01:58 PM khanhtd] PHASE-044 — G13 / NT-NS-004: lệnh đã chuyển bị ngân hàng trả về → đảo mọi phiếu chi của lệnh, bảng về còn phải chi (đóng góp)

/**
 * Ghi "ngân hàng trả về" cho lệnh đã chuyển: huỷ trong sổ từng phiếu chi lương của lệnh (mỗi phiếu ghi nhận ngay sau khi sổ huỷ,
 * nên lỗi giữa chừng thì gọi lại chỉ huỷ phần còn lại), rồi lệnh → bounced và bảng lương về "đã ghi sổ" nếu đã chi đủ.
 * Ngày trả về không trước ngày chi của lệnh (NS_LC_BOUNCE_DATE).
 * `employeeIds` = chỉ một số người bị trả về: lệnh tách làm hai — lệnh gốc giữ người chuyển được (vẫn "đã chuyển"), lệnh mới gồm người bị trả về;
 * chỉ phiếu của những người đó bị huỷ. Trống hoặc đủ mọi người = cả lệnh. Trả về lệnh "ngân hàng trả về".
 */
export async function traVeLenhChi(ctx: ActionContext, i: VerbIn & { reason: string; bouncedOn: string; employeeIds?: string[] }) {
  const reason = i.reason.trim();
  const { o, active, part } = await ctx.data.module(async (tx) => {
    const o = await lockOrder(ctx, tx, i.id, i.version);
    plan(ctx, o, 'tra-ve', reason);
    if (!isDay(i.bouncedOn) || i.bouncedOn < o.pay_date) {
      throw oneBlock('bouncedOn', 'NS_LC_BOUNCE_DATE', `Ngày ngân hàng trả về phải từ ngày chi ${o.pay_date} trở đi`);
    }
    const lines = await orderLines(tx, o.id);
    const asked = new Set(i.employeeIds ?? []);
    const stray = [...asked].find((id) => !lines.some((l) => l.employee_id === id));
    if (stray) throw oneBlock('employeeIds', 'NS_LC_BOUNCE_LINE', `Nhân viên ${stray} không có trong lệnh chi ${o.doc_no}`);
    const part = asked.size && asked.size < lines.length ? [...asked] : null;
    const active = [];
    for (const l of lines) {
      if (part && !asked.has(l.employee_id)) continue;
      const p = l.payment_id ? await getPayment(tx, l.payment_id) : null;
      if (p && p.status === 'active') active.push(p);
    }
    return { o, active, part };
  });
  const why = `Ngân hàng trả về lệnh chi ${o.doc_no}: ${reason}`.slice(0, 500);
  for (const p of active) {
    const res = await ctx.port(LEDGER).cancel(p.doc_key, why);
    await ctx.data.module((tx) => cancelPayment(tx, p.id, why, res.cancelled ? 'cancelled' : res.requested ? 'cancel_requested' : p.ledger_status, ctx.actor.id));
  }
  return ctx.data.module(async (tx) => {
    const fresh = (await getOrder(tx, o.id, true))!;
    const out = part ? await view(tx, (await getOrder(tx, await splitBounced(tx, o.id, part, { on: i.bouncedOn, reason }, ctx.actor.id)))!) : await apply(ctx, tx, fresh, ['transferred'], {
      status: 'bounced', bounced_on: i.bouncedOn, bounced_reason: reason, bounced_by: ctx.actor.id, bounced_at: 'now',
    });
    await syncPaid(tx, (await getRun(tx, o.run_id, true))!, ctx.actor.id);
    return out;
  });
}

// ── Xem ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dsLenhChi(ctx: ActionContext, i: { period?: string; status?: OrderStatus; runId?: string; branchCodes?: string }) {
  const asked = chiNhanhHoi(i.branchCodes);
  return ctx.data.module(async (tx) => {
    const items = (await listOrders(tx, { ...i, branches: scopeOf(ctx, asked) })).map((o) => toOrder(o, label));
    return { items, count: items.length };
  });
}

export async function xemLenhChi(ctx: ActionContext, id: string) {
  return ctx.data.module(async (tx) => {
    const o = await getOrder(tx, id);
    if (!o) throw Errors.notFound(`lệnh chi ${id}`);
    assertBranch(ctx, o.branch_code);
    return view(tx, o);
  });
}
