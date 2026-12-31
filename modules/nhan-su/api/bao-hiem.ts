/**
 * Nộp BHXH / BHYT / BHTN theo mã đơn vị BHXH × tháng và dữ liệu D02-LT (PHASE-044 G04 / G05, S044-17 / S044-18).
 *
 * - Đơn vị BHXH (mỗi tỉnh một mã, Q2) khai ở NSU09: mã, tên, tỉnh, cơ quan nhận (mã đối tượng có sẵn), các chi nhánh; một chi nhánh tối đa
 *   một đơn vị (NS_BH_BRANCH_TAKEN), mã đơn vị không trùng (NS_BH_UNIT_DUP), mã không đổi sau khi lập; ngừng dùng thay cho xoá (ECP-13).
 * - Phải nộp của đơn vị × kỳ = BHXH + BHYT + BHTN còn phải nộp của các bảng lương tháng đã ghi sổ thuộc chi nhánh của đơn vị (dueOf).
 *   Hạn = cuối tháng của kỳ. Chi nhánh chưa thuộc đơn vị nào mà có số phải nộp → cảnh báo (nộp lẻ ở NSU05).
 * - Một phiếu nộp gộp các quỹ (một lần chuyển khoản) = một insurance_remits; ghi sổ mỗi chi nhánh một chứng từ manual_journal, mỗi quỹ một dòng
 *   (lõi chưa có chi nhánh theo dòng bút toán — obs-0006); số nộp chia về từng bảng lương (payroll_payments, remit_id).
 * - Huỷ phiếu = huỷ mọi chứng từ chi nhánh trong sổ (đảo), giữ bản ghi; huỷ lẻ một dòng ở NSU05 bị chặn (NS_BH_GROUPED).
 * - Chi nhánh đã thuộc đơn vị thì không nộp BH lẻ theo bảng ở NSU05 (NS_BH_USE_UNIT); KPCĐ, thuế TNCN vẫn nộp theo bảng.
 */
// [2026-12-16 03:19 PM khanhtd] PHASE-044 — G04 / G05 (S044-17, S044-18): đơn vị BHXH, phải nộp / nộp gộp / huỷ theo đơn vị × tháng, D02-LT (đóng góp)
import { Errors, roundMoney, type ActionContext } from '@bizcity/module-sdk';
import { LEDGER } from '@ketoan/ledger-port';
import { remindDays, settingText, type SettingName } from './cai-dat.js';
import { c, dueOf, isDay, post, reasonOf, type Pending } from './chi-luong.js';
import { backInsD02 } from './truy-linh.js';
// [2026-12-17 02:41 PM khanhtd] PHASE-044 — G11 / NT-NS-005: nộp BH chặn khi C12-TS lệch chưa chấp nhận; phải nộp kèm trạng thái C12 (đóng góp)
import { assertC12, c12Of } from './c12.js';
import { d02Form, type D02Person, type D02Source } from './domain/mau-d02.js';
import { FUNDS, buildRemitDoc, d02Changes, deadlineState, firstDayOf, lastDayOf, shiftPeriod, type Coverage, type FundKind } from './domain/bao-hiem.js';
import { DEFAULT_REMIND_DAYS } from './domain/nhac-han.js';
import { REMIT_LABEL } from './domain/so-sach.js';
import { assertBranch, chiNhanhHoi, oneBlock, scopeOf, vnToday } from './service.js';
import { branches, getRun, openRun, type RunRow, type Tx } from './store.js';
import {
  branchesTaken, cancelRemit, cancelRemitPayments, getRemit, getUnit, insertRemit, insertRemitPayment, insertUnit, insuredContracts, listRemits,
  listUnits, remitPayments, replaceUnitBranches, setDocLedgerStatus, terminationsIn, toRemit, toUnit, unitByCode, unitPaymentsFree, unpaidLeaveDays,
  updateUnit, type UnitRow,
} from './store-bh.js';
import { partnerExists, type PayMethod } from './store-chi.js';

const REASON: Record<FundKind, SettingName> = { bhxh: 'reasonPayBhxh', bhyt: 'reasonPayBhyt', bhtn: 'reasonPayBhtn' };
const isPeriod = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const checkPeriod = (p: string) => { if (!isPeriod(p)) throw oneBlock('period', 'NS_BL_PERIOD', 'Kỳ lương không đúng dạng YYYY-MM'); };
/** Kỳ mặc định = tháng hiện tại (giờ Việt Nam). */
const periodOr = (p?: string) => p || vnToday().slice(0, 7);

// ── Đơn vị BHXH ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dsDonVi(ctx: ActionContext) {
  return ctx.data.module(async (tx) => {
    const units = (await listUnits(tx)).map(toUnit);
    const taken = new Set(units.flatMap((u) => u.branchCodes));
    const all = await branches(tx);
    return { items: units, count: units.length, branches: all, freeBranches: all.filter((b) => !taken.has(b.code)).map((b) => b.code) };
  });
}

export type UnitInput = {
  id?: string; rowVersion?: number; code: string; name: string; province: string; partnerCode: string; isActive?: boolean; note?: string; branchCodes: string[]; taxAuthority?: string;
};

/** Kiểm chi nhánh có trong danh mục, cơ quan nhận có ở danh mục đối tượng. */
async function checkRefs(tx: Tx, list: readonly string[], partnerCode: string) {
  const known = new Set((await branches(tx)).map((b) => b.code));
  const unknown = list.filter((b) => !known.has(b));
  if (unknown.length) throw oneBlock('branchCodes', 'NS_BH_BRANCH_UNKNOWN', `Chi nhánh ${unknown.join(', ')} không có (hoặc ngừng dùng) ở danh mục chi nhánh`);
  if (!(await partnerExists(tx, partnerCode))) {
    throw oneBlock('partnerCode', 'NS_CHI_REMIT_UNKNOWN', `Mã đối tượng ${partnerCode} chưa có (hoặc ngừng dùng) ở danh mục đối tượng — thêm cơ quan BHXH ở danh mục trước`);
  }
}

/** Mã mới không trùng; mã đã lập không đổi. */
async function checkCode(tx: Tx, old: UnitRow | null, code: string) {
  if (old) {
    if (old.code !== code) throw oneBlock('code', 'NS_BH_UNIT_CODE_FIXED', `Mã đơn vị ${old.code} không đổi được sau khi lập — ngừng dùng và lập đơn vị mới`);
    return;
  }
  if (await unitByCode(tx, code)) throw oneBlock('code', 'NS_BH_UNIT_DUP', `Mã đơn vị BHXH ${code} đã có — mỗi đơn vị một mã`);
}

/** Chi nhánh không thuộc đơn vị khác; bỏ chi nhánh khỏi đơn vị khi còn dòng nộp gộp hiệu lực → chặn (phải nộp sai đơn vị). */
async function checkBranches(tx: Tx, old: UnitRow | null, list: readonly string[]) {
  const taken = await branchesTaken(tx, old?.id ?? null, list);
  if (taken.length) {
    throw Errors.validation(taken.length === 1 ? `Chi nhánh ${taken[0]!.branch_code} đã thuộc đơn vị BHXH ${taken[0]!.unit_code}` : `Có ${taken.length} chi nhánh đã thuộc đơn vị BHXH khác`, {
      findings: taken.map((t) => ({ field: 'branchCodes', code: 'NS_BH_BRANCH_TAKEN', title: `Chi nhánh ${t.branch_code} đã thuộc đơn vị BHXH ${t.unit_code} — bỏ khỏi đơn vị đó trước`, level: 'block' })),
    });
  }
  const removed = (old?.branches ?? []).filter((b) => !list.includes(b));
  if (old && removed.length && !(await unitPaymentsFree(tx, old.id, removed))) {
    throw oneBlock('branchCodes', 'NS_BH_BRANCH_IN_USE', `Chi nhánh ${removed.join(', ')} đã có phiếu nộp BH theo đơn vị ${old.code} còn hiệu lực — huỷ phiếu trước khi bỏ chi nhánh`);
  }
}

export async function luuDonVi(ctx: ActionContext, i: UnitInput) {
  const list = [...new Set(i.branchCodes.map((b) => b.trim()).filter(Boolean))].sort();
  for (const b of list) assertBranch(ctx, b);
  return ctx.data.module(async (tx) => {
    await checkRefs(tx, list, i.partnerCode);
    const old = i.id ? await getUnit(tx, i.id, true) : null;
    if (i.id && !old) throw Errors.notFound(`đơn vị BHXH ${i.id}`);
    for (const b of old?.branches ?? []) assertBranch(ctx, b);
    await checkCode(tx, old, i.code);
    await checkBranches(tx, old, list);
    const values = { code: i.code, name: i.name.trim(), province: i.province.trim(), partnerCode: i.partnerCode, isActive: i.isActive ?? true, note: (i.note ?? '').trim(), taxAuthority: (i.taxAuthority ?? '').trim() };
    const id = old ? await saveOld(ctx, tx, old, i.rowVersion, values) : await insertUnit(tx, ctx.tenant.id, values, ctx.actor.id);
    await replaceUnitBranches(tx, ctx.tenant.id, id, list);
    return toUnit((await getUnit(tx, id))!);
  });
}

async function saveOld(ctx: ActionContext, tx: Tx, old: UnitRow, rowVersion: number | undefined, values: Omit<UnitInput, 'branchCodes' | 'id' | 'rowVersion'> & { isActive: boolean; note: string; taxAuthority: string }) {
  if (rowVersion === undefined) throw oneBlock('rowVersion', 'VALIDATION_ERROR', 'Thiếu phiên bản bản ghi — tải lại rồi sửa');
  if (!(await updateUnit(tx, old.id, rowVersion, values, ctx.actor.id))) throw Errors.conflict('Đơn vị BHXH vừa được người khác sửa — tải lại', { cause: 'version' });
  return old.id;
}

// ── Phải nộp theo đơn vị × kỳ ─────────────────────────────────────────────────────────────────────────────────────────────────────

type BranchDue = {
  branchCode: string; runId: string | null; runStatus: string | null; posted: boolean;
  funds: { kind: FundKind; label: string; total: number; paid: number; due: number }[]; due: number;
};

async function branchDue(tx: Tx, period: string, branchCode: string): Promise<{ row: BranchDue; run: RunRow | null }> {
  const open = await openRun(tx, period, branchCode);
  const run = open ? await getRun(tx, open.id) : null;
  const posted = !!run && (run.status === 'posted' || run.status === 'paid');
  const funds = posted
    ? (await dueOf(tx, run!)).remit.filter((r) => (FUNDS as readonly string[]).includes(r.kind)).map((r) => ({ kind: r.kind as FundKind, label: r.label, total: r.total, paid: r.paid, due: r.due }))
    : [];
  const due = funds.reduce((a, f) => a + c(f.due), 0) / 100;
  return { row: { branchCode, runId: run?.id ?? null, runStatus: run?.status ?? null, posted, funds, due }, run: posted ? run : null };
}

/** Số phải nộp của đơn vị BHXH × kỳ và mức hạn ở ngày `today` (`within` = số ngày nhắc trước hạn, cài đặt remind_days). */
// [2026-12-17 11:10 AM khanhtd] PHASE-044 — G14 / NT-NS-002: xuất cho khối việc cần làm, nhận ngày và số ngày nhắc (đóng góp)
export async function unitDue(tx: Tx, u: UnitRow, period: string, today = vnToday(), within = DEFAULT_REMIND_DAYS) {
  const rows: BranchDue[] = [];
  for (const b of u.branches ?? []) rows.push((await branchDue(tx, period, b)).row);
  const sum = (k: FundKind, f: 'total' | 'paid' | 'due') => rows.reduce((a, r) => a + c(r.funds.find((x) => x.kind === k)?.[f] ?? 0), 0) / 100;
  const funds = FUNDS.map((k) => ({ kind: k, label: REMIT_LABEL[k], total: sum(k, 'total'), paid: sum(k, 'paid'), due: sum(k, 'due') }));
  const due = rows.reduce((a, r) => a + c(r.due), 0) / 100;
  const total = funds.reduce((a, f) => a + c(f.total), 0) / 100;
  return {
    unit: toUnit(u), period, branches: rows, funds, total, paid: (c(total) - c(due)) / 100, due, ...deadlineState(period, today, due, within),
    notPosted: rows.filter((r) => !r.posted).map((r) => r.branchCode),
  };
}

export async function phaiNopBh(ctx: ActionContext, input: { period?: string; unitId?: string; branchCodes?: string }) {
  const i = { ...input, period: periodOr(input.period) };
  checkPeriod(i.period);
  const scope = scopeOf(ctx, chiNhanhHoi(input.branchCodes));
  const within = await remindDays(ctx);
  return ctx.data.module(async (tx) => {
    const units = (await listUnits(tx, false)).filter((u) => !i.unitId || u.id === i.unitId)
      .filter((u) => !scope || (u.branches ?? []).every((b) => scope.includes(b)));
    const items = [];
    // G11 / NT-NS-005: kèm trạng thái đối chiếu C12-TS của từng đơn vị × kỳ (màn chặn trước khi bấm Nộp)
    for (const u of units) items.push({ ...(await unitDue(tx, u, i.period, vnToday(), within)), c12: (({ status, funds }) => ({ status, funds }))(await c12Of(tx, u, i.period)) });
    // Chi nhánh chưa thuộc đơn vị nào mà có số BH phải nộp: cảnh báo — khai vào đơn vị ở NSU09, hoặc nộp lẻ ở NSU05.
    const taken = new Set((await listUnits(tx)).flatMap((u) => u.branches ?? []));
    const unassigned = [];
    for (const b of await branches(tx)) {
      if (taken.has(b.code) || (scope && !scope.includes(b.code))) continue;
      const { row } = await branchDue(tx, i.period, b.code);
      if (c(row.due) > 0) unassigned.push(row);
    }
    return { period: i.period, deadline: lastDayOf(i.period), items, count: items.length, unassigned };
  });
}

// ── Nộp gộp, huỷ ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type RemitUnitInput = { unitId: string; period: string; payDate: string; method?: PayMethod; note?: string };

export async function nopBhDonVi(ctx: ActionContext, i: RemitUnitInput) {
  checkPeriod(i.period);
  if (!isDay(i.payDate)) throw oneBlock('payDate', 'NS_CHI_DATE', 'Ngày nộp không đúng dạng YYYY-MM-DD');
  const reasons = {} as Record<FundKind, string>;
  for (const k of FUNDS) reasons[k] = reasonOf(undefined, await settingText(ctx, REASON[k]), REMIT_LABEL[k], REASON[k]);
  const method: PayMethod = i.method ?? 'bank';
  const made = await ctx.data.module(async (tx) => {
    const u = await getUnit(tx, i.unitId, true);
    if (!u) throw Errors.notFound(`đơn vị BHXH ${i.unitId}`);
    for (const b of u.branches ?? []) assertBranch(ctx, b);
    if (!u.is_active) throw oneBlock('unitId', 'NS_BH_UNIT_INACTIVE', `Đơn vị BHXH ${u.code} đang ngừng dùng`);
    await assertC12(tx, u, i.period); // G11 / NT-NS-005: C12-TS còn lệch chưa chấp nhận thì không nộp
    if (!(await partnerExists(tx, u.partner_code))) {
      throw oneBlock('unitId', 'NS_CHI_REMIT_UNKNOWN', `Mã đối tượng ${u.partner_code} của đơn vị ${u.code} chưa có (hoặc ngừng dùng) ở danh mục đối tượng`);
    }
    const parts: { row: BranchDue; run: RunRow }[] = [];
    for (const b of u.branches ?? []) {
      const r = await branchDue(tx, i.period, b);
      if (r.run && c(r.row.due) > 0) {
        await getRun(tx, r.run.id, true); // khoá bảng lương, tránh nộp trùng song song
        parts.push({ row: r.row, run: r.run });
      }
    }
    const amount = parts.reduce((a, p) => a + c(p.row.due), 0) / 100;
    if (!(amount > 0)) throw oneBlock('unitId', 'NS_CHI_NOTHING', `Đơn vị ${u.code} kỳ ${i.period}: không còn số BH phải nộp của bảng lương đã ghi sổ`);
    const remit = await insertRemit(tx, ctx.tenant.id, { unitId: u.id, unitCode: u.code, period: i.period, payDate: i.payDate, amount, note: (i.note ?? '').trim() }, ctx.actor.id);
    const pending: Pending[] = [];
    for (const { row, run } of parts) {
      const docKey = `nhan-su:bh-unit:${remit.id}:${row.branchCode}`;
      const docNo = `${remit.docNo}-${row.branchCode}`.slice(0, 64);
      const funds = row.funds.filter((f) => c(f.due) > 0);
      for (const f of funds) {
        await insertRemitPayment(tx, ctx.tenant.id, {
          remitId: remit.id, kind: f.kind, period: i.period, branchCode: row.branchCode, runId: run.id, partnerCode: u.partner_code,
          reasonCode: reasons[f.kind], payDate: i.payDate, amount: f.due, note: (i.note ?? '').trim(), docKey, docNo, method,
        }, ctx.actor.id);
      }
      pending.push({ id: docKey, doc: buildRemitDoc({
        docKey, docNo, branchCode: row.branchCode, payDate: i.payDate, partnerCode: u.partner_code,
        description: `Nộp BH kỳ ${i.period} — đơn vị ${u.code}, chi nhánh ${row.branchCode}`,
        lines: funds.map((f) => ({ kind: f.kind, reasonCode: reasons[f.kind], amount: f.due, label: REMIT_LABEL[f.kind] })),
      }) });
    }
    return { remitId: remit.id, pending };
  });
  const done = await post(ctx, made.pending);
  return ctx.data.module(async (tx) => {
    for (const d of done) await setDocLedgerStatus(tx, d.id, d.status);
    return xemRemit(tx, made.remitId);
  });
}

async function xemRemit(tx: Tx, id: string) {
  const r = await getRemit(tx, id);
  if (!r) throw Errors.notFound(`phiếu nộp BH ${id}`);
  const lines = (await remitPayments(tx, id)).map((p) => ({
    id: p.id, kind: p.kind, label: REMIT_LABEL[p.kind as FundKind], branchCode: p.branch_code, runId: p.run_id, amount: Number(p.amount),
    docKey: p.doc_key, ledgerStatus: p.ledger_status, status: p.status,
  }));
  return { ...toRemit(r), lines };
}

export async function xemNopBh(ctx: ActionContext, id: string) {
  return ctx.data.module(async (tx) => {
    const r = await xemRemit(tx, id);
    for (const l of r.lines) assertBranch(ctx, l.branchCode);
    return r;
  });
}

export async function dsNopBh(ctx: ActionContext, i: { period?: string; unitId?: string; all?: boolean; branchCodes?: string }) {
  const scope = scopeOf(ctx, chiNhanhHoi(i.branchCodes));
  return ctx.data.module(async (tx) => {
    const unitBranches = new Map((await listUnits(tx)).map((u) => [u.id, u.branches ?? []]));
    const items = (await listRemits(tx, i)).filter((r) => !scope || (unitBranches.get(r.unit_id) ?? []).every((b) => scope.includes(b))).map(toRemit);
    return { items, count: items.length };
  });
}

export async function huyNopBh(ctx: ActionContext, i: { id: string; reason: string }) {
  const docs = await ctx.data.module(async (tx) => {
    const r = await getRemit(tx, i.id, true);
    if (!r) throw Errors.notFound(`phiếu nộp BH ${i.id}`);
    if (r.status !== 'active') throw Errors.conflict('Phiếu nộp BH đã huỷ', { cause: 'state' });
    const lines = await remitPayments(tx, r.id);
    for (const l of lines) assertBranch(ctx, l.branch_code);
    return [...new Set(lines.filter((l) => l.status === 'active').map((l) => l.doc_key))];
  });
  const results: { docKey: string; status: string }[] = [];
  for (const k of docs) {
    const res = await ctx.port(LEDGER).cancel(k, i.reason);
    results.push({ docKey: k, status: res.cancelled ? 'cancelled' : res.requested ? 'cancel_requested' : 'posted' });
  }
  return ctx.data.module(async (tx) => {
    for (const d of results) await cancelRemitPayments(tx, i.id, d.docKey, i.reason, d.status, ctx.actor.id);
    await cancelRemit(tx, i.id, i.reason, ctx.actor.id);
    return xemRemit(tx, i.id);
  });
}

// ── D02-LT ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function d02(ctx: ActionContext, input: { unitId?: string; period?: string }) {
  const i = { ...input, period: periodOr(input.period) };
  checkPeriod(i.period);
  return ctx.data.module(async (tx) => {
    // Không chọn đơn vị → đơn vị đang dùng đầu danh sách; chưa khai đơn vị nào → danh sách rỗng.
    const unitId = i.unitId ?? (await listUnits(tx, false))[0]?.id;
    if (!unitId) return { unit: null, period: i.period, items: [], form: [], count: 0, summary: { tang: 0, giam: 0, dieuChinh: 0 } };
    const u = await getUnit(tx, unitId);
    if (!u) throw Errors.notFound(`đơn vị BHXH ${unitId}`);
    const bs = u.branches ?? [];
    for (const b of bs) assertBranch(ctx, b);
    const from = firstDayOf(shiftPeriod(i.period, -1));
    const to = lastDayOf(shiftPeriod(i.period, 1));
    const contracts = await insuredContracts(tx, bs, from, to);
    const ends = await terminationsIn(tx, firstDayOf(i.period), lastDayOf(i.period));
    const leave = await unpaidLeaveDays(tx, i.period, bs);
    const byEmp = new Map<string, typeof contracts>();
    for (const k of contracts) byEmp.set(k.employee_id, [...(byEmp.get(k.employee_id) ?? []), k]);
    const items: (D02Source & { branchCode: string })[] = [];
    for (const [emp, list] of byEmp) {
      const cov: Coverage[] = list.map((k) => ({ start: k.start_date, end: k.cover_end, base: Number(k.base_salary), allowance: Number(k.ins_allowance), contractNo: k.contract_no }));
      const head = list[0]!;
      for (const r of d02Changes(i.period, cov, ends.get(emp) ?? null, leave.get(emp) ?? 0)) {
        items.push({
          employeeId: emp, employeeCode: head.employee_code, employeeName: head.full_name, socialInsuranceNo: head.social_insurance_no,
          branchCode: head.branch_code, ...r, oldWage: r.oldWage === null ? null : roundMoney(r.oldWage), newWage: r.newWage === null ? null : roundMoney(r.newWage),
        });
      }
    }
    // [2026-12-17 11:14 AM khanhtd] PHASE-044 — G17 (NT-NS-003): truy đóng BH trong bảng lương kỳ này → dòng điều chỉnh từ kỳ gốc (đóng góp)
    const back = await backInsD02(tx, i.period, bs);
    items.push(...back.map(({ person: _p, ...r }) => ({ ...r, oldWage: roundMoney(r.oldWage), newWage: roundMoney(r.newWage) })));
    const order = { tang: 0, giam: 1, 'dieu-chinh': 2 } as const;
    items.sort((a, b) => order[a.kind] - order[b.kind] || a.employeeCode.localeCompare(b.employeeCode));
    // [2026-12-21 10:34 AM khanhtd] PHASE-044 — G04 / NT-NS-001: cùng các dòng đó theo đúng cột mẫu D02-LT (đóng góp)
    const people = new Map<string, D02Person>(back.map((r) => [r.employeeId, r.person]));
    for (const [emp, list] of byEmp) {
      people.set(emp, {
        birthDate: list[0]!.birth_date, jobTitle: list[0]!.job_title,
        contracts: list.map((k) => ({ contractNo: k.contract_no, kind: k.kind, startDate: k.start_date, base: Number(k.base_salary), allowance: Number(k.ins_allowance) })),
      });
    }
    return {
      unit: toUnit(u), period: i.period, items, form: d02Form(items, people), count: items.length,
      summary: { tang: items.filter((x) => x.kind === 'tang').length, giam: items.filter((x) => x.kind === 'giam').length, dieuChinh: items.filter((x) => x.kind === 'dieu-chinh').length },
    };
  });
}
