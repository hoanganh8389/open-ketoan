// @bizcity-layer D modules/ke-toan
// [2026-12-21 09:45 PM kiennt] BL-14 — trung tâm kiểm soát chuỗi (M01): tám chỉ số đọc từ sổ theo phạm vi và kỳ, cây đơn vị cộng dồn, danh sách chứng từ của một chỉ số (FR22, FR24; UAT22, UAT24) (đóng góp)
/**
 * TRUNG TÂM KIỂM SOÁT CHUỖI — số đọc thẳng từ sổ, không tính lại.
 *   chainControl      tám chỉ số toàn phạm vi + từng đơn vị trên cây cơ cấu tổ chức (DM16, branches.unit_parent_id):
 *                     `own` = phần ghi tại chính đơn vị, `total` = own + tổng các cấp con (tiền, hàng, chi phí cộng được qua các cấp).
 *   chainControlDocs  danh sách chứng từ của một chỉ số (và một nhánh): số dư đầu kỳ + từng chứng từ trong kỳ = đúng số của chỉ số.
 * Số dư đọc bizcity_read.ledger_balances_daily (cộng dồn cùng giao dịch ghi sổ) nên nhanh với hàng trăm cửa hàng; danh sách chứng từ đọc
 * ledger_lines cùng phạm vi, gồm cả bút toán đảo — nên cộng lại luôn khớp số dư. Chi phí trong kỳ không tính bút toán kết chuyển.
 * Hàng tại kho / hàng đi đường là giá vốn: người không có quyền xem giá vốn (ke-toan:cogs-read) nhận null, không phải 0.
 */
import { fromCents, toCents } from '@ketoan/contracts';
import { sql } from 'kysely';
import { db, toNumber } from '../../../db/client.js';

export type KpiKey = 'tien' | 'tienChuyen' | 'hang' | 'diDuong' | 'von' | 'chiPhi' | 'phaiTraNcc' | 'noiBo';
interface KpiDef { key: KpiKey; label: string; accounts: string[]; kind: 'balance' | 'period' | 'gross'; sign: 1 | -1; cost?: boolean }

/** Tám chỉ số, theo thứ tự trên màn. `sign` −1: tài khoản dư Có (vốn, phải trả) hiện số dương. */
export const KPIS: readonly KpiDef[] = [
  { key: 'tien', label: 'Tiền mặt và tiền gửi', accounts: ['111', '112'], kind: 'balance', sign: 1 },
  { key: 'tienChuyen', label: 'Tiền đang chuyển', accounts: ['113'], kind: 'balance', sign: 1 },
  { key: 'hang', label: 'Hàng tại kho', accounts: ['156'], kind: 'balance', sign: 1, cost: true },
  { key: 'diDuong', label: 'Hàng đi đường', accounts: ['1579'], kind: 'balance', sign: 1, cost: true },
  { key: 'von', label: 'Vốn nhận từ HO', accounts: ['3361'], kind: 'balance', sign: -1 },
  { key: 'chiPhi', label: 'Chi phí trong kỳ', accounts: ['641', '642'], kind: 'period', sign: 1 },
  { key: 'phaiTraNcc', label: 'Phải trả nhà cung cấp', accounts: ['331'], kind: 'balance', sign: -1 },
  { key: 'noiBo', label: 'Công nợ nội bộ còn mở', accounts: ['1368'], kind: 'gross', sign: 1 },
];
const TREE_KEYS = ['tien', 'hang', 'diDuong', 'chiPhi', 'noiBo'] as const;
type TreeKey = (typeof TREE_KEYS)[number];
type Vals = Record<TreeKey, number>;

export interface ChainArgs { tenantId: string; from: string; to: string; branchIds: string[] | null; canSeeCost: boolean; /** Mã đơn vị: chỉ lấy đơn vị đó và các cấp con. */ unit?: string }

const kpiOf = (account: string) => KPIS.find((k) => k.accounts.some((p) => account.startsWith(p)));
const likeAny = (col: string, prefixes: string[]) => sql`(${sql.join(prefixes.map((p) => sql`${sql.ref(col)} LIKE ${`${p}%`}`), sql` OR `)})`;
const inScope = (col: string, ids: string[] | null) => (ids ? sql`AND ${sql.ref(col)} = ANY(${ids}::bigint[])` : sql``);
const ALL_PREFIXES = KPIS.flatMap((k) => k.accounts);

interface Branch { id: string; code: string; name: string; parent: string | null }

/** Đơn vị trong phạm vi và cấp trên theo cơ cấu tổ chức; cấp trên ngoài phạm vi thì đơn vị thành gốc. */
async function branchesOf(tenantId: string, ids: string[] | null): Promise<Branch[]> {
  const rows = (await sql<{ id: string; code: string; name: string; parent: string | null }>`
    SELECT b.id::text AS id, b.code, b.name, p.code AS parent
      FROM branches b LEFT JOIN branches p ON p.id = b.unit_parent_id
     WHERE b.tenant_id = ${tenantId}::bigint ${inScope('b.id', ids)}
     ORDER BY b.code`.execute(db)).rows;
  const codes = new Set(rows.map((r) => r.code));
  return rows.map((r) => ({ ...r, parent: r.parent && codes.has(r.parent) ? r.parent : null }));
}

/** Mã của một đơn vị và mọi cấp con của nó (trong phạm vi). */
function subtree(branches: Branch[], code: string): Branch[] {
  const kids = new Map<string, Branch[]>();
  for (const b of branches) if (b.parent) kids.set(b.parent, [...(kids.get(b.parent) ?? []), b]);
  const out: Branch[] = [];
  const walk = (c: string) => { const b = branches.find((x) => x.code === c); if (!b) return; out.push(b); for (const k of kids.get(c) ?? []) walk(k.code); };
  walk(code);
  return out;
}

/** Số theo từng chi nhánh của mỗi chỉ số (đơn vị: xu). */
async function perBranch(a: ChainArgs): Promise<Map<string, Record<KpiKey, number>>> {
  const out = new Map<string, Record<KpiKey, number>>();
  const cell = (id: string) => { let v = out.get(id); if (!v) { v = Object.fromEntries(KPIS.map((k) => [k.key, 0])) as Record<KpiKey, number>; out.set(id, v); } return v; };
  const bal = (await sql<{ branch_id: string; account_code: string; bal: string; mov: string | null }>`
    SELECT branch_id::text AS branch_id, account_code, SUM(debit - credit) AS bal, SUM(debit - credit) FILTER (WHERE posting_date >= ${a.from}::date) AS mov
      FROM bizcity_read.ledger_balances_daily
     WHERE tenant_id = ${a.tenantId}::bigint AND posting_date <= ${a.to}::date AND ${likeAny('account_code', ALL_PREFIXES)} ${inScope('branch_id', a.branchIds)}
     GROUP BY branch_id, account_code`.execute(db)).rows;
  for (const r of bal) {
    const k = kpiOf(r.account_code);
    if (!k || k.kind === 'gross') continue;
    cell(r.branch_id)[k.key] += k.sign * toCents(toNumber(k.kind === 'period' ? r.mov ?? 0 : r.bal));
  }
  // Chi phí trong kỳ: bỏ bút toán kết chuyển cuối kỳ (kết chuyển 641 / 642 sang 911 làm chi phí về 0).
  const closing = (await sql<{ branch_id: string; v: string }>`
    SELECT l.branch_id::text AS branch_id, SUM(l.debit - l.credit) AS v
      FROM bizcity_read.ledger_lines l JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id
     WHERE l.tenant_id = ${a.tenantId}::bigint AND e.doc_type = 'closing' AND l.posting_date BETWEEN ${a.from}::date AND ${a.to}::date
       AND ${likeAny('l.account_code', ['641', '642'])} ${inScope('l.branch_id', a.branchIds)}
     GROUP BY l.branch_id`.execute(db)).rows;
  for (const r of closing) cell(r.branch_id).chiPhi -= toCents(toNumber(r.v));
  // Công nợ nội bộ còn mở: phải thu nội bộ theo từng đơn vị đối ứng, chỉ phần còn dư Nợ — mỗi chiều tính một lần, không bù trừ chiều ngược.
  const gross = (await sql<{ branch_id: string; v: string }>`
    SELECT branch_id::text AS branch_id, SUM(GREATEST(v, 0)) AS v FROM (
      SELECT branch_id, partner_id, SUM(debit - credit) AS v FROM bizcity_read.ledger_balances_daily
       WHERE tenant_id = ${a.tenantId}::bigint AND posting_date <= ${a.to}::date AND ${likeAny('account_code', ['1368'])} ${inScope('branch_id', a.branchIds)}
       GROUP BY branch_id, partner_id) x
     GROUP BY branch_id`.execute(db)).rows;
  for (const r of gross) cell(r.branch_id).noiBo += toCents(toNumber(r.v));
  return out;
}

/** Phạm vi sau khi thu hẹp theo một đơn vị (đơn vị đó và các cấp con, trong phạm vi được xem). */
async function narrowed(a: ChainArgs): Promise<{ branches: Branch[]; ids: string[] | null }> {
  const all = await branchesOf(a.tenantId, a.branchIds);
  if (!a.unit) return { branches: all, ids: a.branchIds };
  const sub = subtree(all, a.unit).map((b) => ({ ...b, parent: b.code === a.unit ? null : b.parent }));
  return { branches: sub, ids: sub.map((b) => b.id) };
}

export async function chainControl(a: ChainArgs) {
  const { branches, ids } = await narrowed(a);
  const vals = ids && !ids.length ? new Map<string, Record<KpiKey, number>>() : await perBranch({ ...a, branchIds: ids });
  const own = new Map(branches.map((b) => { const v = vals.get(b.id); return [b.code, Object.fromEntries(TREE_KEYS.map((k) => [k, v?.[k] ?? 0])) as Vals]; }));
  const kids = new Map<string, string[]>();
  for (const b of branches) if (b.parent) kids.set(b.parent, [...(kids.get(b.parent) ?? []), b.code]);
  const total = new Map<string, Vals>();
  const sumOf = (code: string): Vals => {
    const hit = total.get(code);
    if (hit) return hit;
    const t = { ...own.get(code)! };
    for (const c of kids.get(code) ?? []) { const s = sumOf(c); for (const k of TREE_KEYS) t[k] += s[k]; }
    total.set(code, t);
    return t;
  };
  const money = (v: Vals): Record<TreeKey, number | null> => Object.fromEntries(TREE_KEYS.map((k) => [k, (k === 'hang' || k === 'diDuong') && !a.canSeeCost ? null : fromCents(v[k])])) as Record<TreeKey, number | null>;
  const all = Object.fromEntries(KPIS.map((k) => [k.key, 0])) as Record<KpiKey, number>;
  for (const v of vals.values()) for (const k of KPIS) all[k.key] += v[k.key];
  return {
    from: a.from, to: a.to, canSeeCost: a.canSeeCost,
    kpis: KPIS.map((k) => ({ key: k.key, label: k.label, accounts: k.accounts, value: k.cost && !a.canSeeCost ? null : fromCents(all[k.key]), denied: Boolean(k.cost && !a.canSeeCost) })),
    unit: a.unit ?? null,
    units: branches.map((b) => ({ code: b.code, name: b.name, parent: b.parent, own: money(own.get(b.code)!), total: money(sumOf(b.code)) })),
  };
}

export interface DocsArgs extends ChainArgs { kpi: KpiKey; page: number; pageSize: number }

/** Danh sách chứng từ của một chỉ số: số dư đầu kỳ (chỉ số số dư) + từng chứng từ ghi trong kỳ; cộng lại đúng bằng số của chỉ số. */
export async function chainControlDocs(a: DocsArgs) {
  const def = KPIS.find((k) => k.key === a.kpi)!;
  const { ids } = await narrowed(a);
  if (ids && !ids.length) return { kpi: a.kpi, label: def.label, value: 0, opening: 0, sum: 0, total: 0, rows: [] };
  const acc = likeAny('l.account_code', def.accounts);
  const noClosing = def.kind === 'period' ? sql`AND e.doc_type <> 'closing'` : sql``;
  const from = sql`
      FROM bizcity_read.ledger_lines l
      JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id
      JOIN branches br ON br.id = l.branch_id
      LEFT JOIN accounting_events ev ON ev.id = e.event_id
     WHERE l.tenant_id = ${a.tenantId}::bigint AND l.posting_date BETWEEN ${a.from}::date AND ${a.to}::date AND ${acc} ${noClosing} ${inScope('l.branch_id', ids)}`;
  const rows = (await sql<{ entry_id: string; posting_date: string; doc_no: string; doc_type: string; description: string; branch_code: string; doc_key: string | null; is_reversal: boolean; v: string }>`
    SELECT e.id::text AS entry_id, e.posting_date::text AS posting_date, e.doc_no, e.doc_type, e.description, br.code AS branch_code, ev.doc_key, e.is_reversal, SUM(l.debit - l.credit) AS v
      ${from}
     GROUP BY e.id, e.posting_date, e.doc_no, e.doc_type, e.description, br.code, ev.doc_key, e.is_reversal
     ORDER BY e.posting_date, e.doc_no, e.id
     LIMIT ${a.pageSize} OFFSET ${(a.page - 1) * a.pageSize}`.execute(db)).rows;
  const tot = (await sql<{ n: string; v: string }>`SELECT COUNT(DISTINCT e.id) AS n, COALESCE(SUM(l.debit - l.credit), 0) AS v ${from}`.execute(db)).rows[0]!;
  let opening = 0;
  if (def.kind === 'balance') {
    const o = (await sql<{ v: string }>`
      SELECT COALESCE(SUM(debit - credit), 0) AS v FROM bizcity_read.ledger_balances_daily l
       WHERE tenant_id = ${a.tenantId}::bigint AND posting_date < ${a.from}::date AND ${acc} ${inScope('l.branch_id', ids)}`.execute(db)).rows[0]!;
    opening = def.sign * toCents(toNumber(o.v));
  }
  const sum = def.sign * toCents(toNumber(tot.v));
  const hidden = def.cost && !a.canSeeCost;
  return {
    kpi: a.kpi, label: def.label, denied: hidden,
    value: hidden ? null : fromCents(opening + sum), opening: hidden ? null : fromCents(opening), sum: hidden ? null : fromCents(sum), total: Number(tot.n),
    rows: rows.map((r) => ({
      entryId: r.entry_id, postingDate: r.posting_date, docNo: r.doc_no, docType: r.doc_type, docKey: r.doc_key, description: r.description, branchCode: r.branch_code, isReversal: r.is_reversal,
      amount: hidden ? null : fromCents(def.sign * toCents(toNumber(r.v))),
    })),
  };
}
