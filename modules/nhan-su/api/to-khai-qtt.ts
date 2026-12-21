/**
 * Tờ khai quyết toán thuế TNCN năm 05/QTT-TNCN (PHASE-044 G18, NT-NS-012; quyết định 18/12/2026: làm tờ khai chính theo ánh xạ đề xuất,
 * chờ kế toán xác nhận; phụ lục 05-1/2/3 ở phu-luc-qtt.ts, XML chờ mẫu).
 *
 * - Xem: số chỉ tiêu tính lại từ bảng đã ghi sổ của năm và bảng quyết toán năm đã ghi sổ, kết quả kiểm (đối chiếu [42] bốn quý đã khai),
 *   dòng còn phải nộp nhỏ ([41] chỉ báo), hạn nộp, các lần đã nộp, chỉ tiêu đổi so với lần nộp gần nhất.
 * - Ghi nhận đã nộp: lưu bản chụp số chỉ tiêu và ba phụ lục ở `pit_declarations` kỳ YYYY (cùng bảng với 05/KK). Từ đó bảng có kỳ trong năm không bỏ ghi sổ được
 *   (`assertNotDeclared` của 05/KK kiểm cả năm). Huỷ ghi nhận, mở / đóng khai bổ sung dùng chung action của 05/KK (kỳ YYYY).
 */
// [2026-12-18 09:01 PM khanhtd] PHASE-044 — G18 / NT-NS-012: service tờ khai 05/QTT-TNCN, ghi nhận lần nộp năm (đóng góp)
import { Errors, roundMoney, type ActionContext } from '@bizcity/module-sdk';
import { remindDays } from './cai-dat.js';
import { deadlineState } from './domain/bao-hiem.js';
import { QTT_KEYS, check05QTT, declare05QTT, quartersOf, smallDue, yearDeadline, type QttFigures, type QttKey } from './domain/to-khai-qtt.js';
import { declare05KK } from './domain/to-khai.js';
import { periodRange } from './domain/thue-tncn.js';
import { computeAnnexes } from './phu-luc-qtt.js';
import { oneBlock, throwIfBlocked, vnToday } from './service.js';
import { authorizedOf, settledLines, taxRows } from './store-qt.js';
import { closeOpening, getDeclaration, insertDeclaration, lastSubmitted, listDeclarations, listOpenings, openingFor, toDeclaration, toOpening } from './store-tk.js';
import type { Tx } from './store.js';

const YEAR = /^\d{4}$/;

function assertAllBranches(ctx: ActionContext) {
  if (ctx.branchScope) throw Errors.forbidden('Tờ khai 05/QTT-TNCN lập cho cả đơn vị — cần quyền với mọi chi nhánh');
}

/** Chỉ tiêu đổi so với lần nộp gần nhất (cần khai bổ sung). */
export function changedQtt(now: QttFigures, last: Record<string, number> | null): QttKey[] {
  if (!last) return [];
  return QTT_KEYS.filter((k) => roundMoney(now[k]) !== roundMoney(Number(last[k] ?? 0)));
}

/** Số chỉ tiêu và kết quả kiểm của năm `year` (cả đơn vị). */
export async function computeQtt(tx: Tx, year: number) {
  const rows = await taxRows(tx, `${year}-01`, `${year}-12`, null);
  const settled = await settledLines(tx, year);
  const figures = declare05QTT(rows, settled);
  const quarters = [];
  for (const q of quartersOf(year)) {
    const r = periodRange(q)!;
    const now = declare05KK(rows.filter((x) => x.period >= r.from && x.period <= r.to)).c42;
    const last = await lastSubmitted(tx, q);
    quarters.push({ period: q, declared: last ? Number(last.figures.c42 ?? 0) : null, now });
  }
  const authorized = (await authorizedOf(tx, year)).size;
  return { figures, quarters, small: smallDue(settled), findings: check05QTT(figures, quarters, authorized) };
}

export async function xemQtt(ctx: ActionContext, i: { year?: number }) {
  assertAllBranches(ctx);
  const year = i.year ?? Number(vnToday().slice(0, 4)) - 1;
  const within = await remindDays(ctx);
  return ctx.data.module(async (tx) => {
    const { figures, quarters, small, findings } = await computeQtt(tx, year);
    const period = String(year);
    const history = (await listDeclarations(tx, period)).map(toDeclaration);
    const last = history.find((d) => d.status === 'submitted') ?? null;
    const openings = (await listOpenings(tx, period)).map(toOpening);
    const deadline = yearDeadline(year);
    const due = deadlineState(deadline.slice(0, 7), vnToday(), last ? 0 : 1, within);
    return {
      year, period, from: `${year}-01`, to: `${year}-12`, figures, quarters, small, findings, deadline, daysLeft: due.daysLeft, state: due.state, history,
      next: last ? { seq: last.seq + 1, kind: 'bo-sung' as const } : { seq: 0, kind: 'lan-dau' as const },
      changed: changedQtt(figures, last?.figures ?? null),
      opening: openings.find((o) => o.status === 'open') ?? null, openings,
    };
  });
}

export async function nopQtt(ctx: ActionContext, i: { year: number; submittedDate: string; note?: string }) {
  assertAllBranches(ctx);
  const period = String(i.year);
  if (!YEAR.test(period)) throw oneBlock('year', 'VALIDATION_ERROR', 'Năm quyết toán gồm 4 chữ số');
  const id = await ctx.data.module(async (tx) => {
    const { figures, findings } = await computeQtt(tx, i.year);
    throwIfBlocked('Tờ khai 05/QTT chưa đạt kiểm trước khi nộp', findings);
    const last = await lastSubmitted(tx, period, true);
    if (last && !changedQtt(figures, last.figures).length) {
      throw oneBlock('year', 'NS_TK_NO_CHANGE', `Số liệu năm ${period} không đổi so với lần nộp ${last.seq ? `bổ sung lần ${last.seq}` : 'đầu'} — không có gì để khai bổ sung`);
    }
    if (i.submittedDate.slice(0, 4) <= period) throw oneBlock('submittedDate', 'NS_TK_DATE', `Ngày nộp phải sau khi hết năm ${period}`);
    try {
      const id = await insertDeclaration(tx, ctx.tenant.id, { period, seq: last ? last.seq + 1 : 0, figures, allocation: [], annexes: await computeAnnexes(tx, i.year), submittedDate: i.submittedDate, note: (i.note ?? '').trim() }, ctx.actor.id);
      const open = await openingFor(tx, period, true);
      if (open) await closeOpening(tx, open.id, { status: 'filed', declarationId: id }, ctx.actor.id);
      return id;
    } catch (err) {
      if ((err as { code?: string }).code === '23505') throw Errors.conflict('Người khác vừa ghi nhận nộp tờ khai năm này — tải lại', { cause: err });
      throw err;
    }
  });
  return ctx.data.module(async (tx) => toDeclaration((await getDeclaration(tx, id))!));
}
