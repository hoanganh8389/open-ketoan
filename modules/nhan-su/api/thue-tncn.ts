/**
 * Thuế TNCN (PHASE-044 B9, S044-11; §6 bản mô tả nghiệp vụ): dữ liệu thuế theo năm (cam kết, uỷ quyền), bảng kê đã khấu trừ theo
 * tháng / quý, quyết toán năm thay nhân viên uỷ quyền.
 *
 * - Khấu trừ hằng tháng nằm ở bảng lương / đợt thưởng (B2, B8); B9 thêm cách khấu trừ không cư trú và vãng lai (domain/luong.ts).
 * - Bảng kê: dòng của bảng lương / đợt thưởng đã ghi sổ có kỳ chi trong tháng / quý; tổng thuế = Σ thuế đã khấu trừ trên các bảng.
 * - Quyết toán năm: một bản / năm cho cả đơn vị (người lập cần quyền mọi chi nhánh). Tham số thuế đọc tại ngày 31/12 của năm.
 *   Ghi sổ: mỗi người đủ điều kiện có chênh lệch một phiếu kế toán theo lý do (thiếu: Nợ 33411 / Có 3335; thừa: Nợ 3335 / Có 33411),
 *   đối tượng cơ quan thuế, chiều nhân viên. Số chênh lệch bù trừ vào số còn phải chi của bảng lương kỳ bù trừ (chi-luong.ts) và vào
 *   số thuế phải nộp của bảng đó. Bảng / đợt trong năm đổi sau lần tính → ghi sổ chặn NS_QT_STALE.
 * Không viết số tài khoản.
 */
// [2026-12-13 05:40 PM khanhtd] PHASE-044 — B9 (S044-11): service dữ liệu thuế năm, bảng kê, quyết toán năm (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { LEDGER } from '@ketoan/ledger-port';
import { payParams } from './bang-luong.js';
import { settingText } from './cai-dat.js';
import { buildPaymentDoc } from './domain/so-sach.js';
import {
  buildTaxList, checkSettleHead, checkSettlePosting, periodRange, settleDocKey, settleDocNo, settleEmployee, type SettleLine, type TaxRow,
} from './domain/thue-tncn.js';
import { assertBranch, oneBlock, scopeOf, throwIfBlocked } from './service.js';
import { getEmployee, type Tx } from './store.js';
import {
  authorizedOf, getSettlement, getTaxYear, insertSettlement, insertTaxYear, listSettlements, listTaxYears, openSettlement, patchSettlement,
  paymentsOnApplyPeriod, replaceSettlementLines, setSettlementLineDoc, settlementLines, taxRows, toSettlement, updateTaxYear, type SettlementRow,
} from './store-qt.js';

const stale = () => Errors.conflict('Bản quyết toán vừa được người khác sửa — tải lại rồi làm tiếp', { cause: 'version' });

// ── Dữ liệu thuế theo năm ────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dsThueNam(ctx: ActionContext, i: { year: number; branchCodes?: string }) {
  const asked = i.branchCodes ? i.branchCodes.split(',').map((s) => s.trim()).filter(Boolean) : null;
  return ctx.data.module(async (tx) => {
    const items = (await listTaxYears(tx, i.year, scopeOf(ctx, asked))).map((r) => ({
      employeeId: r.employee_id, employeeCode: r.code, employeeName: r.full_name, branchCode: r.branch_code, isActive: r.is_active, taxResident: r.tax_resident,
      id: r.id, commitment: r.commitment, authorized: r.authorized, note: r.note, version: r.row_version,
    }));
    return { year: i.year, items, count: items.length };
  });
}

export type ThueNamIn = { employeeId: string; year: number; commitment: boolean; authorized: boolean; note?: string; version?: number | null };

/** Lưu cam kết / uỷ quyền một người một năm. Người không cư trú không uỷ quyền quyết toán được. */
export async function luuThueNam(ctx: ActionContext, i: ThueNamIn) {
  await ctx.data.module(async (tx) => {
    const emp = await getEmployee(tx, i.employeeId);
    if (!emp) throw Errors.notFound(`nhân viên ${i.employeeId}`);
    assertBranch(ctx, emp.branch_code);
    if (i.authorized && !emp.tax_resident) {
      throw oneBlock('authorized', 'NS_QT_AUTH_NON_RESIDENT', `${emp.code}: cá nhân không cư trú không uỷ quyền quyết toán được — bỏ chọn uỷ quyền`);
    }
    const v = { commitment: i.commitment, authorized: i.authorized, note: (i.note ?? '').trim() };
    const cur = await getTaxYear(tx, i.employeeId, i.year);
    if (!cur) {
      await insertTaxYear(tx, ctx.tenant.id, { employeeId: i.employeeId, year: i.year, ...v }, ctx.actor.id);
    } else if (i.version == null || !(await updateTaxYear(tx, cur.id, i.version, v, ctx.actor.id))) {
      throw Errors.conflict('Dữ liệu thuế năm của nhân viên vừa được người khác sửa — tải lại rồi làm tiếp', { cause: 'version' });
    }
  });
  return dsThueNam(ctx, { year: i.year });
}

// ── Bảng kê đã khấu trừ ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Bảng kê thuế đã khấu trừ của tháng (YYYY-MM) hoặc quý (YYYY-Qn) — số liệu cho tờ khai khấu trừ và đối chiếu 3335. */
export async function bangKe(ctx: ActionContext, i: { period: string; branchCodes?: string }) {
  const range = periodRange(i.period);
  if (!range) throw oneBlock('period', 'NS_QT_PERIOD', 'Kỳ bảng kê phải là tháng YYYY-MM hoặc quý YYYY-Q1…Q4');
  const asked = i.branchCodes ? i.branchCodes.split(',').map((s) => s.trim()).filter(Boolean) : null;
  return ctx.data.module(async (tx) => {
    const rows = await taxRows(tx, range.from, range.to, scopeOf(ctx, asked));
    return { period: i.period, ...range, ...buildTaxList(rows) };
  });
}

// ── Quyết toán năm ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

const toLine = (l: Awaited<ReturnType<typeof settlementLines>>[number]) => ({
  id: l.id, employeeId: l.employee_id, employeeCode: l.code, employeeName: l.full_name, taxCode: l.tax_code, branchCode: l.branch_code,
  eligible: l.eligible, reasons: l.reasons, taxable: Number(l.taxable), selfDeduction: Number(l.self_deduction), dependentDeduction: Number(l.dependent_deduction),
  insurance: Number(l.insurance), assessable: Number(l.assessable), annualTax: Number(l.annual_tax), withheld: Number(l.withheld), diff: Number(l.diff),
  months: l.months, runs: l.runs, docKey: l.doc_key, ledgerStatus: l.ledger_status,
});

async function detail(tx: Tx, id: string) {
  const s = await getSettlement(tx, id);
  if (!s) throw Errors.notFound(`quyết toán ${id}`);
  const lines = (await settlementLines(tx, id)).map(toLine);
  const ok = lines.filter((l) => l.eligible);
  const totals = {
    people: lines.length, eligible: ok.length,
    due: ok.filter((l) => l.diff > 0).reduce((a, l) => a + l.diff, 0),
    refund: ok.filter((l) => l.diff < 0).reduce((a, l) => a - l.diff, 0),
    annualTax: ok.reduce((a, l) => a + l.annualTax, 0), withheld: ok.reduce((a, l) => a + l.withheld, 0),
  };
  return { ...toSettlement(s), lines, totals };
}

/** Quyết toán là việc của cả đơn vị (một pháp nhân): người lập / ghi sổ cần quyền mọi chi nhánh. */
function assertAllBranches(ctx: ActionContext) {
  if (ctx.branchScope) throw Errors.forbidden('Quyết toán thuế năm tính cho cả đơn vị — cần quyền với mọi chi nhánh');
}

export async function dsQuyetToan(ctx: ActionContext, i: { all?: boolean }) {
  return ctx.data.module(async (tx) => {
    const items = (await listSettlements(tx, Boolean(i.all))).map(toSettlement);
    return { items, count: items.length };
  });
}

export async function chiTietQuyetToan(ctx: ActionContext, id: string) {
  assertAllBranches(ctx);
  return ctx.data.module((tx) => detail(tx, id));
}

type YearParams = { selfDeductionMonth: number; brackets: { upTo: number | null; ratePct: number }[]; snapshot: Record<string, unknown> };

/** Tham số thuế tại 31/12 của năm. Gọi NGOÀI ctx.data.module. */
async function yearParams(ctx: ActionContext, year: number): Promise<YearParams> {
  const snap = await payParams(ctx, `${year}-12-31`);
  const v = snap.values;
  return {
    selfDeductionMonth: v.TNCN_GIAM_TRU_BAN_THAN,
    brackets: [
      { upTo: v.TNCN_BAC_1_DEN, ratePct: v.TNCN_THUE_SUAT_1 }, { upTo: v.TNCN_BAC_2_DEN, ratePct: v.TNCN_THUE_SUAT_2 },
      { upTo: v.TNCN_BAC_3_DEN, ratePct: v.TNCN_THUE_SUAT_3 }, { upTo: v.TNCN_BAC_4_DEN, ratePct: v.TNCN_THUE_SUAT_4 },
      { upTo: null, ratePct: v.TNCN_THUE_SUAT_5 },
    ],
    snapshot: { library: snap.snapshot.library, libraryVersion: snap.snapshot.libraryVersion, at: snap.snapshot.at,
      selfDeduction: v.TNCN_GIAM_TRU_BAN_THAN, dependentDeduction: v.TNCN_GIAM_TRU_NPT },
  };
}

type Computed = SettleLine & { employeeId: string; branchCode: string };

/** Tính quyết toán cho mọi người có thu nhập ở bảng đã ghi sổ trong năm. */
async function computeYear(tx: Tx, year: number, p: YearParams): Promise<Computed[]> {
  const rows = await taxRows(tx, `${year}-01`, `${year}-12`, null);
  const auth = await authorizedOf(tx, year);
  const by = new Map<string, typeof rows>();
  for (const r of rows) by.set(r.employeeId, [...(by.get(r.employeeId) ?? []), r]);
  return [...by.entries()].map(([emp, list]) => ({
    employeeId: emp, branchCode: list[0]!.branchCode,
    ...settleEmployee(list as TaxRow[], { authorized: auth.has(emp), active: list[0]!.isActive, selfDeductionMonth: p.selfDeductionMonth, brackets: p.brackets }),
  }));
}

export type QtHeadIn = { year: number; applyPeriod: string; settleDate: string; note?: string };

export async function lapQuyetToan(ctx: ActionContext, i: QtHeadIn) {
  assertAllBranches(ctx);
  throwIfBlocked('Quyết toán chưa đúng — xem các ô được đánh dấu', checkSettleHead(i));
  const p = await yearParams(ctx, i.year);
  const id = await ctx.data.module(async (tx) => {
    if (await openSettlement(tx, i.year)) {
      throw oneBlock('year', 'NS_QT_EXISTS', `Năm ${i.year} đã có bản quyết toán chưa huỷ — mở bản đó, hoặc huỷ bản nháp rồi lập lại`);
    }
    const id = await insertSettlement(tx, ctx.tenant.id, { year: i.year, applyPeriod: i.applyPeriod, settleDate: i.settleDate, note: (i.note ?? '').trim() }, ctx.actor.id);
    await replaceSettlementLines(tx, ctx.tenant.id, id, await computeYear(tx, i.year, p));
    const s = (await getSettlement(tx, id))!;
    if (!(await patchSettlement(tx, id, s.row_version, { params: p.snapshot, computed: true }, ctx.actor.id))) throw stale();
    return id;
  });
  return ctx.data.module((tx) => detail(tx, id));
}

async function lockDraft(tx: Tx, id: string, version: number, want: SettlementRow['status'][], what: string) {
  const s = await getSettlement(tx, id, true);
  if (!s) throw Errors.notFound(`quyết toán ${id}`);
  if (s.row_version !== version) throw stale();
  if (!want.includes(s.status)) throw Errors.conflict(`Bản quyết toán năm ${s.year} đang ở trạng thái "${s.status}" — không ${what} được`, { cause: 'state', status: s.status });
  return s;
}

/** Tính lại (nháp): đọc lại các bảng đã ghi sổ trong năm, uỷ quyền, tham số; đổi kỳ bù trừ / ngày / ghi chú nếu gửi. */
export async function tinhQuyetToan(ctx: ActionContext, i: { id: string; version: number } & Partial<QtHeadIn>) {
  assertAllBranches(ctx);
  const head = await ctx.data.module((tx) => getSettlement(tx, i.id));
  if (!head) throw Errors.notFound(`quyết toán ${i.id}`);
  const h = { year: head.year, applyPeriod: i.applyPeriod ?? head.apply_period, settleDate: i.settleDate ?? head.settle_date };
  throwIfBlocked('Quyết toán chưa đúng — xem các ô được đánh dấu', checkSettleHead(h));
  const p = await yearParams(ctx, head.year);
  await ctx.data.module(async (tx) => {
    const s = await lockDraft(tx, i.id, i.version, ['draft'], 'tính lại');
    await replaceSettlementLines(tx, ctx.tenant.id, s.id, await computeYear(tx, s.year, p));
    const ok = await patchSettlement(tx, s.id, s.row_version, {
      apply_period: h.applyPeriod, settle_date: h.settleDate, note: i.note === undefined ? undefined : i.note.trim(), params: p.snapshot, computed: true,
    }, ctx.actor.id);
    if (!ok) throw stale();
  });
  return ctx.data.module((tx) => detail(tx, i.id));
}

/** So số đã lưu với số tính lại: bảng / đợt trong năm vừa ghi sổ / bỏ ghi sổ, hoặc uỷ quyền đổi sau lần tính. */
function sameResult(saved: ReturnType<typeof toLine>[], now: Computed[]): boolean {
  if (saved.length !== now.length) return false;
  const m = new Map(now.map((x) => [x.employeeId, x]));
  return saved.every((l) => {
    const n = m.get(l.employeeId);
    return !!n && n.eligible === l.eligible && n.taxable === l.taxable && n.withheld === l.withheld && n.diff === l.diff;
  });
}

export async function ghiSoQuyetToan(ctx: ActionContext, i: { id: string; version: number }) {
  assertAllBranches(ctx);
  const head = await ctx.data.module((tx) => getSettlement(tx, i.id));
  if (!head) throw Errors.notFound(`quyết toán ${i.id}`);
  const p = await yearParams(ctx, head.year);
  const settings = {
    reasonDue: await settingText(ctx, 'reasonPitSettleDue'), reasonRefund: await settingText(ctx, 'reasonPitSettleRefund'), remitTax: await settingText(ctx, 'remitTax'),
  };
  const { s, docs } = await ctx.data.module(async (tx) => {
    const s = await lockDraft(tx, i.id, i.version, ['draft'], 'ghi sổ');
    const lines = (await settlementLines(tx, s.id)).map(toLine);
    if (!sameResult(lines, await computeYear(tx, s.year, p))) {
      throw oneBlock('lines', 'NS_QT_STALE', `Bảng lương / đợt thưởng năm ${s.year} hoặc uỷ quyền đã đổi sau lần tính — bấm Tính lại`);
    }
    const post = lines.filter((l) => l.eligible && l.diff !== 0);
    throwIfBlocked('Chưa đủ cài đặt để ghi sổ quyết toán', checkSettlePosting(post.map((l) => l.diff), settings));
    const version = s.doc_version + 1;
    const docs = post.map((l) => ({
      lineId: l.id,
      doc: buildPaymentDoc({
        docKey: settleDocKey(s.id, l.employeeId), docNo: settleDocNo(s.year, s.id, l.employeeCode), branchCode: l.branchCode, payDate: s.settle_date,
        reasonCode: l.diff > 0 ? settings.reasonDue! : settings.reasonRefund!, amount: Math.abs(l.diff), version, partnerCode: settings.remitTax!,
        employee: { code: l.employeeCode, name: l.employeeName },
        description: `Quyết toán thuế TNCN năm ${s.year} — ${l.employeeCode}: ${l.diff > 0 ? 'thuế còn thiếu' : 'thuế nộp thừa'}, bù trừ kỳ lương ${s.apply_period}`,
      }),
    }));
    return { s, docs };
  });
  const done: { lineId: string; docKey: string; status: string }[] = [];
  for (const { lineId, doc } of docs) {
    if (doc.version > 1) {
      const st = await ctx.port(LEDGER).get(doc.docKey);
      if (st && st.status !== 'cancelled') throw Errors.conflict(`Chứng từ ${doc.docNo} trong sổ đang ở trạng thái "${st.status}" — chờ huỷ xong ở Trạm chứng từ (ACC14) rồi ghi sổ lại`);
    }
    const res = await ctx.port(LEDGER).submit(doc);
    if (res.status === 'error') {
      throw Errors.validation(`Sổ không nhận phiếu quyết toán ${doc.docNo}: ${res.error?.message ?? 'lỗi định khoản'} — sửa lý do (ACC18) / cài đặt rồi ghi sổ lại`,
        { findings: [{ code: res.error?.code ?? 'NS_SO_REJECTED', title: res.error?.message ?? 'Sổ không nhận phiếu quyết toán', level: 'block' }] });
    }
    done.push({ lineId, docKey: doc.docKey, status: res.status });
  }
  await ctx.data.module(async (tx) => {
    for (const d of done) await setSettlementLineDoc(tx, d.lineId, d.docKey, d.status);
    const ok = await patchSettlement(tx, s.id, i.version, { status: 'posted', doc_version: s.doc_version + 1, posted: true, cancelled_reason: null }, ctx.actor.id);
    if (!ok) throw stale();
  });
  return ctx.data.module((tx) => detail(tx, i.id));
}

/** Bỏ ghi sổ: đảo các phiếu quyết toán, bản về nháp. Chặn khi bảng lương kỳ bù trừ đã có phiếu chi lương / nộp thuế. */
export async function boGhiSoQuyetToan(ctx: ActionContext, i: { id: string; version: number; reason: string }) {
  assertAllBranches(ctx);
  const { s, keys } = await ctx.data.module(async (tx) => {
    const s = await lockDraft(tx, i.id, i.version, ['posted'], 'bỏ ghi sổ');
    const lines = (await settlementLines(tx, s.id)).filter((l) => l.doc_key);
    const n = await paymentsOnApplyPeriod(tx, s.apply_period, [...new Set(lines.map((l) => l.branch_code))]);
    if (n) {
      throw Errors.conflict(`Bảng lương kỳ bù trừ ${s.apply_period} đã có ${n} phiếu chi lương / nộp thuế — huỷ các phiếu đó trước`,
        { findings: [{ code: 'NS_QT_APPLIED', title: 'Kỳ bù trừ đã chi lương / nộp thuế', level: 'block' }] });
    }
    return { s, keys: lines.map((l) => ({ id: l.id, key: l.doc_key! })) };
  });
  const states: { id: string; state: string }[] = [];
  for (const k of keys) {
    const res = await ctx.port(LEDGER).cancel(k.key, i.reason);
    states.push({ id: k.id, state: res.cancelled ? 'cancelled' : res.requested ? 'cancel_requested' : 'posted' });
  }
  await ctx.data.module(async (tx) => {
    for (const x of states) await setSettlementLineDoc(tx, x.id, null, x.state);
    const ok = await patchSettlement(tx, s.id, i.version, { status: 'draft', cancelled_reason: i.reason, posted: null }, ctx.actor.id);
    if (!ok) throw stale();
  });
  return ctx.data.module((tx) => detail(tx, i.id));
}

export async function huyQuyetToan(ctx: ActionContext, i: { id: string; version: number; reason: string }) {
  assertAllBranches(ctx);
  await ctx.data.module(async (tx) => {
    const s = await lockDraft(tx, i.id, i.version, ['draft'], 'huỷ');
    if (!(await patchSettlement(tx, s.id, s.row_version, { status: 'cancelled', cancelled_reason: i.reason }, ctx.actor.id))) throw stale();
  });
  return ctx.data.module((tx) => detail(tx, i.id));
}
