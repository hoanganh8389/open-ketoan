// @bizcity-layer D modules/ke-toan
// [2026-12-24 05:55 PM Nguyễn Văn Thủy] LOAI-TRU — xuất unitNames cho Bảng loại trừ nội bộ (đóng góp)
// [2026-12-20 08:40 PM Nguyễn Văn Thủy] BL-02 — công nợ nội bộ từng chiều, từng chứng từ cho thẻ B TC02: đọc chính sách đơn vị công nợ theo ngày, gọi hàm 0260, không tính lại sổ
/**
 * Đối soát công nợ nội bộ cho màn TC02 thẻ B (BL-02, M10).
 *   - internalPairs       Mỗi cặp đơn vị: còn phải thu / còn phải trả của từng phía, chênh từng chiều, số chứng từ lệch, trạng thái.
 *   - internalPairDetail  Một cặp: hai chiều (bên có quyền thu → bên phải trả), từng chứng từ còn mở có tuổi nợ, chứng từ lệch.
 *
 * Căn cứ "cùng / khác đơn vị" là khoá cài đặt `bizcity.ke_toan.internal_unit_boundary` TẠI NGÀY XEM (cost_group mặc định,
 * mapping = đơn vị công nợ khai ở DM16). Số liệu do hàm CSDL 0260 tính (bizcity_internal_pair_detail / _exceptions / _lines);
 * ở đây chỉ gộp và gắn trạng thái để hiển thị. Không ghi gì.
 *
 * Trạng thái hiển thị: số thuần bằng 0 KHÔNG có nghĩa là hết nợ (D7), hai chứng từ lệch ngược nhau cũng KHÔNG là khớp (D8).
 */
import { fromCents, toCents } from '@ketoan/contracts';
import { getSetting } from '@bizcity/platform/core/settings';
import { sql } from 'kysely';
import { db, toNumber } from '../../../db/client.js';

const POLICY_KEY = 'bizcity.ke_toan.internal_unit_boundary';
export type Basis = 'cost_group' | 'mapping';
/** khop_con_mo: hai sổ khớp từng chiều, còn nghĩa vụ · da_tat_toan · lech_that: lệch từng chiều hoặc có chứng từ lệch · mot_phia · chua_xac_dinh. */
export type PairStatus = 'khop_con_mo' | 'da_tat_toan' | 'lech_that' | 'mot_phia' | 'chua_xac_dinh';

/** Căn cứ đơn vị công nợ đang áp tại ngày. */
export async function boundaryAt(tenantId: string, date: string): Promise<Basis> {
  const s = await getSetting(db as never, tenantId, POLICY_KEY, { date });
  return s.value === 'mapping' ? 'mapping' : 'cost_group';
}

/** Trạng thái hiển thị từ trạng thái hàm CSDL và số chứng từ lệch của cặp. Trạng thái lạ (hàm thêm sau) coi là lệch. */
export function pairStatus(state: string, exceptionCount: number): PairStatus {
  if (state === 'unresolved') return 'chua_xac_dinh';
  if (state === 'one_sided') return 'mot_phia';
  if (state === 'matched_open') return exceptionCount ? 'lech_that' : 'khop_con_mo';
  if (state === 'matched_settled') return exceptionCount ? 'lech_that' : 'da_tat_toan';
  return 'lech_that';
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Tên đơn vị theo căn cứ: nhóm giá vốn đọc accounting_units, đơn vị công nợ đọc branches. Mã "?<chi nhánh>" = chưa xác định. */
export async function unitNames(tenantId: string, basis: Basis, codes: string[]) {
  const plain = [...new Set(codes.map((c) => c.replace(/^\?/, '')))];
  if (!plain.length) return new Map<string, string>();
  const [units, branches] = await Promise.all([
    basis === 'cost_group'
      ? sql<{ code: string; name: string }>`SELECT code, name FROM accounting_units WHERE tenant_id = ${tenantId} AND code IN (${sql.join(plain)})`.execute(db).then((r) => r.rows)
      : Promise.resolve([]),
    sql<{ code: string; name: string }>`SELECT code, name FROM branches WHERE tenant_id = ${tenantId} AND code IN (${sql.join(plain)})`.execute(db).then((r) => r.rows),
  ]);
  const out = new Map<string, string>();
  for (const r of [...units, ...branches]) if (!out.has(r.code)) out.set(r.code, r.name);
  return new Map(codes.map((c) => [c, c.startsWith('?') ? `Chưa khai đơn vị — ${out.get(c.slice(1)) ?? c.slice(1)}` : out.get(c) ?? '']));
}

interface ExceptionRow { link_key: string; unit_code: string; counter_unit_code: string; own_amount: string; counter_amount: string; diff: string; first_date: string; kind: string }
const exceptionsOf = (tenantId: string, to: string, basis: Basis) => sql<ExceptionRow>`
  SELECT link_key, unit_code, counter_unit_code, own_amount, counter_amount, diff, first_date::text AS first_date, kind
    FROM bizcity_internal_pair_exceptions(${tenantId}::bigint, ${to}::date, ${basis})`.execute(db).then((r) => r.rows);
const mapException = (x: ExceptionRow) => ({
  linkKey: x.link_key, creditor: x.unit_code, debtor: x.counter_unit_code, own: toNumber(x.own_amount), counter: toNumber(x.counter_amount),
  diff: toNumber(x.diff), firstDate: x.first_date, kind: x.kind,
});

/** Mọi cặp đơn vị khác nhau còn số nội bộ tới ngày `to`. Cặp cùng đơn vị (vd thu hộ trong một đơn vị) chỉ đếm ở totals.sameUnit. */
export async function internalPairs(tenantId: string, to: string) {
  const basis = await boundaryAt(tenantId, to);
  const [det, ex] = await Promise.all([
    sql<Record<string, string>>`SELECT * FROM bizcity_internal_pair_detail(${tenantId}::bigint, ${to}::date, ${basis})`.execute(db).then((r) => r.rows),
    exceptionsOf(tenantId, to, basis),
  ]);
  const exByPair = new Map<string, ExceptionRow[]>();
  for (const x of ex) { const k = pairKey(x.unit_code, x.counter_unit_code); exByPair.set(k, [...(exByPair.get(k) ?? []), x]); }
  const other = det.filter((d) => d.state !== 'same_unit');
  const names = await unitNames(tenantId, basis, other.flatMap((d) => [d.unit_code!, d.counter_unit_code!]));
  const n = (v: string | undefined) => toNumber(v ?? '0');
  const rows = other.map((d) => {
    const exs = exByPair.get(pairKey(d.unit_code!, d.counter_unit_code!)) ?? [];
    const receivable = n(d.receivable), payable = n(d.payable), counterReceivable = n(d.counter_receivable), counterPayable = n(d.counter_payable);
    const receivableDiff = n(d.receivable_diff), payableDiff = n(d.payable_diff), netDiff = n(d.net_diff);
    const status = pairStatus(d.state!, exs.length);
    // Số tiền lệch: cộng trị tuyệt đối chênh từng chứng từ; không có chứng từ lệch thì cộng chênh hai chiều.
    const lechCents = exs.length ? exs.reduce((s, x) => s + Math.abs(toCents(toNumber(x.diff))), 0) : Math.abs(toCents(receivableDiff)) + Math.abs(toCents(payableDiff));
    return {
      unitCode: d.unit_code!, unitName: names.get(d.unit_code!) ?? '', counterUnitCode: d.counter_unit_code!, counterUnitName: names.get(d.counter_unit_code!) ?? '',
      receivable, payable, counterReceivable, counterPayable, receivableDiff, payableDiff, netDiff,
      settled: n(d.settled), counterSettled: n(d.counter_settled), offset: n(d.offset_amount), counterOffset: n(d.counter_offset),
      state: d.state!, settlement: d.settlement!, status, exceptionCount: exs.length, mismatchAmount: status === 'lech_that' || status === 'mot_phia' ? fromCents(lechCents) : 0,
      // Trường cũ của thẻ B (S048-14), giữ để màn cũ không vỡ.
      balance: fromCents(toCents(receivable) - toCents(payable)), counterBalance: fromCents(toCents(counterReceivable) - toCents(counterPayable)),
      diff: netDiff !== 0 ? netDiff : receivableDiff,
    };
  });
  const lech = rows.filter((x) => x.status === 'lech_that' || x.status === 'mot_phia');
  return {
    to, basis, rows,
    totals: {
      mismatched: lech.length, mismatchAmount: fromCents(lech.reduce((s, x) => s + toCents(x.mismatchAmount), 0)),
      exceptions: rows.reduce((s, x) => s + x.exceptionCount, 0), open: rows.filter((x) => x.status === 'khop_con_mo').length,
      unresolved: rows.filter((x) => x.status === 'chua_xac_dinh').length, sameUnit: det.length - other.length,
    },
  };
}

interface LineSum { u: string; cu: string; side: 'receivable' | 'payable'; nature: 'open' | 'settle'; k: string; d: string; a: string }
const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * Một chiều: `creditor` có quyền thu, `debtor` có nghĩa vụ trả. Số của bên thu đọc phía phải thu của creditor, số đối chiếu đọc
 * phía phải trả của debtor. Phần đã tất toán (chứng từ lập riêng mỗi phía, không truy được tới phiếu) trừ dần vào chứng từ cũ
 * nhất để ra phần còn mở và tuổi nợ; dòng `tat-toan` giữ phần tất toán chưa trừ được, nên cộng `remaining` các dòng = còn phải thu.
 */
function direction(lines: LineSum[], creditor: string, debtor: string, to: string) {
  const own = lines.filter((l) => l.u === creditor && l.cu === debtor && l.side === 'receivable');
  const cp = lines.filter((l) => l.u === debtor && l.cu === creditor && l.side === 'payable');
  const docs = new Map<string, { linkKey: string; date: string; own: number; counter: number }>();
  const put = (l: LineSum, field: 'own' | 'counter') => {
    const x = docs.get(l.k) ?? { linkKey: l.k, date: l.d, own: 0, counter: 0 };
    x[field] += toCents(toNumber(l.a));
    if (l.d < x.date) x.date = l.d;
    docs.set(l.k, x);
  };
  let settled = 0, counterSettled = 0;
  for (const l of own) if (l.nature === 'open') put(l, 'own'); else settled += toCents(toNumber(l.a));
  for (const l of cp) if (l.nature === 'open') put(l, 'counter'); else counterSettled += toCents(toNumber(l.a));
  const list = [...docs.values()].sort((a, b) => a.date.localeCompare(b.date) || a.linkKey.localeCompare(b.linkKey));
  let left = settled;
  const out = list.map((x) => {
    const take = Math.min(Math.max(left, 0), Math.max(x.own, 0));
    left -= take;
    const remaining = x.own - take;
    return {
      linkKey: x.linkKey, date: x.date, own: fromCents(x.own), counter: fromCents(x.counter), diff: fromCents(x.own - x.counter),
      kind: x.own === x.counter ? 'khop' : x.own === 0 || x.counter === 0 ? 'mot_phia' : 'lech',
      remaining: fromCents(remaining), ageDays: remaining > 0 ? days(x.date, to) : null,
    };
  });
  if (settled || counterSettled) {
    out.push({ linkKey: 'tat-toan', date: '', own: fromCents(-settled), counter: fromCents(-counterSettled), diff: fromCents(counterSettled - settled),
      kind: settled === counterSettled ? 'khop' : 'lech', remaining: fromCents(-left), ageDays: null });
  }
  const gross = list.reduce((s, x) => s + x.own, 0), counterGross = list.reduce((s, x) => s + x.counter, 0);
  return {
    creditor, debtor, gross: fromCents(gross), settled: fromCents(settled), remaining: fromCents(gross - settled),
    counterGross: fromCents(counterGross), counterSettled: fromCents(counterSettled), counterRemaining: fromCents(counterGross - counterSettled),
    diff: fromCents(gross - settled - (counterGross - counterSettled)), docs: out,
  };
}

/** Chi tiết một cặp tới ngày `to`: hai chiều, từng chứng từ, chứng từ lệch. `unit` / `counter` là mã ở bảng cặp (kể cả "?<chi nhánh>"). */
export async function internalPairDetail(tenantId: string, to: string, unit: string, counter: string) {
  const basis = await boundaryAt(tenantId, to);
  const [lines, ex] = await Promise.all([
    sql<LineSum>`
      SELECT x.u, x.cu, x.side, x.nature, x.link_key AS k, min(x.posting_date)::text AS d, sum(x.amount)::text AS a
        FROM (SELECT COALESCE(l.unit_code, '?' || l.branch_code) AS u, COALESCE(l.counter_unit_code, '?' || l.counter_branch_code) AS cu, l.*
                FROM bizcity_internal_lines(${tenantId}::bigint, ${to}::date, ${basis}) l) x
       WHERE (x.u = ${unit} AND x.cu = ${counter}) OR (x.u = ${counter} AND x.cu = ${unit})
       GROUP BY 1, 2, 3, 4, 5`.execute(db).then((r) => r.rows),
    exceptionsOf(tenantId, to, basis),
  ]);
  const names = await unitNames(tenantId, basis, [unit, counter]);
  const k = pairKey(unit, counter);
  return {
    to, basis, unitCode: unit, unitName: names.get(unit) ?? '', counterUnitCode: counter, counterUnitName: names.get(counter) ?? '',
    directions: [direction(lines, unit, counter, to), direction(lines, counter, unit, to)],
    exceptions: ex.filter((x) => pairKey(x.unit_code, x.counter_unit_code) === k).map(mapException),
  };
}
