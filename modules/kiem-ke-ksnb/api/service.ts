/**
 * Nghiệp vụ kiểm kê bằng điện thoại + kiểm soát nội bộ (NT-KHO-020).
 *
 * Nhiệm vụ đi: Nháp → Đã giao → Đang đếm → (Nộp) Chờ đếm lần hai | Chờ chốt → (Chốt) Đã chốt | Hoàn thành → (Biên bản) Đã lập biên bản →
 * (Gửi đề xuất điều chỉnh) Hoàn thành. Huỷ được khi chưa chốt.
 *
 * Kiểm kê mù (BR-01): lệnh của màn Đếm không bao giờ trả tồn sổ, số lần một (khi đếm lần hai) hay giá trị. Tồn sổ chụp ở lần quét đầu
 * của từng mã (GĐ-02). Số đếm chỉ ghi qua màn Đếm; web chỉ chốt hoặc trả lại (FR-06).
 *
 * Đề xuất điều chỉnh = biên bản kiểm kê KHO02 nháp: MÀN gọi thẳng `POST /api/v1/kho/kiem-ke` bằng phiên người lập (module không tự ghi chứng từ
 * của phân hệ Kho), rồi gọi `bien-ban.gui` kèm số biên bản. Tồn chỉ đổi khi kế toán ghi nhận chênh lệch ở KHO02.
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — nghiệp vụ nhiệm vụ kiểm kê, đếm mù, biên bản, cảnh báo, chỉ số KSNB (đóng góp)
// [2026-12-22 03:35 PM kiennt] NT-KHO-020 — BR-01: người không lập / không kiểm soát chỉ thấy tiến độ khi nhiệm vụ chưa chốt — không tồn sổ, số đếm, chênh lệch (RS-01) (đóng góp)
// [2026-12-23 08:24 AM kiennt] NT-KHO-020 — mã quyền module sang tiếng Anh theo khung phân quyền mới (đóng góp)
import { Errors, roundMoney, type ActionContext } from '@bizcity/module-sdk';
import {
  ALERT_LABEL, CAN_HAN_NGAY, causeFits, countedAt, CAUSES, CONCLUSION_LABEL, HANDLES, KIND_ALERT_LABEL, KIND_LABEL, KPIS, LEVEL_LABEL, NGHI_THAT_THOAT, NGUONG_CUA_HANG_PCT, NGUONG_GIA_TRI,
  NGUONG_PCT, TASK_LABEL, TOI_DA_DE_XUAT, alertCode, alertSeries, classifyRisk, computeKpis, dueOf, emptyAgg, isOver, lineDiff, lineKind, lineResult, nextAlert,
  nowVn, pickSuggestions, quyDoi, reportErrors, sumAgg, taskCode, taskSeries, todayVn,
  type AlertKind, type AlertLevel, type AlertStatus, type AlertVerb, type Conclusion, type ReportRow, type StoreAgg, type TaskKind, type TaskStatus,
} from './domain/rules.js';
// [2026-12-22 03:45 PM kiennt] NT-KHO-020 — ảnh kiểm loại thật (RS-02); cảnh báo cho cửa hàng bỏ ghi chú, kết luận của kiểm soát nội bộ (RS-03) (đóng góp)
// [2026-12-23 08:32 AM kiennt] NT-KHO-020 — đếm lần hai luôn cần ảnh mới; số nhóm A / B / C đếm đúng các mã được đề xuất (đóng góp)
import { isPhoto } from './domain/photo.js';
import * as st from './store.js';
import type { Person, TaskRow, Tx } from './store.js';

export const P = {
  kkXem: 'kiem-ke-ksnb:count-task-read', kkLap: 'kiem-ke-ksnb:count-task-manage', kkDem: 'kiem-ke-ksnb:count-entry-create',
  ksnbXem: 'kiem-ke-ksnb:control-read', ksnbXuLy: 'kiem-ke-ksnb:alert-handle', giaiTrinh: 'kiem-ke-ksnb:alert-explain',
} as const;

const me = (ctx: ActionContext): Person => ({ id: ctx.actor.id, name: ctx.actor.name || ctx.actor.id });
const inScope = (ctx: ActionContext, branch: string) => !ctx.branchScope || ctx.branchScope.includes(branch);
// [2026-12-30 08:46 AM kiennt] NT-KHO-020 — lệnh đọc một bản ghi nhận chi nhánh kèm theo (nơi được cộng quyền): phải đúng chi nhánh của bản ghi, tránh dùng quyền ở nơi này đọc nơi khác (đóng góp)
function assertScope(ctx: ActionContext, branch: string, what: string, claimed?: string) {
  if (!inScope(ctx, branch)) throw Errors.forbidden(`${what} thuộc chi nhánh ${branch}, không thuộc phạm vi của bạn`);
  if (claimed && claimed !== branch) throw Errors.forbidden(`${what} thuộc chi nhánh ${branch}, không phải ${claimed}`);
}
const finding = (field: string, code: string, title: string) => ({ field, code, title, level: 'block' as const });
const fail = (message: string, field = 'form', code = 'KK_INVALID') => Errors.validation(message, { findings: [finding(field, code, message)] });
const money = (v: number) => roundMoney(v);
const fmtQty = (v: number | null) => (v == null ? '—' : String(v).replace('.', ','));
const monthOf = (d: string) => d.slice(0, 7);
const labels = {
  task: TASK_LABEL, kind: KIND_LABEL, level: LEVEL_LABEL, alert: ALERT_LABEL, alertKind: KIND_ALERT_LABEL, conclusion: CONCLUSION_LABEL,
  causes: CAUSES, handles: HANDLES, nguong: { pct: NGUONG_PCT, value: NGUONG_GIA_TRI, storePct: NGUONG_CUA_HANG_PCT, canHanNgay: CAN_HAN_NGAY }, kpis: KPIS,
};

// ================================================================== danh mục chung

export async function danhMuc(ctx: ActionContext) {
  return ctx.data.module(async (tx) => ({
    branches: await st.branchList(tx, ctx.branchScope), labels, today: todayVn(),
    can: {
      lap: ctx.can(P.kkLap), dem: ctx.can(P.kkDem), ksnb: ctx.can(P.ksnbXem), xuLy: ctx.can(P.ksnbXuLy), giaiTrinh: ctx.can(P.giaiTrinh),
    },
    me: me(ctx),
  }));
}

// ================================================================== nhiệm vụ (KK01, KK02, KK06, KK07)

function lineView(l: st.Line) {
  const result = lineResult(l);
  const diff = lineDiff(l);
  return { ...l, result, diff, diffValue: money(diff * l.cost), bookValue: money((l.book ?? 0) * l.cost), kind: lineKind(l) };
}

// [2026-12-30 09:34 AM kiennt] NT-KHO-020 — người quản lý nhiều chi nhánh xem được tất cả nơi mình có quyền, không chỉ nơi đầu tiên (đóng góp)
/** Các chi nhánh của lệnh danh sách: chi nhánh được chọn, không chọn = cả phạm vi (null = mọi chi nhánh). */
function pickBranches(ctx: ActionContext, picked: readonly string[] | undefined): readonly string[] | null {
  if (!picked?.length) return ctx.branchScope ?? null;
  for (const b of picked) assertScope(ctx, b, 'Chi nhánh');
  return picked;
}

export async function listNhiemVu(ctx: ActionContext, f: { from?: string; to?: string; branches?: readonly string[]; status?: TaskStatus }) {
  const branches = pickBranches(ctx, f.branches);
  return ctx.data.module(async (tx) => {
    const rows = await st.listTasks(tx, { from: f.from, to: f.to, status: f.status, branches });
    const counting = new Set<string>();
    for (const r of rows) if (await isCounting(ctx, tx, r)) counting.add(r.id);
    const stats = await st.taskStats(tx, rows.map((r) => r.id));
    const now = Date.now();
    const items = rows.map((r) => {
      const s = stats.get(r.id) ?? { total: 0, counted: 0, over: 0, diff: 0, diffValue: 0 };
      const late = !['hoan-thanh', 'da-huy', 'da-chot', 'da-lap-bb'].includes(r.status) && new Date(r.due_at).getTime() < now;
      const blind = isBlind(ctx, r.status) || counting.has(r.id);
      return { ...st.toTask(r), ...s, diffValue: money(s.diffValue), ...(blind ? { over: null, diff: null, diffValue: null } : {}), blind, late };
    });
    const by = (ss: TaskStatus[]) => items.filter((x) => ss.includes(x.status)).length;
    return {
      items, labels,
      summary: { total: items.length, counting: by(['da-giao', 'dang-dem', 'cho-dem-2']), waiting: by(['cho-chot']), report: by(['da-chot', 'da-lap-bb']), done: by(['hoan-thanh']), late: items.filter((x) => x.late).length },
    };
  });
}

// [2026-12-30 02:37 PM kiennt] NT-KHO-020 — tab Phiếu kiểm kê của KSNB01 (đóng góp)
/** Trần số dòng đếm trả về một lần; vượt thì `truncated`, màn nhắc thu hẹp kỳ hoặc cửa hàng. */
const TOI_DA_DONG_DEM = 5000;
/** Mọi phiếu trong kỳ và số đếm từng dòng. Phiếu người gọi còn đang đếm: có trong danh sách phiếu nhưng không trả số đếm (BR-01). */
export async function phieuDem(ctx: ActionContext, f: { from?: string; to?: string; branches?: readonly string[] }) {
  const { items } = await listNhiemVu(ctx, f);
  const rows = await ctx.data.module((tx) => st.countedLines(tx, items.filter((t) => !t.blind).map((t) => t.id), TOI_DA_DONG_DEM + 1));
  return {
    tasks: items, lines: rows.slice(0, TOI_DA_DONG_DEM).map((l) => ({ ...l, diffValue: l.diffValue == null ? null : money(l.diffValue) })),
    truncated: rows.length > TOI_DA_DONG_DEM || items.length >= st.TOI_DA_NHIEM_VU, limit: TOI_DA_DONG_DEM, hidden: items.filter((t) => t.blind).length,
  };
}

/** BR-01: chưa chốt thì chỉ người lập (count-task-manage) và kiểm soát nội bộ (control-read) thấy tồn sổ, số đếm, chênh lệch; người khác chỉ thấy tiến độ. */
const CLOSED: readonly TaskStatus[] = ['da-chot', 'da-lap-bb', 'hoan-thanh'];
const isBlind = (ctx: ActionContext, status: TaskStatus) => !CLOSED.includes(status) && !ctx.can(P.kkLap) && !ctx.can(P.ksnbXem);
// [2026-12-30 09:34 AM kiennt] NT-KHO-020 — người đang đếm cũng không thấy tồn sổ, kể cả khi có quyền lập / kiểm soát (đóng góp)
/** Người này còn được đếm nhiệm vụ này (đang đếm, hoặc chờ đếm lần hai): giữ kiểm kê mù với họ. Nộp xong lần đếm của mình thì xem như người lập. */
async function isCounting(ctx: ActionContext, tx: Tx, r: TaskRow): Promise<boolean> {
  if (!['dang-dem', 'cho-dem-2'].includes(r.status)) return false;
  if (st.forShop(r) && !ctx.can(P.kkDem)) return false;
  const lines = r.status === 'cho-dem-2' && st.forShop(r) && !r.counter2 ? (await st.linesOf(tx, r.id)).map(st.toLine) : [];
  return modeFor(r, me(ctx), lines) != null;
}
/** Nhật ký ghi "trước → sau" và số dòng vượt ngưỡng nên khi kiểm kê mù chỉ giữ việc, người, lúc. */
const blindLogs = (logs: ReturnType<typeof st.toLog>[]) => logs.map((l) => ({ ...l, value: '' }));

async function fullTask(ctx: ActionContext, tx: Tx, r: TaskRow) {
  const lines = (await st.linesOf(tx, r.id)).map((x) => lineView(st.toLine(x)));
  const counted = lines.filter((l) => l.result != null);
  const diffs = lines.filter((l) => l.result != null && l.diff !== 0);
  const report = r.report?.rows ?? {};
  const errs = reportErrors(diffs.map((d) => d.sku), report);
  return {
    task: st.toTask(r), branchName: await st.branchName(tx, r.branch_code), lines, outside: await st.outsideOf(tx, r.id),
    logs: (await st.logsOf(tx, r.id)).map(st.toLog), report,
    reportErrors: errs,
    summary: {
      total: lines.length, counted: counted.length, matched: counted.filter((l) => l.diff === 0).length, over: lines.filter((l) => l.over).length,
      diff: diffs.length, plusValue: money(diffs.filter((d) => d.diffValue > 0).reduce((a, d) => a + d.diffValue, 0)),
      minusValue: money(diffs.filter((d) => d.diffValue < 0).reduce((a, d) => a + d.diffValue, 0)),
      bookValue: money(lines.reduce((a, l) => a + l.bookValue, 0)),
    },
    can: { lap: ctx.can(P.kkLap) }, labels,
  };
}

export async function getNhiemVu(ctx: ActionContext, code: string, claimed?: string) {
  return ctx.data.module(async (tx) => {
    const r = await st.getTask(tx, code);
    assertScope(ctx, r.branch_code, `Nhiệm vụ ${code}`, claimed);
    return viewTask(ctx, tx, r);
  });
}
/** Nhiệm vụ như người gọi được thấy: kiểm kê mù thì chỉ có tiến độ. */
async function viewTask(ctx: ActionContext, tx: Tx, r: TaskRow) {
    const f = await fullTask(ctx, tx, r);
    if (!isBlind(ctx, r.status) && !(await isCounting(ctx, tx, r))) return { ...f, blind: false };
    return {
      ...f, blind: true, report: {}, reportErrors: { miss: [], needExpl: [], badValue: [] }, logs: blindLogs(f.logs),
      lines: f.lines.map((l) => ({
        sku: l.sku, name: l.name, baseUnit: l.baseUnit, outerUnit: l.outerUnit, outerRatio: l.outerRatio, group: l.group, photos: l.photos, done: l.result != null,
      })),
      summary: { total: f.summary.total, counted: f.summary.counted },
    };
}

type SaveIn = {
  code?: string; version?: number; branchCode: string; warehouseCode: string; kind: TaskKind; countDate: string; dueAt: string; note: string;
  counters: Person[]; skus: { sku: string; risk?: 'A' | 'B' | 'C'; reason?: string }[]; assign: boolean;
  /** Giao cho cả cửa hàng (đếm ở máy bán) thay vì chọn tên người đếm. */
  toShop?: boolean;
};

/** Nhóm rủi ro của các mã ở chi nhánh × phân kho (GĐ-03). */
async function riskMap(tx: Tx, branch: string, warehouse: string) {
  const [vals, hist] = await Promise.all([st.stockValues(tx, branch, warehouse), st.countHistory(tx, branch)]);
  const rows = classifyRisk(vals.map((v) => ({ sku: v.sku, value: v.qty * v.cost, diffIn90: hist.diff90.has(v.sku), lastCounted: hist.last.get(v.sku) ?? null })), todayVn());
  return { rows, vals: new Map(vals.map((v) => [v.sku, v])), last: hist.last };
}

export async function luuNhiemVu(ctx: ActionContext, i: SaveIn) {
  assertScope(ctx, i.branchCode, 'Chi nhánh');
  if (i.dueAt.slice(0, 10) < i.countDate) throw fail('Hạn hoàn thành phải từ ngày kiểm trở đi.', 'dueAt', 'KK_DUE');
  let counters = i.toShop ? [] : [...new Map(i.counters.filter((c) => c.id).map((c) => [c.id, { id: c.id, name: c.name || c.id }])).values()];
  const skus = [...new Map(i.skus.map((s) => [s.sku.trim(), s])).values()].filter((s) => s.sku.trim());
  if (i.assign && !skus.length) throw fail('Vui lòng chọn ít nhất một SKU.', 'skus', 'KK_NO_SKU');
  if (i.assign && !i.toShop && !counters.length) throw fail('Vui lòng chọn ít nhất một người đếm.', 'counters', 'KK_NO_COUNTER');
  if (skus.length > 1000) throw fail('Một nhiệm vụ tối đa 1.000 SKU — chia thành nhiều nhiệm vụ.', 'skus', 'KK_TOO_MANY');
  // Giao thì mọi người đếm phải còn quyền tại chi nhánh; lưu nháp chưa xét vì quyền có thể đổi trước khi giao.
  if (i.assign && counters.length) {
    const allowed = new Map((await countersAt(ctx, i.branchCode)).map((c) => [c.id, c]));
    const bad = counters.filter((c) => !allowed.has(c.id));
    if (bad.length) throw noRight(bad.map((c) => c.name), i.branchCode, 'counters');
    counters = counters.map((c) => ({ id: c.id, name: allowed.get(c.id)!.name }));
  }
  const who = me(ctx);
  return ctx.data.module(async (tx) => {
    let cur: TaskRow | null = null;
    if (i.code) {
      cur = await st.getTask(tx, i.code, true);
      assertScope(ctx, cur.branch_code, `Nhiệm vụ ${i.code}`);
      if (cur.branch_code !== i.branchCode) throw fail('Không đổi chi nhánh của nhiệm vụ đã lập.', 'branchCode', 'KK_BRANCH');
      if (i.version != null && i.version !== cur.row_version) throw Errors.conflict(`Nhiệm vụ ${i.code} vừa được người khác sửa — tải lại rồi làm tiếp`);
      if (!(cur.status === 'nhap' || (cur.status === 'da-giao' && !cur.started_at))) throw Errors.conflict(`Nhiệm vụ ${i.code} đang "${TASK_LABEL[cur.status]}" — không sửa được`);
    }
    // MSG-KK-02: một SKU không nằm trong hai nhiệm vụ mở cùng chi nhánh.
    const busy = await st.skusInOpenTasks(tx, i.branchCode, i.code ?? null);
    const clash = skus.find((s) => busy.has(s.sku));
    if (clash) throw fail(`SKU ${clash.sku} đang nằm trong nhiệm vụ ${busy.get(clash.sku)}, không thể thêm.`, 'skus', 'KK_SKU_BUSY');
    const prods = await st.products(tx, skus.map((s) => s.sku));
    const missing = skus.filter((s) => !prods.get(s.sku));
    if (missing.length) throw fail(`Không có mã hàng ${missing.slice(0, 5).map((m) => m.sku).join(', ')}${missing.length > 5 ? '…' : ''} trong danh mục.`, 'skus', 'KK_SKU_UNKNOWN');
    const outer = await st.outerUnits(tx, i.branchCode, skus.map((s) => s.sku));
    const risk = await riskMap(tx, i.branchCode, i.warehouseCode);
    const riskBy = new Map(risk.rows.map((r) => [r.sku, r]));
    const lines: st.NewLine[] = skus.map((s) => {
      const p = prods.get(s.sku)!;
      const o = outer.get(s.sku);
      const rk = riskBy.get(s.sku);
      return {
        sku: p.sku, name: p.name, baseUnit: p.unit, outerUnit: o?.unit ?? '', outerRatio: o?.ratio ?? 1, group: p.group,
        risk: s.risk ?? rk?.risk ?? 'C', reason: (s.reason ?? rk?.reason ?? 'Chọn tay').slice(0, 200),
      };
    });
    const status: TaskStatus = i.assign ? 'da-giao' : 'nhap';
    const header: st.TaskHeader = { branchCode: i.branchCode, warehouseCode: i.warehouseCode, kind: i.kind, countDate: i.countDate, dueAt: i.dueAt, note: i.note, counters };
    let code = i.code;
    let id: string;
    if (cur) {
      id = cur.id;
      await st.updateTaskHeader(tx, id, header, status, who);
    } else {
      const series = taskSeries(i.branchCode, i.countDate);
      code = taskCode(series, await st.takeNo(tx, ctx.tenant.id, series));
      id = await st.insertTask(tx, ctx.tenant.id, code, header, status, who);
      await st.log(tx, ctx.tenant.id, id, { actor: who, action: 'Tạo nhiệm vụ', value: `${lines.length} SKU` });
    }
    await st.replaceLines(tx, ctx.tenant.id, id, lines);
    if (cur) await st.log(tx, ctx.tenant.id, id, { actor: who, action: 'Sửa nhiệm vụ', value: `${lines.length} SKU` });
    if (i.assign) await st.log(tx, ctx.tenant.id, id, { actor: who, action: 'Giao nhiệm vụ', value: i.toShop ? `Cửa hàng ${i.branchCode}` : counters.map((c) => c.name).join(', ') });
    return fullTask(ctx, tx, await st.getTask(tx, code!));
  });
}

// [2026-12-30 09:34 AM kiennt] NT-KHO-020 — huỷ nhiệm vụ đã đếm ra chênh lệch thì báo kiểm soát nội bộ, không để mất dấu (đóng góp)
async function raiseCancelled(tx: Tx, ctx: ActionContext, r: TaskRow, reason: string) {
  const diffs = (await st.linesOf(tx, r.id)).map(st.toLine).filter((l) => lineResult(l) != null && lineDiff(l) !== 0);
  if (!diffs.length) return;
  const over = diffs.some((l) => isOver(l.book ?? 0, lineResult(l)!, l.cost));
  await raise(tx, ctx, {
    kind: 'huy-kiem-ke', branchCode: r.branch_code, level: over ? 'cao' : 'trung-binh', taskId: r.id, docRef: `KK:${r.code}`,
    value: money(diffs.reduce((a, l) => a + Math.abs(lineDiff(l) * l.cost), 0)),
    object: `${await st.branchName(tx, r.branch_code)} — huỷ nhiệm vụ ${r.code} khi đã đếm ra ${diffs.length} dòng chênh lệch. Lý do: ${reason}`.slice(0, 500),
    rule: 'Huỷ nhiệm vụ kiểm kê đã có số đếm lệch tồn sổ', dedupeKey: `huy:${r.code}`,
  });
}

export async function huyNhiemVu(ctx: ActionContext, code: string, reason: string) {
  if (!reason.trim()) throw fail('Vui lòng nhập lý do huỷ.', 'reason', 'KK_REASON');
  return ctx.data.module(async (tx) => {
    const r = await st.getTask(tx, code, true);
    assertScope(ctx, r.branch_code, `Nhiệm vụ ${code}`);
    if (!['nhap', 'da-giao', 'dang-dem', 'cho-dem-2', 'cho-chot'].includes(r.status)) throw Errors.conflict(`Nhiệm vụ ${code} đang "${TASK_LABEL[r.status]}" — không huỷ được`);
    await st.setTask(tx, r.id, { status: 'da-huy', cancel_reason: reason.trim() }, me(ctx));
    await st.log(tx, ctx.tenant.id, r.id, { actor: me(ctx), action: 'Huỷ nhiệm vụ', value: reason.trim() });
    await raiseCancelled(tx, ctx, r, reason.trim());
    return fullTask(ctx, tx, await st.getTask(tx, code));
  });
}

/** Đề xuất SKU theo rủi ro (GĐ-03): đến hạn trước, A → B → C; bỏ mã đang ở nhiệm vụ mở khác; tối đa 120. */
export async function deXuat(ctx: ActionContext, branch: string, warehouse: string, exceptCode?: string) {
  assertScope(ctx, branch, 'Chi nhánh');
  return ctx.data.module(async (tx) => {
    const [risk, busy] = await Promise.all([riskMap(tx, branch, warehouse), st.skusInOpenTasks(tx, branch, exceptCode ?? null)]);
    const free = risk.rows.filter((r) => !busy.has(r.sku));
    const picked = pickSuggestions(free, TOI_DA_DE_XUAT);
    const prods = await st.products(tx, picked.map((p) => p.sku));
    const outer = await st.outerUnits(tx, branch, picked.map((p) => p.sku));
    const count = (g: 'A' | 'B' | 'C') => picked.filter((r) => r.risk === g).length;
    return {
      items: picked.map((p) => {
        const v = risk.vals.get(p.sku);
        return {
          ...p, name: prods.get(p.sku)?.name ?? p.sku, unit: prods.get(p.sku)?.unit ?? '', outerUnit: outer.get(p.sku)?.unit ?? '', outerRatio: outer.get(p.sku)?.ratio ?? 1,
          value: money((v?.qty ?? 0) * (v?.cost ?? 0)), lastCounted: risk.last.get(p.sku) ?? null,
        };
      }),
      groups: { A: count('A'), B: count('B'), C: count('C') }, busy: busy.size, limit: TOI_DA_DE_XUAT,
    };
  });
}

export async function traSku(ctx: ActionContext, branch: string, q: string, exceptCode?: string) {
  assertScope(ctx, branch, 'Chi nhánh');
  return ctx.data.module(async (tx) => {
    const exact = await st.findSku(tx, q);
    const list = exact ? [...(await st.products(tx, [exact])).values()] : await st.searchProducts(tx, q);
    const busy = await st.skusInOpenTasks(tx, branch, exceptCode ?? null);
    const outer = await st.outerUnits(tx, branch, list.map((p) => p.sku));
    return { exact: !!exact, items: list.map((p) => ({ ...p, outerUnit: outer.get(p.sku)?.unit ?? '', outerRatio: outer.get(p.sku)?.ratio ?? 1, busyIn: busy.get(p.sku) ?? null })) };
  });
}

// [2027-01-02 09:25 AM kiennt] NT-KHO-020 — người đếm = người đang có quyền đếm tại chi nhánh theo HT12, không đợi họ mở màn Đếm (đóng góp)
type Counter = Person & { role: string };
/** Người đang có quyền đếm tại chi nhánh, lõi tính theo HT12 (action nội bộ `access.permission.people`). Gọi NGOÀI ctx.data.module. */
const countersAt = async (ctx: ActionContext, branch: string) =>
  (await ctx.actions.call<{ items: Counter[] }>('access.permission.people', { permission: P.kkDem, branchCode: branch })).items;
const noRight = (names: string[], branch: string, field: string) =>
  fail(`${names.join(', ')} không có quyền đếm kiểm kê tại chi nhánh ${branch} — chọn người khác, hoặc gán quyền ở HT12.`, field, 'KK_COUNTER_RIGHT');
export async function nguoiDem(ctx: ActionContext, branch: string) {
  assertScope(ctx, branch, 'Chi nhánh');
  return { items: await countersAt(ctx, branch) };
}

/** Chọn người đếm lần hai: phải khác mọi người đã đếm lần một (GĐ-01). */
export async function giaoDem2(ctx: ActionContext, code: string, person: Person) {
  const branch = (await ctx.data.module((tx) => st.getTask(tx, code))).branch_code;
  assertScope(ctx, branch, `Nhiệm vụ ${code}`);
  const allowed = (await countersAt(ctx, branch)).find((c) => c.id === person.id);
  return ctx.data.module(async (tx) => {
    const r = await st.getTask(tx, code, true);
    assertScope(ctx, r.branch_code, `Nhiệm vụ ${code}`);
    if (r.status !== 'cho-dem-2') throw Errors.conflict(`Nhiệm vụ ${code} đang "${TASK_LABEL[r.status]}" — chỉ chọn người đếm lần hai khi Chờ đếm lần hai`);
    const lines = await st.linesOf(tx, r.id);
    const firsts = new Set([...lines.filter((l) => l.over).flatMap((l) => [l.c1_by ?? '', ...l.area_by, ...l.add_by]), ...(r.counters ?? []).map((c) => c.id)]);
    if (firsts.has(person.id)) throw fail('Người đếm lần hai phải khác người đã đếm lần một.', 'counter2', 'KK_SAME_COUNTER');
    if (!allowed) throw noRight([person.name || person.id], branch, 'counter2');
    const p = { id: allowed.id, name: allowed.name };
    await st.setTask(tx, r.id, { counter2: p }, me(ctx));
    await st.log(tx, ctx.tenant.id, r.id, { actor: me(ctx), action: 'Giao đếm lần hai', value: p.name });
    return viewTask(ctx, tx, await st.getTask(tx, code));
  });
}

/** FR-06: trả lại dòng để đếm bổ sung — xoá số đếm (và tồn sổ đã chụp), nhiệm vụ về Đang đếm. */
export async function traLai(ctx: ActionContext, code: string, skus: string[], reason: string) {
  if (!reason.trim()) throw fail('Vui lòng nhập lý do trả lại.', 'reason', 'KK_REASON');
  if (!skus.length) throw fail('Chọn ít nhất một dòng để trả lại.', 'skus', 'KK_NO_SKU');
  return ctx.data.module(async (tx) => {
    const r = await st.getTask(tx, code, true);
    assertScope(ctx, r.branch_code, `Nhiệm vụ ${code}`);
    if (!['cho-chot', 'cho-dem-2'].includes(r.status)) throw Errors.conflict(`Nhiệm vụ ${code} đang "${TASK_LABEL[r.status]}" — chỉ trả lại khi chờ chốt / chờ đếm lần hai`);
    for (const sku of skus) {
      const l = await st.lineOf(tx, r.id, sku, true);
      if (!l) throw fail(`Không có SKU ${sku} trong nhiệm vụ.`, 'skus', 'KK_SKU_UNKNOWN');
      await st.setLine(tx, l.id, { c1: null, c1_by: null, c1_at: null, c2: null, c2_by: null, c2_at: null, over: false, not_found: false, book_qty: null, book_at: null });
      await st.clearAreas(tx, r.id, sku);
      await st.log(tx, ctx.tenant.id, r.id, { sku, actor: me(ctx), action: st.TRA_LAI, value: st.traLaiValue(fmtQty(st.toLine(l).c2 ?? st.toLine(l).c1), reason.trim()) });
    }
    await st.setTask(tx, r.id, { status: 'dang-dem', submitted_at: null, submitted2_at: null, counter2: null }, me(ctx));
    return viewTask(ctx, tx, await st.getTask(tx, code));
  });
}

/** Chốt: khoá số đếm. Có lệch → Đã chốt (lập biên bản), không lệch → Hoàn thành. Tỷ lệ lệch tháng của cửa hàng > 1% → cảnh báo Cao (GĐ-08 nguồn 1). */
export async function chot(ctx: ActionContext, code: string) {
  return ctx.data.module(async (tx) => {
    const r = await st.getTask(tx, code, true);
    assertScope(ctx, r.branch_code, `Nhiệm vụ ${code}`);
    if (r.status !== 'cho-chot') throw Errors.conflict(`Nhiệm vụ ${code} đang "${TASK_LABEL[r.status]}" — chỉ chốt khi Chờ chốt`);
    const lines = (await st.linesOf(tx, r.id)).map(st.toLine);
    const left = lines.filter((l) => lineResult(l) == null);
    if (left.length) throw fail(`Còn ${left.length} SKU chưa có số đếm — trả lại để đếm bổ sung trước khi chốt.`, 'lines', 'KK_NOT_COUNTED');
    const hasDiff = lines.some((l) => lineDiff(l) !== 0);
    await st.setTask(tx, r.id, { status: hasDiff ? 'da-chot' : 'hoan-thanh', closed_at: 'now()' }, me(ctx));
    await st.log(tx, ctx.tenant.id, r.id, { actor: me(ctx), action: 'Chốt kết quả', value: hasDiff ? `${lines.filter((l) => lineDiff(l) !== 0).length} dòng chênh lệch` : 'Khớp toàn bộ' });
    const month = monthOf(r.count_date);
    const rate = await st.monthRate(tx, r.branch_code, month);
    // Chỉ nhiệm vụ vừa chốt có lệch giá trị mới báo: chốt thêm nhiệm vụ khớp không dựng lại cảnh báo đã kết luận.
    const added = lines.some((l) => lineDiff(l) * l.cost !== 0);
    if (added && rate.book > 0 && (rate.absDiff / rate.book) * 100 > NGUONG_CUA_HANG_PCT) {
      const pct = (rate.absDiff / rate.book) * 100;
      await raise(tx, ctx, {
        kind: 'kk-vuot-nguong', branchCode: r.branch_code, level: 'cao', taskId: r.id, value: rate.absDiff, docRef: `KK:${code}`,
        object: `${await st.branchName(tx, r.branch_code)} — tỷ lệ chênh lệch kiểm kê tháng ${month.slice(5)}/${month.slice(0, 4)} ${pct.toFixed(2).replace('.', ',')}%`,
        rule: `Tỷ lệ chênh lệch kiểm kê tháng > ${NGUONG_CUA_HANG_PCT}% (KPI-03)`, dedupeKey: `kk-thang:${r.branch_code}:${month}`,
      });
    }
    return fullTask(ctx, tx, await st.getTask(tx, code));
  });
}

function checkReportValues(rows: Record<string, ReportRow>) {
  for (const [sku, v] of Object.entries(rows)) {
    if (v.cause && !(CAUSES as readonly string[]).includes(v.cause)) throw fail(`Nguyên nhân "${v.cause}" của ${sku} không có trong danh sách.`, `rows.${sku}.cause`, 'KK_CAUSE');
    if (v.handle && !(HANDLES as readonly string[]).includes(v.handle)) throw fail(`Hướng xử lý "${v.handle}" của ${sku} không có trong danh sách.`, `rows.${sku}.handle`, 'KK_HANDLE');
  }
}

/** Lưu biên bản (nguyên nhân / giải trình / hướng xử lý từng dòng lệch); trả khuôn KHO02 khi đã đủ. */
export async function luuBienBan(ctx: ActionContext, code: string, rows: Record<string, ReportRow>) {
  checkReportValues(rows);
  return ctx.data.module(async (tx) => {
    const r = await st.getTask(tx, code, true);
    assertScope(ctx, r.branch_code, `Nhiệm vụ ${code}`);
    if (!['da-chot', 'da-lap-bb'].includes(r.status)) throw Errors.conflict(`Nhiệm vụ ${code} đang "${TASK_LABEL[r.status]}" — biên bản chỉ lập sau khi chốt, trước khi gửi`);
    const lines = (await st.linesOf(tx, r.id)).map(st.toLine).filter((l) => lineDiff(l) !== 0);
    const surplus = lines.find((l) => !causeFits(rows[l.sku]?.cause, lineDiff(l)));
    if (surplus) throw fail(`${surplus.sku} đang thừa hàng — "${NGHI_THAT_THOAT}" chỉ dùng cho dòng thiếu, chọn nguyên nhân khác.`, `rows.${surplus.sku}.cause`, 'KK_CAUSE_SURPLUS');
    const keep: Record<string, ReportRow> = {};
    for (const l of lines) {
      const v = rows[l.sku] ?? r.report?.rows?.[l.sku] ?? {};
      keep[l.sku] = { cause: v.cause ?? '', expl: (v.expl ?? '').slice(0, 2000), handle: v.handle ?? '' };
    }
    await st.setTask(tx, r.id, { report: { rows: keep }, status: 'da-lap-bb' }, me(ctx));
    if (r.status === 'da-chot') await st.log(tx, ctx.tenant.id, r.id, { actor: me(ctx), action: 'Lập biên bản chênh lệch', value: `${lines.length} dòng` });
    const full = await fullTask(ctx, tx, await st.getTask(tx, code));
    return { ...full, kho02: bienBanKho02(full) };
  });
}

type Full = Awaited<ReturnType<typeof fullTask>>;
/** Nhiệm vụ giao cho cửa hàng: người đếm lần một là những người đã ghi số thật, lấy theo nhật ký. */
const shopCounters = (f: Full) => [...new Set(f.logs.filter((l) => (Object.values(st.HOW_TEXT) as string[]).includes(l.action)).map((l) => l.who))].map((name) => ({ name }));
/** Khuôn biên bản kiểm kê KHO02 nháp từ nhiệm vụ đã chốt (số theo sổ đã chụp, số đếm cuối); null khi còn thiếu nguyên nhân / giải trình. */
function bienBanKho02(f: Full) {
  const e = f.reportErrors;
  if (e.miss.length || e.needExpl.length || e.badValue.length) return null;
  const t = f.task;
  return {
    countDate: t.countDate, branchCode: t.branchCode, warehouseCode: t.warehouseCode,
    purpose: `Kiểm kê ${KIND_LABEL[t.kind].toLowerCase()} — nhiệm vụ ${t.code}`,
    conclusion: `Đếm ${f.summary.counted}/${f.summary.total} SKU, khớp ${f.summary.matched}, chênh lệch ${f.summary.diff} dòng. Lập từ nhiệm vụ ${t.code}.`,
    members: [...(t.counters.length ? t.counters : shopCounters(f)), ...(t.counter2 ? [t.counter2] : [])].map((c) => ({ name: c.name, title: 'Người đếm', represent: '' })),
    lines: f.lines.filter((l) => l.result != null).map((l) => {
      const v = f.report[l.sku];
      const note = v?.cause ? [v.cause, v.handle, v.expl].filter(Boolean).join(' · ').slice(0, 500) : '';
      return { lineKey: l.sku, sku: l.sku, name: l.name, unit: l.baseUnit, lotNo: '', bookQty: l.book ?? 0, countedQty: l.result!, poorQty: 0, lostQty: 0, newLot: false, ...(note ? { note } : {}) };
    }),
  };
}

// [2026-12-30 09:34 AM kiennt] NT-KHO-020 — không tin số biên bản do màn gửi lên: đọc lại biên bản KHO02 và so từng dòng (đóng góp)
type StockCount = { docNo: string; status: string; branchCode: string; purpose: string; lines: { sku: string; bookQty: number; countedQty: number }[] };
/** Biên bản KHO02 theo id; null = không có. Gọi NGOÀI ctx.data.module. */
async function readStockCount(ctx: ActionContext, id: string): Promise<StockCount | null> {
  if (!/^\d{1,18}$/.test(id)) return null;
  return (await ctx.actions.call<{ count: StockCount | null }>('kho.stock-count.ref', { id })).count;
}
/** Biên bản phải là bản nháp lập từ đúng nhiệm vụ này: cùng chi nhánh, có mã nhiệm vụ, số sổ và số đếm từng mã như đã chốt. */
function assertStockCount(doc: StockCount | null, f: Full, docNo: string) {
  const bad = (why: string) => fail(`Biên bản kiểm kê ${docNo} ${why} — lập lại từ nhiệm vụ ${f.task.code}.`, 'proposal', 'KK_PROPOSAL');
  if (!doc) throw bad('không có trong Kho');
  if (doc.docNo !== docNo || doc.branchCode !== f.task.branchCode || !doc.purpose.includes(f.task.code)) throw bad('không phải của nhiệm vụ này');
  if (doc.status !== 'draft') throw bad('không còn ở trạng thái nháp');
  const by = new Map(doc.lines.map((l) => [l.sku, l]));
  const off = f.lines.find((l) => l.result != null && (by.get(l.sku)?.countedQty !== l.result || by.get(l.sku)?.bookQty !== (l.book ?? 0)));
  if (off) throw bad(`không khớp số đã chốt ở mã ${off.sku}`);
}

/** Gửi đề xuất điều chỉnh: biên bản KHO02 nháp đã lập (màn gọi KHO02) → ghi số, Hoàn thành; mỗi dòng "Nghi thất thoát" sinh cảnh báo Cao (AC4). */
export async function guiBienBan(ctx: ActionContext, code: string, proposal: { id: string; docNo: string }) {
  const doc = await readStockCount(ctx, proposal.id);
  return ctx.data.module(async (tx) => {
    const r = await st.getTask(tx, code, true);
    assertScope(ctx, r.branch_code, `Nhiệm vụ ${code}`);
    if (r.proposal?.id === proposal.id) return fullTask(ctx, tx, r); // gửi lặp cùng biên bản
    if (r.status !== 'da-lap-bb') throw Errors.conflict(`Nhiệm vụ ${code} đang "${TASK_LABEL[r.status]}" — lưu biên bản trước khi gửi đề xuất`);
    const full = await fullTask(ctx, tx, r);
    const e = full.reportErrors;
    if (e.miss.length) throw fail(`Vui lòng nhập nguyên nhân và hướng xử lý cho tất cả dòng chênh lệch (còn ${e.miss.length} dòng).`, 'rows', 'MSG-KK-11');
    if (e.needExpl.length) throw fail(`Nguyên nhân "Nghi thất thoát" / "Không xác định" bắt buộc giải trình (${e.needExpl.join(', ')}).`, 'rows', 'KK_AC2');
    assertStockCount(doc, full, proposal.docNo);
    const used = await st.taskByProposal(tx, proposal.id, code);
    if (used) throw Errors.conflict(`Biên bản kiểm kê ${proposal.docNo} đã gắn với nhiệm vụ ${used}`);
    await st.setTask(tx, r.id, { proposal: { id: proposal.id, docNo: proposal.docNo }, report_sent_at: 'now()', status: 'hoan-thanh' }, me(ctx));
    await st.log(tx, ctx.tenant.id, r.id, { actor: me(ctx), action: 'Gửi đề xuất điều chỉnh', value: `Biên bản kiểm kê ${proposal.docNo}` });
    const bn = await st.branchName(tx, r.branch_code);
    for (const l of full.lines) {
      const v = full.report[l.sku];
      if (v?.cause !== NGHI_THAT_THOAT || l.diff >= 0) continue;
      await raise(tx, ctx, {
        kind: 'nghi-that-thoat', branchCode: r.branch_code, level: 'cao', taskId: r.id, sku: l.sku, value: Math.abs(l.diffValue), docRef: `BB:${code}`,
        object: `${bn} — ${l.sku} ${l.name}: lệch ${fmtQty(l.diff)} ${l.baseUnit}`, rule: 'Biên bản kiểm kê ghi nguyên nhân "Nghi thất thoát"',
        dedupeKey: `ntt:${code}:${l.sku}`,
      });
    }
    return fullTask(ctx, tx, await st.getTask(tx, code));
  });
}

export async function anhDong(ctx: ActionContext, code: string, sku: string, claimed?: string) {
  return ctx.data.module(async (tx) => {
    const r = await st.getTask(tx, code);
    assertScope(ctx, r.branch_code, `Nhiệm vụ ${code}`, claimed);
    const logs = (await st.logsOf(tx, r.id, sku)).map(st.toLog);
    // Kiểm kê mù: không trả ảnh (thấy được số lượng trên kệ của lần đếm trước) và giá trị trong nhật ký.
    if (isBlind(ctx, r.status) || (await isCounting(ctx, tx, r))) return { items: [], logs: blindLogs(logs), blind: true };
    return { items: (await st.photosOf(tx, r.id, sku)).filter((p) => isPhoto(p.data)), logs, blind: false };
  });
}

// ================================================================== màn Đếm (KK03–05, điện thoại) — kiểm kê mù

type Mode = 1 | 2;
// [2026-12-23 09:36 AM kiennt] NT-KHO-020 — nhiệm vụ giao cho cửa hàng: ai có quyền đếm ở cửa hàng cũng đếm được; lần hai do người chưa đếm lần một nhận (đóng góp)
/** Người đã đếm lần một các dòng phải đếm lại — không được đếm lần hai (GĐ-01). */
const firstCounters = (lines: readonly st.Line[]) => new Set(lines.filter((l) => l.over).flatMap((l) => [...(l.c1By ? [l.c1By] : []), ...l.areaBy, ...l.addBy]));
function modeFor(r: TaskRow, who: Person, lines: readonly st.Line[]): Mode | null {
  const shop = st.forShop(r);
  if (r.status === 'cho-dem-2') {
    if (r.counter2) return r.counter2.id === who.id ? 2 : null;
    return shop && !firstCounters(lines).has(who.id) ? 2 : null;
  }
  if (['da-giao', 'dang-dem'].includes(r.status)) return shop || (r.counters ?? []).some((c) => c.id === who.id) ? 1 : null;
  return null;
}
async function myTask(ctx: ActionContext, tx: Tx, code: string, lock = false, claimed?: string) {
  const r = await st.getTask(tx, code, lock);
  if (st.forShop(r)) assertScope(ctx, r.branch_code, `Nhiệm vụ ${code}`, claimed);
  const lines = r.status === 'cho-dem-2' ? (await st.linesOf(tx, r.id)).map(st.toLine) : [];
  const mode = modeFor(r, me(ctx), lines);
  if (!mode && st.forShop(r) && r.status === 'cho-dem-2') {
    throw Errors.forbidden(r.counter2 ? `Nhiệm vụ ${code} đang do ${r.counter2.name} đếm lần hai` : `Bạn đã đếm lần một nhiệm vụ ${code} — lần hai phải do người khác đếm`);
  }
  if (!mode) throw Errors.forbidden(`Nhiệm vụ ${code} không giao cho bạn đếm (hoặc đã nộp)`);
  return { r, mode };
}
/** Dòng cho màn đếm: KHÔNG có tồn sổ, giá trị, số lần một khi đếm lần hai (BR-01). */
function blindLine(l: st.Line, mode: Mode) {
  return {
    sku: l.sku, name: l.name, baseUnit: l.baseUnit, outerUnit: l.outerUnit, outerRatio: l.outerRatio, group: l.group,
    counted: mode === 1 ? l.c1 : l.c2, notFound: mode === 1 ? l.notFound : false, photos: mode === 2 && l.c2 != null ? l.photos : 0,
  };
}

// [2026-12-23 09:26 AM kiennt] NT-KHO-020 — KK03 báo nhiệm vụ trễ hạn và nhiệm vụ bị trả lại kèm lý do (đóng góp)
/** `branches`: cửa hàng đang đứng (máy bán gửi mã của nó). Không gửi thì lấy các chi nhánh người đó được gán; người thấy mọi chi nhánh chỉ nhận việc giao đích danh. */
export async function demTasks(ctx: ActionContext, branches: readonly string[] = []) {
  const who = me(ctx);
  for (const b of branches) assertScope(ctx, b, 'Chi nhánh');
  return ctx.data.module(async (tx) => {
    const mine = await st.tasksOfCounter(tx, who.id);
    const shop = await st.tasksOfShops(tx, branches.length ? branches : ctx.branchScope ?? []);
    const rows = [...new Map([...mine, ...shop].map((r) => [r.id, r])).values()].sort((a, b) => a.due_at.getTime() - b.due_at.getTime() || a.code.localeCompare(b.code));
    const stats = await st.taskStats(tx, rows.map((r) => r.id));
    const returned = await st.returnedOf(tx, rows.map((r) => r.id));
    const now = Date.now();
    const items = [];
    const waiting = [];
    for (const r of rows) {
      const lines = (await st.linesOf(tx, r.id)).map(st.toLine);
      const mode = modeFor(r, who, lines);
      if (!mode) {
        // Việc của cửa hàng mà người này không đếm được nữa: vẫn cho thấy đang chờ gì.
        waiting.push({
          code: r.code, branchCode: r.branch_code, warehouseCode: r.warehouse_code, kind: r.kind, dueAt: r.due_at, status: r.status, note: r.note,
          why: r.status === 'cho-chot' ? 'Đã nộp, chờ cửa hàng trưởng / kế toán chốt' : r.counter2 ? `${r.counter2.name} đang đếm lần hai` : 'Chờ người khác đếm lần hai',
        });
        continue;
      }
      let total = stats.get(r.id)?.total ?? 0;
      let done = 0;
      if (mode === 2) { const ov = lines.filter((l) => l.over); total = ov.length; done = ov.filter((l) => l.c2 != null).length; } else done = lines.filter((l) => l.c1 != null).length;
      items.push({ code: r.code, branchCode: r.branch_code, branchName: await st.branchName(tx, r.branch_code), warehouseCode: r.warehouse_code, kind: r.kind, dueAt: r.due_at, status: r.status, mode, total, done, note: r.note, forShop: st.forShop(r),
        late: new Date(r.due_at).getTime() < now, returned: mode === 1 ? returned.get(r.id) ?? [] : [] });
    }
    return { items, waiting, me: who, labels: { task: TASK_LABEL, kind: KIND_LABEL } };
  });
}

/** Khu vực đã có số đếm: số mặt hàng, những người đếm, lần đếm gần nhất. */
function areaSummary(rows: readonly st.AreaRow[]) {
  const g = new Map<string, { name: string; items: number; by: string[]; at: string }>();
  for (const a of rows) {
    const e = g.get(a.area) ?? { name: a.area, items: 0, by: [], at: a.at };
    e.items++;
    if (!e.by.includes(a.byName)) e.by.push(a.byName);
    if (a.at > e.at) e.at = a.at;
    g.set(a.area, e);
  }
  return [...g.values()];
}
export async function demGet(ctx: ActionContext, code: string, claimed?: string) {
  return ctx.data.module(async (tx) => {
    const { r, mode } = await myTask(ctx, tx, code, false, claimed);
    const all = (await st.linesOf(tx, r.id)).map(st.toLine);
    // [2026-12-31 11:05 AM kiennt] NT-HT-007 — số đếm theo khu vực (chỉ lần một: lần hai không được thấy số lần một), mã vạch để tra khi mất mạng (đóng góp)
    const areas = mode === 1 ? await st.areasOf(tx, r.id) : [];
    const pick = mode === 2 ? all.filter((l) => l.over) : all;
    const codes = await st.barcodesOf(tx, pick.map((l) => l.sku));
    const lines = pick.map((l) => ({
      ...blindLine(l, mode), barcodes: codes.get(l.sku) ?? [], areas: areas.filter((a) => a.sku === l.sku).map((a) => ({ area: a.area, qty: a.qty, by: a.byName, mine: a.byId === me(ctx).id })),
    }));
    return {
      code: r.code, branchCode: r.branch_code, branchName: await st.branchName(tx, r.branch_code), warehouseCode: r.warehouse_code, kind: r.kind, dueAt: r.due_at,
      status: r.status, mode, note: r.note, me: me(ctx), lines, areas: areaSummary(areas), outside: mode === 1 ? await st.outsideOf(tx, r.id) : [],
      returned: mode === 1 ? (await st.returnedOf(tx, [r.id])).get(r.id) ?? [] : [],
    };
  });
}

// [2026-12-31 02:27 PM kiennt] NT-HT-007 — phiếu đã kiểm: xem lại số đã đếm sau khi nộp, không có tồn sổ, chênh lệch hay giá trị (đóng góp)
export const DA_KIEM_NGAY = 90;
const DA_KIEM_TOI_DA = 100;
/** Đang chờ đếm lần hai thì chỉ người đếm lần một xem được: những người khác còn có thể được giao đếm lần hai (BR-01). */
const thayDaNop = (r: TaskRow, who: Person, lines: readonly st.Line[]) =>
  r.status !== 'cho-dem-2' || (r.counters ?? []).some((c) => c.id === who.id) || firstCounters(lines).has(who.id);
export async function demDaNop(ctx: ActionContext, branches: readonly string[] = []) {
  const who = me(ctx);
  for (const b of branches) assertScope(ctx, b, 'Chi nhánh');
  return ctx.data.module(async (tx) => {
    const rows: TaskRow[] = [];
    for (const r of await st.submittedTasks(tx, who.id, branches.length ? branches : ctx.branchScope ?? [], DA_KIEM_NGAY, DA_KIEM_TOI_DA)) {
      if (thayDaNop(r, who, r.status === 'cho-dem-2' ? (await st.linesOf(tx, r.id)).map(st.toLine) : [])) rows.push(r);
    }
    const ids = rows.map((r) => r.id);
    const [stats, info] = [await st.taskStats(tx, ids), await st.submitInfo(tx, ids)];
    return {
      days: DA_KIEM_NGAY,
      items: rows.map((r) => ({ code: r.code, branchCode: r.branch_code, status: r.status, total: stats.get(r.id)?.total ?? 0, counted: stats.get(r.id)?.counted ?? 0, submittedAt: info.get(r.id)?.at ?? r.submitted_at, submittedBy: info.get(r.id)?.by ?? '' })),
    };
  });
}
export async function demDaNopGet(ctx: ActionContext, code: string, claimed?: string) {
  const who = me(ctx);
  return ctx.data.module(async (tx) => {
    const r = await st.getTask(tx, code);
    const shop = st.forShop(r);
    if (shop) assertScope(ctx, r.branch_code, `Nhiệm vụ ${code}`, claimed);
    if (!shop && r.counter2?.id !== who.id && !(r.counters ?? []).some((c) => c.id === who.id)) throw Errors.forbidden(`Nhiệm vụ ${code} không giao cho bạn đếm`);
    if (!st.DA_NOP.includes(r.status)) throw Errors.forbidden(`Nhiệm vụ ${code} chưa nộp kết quả`);
    const lines = (await st.linesOf(tx, r.id)).map(st.toLine);
    if (!thayDaNop(r, who, lines)) throw Errors.forbidden(`Nhiệm vụ ${code} đang chờ đếm lần hai — xem được sau khi đếm lần hai xong`);
    const info = (await st.submitInfo(tx, [r.id])).get(r.id);
    const xong2 = r.status !== 'cho-dem-2';
    return {
      code: r.code, branchCode: r.branch_code, status: r.status, submittedAt: info?.at ?? r.submitted_at, submittedBy: info?.by ?? '', first: info?.first ?? [], second: xong2 ? info?.second ?? [] : [],
      lines: lines.map((l) => { const lan2 = xong2 && l.c2 != null; return { sku: l.sku, name: l.name, baseUnit: l.baseUnit, counted: lan2 ? l.c2 : l.c1, notFound: !lan2 && l.notFound }; }),
      outside: await st.outsideOf(tx, r.id),
    };
  });
}

export type GhiItem = {
  clientId: string; sku: string; how: 'dem' | 'cong' | 'lai' | 'khong-thay'; outer: number; loose: number; photos: string[]; note: string; at?: string; device?: string; area?: string;
};
// [2026-12-30 09:34 AM kiennt] NT-KHO-020 — lần hai chụp lại tồn lúc đếm; số gửi muộn vì mất mạng tính tồn ở lúc đếm (đóng góp)
type BookNow = { qty: Map<string, number> | null; at: Record<string, string> };
/** Lần ghi này phải chụp tồn sổ: lần quét đầu của mã ở mỗi lượt đếm — cửa hàng vẫn bán giữa hai lượt nên lần hai so với tồn lúc đếm lần hai. */
const needsBook = (l: st.Line, mode: Mode) => (mode === 1 ? l.bookAt == null : l.over && l.c2 == null);
/** Tồn sổ và lúc chụp của một mã. */
async function snapshot(tx: Tx, r: TaskRow, book: BookNow, sku: string): Promise<{ book_qty: number; book_at: string }> {
  const at = book.at[sku];
  if (book.qty?.has(sku)) return { book_qty: book.qty.get(sku)!, book_at: at ?? 'now()' };
  const cur = (await st.stockOf(tx, r.branch_code, r.warehouse_code, [sku])).get(sku) ?? 0;
  const later = at ? await st.movedAfter(tx, r.branch_code, r.warehouse_code, sku, at) : 0;
  return { book_qty: Math.round((cur - later) * 10_000) / 10_000, book_at: at ?? 'now()' };
}
const PHOTO_BAD = 'Ảnh phải là JPEG hoặc PNG và không quá 450 KB.';

// [2026-12-23 01:44 PM kiennt] NT-KHO-020 — tồn sổ lúc đếm trừ cả đơn máy bán chờ chốt ngày: hàng đã ra khỏi kệ nhưng chưa ghi sổ không bị báo thiếu (đóng góp)
/**
 * Tồn sổ gồm đơn máy bán chờ chốt ngày cho các mã sắp chụp tồn, hỏi module pos (action nội bộ `pos.stock.book`). Gọi NGOÀI ctx.data.module.
 * `qty` null = không có mã nào cần chụp, hoặc đơn vị không bật máy bán (NOT_FOUND) → dùng tồn sổ. `at` = lúc đếm của số gửi muộn: tồn tính ở lúc đó. Lỗi khác thì ném ra: không ghi số đếm với tồn sai.
 */
async function tonSoGomCho(ctx: ActionContext, code: string, items: readonly GhiItem[]): Promise<BookNow> {
  const need = await ctx.data.module(async (tx) => {
    const { r, mode } = await myTask(ctx, tx, code);
    const skus = (await st.linesOf(tx, r.id)).map(st.toLine).filter((l) => needsBook(l, mode) && items.some((i) => i.sku === l.sku)).map((l) => l.sku);
    if (!skus.length) return null;
    const at: Record<string, string> = {};
    for (const sku of skus) { const t = countedAt(items.find((i) => i.sku === sku)!.at, new Date(r.created_at)); if (t) at[sku] = t; }
    return { branch: r.branch_code, warehouse: r.warehouse_code, skus, at };
  });
  if (!need) return { qty: null, at: {} };
  try {
    const r = await ctx.actions.call<{ items: { sku: string; qty: number }[] }>('pos.stock.book', need);
    const got = new Map(r.items.map((x) => [x.sku, Math.round(x.qty * 10_000) / 10_000]));
    return { qty: new Map(need.skus.map((sku) => [sku, got.get(sku) ?? 0])), at: need.at };
  } catch (e) {
    if (['NOT_FOUND', 'MODULE_DISABLED'].includes((e as { code?: string }).code ?? '')) return { qty: null, at: need.at }; // chưa cài / đã tắt máy bán
    throw e;
  }
}

/** Ghi số đếm (một hoặc nhiều lần đếm gửi từ máy, kể cả gửi lại sau khi mất mạng). Mỗi lần đếm có clientId — gửi lặp không ghi hai lần (GĐ-10). */
export async function demGhi(ctx: ActionContext, code: string, items: GhiItem[]) {
  const who = me(ctx);
  const book = await tonSoGomCho(ctx, code, items);
  return ctx.data.module(async (tx) => {
    const { r, mode } = await myTask(ctx, tx, code, true);
    const results: { clientId: string; sku: string; ok: boolean; duplicate?: boolean; error?: string; counted?: number | null }[] = [];
    let started = false;
    for (const it of items) {
      if (await st.clientSeen(tx, it.clientId)) { results.push({ clientId: it.clientId, sku: it.sku, ok: true, duplicate: true }); continue; }
      const row = await st.lineOf(tx, r.id, it.sku, true);
      if (!row) { results.push({ clientId: it.clientId, sku: it.sku, ok: false, error: `SKU ${it.sku} không có trong nhiệm vụ — ghi vào Hàng ngoài danh sách` }); continue; }
      const l = st.toLine(row);
      if (mode === 2 && !l.over) { results.push({ clientId: it.clientId, sku: it.sku, ok: false, error: `SKU ${it.sku} không phải dòng đếm lần hai` }); continue; }
      const photos = it.photos;
      if (!photos.every(isPhoto)) { results.push({ clientId: it.clientId, sku: it.sku, ok: false, error: PHOTO_BAD }); continue; }
      // Lần đầu ghi số đếm lần hai của dòng phải kèm ảnh mới — không tính ảnh của lần một hay của vòng trước khi bị trả lại.
      if (mode === 2 && l.c2 == null && !photos.length) { results.push({ clientId: it.clientId, sku: it.sku, ok: false, error: 'Vui lòng chụp ảnh vị trí hàng trên kệ trước khi lưu.' }); continue; }
      const total = mode === 1 ? l.c1 : l.c2;
      // [2026-12-31 11:05 AM kiennt] NT-HT-007 — đếm theo khu vực: `before` là số của riêng khu vực đang đếm; ghi xong thì tổng của mã đổi đúng phần chênh của khu vực đó (đóng góp)
      const area = mode === 1 && it.area ? await st.areaName(tx, r.id, it.area) : '';
      const here = area ? await st.areaOf(tx, r.id, l.sku, area) : null;
      const before = area ? here?.qty ?? null : total;
      const beforeBy = area ? here?.byId : l.c1By;
      if (mode === 1 && it.how === 'khong-thay' && (total ?? 0) > 0 && (area || l.areaBy.length || l.c1By !== who.id)) {
        results.push({ clientId: it.clientId, sku: it.sku, ok: false, error: `Mã này đã đếm được ${fmtQty(total)} — không ghi Không tìm thấy hàng. Đếm sai thì chọn Đếm lại ở khu vực đã đếm`, counted: total }); continue;
      }
      // Hai người cùng đếm: số "đếm mới" không đè số người khác vừa ghi — phải chọn Cộng thêm hay Đếm lại.
      if (mode === 1 && it.how === 'dem' && before != null && beforeBy && beforeBy !== who.id) {
        results.push({ clientId: it.clientId, sku: it.sku, ok: false, error: `Người khác vừa đếm mã này${area ? ` ở ${area}` : ''} (${fmtQty(before)}) — chọn Cộng thêm hoặc Đếm lại`, counted: before }); continue;
      }
      const qty = it.how === 'khong-thay' ? 0 : quyDoi(it.outer, it.loose, l.outerRatio, it.how === 'cong' ? (before ?? 0) : 0);
      if (!(qty >= 0)) { results.push({ clientId: it.clientId, sku: it.sku, ok: false, error: 'Số đếm phải ≥ 0' }); continue; }
      const set: Record<string, unknown> = {};
      let sum = qty; // số đếm của cả mã sau lần ghi này
      if (mode === 1) {
        if (l.bookAt == null) {
          // GĐ-02: chụp tồn sổ và giá vốn ở lần quét đầu của mã.
          const cost = await st.costOf(tx, r.branch_code, [l.sku]);
          Object.assign(set, await snapshot(tx, r, book, l.sku), { unit_cost: cost.get(l.sku) ?? 0 });
        }
        if (area && it.how !== 'khong-thay') {
          await st.setArea(tx, ctx.tenant.id, r.id, l.sku, area, qty, who, it.how === 'cong');
          sum = quyDoi(0, qty, 1, (total ?? 0) - (before ?? 0));
        } else if (it.how !== 'cong') await st.clearAreas(tx, r.id, l.sku); // thay cả số của mã
        Object.assign(set, { c1: sum, c1_by: who.id, c1_at: 'now()', not_found: it.how === 'khong-thay' });
      } else {
        if (needsBook(l, mode)) {
          const s = await snapshot(tx, r, book, l.sku);
          Object.assign(set, s);
          await st.log(tx, ctx.tenant.id, r.id, { sku: l.sku, actor: who, action: 'Chụp tồn sổ lúc đếm lần hai', value: `${fmtQty(l.book)} → ${fmtQty(s.book_qty)}` });
        }
        Object.assign(set, { c2: qty, c2_by: who.id, c2_at: 'now()' });
      }
      if (photos.length) set.photos = l.photos + photos.length;
      if (it.note.trim()) set.note = it.note.trim().slice(0, 500);
      await st.setLine(tx, row.id, set);
      for (const p of photos) await st.addPhoto(tx, ctx.tenant.id, r.id, l.sku, p, who.id);
      await st.log(tx, ctx.tenant.id, r.id, {
        sku: l.sku, actor: who, action: `${mode === 2 ? 'Đếm lần hai — ' : ''}${st.HOW_TEXT[it.how]}`, value: `${fmtQty(before)} → ${fmtQty(qty)}${area ? ` · ${area}` : ''}${photos.length ? ` · ${photos.length} ảnh` : ''}`,
        device: it.device?.slice(0, 60), clientId: it.clientId, at: it.at ?? null,
      });
      started = true;
      results.push({ clientId: it.clientId, sku: it.sku, ok: true, counted: sum });
    }
    // Nhiệm vụ của cửa hàng: người đầu tiên ghi được số lần hai là người đếm lần hai.
    if (started && mode === 2 && !r.counter2) {
      await st.setTask(tx, r.id, { counter2: who }, who);
      await st.log(tx, ctx.tenant.id, r.id, { actor: who, action: 'Nhận đếm lần hai', value: who.name });
    }
    if (started && r.status === 'da-giao') await st.setTask(tx, r.id, { status: 'dang-dem', started_at: 'now()' }, who);
    return { results };
  });
}

// [2026-12-23 09:26 AM kiennt] NT-KHO-020 — bắt buộc số lượng; nhật ký ghi thiết bị thật của người đếm (đóng góp)
export async function demNgoai(ctx: ActionContext, code: string, x: { clientId: string; code: string; name: string; qty: number | null; note: string; photos: string[]; device?: string }) {
  const who = me(ctx);
  return ctx.data.module(async (tx) => {
    const { r, mode } = await myTask(ctx, tx, code, true);
    if (mode !== 1) throw Errors.conflict('Hàng ngoài danh sách chỉ ghi khi đếm lần một');
    if (await st.clientSeen(tx, x.clientId)) return { ok: true, duplicate: true };
    if (!x.code.trim() && !x.name.trim()) throw fail('Nhập mã vạch hoặc mô tả hàng.', 'code', 'KK_OUTSIDE');
    if (!(x.qty != null && x.qty > 0)) throw fail('Nhập số lượng lớn hơn 0.', 'qty', 'KK_OUTSIDE_QTY');
    const photos = x.photos;
    if (!photos.every(isPhoto)) throw fail(PHOTO_BAD, 'photos', 'KK_PHOTO');
    await st.addOutside(tx, ctx.tenant.id, r.id, { code: x.code.trim(), name: x.name.trim(), qty: x.qty, note: x.note.trim(), photos: photos.length }, who);
    for (const p of photos) await st.addPhoto(tx, ctx.tenant.id, r.id, `ngoai:${x.code.trim() || x.name.trim()}`.slice(0, 64), p, who.id);
    await st.log(tx, ctx.tenant.id, r.id, { actor: who, action: 'Hàng ngoài danh sách', value: `${x.code || x.name} · ${fmtQty(x.qty)}`, clientId: x.clientId, device: x.device });
    return { ok: true };
  });
}

/** Nộp kết quả: còn mã chưa đếm → chặn; tính dòng vượt ngưỡng → Chờ đếm lần hai, không thì Chờ chốt. Lần hai nộp → Chờ chốt. */
export async function demNop(ctx: ActionContext, code: string, device?: string) {
  const who = me(ctx);
  return ctx.data.module(async (tx) => {
    const { r, mode } = await myTask(ctx, tx, code, true);
    const lines = (await st.linesOf(tx, r.id)).map((x) => ({ row: x, l: st.toLine(x) }));
    if (mode === 1) {
      const left = lines.filter((x) => x.l.c1 == null);
      if (left.length) throw Errors.validation(`Còn ${left.length} SKU chưa đếm. Đếm hoặc đánh dấu "Không tìm thấy hàng" trước khi nộp.`, { findings: [finding('lines', 'KK_LEFT', `Còn ${left.length} SKU chưa đếm`)], skus: left.map((x) => x.l.sku) });
      let over = 0;
      for (const { row, l } of lines) {
        const o = isOver(l.book ?? 0, l.c1!, l.cost);
        if (o) over++;
        if (o !== l.over) await st.setLine(tx, row.id, { over: o });
      }
      await st.setTask(tx, r.id, { status: over ? 'cho-dem-2' : 'cho-chot', submitted_at: 'now()', ...(r.started_at ? {} : { started_at: 'now()' }) }, who);
      await st.log(tx, ctx.tenant.id, r.id, { actor: who, action: 'Nộp kết quả đếm', value: over ? `${over} dòng vượt ngưỡng — chờ đếm lần hai` : 'Không có dòng vượt ngưỡng', device });
      return { status: (over ? 'cho-dem-2' : 'cho-chot') as TaskStatus, over };
    }
    const left = lines.filter((x) => x.l.over && x.l.c2 == null);
    if (left.length) throw Errors.validation(`Còn ${left.length} SKU chưa đếm lần hai.`, { findings: [finding('lines', 'KK_LEFT', `Còn ${left.length} SKU chưa đếm lần hai`)], skus: left.map((x) => x.l.sku) });
    await st.setTask(tx, r.id, { status: 'cho-chot', submitted2_at: 'now()' }, who);
    await st.log(tx, ctx.tenant.id, r.id, { actor: who, action: 'Nộp kết quả đếm lần hai', value: `${lines.filter((x) => x.l.over).length} dòng`, device });
    return { status: 'cho-chot' as TaskStatus, over: 0 };
  });
}

export async function demTraMa(ctx: ActionContext, code: string, q: string) {
  return ctx.data.module(async (tx) => {
    const { r, mode } = await myTask(ctx, tx, code);
    const sku = await st.findSku(tx, q);
    if (!sku) return { found: false as const, inTask: false };
    const l = await st.lineOf(tx, r.id, sku);
    if (!l || (mode === 2 && !l.over)) return { found: true as const, inTask: false, sku, name: (await st.products(tx, [sku])).get(sku)?.name ?? sku };
    return { found: true as const, inTask: true, sku, line: blindLine(st.toLine(l), mode) };
  });
}

// ================================================================== cảnh báo (KSNB05)

type Raise = Omit<st.NewAlert, 'dueAt'> & { at?: Date };
async function raise(tx: Tx, ctx: ActionContext, a: Raise): Promise<string | null> {
  const at = a.at ?? new Date();
  const series = alertSeries(todayVn(at));
  // Cùng nguồn đang mở → không sinh, không lấy số (ON CONFLICT ở bảng là lưới an toàn khi hai lệnh chạy cùng lúc).
  if (a.dedupeKey && (await st.openAlertByKey(tx, a.dedupeKey))) return null;
  const code = alertCode(series, await st.takeNo(tx, ctx.tenant.id, series));
  const id = await st.insertAlert(tx, ctx.tenant.id, code, { ...a, dueAt: dueOf(at, a.level) });
  if (id) await st.alertLog(tx, ctx.tenant.id, id, a.createdBy && a.createdBy !== 'he-thong' ? 'Tạo cảnh báo thủ công' : 'Hệ thống phát sinh cảnh báo', a.createdBy && a.createdBy !== 'he-thong' ? me(ctx).name : 'Hệ thống');
  return id ? code : null;
}

export async function listCanhBao(ctx: ActionContext, f: { branches?: readonly string[]; status?: AlertStatus; level?: AlertLevel; kind?: AlertKind; from?: string; to?: string }) {
  const branches = pickBranches(ctx, f.branches);
  return ctx.data.module(async (tx) => {
    const rows = await st.listAlerts(tx, { ...f, branches });
    const items = rows.map((r) => st.toAlert(r));
    const cnt = (s: AlertStatus) => items.filter((x) => x.status === s).length;
    return {
      items, labels, can: { xuLy: ctx.can(P.ksnbXuLy) },
      summary: { moi: cnt('moi'), dangXacMinh: cnt('dang-xac-minh'), choGiaiTrinh: cnt('cho-giai-trinh'), daKetLuan: cnt('da-ket-luan'), overdue: items.filter((x) => x.overdue).length },
    };
  });
}

/** KSNB06: cảnh báo đang chờ cửa hàng giải trình, kèm cảnh báo cửa hàng đã gửi giải trình để xem lại. */
export async function canhBaoCuaToi(ctx: ActionContext) {
  return ctx.data.module(async (tx) => ({ items: (await st.listAlerts(tx, { forStore: true, branches: ctx.branchScope })).map((r) => storeAlert(st.toAlert(r))), labels }));
}

/** Cảnh báo rút gọn — cho cửa hàng và cho danh sách ở KSNB01–03 (mở cho trợ lý): không ghi chú xác minh, không kết luận / lý do. Bản đủ chỉ ở KSNB05. */
const storeAlert = (a: ReturnType<typeof st.toAlert>) => ({ ...a, notes: '', conclusion: null, reason: null });
/** Bước cửa hàng được thấy trong lịch sử: lời yêu cầu gửi cho mình và giải trình đã gửi. */
const STORE_STEP = /^(Yêu cầu giải trình|Gửi giải trình)/;
/** Bản cho người không có quyền control-read. */
function storeView(f: Awaited<ReturnType<typeof alertFull>>) {
  return { ...f, alert: storeAlert(f.alert), history: f.history.filter((h) => STORE_STEP.test(h.action)) };
}

/** Cửa hàng mở một cảnh báo (quyền giai-trinh): chỉ cảnh báo của chi nhánh mình đang chờ hoặc đã có giải trình. */
export async function getCanhBaoCuaToi(ctx: ActionContext, code: string, claimed?: string) {
  return ctx.data.module(async (tx) => {
    const r = await st.getAlert(tx, code);
    assertScope(ctx, r.branch_code, `Cảnh báo ${code}`, claimed);
    if (r.status !== 'cho-giai-trinh' && !r.explanation) throw Errors.forbidden(`Cảnh báo ${code} chưa yêu cầu cửa hàng giải trình`);
    return storeView(await alertFull(ctx, tx, code));
  });
}

async function alertFull(ctx: ActionContext, tx: Tx, code: string) {
  const r = await st.getAlert(tx, code);
  const a = st.toAlert(r);
  let line = null;
  if (r.task_id && r.sku) {
    const l = await st.lineOf(tx, r.task_id, r.sku);
    if (l) line = lineView(st.toLine(l));
  }
  return {
    alert: a, branchName: await st.branchName(tx, r.branch_code), history: await st.alertHistory(tx, r.id), line, labels,
    can: { xuLy: ctx.can(P.ksnbXuLy), giaiTrinh: ctx.can(P.giaiTrinh) && inScope(ctx, r.branch_code) },
  };
}

export async function getCanhBao(ctx: ActionContext, code: string, claimed?: string) {
  return ctx.data.module(async (tx) => {
    const r = await st.getAlert(tx, code);
    assertScope(ctx, r.branch_code, `Cảnh báo ${code}`, claimed);
    return alertFull(ctx, tx, code);
  });
}

const VERB_TEXT: Record<AlertVerb, string> = { nhan: 'Nhận xử lý', 'yeu-cau': 'Yêu cầu giải trình', 'giai-trinh': 'Gửi giải trình', 'ket-luan': 'Kết luận' };

export async function buocCanhBao(ctx: ActionContext, code: string, verb: AlertVerb, body: { note?: string; conclusion?: Conclusion; reason?: string; version?: number }) {
  if (verb === 'ket-luan') {
    if (!body.conclusion) throw fail('Chọn kết luận.', 'conclusion', 'MSG-DB-01');
    if (!(body.reason ?? '').trim()) throw fail('Vui lòng nhập lý do kết luận.', 'reason', 'MSG-DB-01');
  }
  if (verb === 'giai-trinh' && !(body.note ?? '').trim()) throw fail('Vui lòng nhập nội dung giải trình.', 'note', 'KK_EXPL');
  if (verb === 'yeu-cau' && !(body.note ?? '').trim()) throw fail('Vui lòng nhập nội dung cần cửa hàng giải trình.', 'note', 'KK_REQ');
  const who = me(ctx);
  return ctx.data.module(async (tx) => {
    const r = await st.getAlert(tx, code, true);
    assertScope(ctx, r.branch_code, `Cảnh báo ${code}`);
    if (body.version != null && body.version !== r.row_version) throw Errors.conflict(`Cảnh báo ${code} vừa đổi — tải lại rồi làm tiếp`);
    const to = nextAlert(r.status, verb);
    if (!to) throw Errors.conflict(`Cảnh báo ${code} đang "${ALERT_LABEL[r.status]}" — không ${VERB_TEXT[verb].toLowerCase()} được`);
    const set: Record<string, unknown> = { status: to };
    let detail = '';
    if (verb === 'nhan') { set.assignee_id = who.id; set.assignee_name = who.name; }
    if (verb === 'yeu-cau') { set.notes = appendNote(r.notes, who.name, `Yêu cầu giải trình: ${body.note!.trim()}`); detail = `: ${body.note!.trim()}`; }
    if (verb === 'giai-trinh') { set.explanation = body.note!.trim().slice(0, 4000); detail = `: ${body.note!.trim()}`; }
    if (verb === 'ket-luan') { set.conclusion = body.conclusion; set.reason = body.reason!.trim().slice(0, 4000); set.concluded_at = 'now()'; detail = ` — ${CONCLUSION_LABEL[body.conclusion!]}: ${body.reason!.trim()}`; }
    await st.setAlert(tx, r.id, set);
    await st.alertLog(tx, ctx.tenant.id, r.id, `${VERB_TEXT[verb]}${detail}`.slice(0, 1000), who.name);
    const full = await alertFull(ctx, tx, code);
    return ctx.can(P.ksnbXem) ? full : storeView(full);
  });
}

function appendNote(notes: string, who: string, text: string) {
  // [2026-12-21 04:19 PM kiennt] NT-KHO-020 — giờ Việt Nam thay cho UTC (đóng góp)
  const line = `[${nowVn()}] ${who}: ${text}`;
  return (notes ? `${notes}\n${line}` : line).slice(-8000);
}

export async function ghiChuCanhBao(ctx: ActionContext, code: string, note: string) {
  if (!note.trim()) throw fail('Nhập ghi chú.', 'note', 'KK_NOTE');
  return ctx.data.module(async (tx) => {
    const r = await st.getAlert(tx, code, true);
    assertScope(ctx, r.branch_code, `Cảnh báo ${code}`);
    if (r.status === 'da-ket-luan') throw Errors.conflict(`Cảnh báo ${code} đã kết luận`);
    await st.setAlert(tx, r.id, { notes: appendNote(r.notes, me(ctx).name, note.trim()) });
    await st.alertLog(tx, ctx.tenant.id, r.id, `Ghi chú: ${note.trim()}`.slice(0, 1000), me(ctx).name);
    return alertFull(ctx, tx, code);
  });
}

export async function taoCanhBao(ctx: ActionContext, i: { branchCode: string; object: string; level: AlertLevel; rule: string; sku?: string; docRef?: string; note?: string }) {
  assertScope(ctx, i.branchCode, 'Chi nhánh');
  if (!i.object.trim()) throw fail('Nhập đối tượng cảnh báo.', 'object', 'KK_OBJECT');
  return ctx.data.module(async (tx) => {
    const code = await raise(tx, ctx, {
      kind: 'thu-cong', branchCode: i.branchCode, level: i.level, object: i.object.trim().slice(0, 500), rule: (i.rule.trim() || 'Tạo thủ công').slice(0, 500),
      sku: i.sku?.trim() || null, docRef: i.docRef?.trim() || null, createdBy: me(ctx).id,
    });
    if (i.note?.trim()) {
      const r = await st.getAlert(tx, code!);
      await st.setAlert(tx, r.id, { notes: appendNote('', me(ctx).name, i.note.trim()) });
    }
    return alertFull(ctx, tx, code!);
  });
}

/** Quét cảnh báo cận hạn (GĐ-08 nguồn 3): mỗi cửa hàng có lô còn ≤ 7 ngày hết hạn → một cảnh báo Trung bình; đang mở thì không sinh lặp. */
export async function quetCanhBao(ctx: ActionContext) {
  return ctx.data.module(async (tx) => {
    const lots = await st.nearLots(tx, ctx.branchScope, CAN_HAN_NGAY);
    const by = new Map<string, st.NearLot[]>();
    for (const l of lots) by.set(l.branchCode, [...(by.get(l.branchCode) ?? []), l]);
    const created: string[] = [];
    let skipped = 0;
    for (const [branch, list] of by) {
      const cost = await st.costOf(tx, branch, list.map((l) => l.sku));
      const value = money(list.reduce((a, l) => a + l.qty * (cost.get(l.sku) ?? 0), 0));
      const nearest = list[0]!.expDate;
      const code = await raise(tx, ctx, {
        kind: 'can-han', branchCode: branch, level: 'trung-binh', value,
        object: `${await st.branchName(tx, branch)} — ${list.length} lô còn ≤ ${CAN_HAN_NGAY} ngày hết hạn (gần nhất ${nearest.split('-').reverse().join('/')})`,
        rule: `Lô còn tồn, hạn dùng ≤ hôm nay + ${CAN_HAN_NGAY} ngày (KPI-05)`, dedupeKey: `can-han:${branch}`,
      });
      if (code) created.push(code); else skipped++;
    }
    return { created, skipped, lots: lots.length };
  });
}

// ================================================================== KSNB01–04

type PeriodIn = { from: string; to: string; branches?: readonly string[] };
function period(ctx: ActionContext, p: PeriodIn): st.Period {
  if (p.from > p.to) throw fail('Từ ngày phải trước đến ngày.', 'from', 'KK_PERIOD');
  return { from: p.from, to: p.to, branches: pickBranches(ctx, p.branches) };
}

async function aggregates(tx: Tx, per: st.Period) {
  const [lines, tasks, alerts, lots] = await Promise.all([st.aggLines(tx, per), st.aggTasks(tx, per), st.aggAlerts(tx, per), st.nearLots(tx, per.branches, CAN_HAN_NGAY, per.group)]);
  const map = new Map<string, StoreAgg & { openAlerts: number; openHigh: number; overdue: number }>();
  const get = (b: string) => {
    if (!map.has(b)) map.set(b, { ...emptyAgg(), openAlerts: 0, openHigh: 0, overdue: 0 });
    return map.get(b)!;
  };
  for (const r of lines) Object.assign(get(r.branch_code), { counted: Number(r.counted), matched: Number(r.matched), over: Number(r.over_n), bookValue: Number(r.book_value), absDiffValue: Number(r.abs_diff_value) });
  for (const r of tasks) Object.assign(get(r.branch_code), { tasksDue: Number(r.due_n), tasksOnTime: Number(r.on_time), proposals: Number(r.proposals) });
  for (const r of alerts) Object.assign(get(r.branch_code), { alertsConcluded: Number(r.concluded), alertsOnTime: Number(r.on_time), lossValue: Number(r.loss_value), openAlerts: Number(r.open_n), openHigh: Number(r.open_high), overdue: Number(r.overdue) });
  for (const l of lots) get(l.branchCode).lotsNear++;
  return { map, lots };
}

// [2026-12-30 03:43 PM kiennt] NT-KHO-020 — lọc khu vực, nhóm hàng; cảnh báo xếp theo mức rồi hạn (đóng góp)
const MUC: Record<AlertLevel, number> = { cao: 0, 'trung-binh': 1, 'ra-soat': 2 };
/** KPI-06, 08, 10 tính theo biên bản, nhiệm vụ, cảnh báo nên không tách được theo nhóm hàng: đang lọc nhóm thì để trống. */
const kpisOf = (a: StoreAgg, group?: string) => ({ ...computeKpis(a), ...(group ? { k6: null, k8: null, k10: null } : {}) });
export async function tongQuan(ctx: ActionContext, p: PeriodIn & { area?: string; group?: string }) {
  const base = period(ctx, p);
  return ctx.data.module(async (tx) => {
    const all = await st.branchList(tx, base.branches);
    const branches = p.area ? all.filter((b) => b.area === p.area) : all;
    const per: st.Period = { ...base, group: p.group || undefined, branches: p.area ? branches.map((b) => b.code) : base.branches };
    const { map } = await aggregates(tx, per);
    const stores = branches.map((b) => {
      const a = map.get(b.code) ?? { ...emptyAgg(), openAlerts: 0, openHigh: 0, overdue: 0 };
      return { code: b.code, name: b.name, area: b.area, agg: a, kpis: kpisOf(a, per.group), openAlerts: a.openAlerts, openHigh: a.openHigh, overdue: a.overdue };
    });
    const total = sumAgg(stores.map((s) => s.agg));
    const alerts = (await st.listAlerts(tx, { branches: per.branches })).map((r) => storeAlert(st.toAlert(r))).filter((a) => a.status !== 'da-ket-luan')
      .sort((a, b) => MUC[a.level] - MUC[b.level] || (a.dueAt ?? '').localeCompare(b.dueAt ?? '')).slice(0, 100);
    return {
      period: { from: per.from, to: per.to }, asOf: new Date().toISOString(), kpis: kpisOf(total, per.group), agg: total, defs: KPIS, stores, topDiff: await st.diffLines(tx, per, 10), alerts, labels,
      openAlerts: stores.reduce((a, s) => a + s.openAlerts, 0),
      areas: [...new Map(all.filter((b) => b.area).map((b) => [b.area, { code: b.area, name: b.areaName }])).values()].sort((a, b) => a.name.localeCompare(b.name, 'vi')),
      groups: await st.countedGroups(tx, per),
    };
  });
}

export async function cuaHang(ctx: ActionContext, branch: string, p: { from: string; to: string }) {
  const per = period(ctx, { ...p, branches: [branch] });
  return ctx.data.module(async (tx) => {
    const { map, lots } = await aggregates(tx, per);
    const a = map.get(branch) ?? { ...emptyAgg(), openAlerts: 0, openHigh: 0, overdue: 0 };
    const tasks = await st.listTasks(tx, { from: per.from, to: per.to, branches: [branch] });
    const stats = await st.taskStats(tx, tasks.map((t) => t.id));
    const counting = new Set<string>();
    for (const t of tasks) if (await isCounting(ctx, tx, t)) counting.add(t.id);
    return {
      branch: { code: branch, name: await st.branchName(tx, branch) }, period: { from: per.from, to: per.to }, agg: a, kpis: computeKpis(a), defs: KPIS,
      tasks: tasks.map((t) => ({ ...st.toTask(t), ...(stats.get(t.id) ?? { total: 0, counted: 0, over: 0, diff: 0, diffValue: 0 }), ...(counting.has(t.id) ? { over: null, diff: null, diffValue: null } : {}) })),
      diffs: await st.diffLines(tx, per, 200), lots: lots.slice(0, 200),
      alerts: (await st.listAlerts(tx, { branches: [branch], from: per.from, to: per.to })).map((r) => storeAlert(st.toAlert(r))), labels,
    };
  });
}

/** Giao dịch gốc của một mã: dòng sổ kho trong kỳ + số dư chạy (lùi từ tồn hiện có), các lần kiểm kê của mã. */
export async function giaoDich(ctx: ActionContext, branch: string, sku: string, p: { from: string; to: string }) {
  const per = period(ctx, { ...p, branches: [branch] });
  return ctx.data.module(async (tx) => {
    const [moves, now, since, prod] = await Promise.all([
      st.movesOf(tx, branch, sku, per.from, per.to), st.stockOf(tx, branch, '', [sku]), st.movedSince(tx, branch, sku, per.from), st.products(tx, [sku]),
    ]);
    const opening = Math.round(((now.get(sku) ?? 0) - since) * 10_000) / 10_000;
    let bal = opening;
    const rows = moves.map((m) => { bal = Math.round((bal + m.qty) * 10_000) / 10_000; return { ...m, balance: bal }; });
    return {
      branch: { code: branch, name: await st.branchName(tx, branch) }, sku, name: prod.get(sku)?.name ?? sku, unit: prod.get(sku)?.unit ?? '', period: { from: per.from, to: per.to },
      opening, closing: bal, moves: rows, counts: await st.diffLines(tx, { ...per, branches: [branch] }, 50, sku),
      alerts: (await st.listAlerts(tx, { branches: [branch] })).map((r) => storeAlert(st.toAlert(r))).filter((x) => x.sku === sku),
    };
  });
}

/** Chứng từ và nhật ký: `KK:<mã nhiệm vụ>` (nhiệm vụ + nhật ký thao tác), `BB:<mã nhiệm vụ>` (biên bản chênh lệch), còn lại = khoá chứng từ sổ kho. */
export async function chungTu(ctx: ActionContext, ref: string, claimed?: string) {
  return ctx.data.module(async (tx) => {
    const m = /^(KK|BB):(.+)$/.exec(ref);
    if (m) {
      const r = await st.getTask(tx, m[2]!);
      assertScope(ctx, r.branch_code, `Nhiệm vụ ${m[2]}`, claimed);
      if (await isCounting(ctx, tx, r)) throw Errors.forbidden(`Bạn đang đếm nhiệm vụ ${m[2]} — xem được sau khi nộp kết quả`);
      return { type: m[1] === 'KK' ? 'nhiem-vu' : 'bien-ban', ref, ...(await fullTask(ctx, tx, r)) };
    }
    const lines = await st.docLines(tx, ref);
    if (!lines.length) throw Errors.notFound(`chứng từ ${ref}`);
    assertScope(ctx, lines[0]!.branch_code, `Chứng từ ${lines[0]!.doc_no}`, claimed);
    const h = lines[0]!;
    return {
      type: 'so-kho', ref,
      header: { docNo: h.doc_no, docType: h.doc_type, docDate: h.doc_date, receivedAt: h.received_at ? new Date(h.received_at).toISOString() : null, branchCode: h.branch_code, warehouseCode: h.warehouse_code, partner: h.partner_name ?? '' },
      lines: lines.map((l) => ({ sku: l.sku, name: l.name, unit: l.unit, kind: l.kind, qty: Number(l.qty), warehouseCode: l.warehouse_code })),
    };
  });
}
