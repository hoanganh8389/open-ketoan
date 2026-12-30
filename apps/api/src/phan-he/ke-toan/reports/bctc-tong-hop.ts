// @bizcity-layer D modules/ke-toan
// [2026-12-22 08:50 AM kiennt] BL-12 — bộ báo cáo tài chính tổng hợp có loại trừ ngoài sổ: cột từng đơn vị / cộng / loại trừ / tổng hợp, bảng kiểm, lần lập và duyệt (đóng góp)
// [2026-12-24 05:55 PM Nguyễn Văn Thủy] LOAI-TRU — xuất mocSo cho Bảng loại trừ nội bộ (đóng góp)
/**
 * Bộ báo cáo tài chính tổng hợp nhiều đơn vị hạch toán (B01, B02, B03) — van-hanh-chuoi §10, UAT57–UAT62.
 *
 *   - Số từng đơn vị lấy từ đúng các báo cáo đơn lẻ (lọc theo chi nhánh của đơn vị), không đọc lại sổ theo cách khác.
 *   - Bút toán loại trừ chỉ nằm trên bộ báo cáo, KHÔNG ghi vào sổ của đơn vị nào:
 *       E01 vốn cấp cho đơn vị trực thuộc (B01 335 ↔ 213),
 *       E02 phải thu / phải trả nội bộ của từng cặp đã khớp (B01 317 ↔ 133),
 *       E03 doanh thu dịch vụ nội bộ (TK 51136) ↔ chi phí quản lý tương ứng (B02 01 ↔ 26),
 *       E05 khoản một phía có căn cứ: tiền đang chuyển (về 111, thêm vào B03 07) / hàng đang đi đường (về 141).
 *     E04 lãi chưa thực hiện trong hàng còn tồn: mới có phép tính `laiChuaThucHien`, chưa gắn vào bộ cho tới khi Q-10 chốt.
 *   - Chênh không có căn cứ KHÔNG được bù cho cân: bộ không đạt phép kiểm `canCu`, không gửi duyệt được.
 *   - Mỗi lần lập lưu một bản (bảng financial_statements, period_kind 'combined') kèm mốc sổ; sổ đổi sau đó thì bản cũ báo
 *     "nguồn đã đổi" nhưng giữ nguyên số. Người lập gửi, người có quyền khoá kỳ duyệt hoặc trả lại (phải ghi lý do); người lập không tự duyệt.
 */
import { fromCents, toCents } from '@ketoan/contracts';
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import type { AuthContext } from '../../../core/auth.js';
import { Errors } from '../../../core/errors.js';
import { db, toNumber } from '../../../db/client.js';
import { BALANCE_SHEET_LINES, balanceSheet } from './balance-sheet.js';
import { INCOME_STATEMENT_LINES, incomeStatement } from './income-statement.js';
import { CASH_FLOW_LINES, cashFlow } from './journals.js';
import { boundaryAt, internalPairs } from './internal-pairs.js';
import { resolveScope } from './report.service.js';

// ── Phần thuần ──────────────────────────────────────────────────────────────────────────────────────────────────────
export type MauBao = 'B01' | 'B02' | 'B03';
const MAU: MauBao[] = ['B01', 'B02', 'B03'];
export interface DongMau { code: string; name: string; formula?: [string, number][] }
export interface DauVaoTongHop {
  lines: Record<MauBao, DongMau[]>;
  /** Số từng đơn vị theo mã chỉ tiêu; dòng công thức thiếu số thì tự tính. */
  units: { code: string; name: string; values: Record<MauBao, Record<string, number>> }[];
  /** Cặp đơn vị: số ròng (phải thu − phải trả) của mỗi bên với bên kia. */
  pairs: { unit: string; counter: string; unitNet: number; counterNet: number }[];
  /** Khoản một phía có căn cứ (đơn vị = bên đã ghi phải thu): tiền đang chuyển / hàng đang đi đường. */
  oneSided: { unit: string; counter: string; kind: 'tien' | 'hang'; amount: number; docNo: string }[];
  /** Doanh thu dịch vụ nội bộ trong kỳ (TK 51136). */
  phiNoiBo: number;
  /** Chi nhánh chưa khai đơn vị hạch toán. */
  undeclared?: string[];
}
type ViTri = { report: MauBao; code: string };
export interface DongLoaiTru { code: 'E01' | 'E02' | 'E03' | 'E05'; label: string; debit: ViTri; credit: ViTri; amount: number; unit?: string; counter?: string; docNo?: string }
export interface DongTongHop { code: string; name: string; units: Record<string, number>; cong: number; loaiTru: number; tongHop: number }
export interface PhepKiem { key: string; label: string; ok: boolean; detail?: string }
export interface BoTongHop {
  units: { code: string; name: string }[];
  eliminations: DongLoaiTru[];
  totalElimination: number;
  reports: Record<MauBao, DongTongHop[]>;
  checks: PhepKiem[];
  unexplained: { unit: string; counter: string; amount: number }[];
  ok: boolean;
}

/** E04: lãi chưa thực hiện trong hàng bán nội bộ còn tồn cuối kỳ = (doanh thu − giá vốn) × tỷ lệ còn tồn. */
export function laiChuaThucHien(a: { doanhThu: number; giaVon: number; tyLeConTon: number }): number {
  return fromCents(Math.round((toCents(a.doanhThu) - toCents(a.giaVon)) * a.tyLeConTon));
}

const cap = (pair: { unit: string; counter: string }) => [pair.unit, pair.counter].sort().join('|');

/** Tính giá trị mọi dòng: dòng lá lấy `leaf`, dòng công thức cộng theo dấu (đệ quy), số đã có sẵn thì giữ. */
function danhGia(lines: DongMau[], leaf: (code: string) => number | undefined, giuSan: boolean): Map<string, number> {
  const byCode = new Map(lines.map((l) => [l.code, l]));
  const out = new Map<string, number>();
  const tinh = (code: string, seen: Set<string>): number => {
    if (out.has(code)) return out.get(code)!;
    const def = byCode.get(code);
    const co = leaf(code);
    let v: number;
    if (def?.formula && !(giuSan && co !== undefined) && !seen.has(code)) {
      seen.add(code);
      v = def.formula.reduce((s, [c, sign]) => s + sign * tinh(c, seen), 0);
    } else v = co ?? 0;
    out.set(code, v);
    return v;
  };
  for (const l of lines) tinh(l.code, new Set());
  return out;
}

export function tongHop(d: DauVaoTongHop): BoTongHop {
  const el: DongLoaiTru[] = [];
  // E05 — một phía có căn cứ: đưa về tiền / hàng của bộ, bớt phải thu nội bộ.
  for (const x of d.oneSided) {
    el.push({ code: 'E05', label: x.kind === 'tien' ? 'Tiền đang chuyển giữa đơn vị' : 'Hàng đang đi đường giữa đơn vị',
      debit: { report: 'B01', code: x.kind === 'tien' ? '111' : '141' }, credit: { report: 'B01', code: '133' },
      amount: x.amount, unit: x.unit, counter: x.counter, docNo: x.docNo });
  }
  // E02 — phải thu / phải trả nội bộ hai bên đã ghi: loại phần phải trả của mỗi bên.
  const unexplained: BoTongHop['unexplained'] = [];
  for (const p of d.pairs) {
    const amount = fromCents(Math.max(-toCents(p.unitNet), 0) + Math.max(-toCents(p.counterNet), 0));
    if (amount) el.push({ code: 'E02', label: 'Phải thu, phải trả nội bộ', debit: { report: 'B01', code: '317' }, credit: { report: 'B01', code: '133' }, amount, unit: p.unit, counter: p.counter });
    const coCanCu = d.oneSided.filter((x) => cap(x) === cap(p)).reduce((s, x) => s + toCents(x.amount), 0);
    const chenh = toCents(p.unitNet) + toCents(p.counterNet) - coCanCu;
    if (chenh) unexplained.push({ unit: p.unit, counter: p.counter, amount: fromCents(chenh) });
  }
  // E01 — vốn cấp cho đơn vị trực thuộc: bên nhận ghi 335 (3361), bên cấp ghi 213 (1361).
  const cong = (report: MauBao, code: string) => d.units.reduce((s, u) => s + toCents(u.values[report][code] ?? 0), 0);
  const von = cong('B01', '335');
  if (von) el.push({ code: 'E01', label: 'Vốn kinh doanh cấp cho đơn vị trực thuộc', debit: { report: 'B01', code: '335' }, credit: { report: 'B01', code: '213' }, amount: fromCents(von) });
  // E03 — phí dịch vụ nội bộ: doanh thu bên thu ↔ chi phí quản lý bên trả; lợi nhuận bộ không đổi.
  if (d.phiNoiBo) el.push({ code: 'E03', label: 'Phí dịch vụ nội bộ', debit: { report: 'B02', code: '01' }, credit: { report: 'B02', code: '26' }, amount: d.phiNoiBo });

  // Ảnh hưởng của từng dòng loại trừ lên chỉ tiêu (đơn vị: xu).
  const delta = new Map<string, number>();
  const them = (report: MauBao, code: string, v: number) => delta.set(`${report}:${code}`, (delta.get(`${report}:${code}`) ?? 0) + v);
  for (const e of el) {
    const v = toCents(e.amount);
    if (e.code === 'E05') { them('B01', e.debit.code, v); them('B01', '133', -v); if (e.debit.code === '111') them('B03', '07', v); }
    else { them(e.debit.report, e.debit.code, -v); them(e.credit.report, e.credit.code, -v); }
  }

  const reports = {} as Record<MauBao, DongTongHop[]>;
  for (const m of MAU) {
    const lines = d.lines[m];
    const perUnit = d.units.map((u) => danhGia(lines, (c) => (u.values[m][c] === undefined ? undefined : toCents(u.values[m][c]!)), true));
    const lt = danhGia(lines, (c) => delta.get(`${m}:${c}`) ?? 0, false);
    reports[m] = lines.map((l) => {
      const c = perUnit.reduce((s, v) => s + (v.get(l.code) ?? 0), 0);
      const x = lt.get(l.code) ?? 0;
      return { code: l.code, name: l.name, units: Object.fromEntries(d.units.map((u, i) => [u.code, fromCents(perUnit[i]!.get(l.code) ?? 0)])),
        cong: fromCents(c), loaiTru: fromCents(x), tongHop: fromCents(c + x) };
    });
  }

  const row = (m: MauBao, code: string) => reports[m].find((r) => r.code === code);
  const bang = (a: number | undefined, b: number | undefined) => toCents(a ?? 0) === toCents(b ?? 0);
  const checks: PhepKiem[] = [
    { key: 'canCu', label: 'Mọi chênh nội bộ đều có căn cứ (không tự cân)', ok: unexplained.length === 0,
      detail: unexplained.map((u) => `${u.unit} – ${u.counter}: ${u.amount}`).join('; ') || undefined },
    { key: 'canDoi', label: 'Tổng tài sản (280) = tổng nguồn vốn (440)', ok: bang(row('B01', '280')?.tongHop, row('B01', '440')?.tongHop) },
    { key: 'phaiThuNoiBo', label: 'Phải thu nội bộ (133) sau loại trừ bằng 0', ok: bang(row('B01', '133')?.tongHop, 0) },
    { key: 'phaiTraNoiBo', label: 'Phải trả nội bộ (317) sau loại trừ bằng 0', ok: bang(row('B01', '317')?.tongHop, 0) },
    { key: 'vonCap', label: 'Vốn cấp (213) bên cấp = vốn nhận (335) bên nhận', ok: bang(row('B01', '213')?.cong, row('B01', '335')?.cong) },
    { key: 'loiNhuan', label: 'Loại trừ không làm đổi lợi nhuận (B02 60)', ok: bang(row('B02', '60')?.loaiTru, 0) },
    { key: 'tien', label: 'Tiền cuối kỳ B03 (70) = tiền B01 (110)', ok: bang(row('B03', '70')?.tongHop, row('B01', '110')?.tongHop) },
    { key: 'khaiDonVi', label: 'Mọi chi nhánh đã khai đơn vị hạch toán', ok: !d.undeclared?.length, detail: d.undeclared?.join(', ') || undefined },
  ];
  return {
    units: d.units.map((u) => ({ code: u.code, name: u.name })),
    eliminations: el,
    totalElimination: fromCents(el.reduce((s, e) => s + toCents(e.amount), 0)),
    reports, checks, unexplained, ok: checks.every((c) => c.ok),
  };
}

// ── Đọc số từ sổ ────────────────────────────────────────────────────────────────────────────────────────────────────
const LINES: DauVaoTongHop['lines'] = {
  B01: BALANCE_SHEET_LINES.map((l) => ({ code: l.code, name: l.name, ...(l.formula ? { formula: l.formula } : {}) })),
  B02: INCOME_STATEMENT_LINES.map((l) => ({ code: l.code, name: l.name, ...(l.formula ? { formula: l.formula } : {}) })),
  B03: CASH_FLOW_LINES.filter((l) => /^\d+$/.test(l.code)).map((l) => ({ code: l.code, name: l.name, ...(l.formula ? { formula: l.formula.map((c) => [c, 1] as [string, number]) } : {}) })),
};

export function kyThang(year: number, month?: number) {
  if (!month) return { from: `${year}-01-01`, to: `${year}-12-31`, label: `Năm ${year}` };
  const mm = String(month).padStart(2, '0');
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { from: `${year}-${mm}-01`, to: `${year}-${mm}-${last}`, label: `Tháng ${mm}/${year}` };
}

/** Mốc sổ tới ngày cuối kỳ: đổi khi có bút toán mới / sửa / huỷ ảnh hưởng số tới ngày đó. */
export async function mocSo(tenantId: string, to: string) {
  const r = await sql<{ n: string; m: string | null; s: string | null }>`
    SELECT count(*) AS n, max(l.entry_id) AS m, sum(l.debit) AS s
      FROM bizcity_read.ledger_lines l
     WHERE l.tenant_id = ${tenantId}::bigint AND l.posting_date <= ${to}::date`.execute(db);
  const x = r.rows[0]!;
  return createHash('sha256').update(`${x.n}|${x.m ?? ''}|${x.s ?? ''}`).digest('hex').slice(0, 16);
}

async function docDauVao(auth: AuthContext, ky: { from: string; to: string }): Promise<DauVaoTongHop> {
  const tenantId = auth.tenantId;
  const basis = await boundaryAt(tenantId, ky.to);
  const audit = await sql<{ branch_code: string; unit_code: string | null; cost_group: string | null }>`
    SELECT branch_code, unit_code, cost_group FROM bizcity_internal_unit_audit(${tenantId}::bigint, ${ky.to}::date)`.execute(db);
  const nhom = new Map<string, string[]>();
  const undeclared: string[] = [];
  for (const b of audit.rows) {
    const u = (basis === 'mapping' ? b.unit_code : b.cost_group) ?? '';
    if (!u) { undeclared.push(b.branch_code); continue; }
    nhom.set(u, [...(nhom.get(u) ?? []), b.branch_code]);
  }
  const ten = new Map((await sql<{ code: string; name: string }>`
    SELECT code, name FROM accounting_units WHERE tenant_id = ${tenantId}::bigint
    UNION ALL SELECT code, name FROM branches WHERE tenant_id = ${tenantId}::bigint`.execute(db)).rows.map((r) => [r.code, r.name]));

  const units: DauVaoTongHop['units'] = [];
  for (const [code, branchCodes] of [...nhom.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const { branchIds } = await resolveScope(auth, branchCodes);
    const scope = { tenantId, from: ky.from, to: ky.to, branchIds };
    const [b01, b02, b03] = await Promise.all([balanceSheet(scope), incomeStatement(scope), cashFlow(scope)]);
    units.push({ code, name: ten.get(code) ?? code, values: {
      B01: Object.fromEntries(b01.rows.map((r) => [r.code, r.closing])),
      B02: Object.fromEntries(b02.rows.map((r) => [r.code, r.current])),
      B03: Object.fromEntries(b03.rows.filter((r) => r.code).map((r) => [r.code, r.value ?? 0])),
    } });
  }

  const cp = await internalPairs(tenantId, ky.to);
  const pairs = cp.rows.filter((p) => nhom.has(p.unitCode) && nhom.has(p.counterUnitCode))
    .map((p) => ({ unit: p.unitCode, counter: p.counterUnitCode, unitNet: p.receivable - p.payable, counterNet: p.counterReceivable - p.counterPayable }));
  // Khoản một phía: chỉ bên thu đã ghi; căn cứ theo loại chứng từ gốc (chuyển tiền = tiền đang chuyển, chuyển kho = hàng đi đường).
  const ex = await sql<{ link_key: string; unit_code: string; counter_unit_code: string; own_amount: string; counter_amount: string; doc_type: string | null; doc_no: string | null }>`
    SELECT x.link_key, x.unit_code, x.counter_unit_code, x.own_amount, x.counter_amount, ev.doc_type, ev.doc_no
      FROM bizcity_internal_pair_exceptions(${tenantId}::bigint, ${ky.to}::date, ${basis}) x
      LEFT JOIN LATERAL (
        SELECT e.doc_type, COALESCE(e.payload ->> 'docNo', e.doc_key) AS doc_no FROM accounting_events e
         WHERE e.tenant_id = ${tenantId}::bigint AND (e.doc_key = x.link_key OR e.payload #>> '{extra,transferGroup}' = x.link_key)
           AND e.doc_type IN ('cash_transfer', 'transfer')
         ORDER BY e.id LIMIT 1) ev ON true
     WHERE x.kind = 'one_sided'`.execute(db);
  const oneSided: DauVaoTongHop['oneSided'] = [];
  for (const x of ex.rows) {
    const own = toNumber(x.own_amount), counter = toNumber(x.counter_amount);
    if (!x.doc_type || own <= 0 || counter !== 0) continue; // không có căn cứ ⇒ để lại thành chênh
    oneSided.push({ unit: x.unit_code, counter: x.counter_unit_code, kind: x.doc_type === 'transfer' ? 'hang' : 'tien', amount: own, docNo: x.doc_no ?? x.link_key });
  }
  const phi = await sql<{ v: string | null }>`
    SELECT sum(l.credit - l.debit) AS v
      FROM bizcity_read.ledger_lines l JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id
     WHERE l.tenant_id = ${tenantId}::bigint AND l.account_code LIKE '51136%' AND e.doc_type <> 'closing'
       AND l.posting_date BETWEEN ${ky.from}::date AND ${ky.to}::date`.execute(db);
  return { lines: LINES, units, pairs, oneSided, phiNoiBo: toNumber(phi.rows[0]!.v ?? '0'), undeclared };
}

/** Dấu ở cột `reports` của financial_statements: màn ACC99 cũ đọc chung bảng, dựa vào dấu này để không lẫn bộ tổng hợp vào danh sách bộ đơn lẻ. */
export const MAU_TONG_HOP = 'TONG-HOP';

// ── Lần lập, gửi, duyệt ─────────────────────────────────────────────────────────────────────────────────────────────
export type TrangThai = 'nhap' | 'cho_duyet' | 'tra_lai' | 'da_duyet';
interface LichSu { action: 'lap' | 'gui' | 'tra_lai' | 'duyet'; actor: string; name: string; at: string; reason?: string }
interface BanLuu { lan: number; status: TrangThai; moc: string; bo: BoTongHop; preparer: { actor: string; name: string }; approver?: { actor: string; name: string }; history: LichSu[] }
interface DongLuu { id: string; period_label: string; year: number; date_from: string; date_to: string; data: { combined: BanLuu } }

const docBan = (tenantId: string, ky: { from: string; to: string }) => sql<DongLuu>`
  SELECT id, period_label, year, date_from::text AS date_from, date_to::text AS date_to, data FROM financial_statements
   WHERE tenant_id = ${tenantId}::bigint AND period_kind = 'combined' AND date_from = ${ky.from}::date AND date_to = ${ky.to}::date
   ORDER BY (data #>> '{combined,lan}')::int DESC`.execute(db).then((r) => r.rows);

async function motBan(tenantId: string, id: number) {
  const r = await sql<DongLuu>`
    SELECT id, period_label, year, date_from::text AS date_from, date_to::text AS date_to, data FROM financial_statements
     WHERE tenant_id = ${tenantId}::bigint AND period_kind = 'combined' AND id = ${id}`.execute(db);
  if (!r.rows[0]) throw Errors.notFound('bộ báo cáo tổng hợp');
  return r.rows[0];
}

const tomTat = (x: DongLuu, mocHienTai: string) => {
  const c = x.data.combined;
  return { id: Number(x.id), lan: c.lan, status: c.status, ok: c.bo.ok, totalElimination: c.bo.totalElimination, sourceChanged: c.moc !== mocHienTai,
    preparer: c.preparer.name, preparerActor: c.preparer.actor, approver: c.approver?.name ?? null, at: c.history[c.history.length - 1]?.at ?? null };
};

async function doiTrangThai(auth: AuthContext, x: DongLuu, tu: TrangThai, sang: TrangThai, ls: Omit<LichSu, 'actor' | 'name' | 'at'>, approver = false) {
  const c = x.data.combined;
  const next: BanLuu = { ...c, status: sang, ...(approver ? { approver: { actor: auth.actor, name: auth.actorName } } : {}),
    history: [...c.history, { ...ls, actor: auth.actor, name: auth.actorName, at: new Date().toISOString() }] };
  const r = await sql`
    UPDATE financial_statements SET data = jsonb_set(data, '{combined}', ${JSON.stringify(next)}::jsonb), updated_by = ${auth.actorName}, updated_at = now()
     WHERE tenant_id = ${auth.tenantId}::bigint AND id = ${x.id}::bigint AND period_kind = 'combined' AND data #>> '{combined,status}' = ${tu}`.execute(db);
  if (!Number(r.numAffectedRows ?? 0)) throw Errors.conflict('Bộ báo cáo đã đổi trạng thái, tải lại rồi làm tiếp.');
  return { id: Number(x.id), lan: c.lan, status: sang };
}

export const bctcTongHopService = {
  /** Bộ tính theo sổ hiện tại (chưa lưu) và các lần đã lập của kỳ. */
  async xem(auth: AuthContext, q: { year: number; month?: number }) {
    const ky = kyThang(q.year, q.month);
    const [live, moc, ban] = await Promise.all([docDauVao(auth, ky).then(tongHop), mocSo(auth.tenantId, ky.to), docBan(auth.tenantId, ky)]);
    return { period: ky, live, versions: ban.map((x) => tomTat(x, moc)) };
  },

  async mot(auth: AuthContext, id: number) {
    const x = await motBan(auth.tenantId, id);
    const moc = await mocSo(auth.tenantId, x.date_to);
    return { ...tomTat(x, moc), period: { from: x.date_from, to: x.date_to, label: x.period_label }, bo: x.data.combined.bo, history: x.data.combined.history };
  },

  /** Lập một lần mới: chụp bộ và mốc sổ. Không ghi gì vào sổ. */
  async lapBo(auth: AuthContext, q: { year: number; month?: number }) {
    const ky = kyThang(q.year, q.month);
    const [bo, moc] = await Promise.all([docDauVao(auth, ky).then(tongHop), mocSo(auth.tenantId, ky.to)]);
    return db.transaction().execute(async (tx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext(${`bctc-tong-hop:${auth.tenantId}:${ky.from}:${ky.to}`}))`.execute(tx);
      const r = await sql<{ n: number | null }>`
        SELECT max((data #>> '{combined,lan}')::int) AS n FROM financial_statements
         WHERE tenant_id = ${auth.tenantId}::bigint AND period_kind = 'combined' AND date_from = ${ky.from}::date AND date_to = ${ky.to}::date`.execute(tx);
      const lan = Number(r.rows[0]?.n ?? 0) + 1;
      const ban: BanLuu = { lan, status: 'nhap', moc, bo, preparer: { actor: auth.actor, name: auth.actorName },
        history: [{ action: 'lap', actor: auth.actor, name: auth.actorName, at: new Date().toISOString() }] };
      const ins = await sql<{ id: string }>`
        INSERT INTO financial_statements (tenant_id, period_kind, period_label, year, date_from, date_to, reports, data, preparer, created_by, updated_by)
        VALUES (${auth.tenantId}::bigint, 'combined', ${`Tổng hợp ${ky.label} — lần ${lan}`}, ${q.year}, ${ky.from}::date, ${ky.to}::date,
                ARRAY[${MAU_TONG_HOP}]::text[], ${JSON.stringify({ combined: ban })}::jsonb, ${auth.actorName}, ${auth.actorName}, ${auth.actorName})
        RETURNING id`.execute(tx);
      return { id: Number(ins.rows[0]!.id), lan, status: 'nhap' as const, ok: bo.ok };
    });
  },

  /** Người lập gửi duyệt: bộ phải đạt mọi phép kiểm và sổ chưa đổi từ lúc lập. */
  async guiDuyetBo(auth: AuthContext, id: number) {
    const x = await motBan(auth.tenantId, id);
    const c = x.data.combined;
    if (c.preparer.actor !== auth.actor) throw Errors.conflict('Chỉ người lập mới gửi duyệt bộ này.');
    if (!c.bo.ok) throw Errors.conflict('Bộ chưa đạt phép kiểm (chênh nội bộ không có căn cứ thì không tự cân) — xử lý chênh rồi lập lại.', { checks: c.bo.checks.filter((k) => !k.ok) });
    if (c.moc !== await mocSo(auth.tenantId, x.date_to)) throw Errors.conflict('Sổ đã đổi sau khi lập — lập lại bộ rồi mới gửi.');
    const tu = c.status === 'tra_lai' ? 'tra_lai' : 'nhap';
    if (c.status !== tu) throw Errors.conflict('Bộ không ở trạng thái nháp.');
    return doiTrangThai(auth, x, tu, 'cho_duyet', { action: 'gui' });
  },

  async duyetBo(auth: AuthContext, id: number) {
    const x = await motBan(auth.tenantId, id);
    const c = x.data.combined;
    if (c.preparer.actor === auth.actor) throw Errors.conflict('Người lập không được tự duyệt bộ báo cáo tổng hợp.');
    if (c.status !== 'cho_duyet') throw Errors.conflict('Bộ chưa gửi duyệt.');
    if (c.moc !== await mocSo(auth.tenantId, x.date_to)) throw Errors.conflict('Sổ đã đổi sau khi lập — trả lại để lập lại bộ.');
    return doiTrangThai(auth, x, 'cho_duyet', 'da_duyet', { action: 'duyet' }, true);
  },

  async traLaiBo(auth: AuthContext, id: number, reason: string) {
    const x = await motBan(auth.tenantId, id);
    if (x.data.combined.status !== 'cho_duyet') throw Errors.conflict('Bộ chưa gửi duyệt.');
    return doiTrangThai(auth, x, 'cho_duyet', 'tra_lai', { action: 'tra_lai', reason });
  },
};
