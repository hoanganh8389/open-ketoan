/**
 * Tờ khai khấu trừ thuế TNCN 05/KK-TNCN theo quý (PHASE-044 G08; tài liệu nghiệp vụ lương mục 6.4 bước 4, 6.6 dòng 2; quyết định 16/12/2026).
 *
 * - Xem: số chỉ tiêu tính lại từ bảng lương / đợt thưởng đã ghi sổ của quý (cả đơn vị), kết quả kiểm, số đã nộp 3335, hạn nộp, các lần đã nộp
 *   và chỉ tiêu đổi so với lần nộp gần nhất (cần khai bổ sung).
 * - Ghi nhận đã nộp: lưu bản chụp số chỉ tiêu, lần đầu (seq 0) hoặc bổ sung lần thứ n. Kiểm chặn sai ⇒ không lưu. Số không đổi so với lần
 *   gần nhất ⇒ không có gì để khai bổ sung. Từ đó bảng lương / đợt thưởng có kỳ trong quý không bỏ ghi sổ được (`assertNotDeclared`).
 * - Huỷ ghi nhận nộp nhầm: chỉ bản mới nhất, kèm lý do; bản trước đó (nếu có) lại là bản hiệu lực.
 * - Mở khai bổ sung (G10, NT-NS-007): kế toán trưởng mở quý đã nộp kèm lý do → bỏ ghi sổ được bảng trong quý; nộp bổ sung thì tự đóng;
 *   đóng không khai chỉ khi số không đổi. Bảng 01/KHBS = chỉ tiêu đổi: đã khai / nay / chênh. Đối chiếu 3335 theo quý (chỉ xem).
 * Tờ khai là của cả đơn vị (một pháp nhân): xem / nộp cần quyền mọi chi nhánh. Tệp XML chờ mẫu / XSD; thông tin người nộp thuế [04]–[10]
 * nằm ở hồ sơ sổ, module chưa có cổng đọc (ghi ở CAPABILITY-MAP).
 */
// [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08 (S044-21): service tờ khai 05/KK-TNCN, ghi nhận lần nộp, khoá bỏ ghi sổ quý đã nộp (đóng góp)
import { Errors, roundMoney, type ActionContext } from '@bizcity/module-sdk';
import { LEDGER } from '@ketoan/ledger-port';
import { remindDays, settingText } from './cai-dat.js';
import { deadlineState, lastDayOf } from './domain/bao-hiem.js';
import { FIGURE_LABELS, allocate05KK, changedAllocation, changedFigures, check05KK, declare05KK, pbtForm, quarterDeadline, quarterOf, type Figures } from './domain/to-khai.js';
import { periodRange } from './domain/thue-tncn.js';
import { oneBlock, throwIfBlocked, vnToday } from './service.js';
import { taxRows } from './store-qt.js';
import { changedQtt, computeQtt, xemQtt } from './to-khai-qtt.js';
import {
  branchTaxInfo, cancelDeclaration, closeOpening, getDeclaration, insertDeclaration, insertOpening, lastSubmitted, listDeclarations, listOpenings, openingFor, pitPaid,
  submittedFor, toDeclaration, toOpening,
} from './store-tk.js';
import type { Tx } from './store.js';

const QUARTER = /^\d{4}-Q[1-4]$/;
// [2026-12-18 09:02 PM khanhtd] PHASE-044 — G18 / NT-NS-012: kỳ YYYY = tờ khai năm 05/QTT, dùng chung lần nộp, huỷ, mở / đóng khai bổ sung (đóng góp)
const YEAR = /^\d{4}$/;
const kyLabel = (p: string) => (YEAR.test(p) ? `Năm ${p}` : `Quý ${p}`);
function declPeriod(p: string) {
  if (YEAR.test(p)) return;
  quarterRange(p);
}
/** Số chỉ tiêu hiện tại và chỉ tiêu đổi so với lần nộp gần nhất của kỳ (quý: 05/KK, năm: 05/QTT). */
async function changedOf(tx: Tx, period: string, last: Record<string, number> | null): Promise<string[]> {
  if (YEAR.test(period)) return changedQtt((await computeQtt(tx, Number(period))).figures, last);
  return changedFigures((await compute(tx, period)).figures, last);
}
const currentQuarter = () => quarterOf(vnToday().slice(0, 7));

function assertAllBranches(ctx: ActionContext) {
  if (ctx.branchScope) throw Errors.forbidden('Tờ khai 05/KK-TNCN lập cho cả đơn vị — cần quyền với mọi chi nhánh');
}

function quarterRange(period: string) {
  if (!QUARTER.test(period)) throw oneBlock('period', 'NS_TK_PERIOD', 'Kỳ tờ khai phải là quý YYYY-Q1…Q4');
  return periodRange(period)!;
}

/** `hq` = tỉnh trụ sở (NSU09); null = không cần phụ lục phân bổ (đối chiếu, đóng lần mở). */
async function compute(tx: Tx, period: string, hq: string | null = null) {
  const range = quarterRange(period);
  const rows = await taxRows(tx, range.from, range.to, null);
  const figures = declare05KK(rows);
  const paid = await pitPaid(tx, range.from, range.to);
  // [2026-12-18 08:38 PM khanhtd] PHASE-044 — G09 / NT-NS-015: phụ lục 05-1/PBT theo chi nhánh của bảng, chặn / cảnh báo đi chung kiểm trước khi nộp (đóng góp)
  const info = hq === null ? null : await branchTaxInfo(tx);
  const allocation = info && allocate05KK(rows, info, hq!);
  const pbt = (taxCode: string) => (info && allocation?.c14 ? pbtForm(rows, info, { province: hq!, taxCode }) : []);
  return { range, figures, paid, allocation, pbt, findings: [...check05KK(figures, paid), ...(allocation?.findings ?? [])] };
}

export async function xemToKhai(ctx: ActionContext, i: { period?: string }) {
  assertAllBranches(ctx);
  const period = i.period || currentQuarter();
  const within = await remindDays(ctx);
  const hq = (await settingText(ctx, 'taxHqProvince')) ?? '';
  const payerTaxCode = (await settingText(ctx, 'payerTaxCode')) ?? '';
  return ctx.data.module(async (tx) => {
    const { range, figures, paid, findings, allocation, pbt } = await compute(tx, period, hq);
    const history = (await listDeclarations(tx, period)).map(toDeclaration);
    const last = history.find((d) => d.status === 'submitted') ?? null;
    // [2026-12-18 08:22 AM khanhtd] PHASE-044 — G10 / NT-NS-007: lần mở khai bổ sung, bảng 01/KHBS (đóng góp)
    const openings = (await listOpenings(tx, period)).map(toOpening);
    const deadline = quarterDeadline(period);
    const due = deadlineState(deadline.slice(0, 7), vnToday(), last ? 0 : 1, within); // [2026-12-17 11:12 AM khanhtd] PHASE-044 — G14: số ngày nhắc theo cài đặt (đóng góp)
    return {
      period, ...range, figures, paid, findings, hqProvince: hq, allocation: { rows: allocation!.rows, hqPit: allocation!.hqPit, c14: allocation!.c14, form: pbt(payerTaxCode) }, deadline, daysLeft: due.daysLeft, state: due.state, history,
      next: last ? { seq: last.seq + 1, kind: 'bo-sung' as const } : { seq: 0, kind: 'lan-dau' as const },
      changed: changedFigures(figures, last?.figures ?? null), changedAllocation: last ? changedAllocation(allocation!.rows, last.allocation) : [],
      opening: openings.find((o) => o.status === 'open') ?? null, openings, khbs: khbsRows(figures, last?.figures ?? null),
    };
  });
}

export async function nopToKhai(ctx: ActionContext, i: { period: string; submittedDate: string; note?: string }) {
  assertAllBranches(ctx);
  const hq = (await settingText(ctx, 'taxHqProvince')) ?? '';
  const id = await ctx.data.module(async (tx) => {
    const { figures, findings, allocation } = await compute(tx, i.period, hq);
    throwIfBlocked('Tờ khai chưa đạt kiểm trước khi nộp', findings);
    const last = await lastSubmitted(tx, i.period, true);
    if (last && !changedFigures(figures, last.figures).length && !changedAllocation(allocation!.rows, last.allocation).length) {
      throw oneBlock('period', 'NS_TK_NO_CHANGE', `Số liệu quý ${i.period} không đổi so với lần nộp ${last.seq ? `bổ sung lần ${last.seq}` : 'đầu'} — không có gì để khai bổ sung`);
    }
    const quarterEnd = periodRange(i.period)!.to;
    if (i.submittedDate.slice(0, 7) <= quarterEnd) {
      throw oneBlock('submittedDate', 'NS_TK_DATE', `Ngày nộp phải sau khi hết quý ${i.period}`);
    }
    try {
      const id = await insertDeclaration(tx, ctx.tenant.id, { period: i.period, seq: last ? last.seq + 1 : 0, figures, allocation: allocation!.rows, submittedDate: i.submittedDate, note: (i.note ?? '').trim() }, ctx.actor.id);
      // [2026-12-18 08:22 AM khanhtd] PHASE-044 — G10 / NT-NS-007: nộp bổ sung thì lần mở đang hiệu lực tự đóng, quý khoá lại (đóng góp)
      const open = await openingFor(tx, i.period, true);
      if (open) await closeOpening(tx, open.id, { status: 'filed', declarationId: id }, ctx.actor.id);
      return id;
    } catch (err) {
      if ((err as { code?: string }).code === '23505') throw Errors.conflict('Người khác vừa ghi nhận nộp tờ khai quý này — tải lại', { cause: err });
      throw err;
    }
  });
  return ctx.data.module(async (tx) => toDeclaration((await getDeclaration(tx, id))!));
}

export async function huyToKhai(ctx: ActionContext, i: { id: string; version: number; reason: string }) {
  assertAllBranches(ctx);
  return ctx.data.module(async (tx) => {
    const d = await getDeclaration(tx, i.id, true);
    if (!d) throw Errors.notFound(`tờ khai ${i.id}`);
    if (d.status !== 'submitted') throw oneBlock('id', 'NS_TK_CANCELLED', 'Lần nộp này đã huỷ');
    const last = await lastSubmitted(tx, d.period);
    if (await openingFor(tx, d.period)) throw oneBlock('id', 'NS_TK_OPEN_EXISTS', `${kyLabel(d.period)} đang mở khai bổ sung — nộp bổ sung hoặc đóng lần mở trước khi huỷ lần nộp`);
    if (last && last.id !== d.id) throw oneBlock('id', 'NS_TK_NOT_LAST', `Chỉ huỷ được lần nộp mới nhất của ${kyLabel(d.period).toLowerCase()} (bổ sung lần ${last.seq})`);
    if (!(await cancelDeclaration(tx, d.id, i.version, i.reason, ctx.actor.id))) throw Errors.conflict('Tờ khai vừa được người khác sửa — tải lại', { cause: 'version' });
    return toDeclaration((await getDeclaration(tx, d.id))!);
  });
}

/** Bảng lương / đợt thưởng có kỳ (tháng chi) thuộc quý đã nộp tờ khai thì không bỏ ghi sổ — sửa số bằng khai bổ sung (quyết định 16/12/2026). */
export async function assertNotDeclared(tx: Tx, month: string): Promise<void> {
  const q = quarterOf(month);
  const d = await submittedFor(tx, q);
  if (d && !(await openingFor(tx, q))) { // [2026-12-18 08:22 AM khanhtd] PHASE-044 — G10 / NT-NS-007: quý đang mở khai bổ sung thì không chặn
    throw oneBlock('id', 'NS_TK_DA_NOP', `Quý ${q} đã nộp tờ khai 05/KK-TNCN (${d.seq ? `bổ sung lần ${d.seq}` : 'lần đầu'}, ngày ${d.submitted_date}) — không bỏ ghi sổ bảng kỳ ${month}. Sửa số bằng bảng truy lĩnh / truy thu trong quý rồi khai bổ sung, nhờ kế toán trưởng mở khai bổ sung (NSU11), hoặc huỷ ghi nhận nộp nếu nộp nhầm`);
  }
  const y = month.slice(0, 4);
  const dy = await submittedFor(tx, y);
  if (dy && !(await openingFor(tx, y))) {
    throw oneBlock('id', 'NS_TK_DA_NOP', `Năm ${y} đã nộp tờ khai quyết toán 05/QTT-TNCN (${dy.seq ? `bổ sung lần ${dy.seq}` : 'lần đầu'}, ngày ${dy.submitted_date}) — không bỏ ghi sổ bảng kỳ ${month}. Nhờ kế toán trưởng mở khai bổ sung năm (NSU11, thẻ Tờ khai 05/QTT), hoặc huỷ ghi nhận nộp nếu nộp nhầm`);
  }
}

// [2026-12-18 08:22 AM khanhtd] PHASE-044 — G10 / NT-NS-007: mở / đóng khai bổ sung, bảng 01/KHBS, đối chiếu 3335 (đóng góp)
/** Bảng 01/KHBS: chỉ tiêu đổi so với lần nộp gần nhất — số đã khai, số nay, chênh. */
export function khbsRows(now: Figures, last: Partial<Figures> | null) {
  const label = new Map(FIGURE_LABELS);
  return changedFigures(now, last).map((k) => {
    const declared = roundMoney(Number(last?.[k] ?? 0));
    return { key: k, label: label.get(k)!, declared, now: roundMoney(now[k]), diff: roundMoney(now[k] - declared) };
  });
}

/** Mở khai bổ sung quý đã nộp (kế toán trưởng / chủ đơn vị), bắt buộc lý do. */
export async function moKhaiBoSung(ctx: ActionContext, i: { period: string; reason: string }) {
  assertAllBranches(ctx);
  declPeriod(i.period);
  const reason = i.reason.trim();
  if (!reason) throw oneBlock('reason', 'VALIDATION_ERROR', 'Ghi lý do mở khai bổ sung');
  await ctx.data.module(async (tx) => {
    const last = await lastSubmitted(tx, i.period, true);
    if (!last) throw oneBlock('period', 'NS_TK_NOT_DECLARED', `${kyLabel(i.period)} chưa nộp tờ khai — bảng trong kỳ chưa bị khoá, không cần mở khai bổ sung`);
    if (await openingFor(tx, i.period)) throw oneBlock('period', 'NS_TK_OPEN_EXISTS', `${kyLabel(i.period)} đang mở khai bổ sung`);
    try {
      await insertOpening(tx, ctx.tenant.id, { period: i.period, declarationId: last.id, reason }, ctx.actor.id);
    } catch (err) {
      if ((err as { code?: string }).code === '23505') throw Errors.conflict('Người khác vừa mở khai bổ sung quý này — tải lại', { cause: err });
      throw err;
    }
  });
  return YEAR.test(i.period) ? xemQtt(ctx, { year: Number(i.period) }) : xemToKhai(ctx, { period: i.period });
}

/** Đóng lần mở mà không khai: chỉ khi số chỉ tiêu không đổi so với lần nộp gần nhất. */
export async function dongKhaiBoSung(ctx: ActionContext, i: { period: string; reason: string }) {
  assertAllBranches(ctx);
  declPeriod(i.period);
  const reason = i.reason.trim();
  if (!reason) throw oneBlock('reason', 'VALIDATION_ERROR', 'Ghi lý do đóng không khai');
  const hq = (await settingText(ctx, 'taxHqProvince')) ?? '';
  await ctx.data.module(async (tx) => {
    const open = await openingFor(tx, i.period, true);
    if (!open) throw oneBlock('period', 'NS_TK_NOT_OPEN', `${kyLabel(i.period)} không có lần mở khai bổ sung nào đang hiệu lực`);
    const last = await lastSubmitted(tx, i.period);
    const changed = await changedOf(tx, i.period, last?.figures ?? null);
    if (changed.length) {
      throw oneBlock('period', 'NS_TK_OPEN_CHANGED', `Số chỉ tiêu ${kyLabel(i.period).toLowerCase()} đã đổi so với lần nộp gần nhất (${changed.map((k) => `[${k.slice(1)}]`).join(', ')}) — ghi nhận nộp khai bổ sung, hoặc sửa bảng lại cho khớp rồi mới đóng`);
    }
    const moved = last && !YEAR.test(i.period) ? changedAllocation((await compute(tx, i.period, hq)).allocation!.rows, last.allocation) : [];
    if (moved.length) {
      throw oneBlock('period', 'NS_TK_OPEN_CHANGED', `Phụ lục phân bổ 05-1/PBT đã đổi so với lần nộp gần nhất (chi nhánh ${moved.join(', ')}) — ghi nhận nộp khai bổ sung thay vì đóng`);
    }
    await closeOpening(tx, open.id, { status: 'closed', reason }, ctx.actor.id);
  });
  return YEAR.test(i.period) ? xemQtt(ctx, { year: Number(i.period) }) : xemToKhai(ctx, { period: i.period });
}

// [2026-12-21 08:29 PM khanhtd] PHASE-044 — G08: kế toán chốt lệch 3335 với tờ khai hiện ở "Việc cần làm" (đóng góp)
/** Phát sinh, số dư sổ của tài khoản thuế TNCN trong quý, mọi chi nhánh. Gọi ngoài ctx.data.module. */
async function ledgerOf(ctx: ActionContext, account: string, range: { from: string; to: string }) {
  const rows = await ctx.port(LEDGER).query({ from: `${range.from}-01`, to: lastDayOf(range.to), accounts: [account], groupBy: ['account'] });
  const sum = (f: (x: (typeof rows)[number]) => number) => roundMoney(rows.reduce((a, x) => a + f(x), 0));
  return { account, credit: sum((x) => x.credit), debit: sum((x) => x.debit), closing: sum((x) => -x.closing) };
}

/** Trong các quý hỏi, quý đã nộp tờ khai mà phát sinh Có của tài khoản trên sổ khác [42] đã khai. */
export async function quyLech3335(ctx: ActionContext, account: string, quarters: readonly string[]): Promise<{ period: string; submittedDate: string }[]> {
  const declared = await ctx.data.module(async (tx) => Promise.all(quarters.map((q) => lastSubmitted(tx, q))));
  const out: { period: string; submittedDate: string }[] = [];
  for (const d of declared) {
    if (!d) continue;
    const { credit } = await ledgerOf(ctx, account, quarterRange(d.period));
    if (credit !== roundMoney(Number(d.figures.c42 ?? 0))) out.push({ period: d.period, submittedDate: d.submitted_date });
  }
  return out;
}

const cmp = (a: number | null, b: number | null) => (a === null || b === null ? 'na' : roundMoney(a) === roundMoney(b) ? 'match' : 'mismatch');

/**
 * Đối chiếu 3335 theo quý (chỉ xem): thuế đã khấu trừ trên bảng ([42] tính lại) · [42] đã khai lần gần nhất · đã nộp (phiếu nộp thuế) ·
 * sổ tài khoản người xem nhập (module không tự biết tài khoản): phát sinh Có / Nợ trong quý, số dư Có cuối quý, mọi chi nhánh.
 */
export async function doiChieu3335(ctx: ActionContext, i: { period?: string; account?: string }) {
  assertAllBranches(ctx);
  const period = i.period || currentQuarter();
  const r = await ctx.data.module(async (tx) => {
    const { range, figures, paid } = await compute(tx, period);
    const last = await lastSubmitted(tx, period);
    return { range, withheld: roundMoney(figures.c42), declared: last ? roundMoney(Number(last.figures.c42 ?? 0)) : null, declaredSeq: last?.seq ?? null, paid: roundMoney(paid) };
  });
  const ledger = i.account ? await ledgerOf(ctx, i.account, r.range) : null;
  const checks = [
    { key: 'declared', label: 'Thuế khấu trừ trên bảng ↔ [42] đã khai', left: r.withheld, right: r.declared, state: cmp(r.withheld, r.declared) },
    { key: 'paid', label: 'Thuế khấu trừ trên bảng ↔ đã nộp', left: r.withheld, right: r.paid, state: cmp(r.withheld, r.paid) },
    { key: 'ledgerCredit', label: 'Thuế khấu trừ trên bảng ↔ phát sinh Có sổ', left: r.withheld, right: ledger?.credit ?? null, state: cmp(r.withheld, ledger?.credit ?? null) },
    { key: 'ledgerDebit', label: 'Đã nộp ↔ phát sinh Nợ sổ', left: r.paid, right: ledger?.debit ?? null, state: cmp(r.paid, ledger?.debit ?? null) },
  ];
  return { period, from: r.range.from, to: r.range.to, withheld: r.withheld, declared: r.declared, declaredSeq: r.declaredSeq, paid: r.paid, ledger, checks,
    matched: checks.every((c) => c.state !== 'mismatch') };
}
