// @bizcity-layer D modules/ke-toan
// [2026-12-24 07:00 PM Nguyễn Văn Thủy] LOAI-TRU — đầu đọc sổ thuế: chuyển kho khác MST gộp ngày × cặp chi nhánh, versionHash cho bot (đóng góp)
// [2026-12-24 05:30 PM Nguyễn Văn Thủy] LOAI-TRU — Bảng loại trừ nội bộ: xem trước theo kỳ, ma trận đơn vị × đơn vị, lập bảng (chứng từ có duyệt), chứng từ hai bên của một ô; số loại trừ cho báo cáo gộp (đóng góp)
/**
 * BẢNG LOẠI TRỪ NỘI BỘ (docs/nghiep-vu/70-loai-tru-noi-bo.md). Không ghi sổ, không đụng tờ khai thuế.
 *
 *   GET  /api/v1/ke-toan/loai-tru-noi-bo?year&month&branchCodes     xem trước (tính sống) + ma trận + các lần đã lập của kỳ
 *   GET  /api/v1/ke-toan/loai-tru-noi-bo/chi-tiet?from&to&a&b&kind  chứng từ hai bên của một ô (cặp đơn vị, loại tuỳ chọn)
 *   GET  /api/v1/ke-toan/loai-tru-noi-bo/bang/:id                   một lần lập: số đã chụp, lịch sử gửi / trả lại / duyệt
 *   POST /api/v1/ke-toan/loai-tru-noi-bo                            lập bảng kỳ (chứng từ accounting.internal_elimination, Nháp)
 *   POST /api/v1/ke-toan/loai-tru-noi-bo/bang/:id/gui-duyet | /duyet | /tra-lai
 *   GET  /api/v1/ke-toan/so-thue/chuyen-kho-khac-mst?from&to&branchCodes   (chỉ đọc) chuyển kho khác MST cho bot sổ thuế, gộp ngày × cặp chi nhánh
 *   GET  /api/v1/ke-toan/so-thue/chuyen-kho-khac-mst/:key                   một nhóm (key ck-mst:<ngày>:<CN xuất>:<CN nhập>)
 *
 * Ba quy tắc (tài liệu 70): (1) chỉ loại khi CẢ HAI bên trong phạm vi; (2) ghép theo cặp đơn vị × loại, gộp mọi TK của loại;
 * (3) lệch thì hiện — "Đang chuyển" nếu có phiếu chuyển chưa nhận, "Chưa khớp" phần còn lại — không tự cân.
 * Số do hàm CSDL 0268 tính (bizcity_internal_elimination_pairs / _scoped); ở đây chỉ gộp, đặt tên, lưu lần lập.
 * Lập lại kỳ đã có = lần mới (giữ lần cũ). Người lập gửi duyệt; người có quyền duyệt (không phải người lập) duyệt hoặc trả lại.
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { createHash } from 'node:crypto';
import { defineAction, mountActions, type AnyActionDef } from '@bizcity/platform/core/actions';
import { fromCents, toCents } from '@ketoan/contracts';
import { db, toNumber, type Db } from '../../db/client.js';
import { authOf, requirePermission, type AuthContext } from '../../core/auth.js';
import { ok } from '../../core/http.js';
import { Errors } from '../../core/errors.js';
import { perm } from '../../modules/access/permissions.js';
import { boundaryAt, unitNames } from './reports/internal-pairs.js';
import { kyThang, mocSo } from './reports/bctc-tong-hop.js';

const tags = ['Kế toán: Bảng loại trừ nội bộ'];
const DOC_TYPE = 'accounting.internal_elimination';
export type LoaiDong = 'cong_no' | 'ban_noi_bo' | 'tien_dang_chuyen' | 'hang_dang_chuyen' | 'von';
export const TEN_LOAI: Record<LoaiDong, string> = {
  cong_no: 'Công nợ nội bộ', ban_noi_bo: 'Bán nội bộ', tien_dang_chuyen: 'Tiền đang chuyển', hang_dang_chuyen: 'Hàng đang chuyển', von: 'Vốn cấp',
};
export type TrangThaiO = 'khop' | 'dang_chuyen' | 'chua_khop';
// [2026-12-24 09:20 PM Nguyễn Văn Thủy] HOP-NHAT — thêm trạng thái thay_the (lần hợp nhất bị lần duyệt sau thay), khung đầu phiếu dùng chung theo loại chứng từ (đóng góp)
export type TrangThaiBang = 'nhap' | 'cho_duyet' | 'tra_lai' | 'da_duyet' | 'thay_the';
const NHOM: Record<TrangThaiBang, 'draft' | 'pending' | 'approved' | 'cancelled'> = { nhap: 'draft', cho_duyet: 'pending', tra_lai: 'draft', da_duyet: 'approved', thay_the: 'cancelled' };
/** Loại chứng từ + tiêu đề của đầu phiếu (bảng loại trừ, lần hợp nhất dùng chung khung lập / gửi / duyệt / trả lại). */
export interface LoaiPhieu { docType: string; title: string; label: string }
export const PHIEU_LOAI_TRU: LoaiPhieu = { docType: DOC_TYPE, title: 'Bảng loại trừ nội bộ', label: 'bảng loại trừ nội bộ' };

interface PairRow { unit_a: string; unit_b: string; kind: LoaiDong; amount_a: string; amount_b: string; matched: string; diff: string; in_transit: string; unmatched: string; diff_reason: string | null; accounts: { pos: 'a' | 'b'; account: string; amount: string | number }[]; line_count: number }
export interface DongCap {
  unitA: string; unitB: string; kind: LoaiDong; kindName: string; amountA: number; amountB: number; matched: number; diff: number;
  inTransit: number; unmatched: number; state: TrangThaiO; accounts: { pos: 'a' | 'b'; account: string; amount: number }[];
}

export const codes = (s?: string | string[] | null) => (Array.isArray(s) ? s : (s ?? '').split(',')).map((x) => x.trim()).filter((x) => x && x !== '-');
const stateOf = (unmatched: number, inTransit: number): TrangThaiO => (unmatched ? 'chua_khop' : inTransit ? 'dang_chuyen' : 'khop');

/** Chi nhánh của phạm vi: mã phải có thật; trống = mọi chi nhánh (NULL). */
export async function phamVi(tenantId: string, branchCodes: string[]): Promise<string[] | null> {
  if (!branchCodes.length) return null;
  const rows = (await sql<{ code: string }>`SELECT code FROM branches WHERE tenant_id = ${tenantId}::bigint AND code = ANY(${branchCodes}::text[])`.execute(db)).rows;
  const co = new Set(rows.map((r) => r.code));
  const thieu = branchCodes.filter((c) => !co.has(c));
  if (thieu.length) throw Errors.validation(`Không có chi nhánh ${thieu.join(', ')}`, { fields: { branchCodes: 'Chi nhánh không có' } });
  return [...co].sort();
}

/** Mỗi cặp × loại của phạm vi (hàm 0268). `from` NULL = bán nội bộ cộng mọi kỳ (dùng cho báo cáo luỹ kế). */
export async function capLoaiTru(tenantId: string, from: string | null, to: string, scope: string[] | null): Promise<DongCap[]> {
  const basis = await boundaryAt(tenantId, to);
  const rows = (await sql<PairRow>`
    SELECT unit_a, unit_b, kind, amount_a, amount_b, matched, diff, in_transit, unmatched, diff_reason, accounts, line_count
      FROM bizcity_internal_elimination_pairs(${tenantId}::bigint, ${from}::date, ${to}::date, ${basis}, ${scope}::text[])`.execute(db)).rows;
  return rows.map((r) => {
    const unmatched = toNumber(r.unmatched), inTransit = toNumber(r.in_transit);
    return {
      unitA: r.unit_a, unitB: r.unit_b, kind: r.kind, kindName: TEN_LOAI[r.kind] ?? r.kind, amountA: toNumber(r.amount_a), amountB: toNumber(r.amount_b),
      matched: toNumber(r.matched), diff: toNumber(r.diff), inTransit, unmatched, state: stateOf(unmatched, inTransit),
      accounts: (r.accounts ?? []).map((a) => ({ pos: a.pos, account: a.account, amount: toNumber(String(a.amount)) })),
    };
  });
}

interface DongSo { unit_a: string; unit_b: string; kind: LoaiDong; pos: 'a' | 'b'; amount: string; event_id: string; doc_key: string; doc_no: string; doc_type: string | null; posting_date: string; account_code: string; debit: string; credit: string; partner_id: string | null; partner_code: string | null; branch_code: string; unit_code: string; pending: boolean }
const dongSo = (tenantId: string, from: string | null, to: string, basis: string, scope: string[] | null) => sql<DongSo>`
  SELECT unit_a, unit_b, kind, pos, amount, event_id::text, doc_key, doc_no, doc_type, posting_date::text AS posting_date, account_code, debit, credit,
         partner_id::text, partner_code, branch_code, unit_code, pending
    FROM bizcity_internal_elimination_scoped(${tenantId}::bigint, ${from}::date, ${to}::date, ${basis}, ${scope}::text[])`.execute(db).then((r) => r.rows);

/** Ma trận đơn vị × đơn vị: mỗi ô gộp mọi loại của cặp (không theo chiều). */
export function maTran(rows: DongCap[]) {
  const units = [...new Set(rows.flatMap((r) => [r.unitA, r.unitB]))].sort();
  const cells = new Map<string, { a: string; b: string; matched: number; inTransit: number; unmatched: number; kinds: LoaiDong[] }>();
  for (const r of rows) {
    const [a, b] = r.unitA < r.unitB ? [r.unitA, r.unitB] : [r.unitB, r.unitA];
    const c = cells.get(`${a}|${b}`) ?? { a, b, matched: 0, inTransit: 0, unmatched: 0, kinds: [] };
    c.matched += toCents(Math.abs(r.matched)); c.inTransit += toCents(r.inTransit); c.unmatched += toCents(r.unmatched);
    if (!c.kinds.includes(r.kind)) c.kinds.push(r.kind);
    cells.set(`${a}|${b}`, c);
  }
  const list = [...cells.values()].map((c) => ({ a: c.a, b: c.b, matched: fromCents(c.matched), inTransit: fromCents(c.inTransit), unmatched: fromCents(c.unmatched), kinds: c.kinds, state: stateOf(c.unmatched, c.inTransit) }));
  const sum = (k: 'matched' | 'inTransit' | 'unmatched') => fromCents(list.reduce((s, c) => s + toCents(c[k]), 0));
  return { units, cells: list, totals: { matched: sum('matched'), inTransit: sum('inTransit'), unmatched: sum('unmatched'), pairs: list.length } };
}

async function tenDonVi(tenantId: string, to: string, units: string[]) {
  const names = await unitNames(tenantId, await boundaryAt(tenantId, to), units);
  return units.map((code) => ({ code, name: names.get(code) ?? '' }));
}

/* ------------------------------------------------------------------ lần lập (business_documents) */

export interface LichSu { action: 'lap' | 'gui' | 'tra_lai' | 'duyet' | 'tinh_lai' | 'thay_the'; actor: string; name: string; at: string; reason?: string }
export interface Meta { periodFrom: string; periodTo: string; label: string; scope: string[]; basis: string; lan: number; moc: string; preparer: { actor: string; name: string }; approver?: { actor: string; name: string }; history: LichSu[]; totals: ReturnType<typeof maTran>['totals'] }
export interface DocRow { id: string; doc_ref: string; doc_no: string; doc_date: string; status_raw: TrangThaiBang; total: string; meta: Meta; created_at: Date | string }

const scopeKey = (scope: string[] | null) => (scope?.length ? createHash('sha256').update(scope.join(',')).digest('hex').slice(0, 8) : 'all');

export async function motDoc(tenantId: string, id: number, lock = false, loai: LoaiPhieu = PHIEU_LOAI_TRU): Promise<DocRow> {
  const r = await sql<DocRow>`
    SELECT id::text, doc_ref, doc_no, doc_date::text AS doc_date, status_raw, total::text, meta, created_at FROM business_documents
     WHERE tenant_id = ${tenantId}::bigint AND id = ${id}::bigint AND doc_type = ${loai.docType} ${lock ? sql`FOR UPDATE` : sql``}`.execute(db);
  if (!r.rows[0]) throw Errors.notFound(loai.label);
  return r.rows[0];
}

/** Ghi đầu phiếu qua bizcity_doc_put (0167): ảnh chụp nội dung không đổi khi chỉ đổi trạng thái → không thêm phiên bản. */
export async function putDoc(trx: Db, auth: AuthContext, x: { ref: string; no: string; date: string; total: number; status: TrangThaiBang; meta: Meta; snapshot: unknown; created?: string }, loai: LoaiPhieu = PHIEU_LOAI_TRU) {
  await sql`SELECT bizcity_doc_put(${auth.tenantId}::bigint, ${x.ref}, 'ke-toan', ${loai.docType}, ${x.no}, ${x.date}::date, '', '', ${loai.title},
      ${x.total}::numeric, ${x.status}, ${NHOM[x.status]}, ${JSON.stringify(x.snapshot)}::jsonb, ${JSON.stringify(x.meta)}::jsonb, ${x.meta.preparer.name},
      ${x.created ?? new Date().toISOString()}::timestamptz, now(), ${x.meta.approver?.name ?? ''}, ${x.status === 'da_duyet' ? sql`now()` : sql`NULL`}::timestamptz)`.execute(trx);
}

const tomTat = (x: DocRow, moc: string | null) => ({
  id: Number(x.id), docNo: x.doc_no, lan: x.meta.lan, status: x.status_raw, scope: x.meta.scope, period: { from: x.meta.periodFrom, to: x.meta.periodTo, label: x.meta.label },
  totals: x.meta.totals, preparer: x.meta.preparer.name, preparerActor: x.meta.preparer.actor, approver: x.meta.approver?.name ?? null,
  at: x.meta.history[x.meta.history.length - 1]?.at ?? null, sourceChanged: moc !== null && x.meta.moc !== moc,
});

// [2026-12-24 09:20 PM Nguyễn Văn Thủy] HOP-NHAT — tách đổi trạng thái để lần hợp nhất dùng chung (loại chứng từ, việc làm thêm trong cùng giao dịch) (đóng góp)
/** Đổi trạng thái đầu phiếu, không kiểm: ghi lịch sử, người duyệt; ảnh chụp nội dung giữ nguyên. */
export async function datTrangThai(trx: Db, auth: AuthContext, x: DocRow, sang: TrangThaiBang, ls: Omit<LichSu, 'actor' | 'name' | 'at'>, loai: LoaiPhieu = PHIEU_LOAI_TRU) {
  const meta: Meta = { ...x.meta, ...(sang === 'da_duyet' ? { approver: { actor: auth.actor, name: auth.actorName } } : {}),
    history: [...x.meta.history, { ...ls, actor: auth.actor, name: auth.actorName, at: new Date().toISOString() }] };
  const snap = (await sql<{ snapshot: unknown }>`SELECT snapshot FROM document_versions WHERE tenant_id = ${auth.tenantId}::bigint AND doc_ref = ${x.doc_ref} ORDER BY version DESC LIMIT 1`.execute(trx)).rows[0]?.snapshot ?? {};
  await putDoc(trx, auth, { ref: x.doc_ref, no: x.doc_no, date: x.doc_date, total: toNumber(x.total), status: sang, meta, snapshot: snap,
    created: new Date(x.created_at).toISOString() }, loai);
}

export async function doiTrangThai(auth: AuthContext, id: number, tu: TrangThaiBang[], sang: TrangThaiBang, ls: Omit<LichSu, 'actor' | 'name' | 'at'>,
  kiem: (x: DocRow) => Promise<void> | void, loai: LoaiPhieu = PHIEU_LOAI_TRU, sau?: (trx: Db, x: DocRow) => Promise<void>) {
  return db.transaction().execute(async (trx) => {
    const r = await sql<DocRow>`
      SELECT id::text, doc_ref, doc_no, doc_date::text AS doc_date, status_raw, total::text, meta, created_at FROM business_documents
       WHERE tenant_id = ${auth.tenantId}::bigint AND id = ${id}::bigint AND doc_type = ${loai.docType} FOR UPDATE`.execute(trx);
    const x = r.rows[0];
    if (!x) throw Errors.notFound(loai.label);
    if (!tu.includes(x.status_raw)) throw Errors.conflict('Phiếu đã đổi trạng thái, tải lại rồi làm tiếp.');
    await kiem(x);
    await datTrangThai(trx, auth, x, sang, ls, loai);
    if (sau) await sau(trx, x);
    return { id, docNo: x.doc_no, status: sang };
  });
}

export const loaiTruService = {
  /** Xem trước kỳ (tính sống) + ma trận + các lần đã lập của kỳ. */
  async xem(auth: AuthContext, q: { year: number; month: number; branchCodes?: string }) {
    const ky = kyThang(q.year, q.month);
    const scope = await phamVi(auth.tenantId, codes(q.branchCodes));
    const [rows, moc, ds] = await Promise.all([
      capLoaiTru(auth.tenantId, ky.from, ky.to, scope), mocSo(auth.tenantId, ky.to),
      sql<DocRow>`SELECT id::text, doc_ref, doc_no, doc_date::text AS doc_date, status_raw, total::text, meta, created_at FROM business_documents
        WHERE tenant_id = ${auth.tenantId}::bigint AND doc_type = ${DOC_TYPE} AND doc_date = ${ky.to}::date ORDER BY id DESC`.execute(db).then((r) => r.rows),
    ]);
    const mt = maTran(rows);
    return { period: ky, scope: scope ?? [], basis: await boundaryAt(auth.tenantId, ky.to), units: await tenDonVi(auth.tenantId, ky.to, mt.units), rows, cells: mt.cells, totals: mt.totals,
      versions: ds.map((x) => tomTat(x, moc)) };
  },

  /** Một lần lập: số đã chụp. */
  async mot(auth: AuthContext, id: number) {
    const x = await motDoc(auth.tenantId, id);
    const lines = (await sql<{ unit_a: string; unit_b: string; kind: LoaiDong; amount_a: string; amount_b: string; matched: string; diff: string; in_transit: string; diff_reason: string | null; accounts: DongCap['accounts'] }>`
      SELECT unit_a, unit_b, kind, amount_a, amount_b, matched, diff, in_transit, diff_reason, accounts FROM internal_elimination_lines
       WHERE tenant_id = ${auth.tenantId}::bigint AND document_id = ${id}::bigint ORDER BY unit_a, unit_b, kind`.execute(db)).rows;
    const rows: DongCap[] = lines.map((r) => {
      const inTransit = toNumber(r.in_transit), diff = toNumber(r.diff);
      const unmatched = fromCents(Math.abs(toCents(diff)) - toCents(inTransit));
      return { unitA: r.unit_a, unitB: r.unit_b, kind: r.kind, kindName: TEN_LOAI[r.kind] ?? r.kind, amountA: toNumber(r.amount_a), amountB: toNumber(r.amount_b),
        matched: toNumber(r.matched), diff, inTransit, unmatched, state: stateOf(unmatched, inTransit), accounts: r.accounts };
    });
    const mt = maTran(rows);
    return { ...tomTat(x, await mocSo(auth.tenantId, x.meta.periodTo)), units: await tenDonVi(auth.tenantId, x.meta.periodTo, mt.units), rows, cells: mt.cells, history: x.meta.history };
  },

  /** Chứng từ hai bên của một ô (cặp đơn vị, cả hai chiều), lọc loại nếu có. */
  async chiTiet(auth: AuthContext, q: { from: string; to: string; a: string; b: string; kind?: LoaiDong; branchCodes?: string }) {
    if (q.from > q.to) throw Errors.validation('Từ ngày phải trước đến ngày');
    const scope = await phamVi(auth.tenantId, codes(q.branchCodes));
    const basis = await boundaryAt(auth.tenantId, q.to);
    const all = await dongSo(auth.tenantId, q.from, q.to, basis, scope);
    const hop = all.filter((l) => ((l.unit_a === q.a && l.unit_b === q.b) || (l.unit_a === q.b && l.unit_b === q.a)) && (!q.kind || l.kind === q.kind));
    const lines = hop.slice(0, 1000).map((l) => ({
      kind: l.kind, kindName: TEN_LOAI[l.kind] ?? l.kind, side: l.unit_code, eventId: l.event_id, docKey: l.doc_key, docNo: l.doc_no, docType: l.doc_type ?? '',
      date: l.posting_date, branchCode: l.branch_code, account: l.account_code, partnerCode: l.partner_code ?? '', debit: toNumber(l.debit), credit: toNumber(l.credit), pending: l.pending,
    })).sort((x, y) => x.side.localeCompare(y.side) || x.date.localeCompare(y.date) || x.docNo.localeCompare(y.docNo));
    return { a: q.a, b: q.b, kind: q.kind ?? null, lines, truncated: hop.length > lines.length, units: await tenDonVi(auth.tenantId, q.to, [q.a, q.b]) };
  },

  /** Lập bảng kỳ: chụp từng cặp × loại; lần mới, giữ lần cũ. Không ghi sổ. */
  async lap(auth: AuthContext, q: { year: number; month: number; branchCodes?: string }) {
    const ky = kyThang(q.year, q.month);
    const scope = await phamVi(auth.tenantId, codes(q.branchCodes));
    const basis = await boundaryAt(auth.tenantId, ky.to);
    const [rows, src, moc] = await Promise.all([capLoaiTru(auth.tenantId, ky.from, ky.to, scope), dongSo(auth.tenantId, ky.from, ky.to, basis, scope), mocSo(auth.tenantId, ky.to)]);
    const mt = maTran(rows);
    const sk = scopeKey(scope);
    const nguon = new Map<string, { events: Set<string>; docNos: Set<string> }>();
    for (const l of src) {
      const k = `${l.unit_a}|${l.unit_b}|${l.kind}`;
      const n = nguon.get(k) ?? { events: new Set(), docNos: new Set() };
      if (n.events.size < 200) { n.events.add(l.event_id); n.docNos.add(l.doc_no); }
      nguon.set(k, n);
    }
    return db.transaction().execute(async (trx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext(${`loai-tru:${auth.tenantId}:${ky.to}:${sk}`}))`.execute(trx);
      const n = (await sql<{ n: number | null }>`SELECT max((meta ->> 'lan')::int) AS n FROM business_documents
        WHERE tenant_id = ${auth.tenantId}::bigint AND doc_type = ${DOC_TYPE} AND doc_date = ${ky.to}::date AND meta ->> 'scopeKey' = ${sk}`.execute(trx)).rows[0]?.n;
      const lan = Number(n ?? 0) + 1;
      const ref = `ke-toan.loai-tru:${ky.to.slice(0, 7)}.${sk}.${lan}`;
      const no = `LTNB${ky.to.slice(2, 4)}${ky.to.slice(5, 7)}${sk === 'all' ? '' : `-${sk.slice(0, 4).toUpperCase()}`}-${lan}`;
      const meta = { periodFrom: ky.from, periodTo: ky.to, label: ky.label, scope: scope ?? [], scopeKey: sk, basis, lan, moc,
        preparer: { actor: auth.actor, name: auth.actorName }, history: [{ action: 'lap' as const, actor: auth.actor, name: auth.actorName, at: new Date().toISOString() }], totals: mt.totals };
      await putDoc(trx, auth, { ref, no, date: ky.to, total: mt.totals.matched, status: 'nhap', meta, snapshot: { period: ky, scope: scope ?? [], basis, rows } });
      const id = (await sql<{ id: string }>`SELECT id::text FROM business_documents WHERE tenant_id = ${auth.tenantId}::bigint AND doc_ref = ${ref}`.execute(trx)).rows[0]!.id;
      for (const r of rows) {
        const s = nguon.get(`${r.unitA}|${r.unitB}|${r.kind}`);
        await sql`INSERT INTO internal_elimination_lines (tenant_id, document_id, period_from, period_to, unit_a, unit_b, kind, amount_a, amount_b, matched, diff, in_transit, diff_reason, accounts, source)
          VALUES (${auth.tenantId}::bigint, ${id}::bigint, ${ky.from}::date, ${ky.to}::date, ${r.unitA}, ${r.unitB}, ${r.kind}, ${r.amountA}, ${r.amountB}, ${r.matched}, ${r.diff}, ${r.inTransit},
                  ${r.state === 'khop' ? null : r.state === 'dang_chuyen' ? 'in_transit' : 'unmatched'}, ${JSON.stringify(r.accounts)}::jsonb,
                  ${JSON.stringify({ events: [...(s?.events ?? [])], docNos: [...(s?.docNos ?? [])] })}::jsonb)`.execute(trx);
      }
      return { id: Number(id), docNo: no, lan, status: 'nhap' as const, totals: mt.totals };
    });
  },

  /** Người lập gửi duyệt (lần đầu hoặc sau khi bị trả lại); sổ đổi sau khi lập thì phải lập lại. */
  guiDuyet(auth: AuthContext, id: number) {
    return doiTrangThai(auth, id, ['nhap', 'tra_lai'], 'cho_duyet', { action: 'gui' }, async (x) => {
      if (x.meta.preparer.actor !== auth.actor) throw Errors.conflict('Chỉ người lập mới gửi duyệt bảng này.');
      if (x.meta.moc !== await mocSo(auth.tenantId, x.meta.periodTo)) throw Errors.conflict('Sổ đã đổi sau khi lập — lập lại bảng rồi mới gửi.');
    });
  },

  duyetBang(auth: AuthContext, id: number) {
    return doiTrangThai(auth, id, ['cho_duyet'], 'da_duyet', { action: 'duyet' }, async (x) => {
      if (x.meta.preparer.actor === auth.actor) throw Errors.conflict('Người lập không được tự duyệt bảng loại trừ nội bộ.');
      if (x.meta.moc !== await mocSo(auth.tenantId, x.meta.periodTo)) throw Errors.conflict('Sổ đã đổi sau khi lập — trả lại để lập lại bảng.');
    });
  },

  traLai(auth: AuthContext, id: number, reason: string) {
    return doiTrangThai(auth, id, ['cho_duyet'], 'tra_lai', { action: 'tra_lai', reason }, () => undefined);
  },
};

/* ------------------------------------------------------------------ số loại trừ cho báo cáo gộp */

export interface SoLoaiTru { o: number; d: number; c: number }

// [2026-12-24 09:20 PM Nguyễn Văn Thủy] HOP-NHAT — cấu hình loại trừ của lần hợp nhất: bật / tắt loại, quyết định cặp lệch; lần đã duyệt của kỳ cho báo cáo (đóng góp)
export const LUA_CHON = ['cong_no', 'von', 'ban_noi_bo', 'dang_chuyen', 'lai_chua_thuc_hien'] as const;
export type LuaChon = (typeof LUA_CHON)[number];
export interface QuyetDinhCap { unit_a: string; unit_b: string; kind: LoaiDong; decision: 'eliminate' | 'keep'; note?: string }
export interface CauHinhLoaiTru { options: Record<LuaChon, boolean>; pairDecisions: QuyetDinhCap[] }
/** Loại dòng → ô bật / tắt. Lãi chưa thực hiện chưa có dòng nào (chờ chốt cách tính). */
export const LOAI_THEO_O: Record<LoaiDong, LuaChon> = { cong_no: 'cong_no', von: 'von', ban_noi_bo: 'ban_noi_bo', tien_dang_chuyen: 'dang_chuyen', hang_dang_chuyen: 'dang_chuyen' };
export const MAC_DINH: Record<LuaChon, boolean> = { cong_no: true, von: true, ban_noi_bo: true, dang_chuyen: true, lai_chua_thuc_hien: false };
/** Nguồn số loại trừ trên báo cáo: chot = lần hợp nhất đã duyệt; tam = theo sổ hiện tại, mặc định; cau_hinh = lần hợp nhất đang lập. */
export type NguonLoaiTru = { kind: 'chot'; docNo: string; id: number } | { kind: 'tam' } | { kind: 'cau_hinh' };

/** Lần hợp nhất ĐÃ DUYỆT còn hiệu lực của kỳ (YYYY-MM): cấu hình loại trừ dùng cho báo cáo người xem. */
export async function lanHopNhatDaDuyet(tenantId: string, period: string) {
  const r = (await sql<{ id: string; doc_no: string; unit_codes: string[] | null; options: Partial<Record<LuaChon, boolean>>; pair_decisions: QuyetDinhCap[] | null }>`
    SELECT c.document_id::text AS id, d.doc_no, c.unit_codes, c.options, c.pair_decisions FROM consolidation_runs c JOIN business_documents d ON d.id = c.document_id
     WHERE c.tenant_id = ${tenantId}::bigint AND c.period = ${period} AND c.status = 'approved' LIMIT 1`.execute(db)).rows[0];
  if (!r) return null;
  const cauHinh: CauHinhLoaiTru = { options: { ...MAC_DINH, ...r.options, lai_chua_thuc_hien: false }, pairDecisions: r.pair_decisions ?? [] };
  return { id: Number(r.id), docNo: r.doc_no, unitCodes: [...(r.unit_codes ?? [])].sort(), cauHinh };
}
/**
 * Số loại trừ của phạm vi cho báo cáo (cân đối phát sinh, công nợ đối tượng), theo (TK | đối tượng | chi nhánh), đơn vị: xu.
 * Mỗi dòng nội bộ của cặp được loại theo tỷ lệ phần khớp của vế đó (khớp hết = loại hết); dòng trước `from` vào đầu kỳ.
 * Bán nội bộ luỹ kế mọi kỳ (đầu kỳ của TK doanh thu / giá vốn cũng được loại phần nội bộ).
 * Phạm vi dưới 2 chi nhánh (đã chọn đúng 1) → không loại gì.
 */
export async function loaiTruBaoCao(tenantId: string, q: { from: string; to: string; branchCodes?: string[] }, cauHinh?: CauHinhLoaiTru | null) {
  const scope = q.branchCodes?.length ? q.branchCodes : null;
  const empty = { applied: false, byKey: new Map<string, SoLoaiTru>(), unmatched: 0, inTransit: 0, matched: 0, pairs: 0, forced: 0, pairList: [] as DongCap[] };
  if (scope && scope.length < 2) return empty;
  const basis = await boundaryAt(tenantId, q.to);
  const [pairs, lines] = await Promise.all([capLoaiTru(tenantId, null, q.to, scope), dongSo(tenantId, null, q.to, basis, scope)]);
  const ratio = new Map<string, number>();
  // HOP-NHAT: có cấu hình thì loại bị tắt → không loại; cặp lệch quyết định 'eliminate' → loại hết hai bên; còn lại loại phần khớp.
  const qd = new Map((cauHinh?.pairDecisions ?? []).map((x) => [`${x.unit_a}|${x.unit_b}|${x.kind}`, x.decision]));
  let forced = 0;
  for (const p of pairs) {
    const m = Math.abs(p.matched);
    const tat = Boolean(cauHinh && !cauHinh.options[LOAI_THEO_O[p.kind]]);
    const het = !tat && p.state !== 'khop' && qd.get(`${p.unitA}|${p.unitB}|${p.kind}`) === 'eliminate';
    if (het) forced += toCents(Math.abs(p.diff));
    ratio.set(`${p.unitA}|${p.unitB}|${p.kind}|a`, tat ? 0 : het ? 1 : p.amountA ? Math.min(m / Math.abs(p.amountA), 1) : 0);
    ratio.set(`${p.unitA}|${p.unitB}|${p.kind}|b`, tat ? 0 : het ? 1 : p.amountB ? Math.min(m / Math.abs(p.amountB), 1) : 0);
  }
  const byKey = new Map<string, SoLoaiTru>();
  for (const l of lines) {
    const r = ratio.get(`${l.unit_a}|${l.unit_b}|${l.kind}|${l.pos}`) ?? 0;
    if (!r) continue;
    const d = Math.round(toCents(toNumber(l.debit)) * r), c = Math.round(toCents(toNumber(l.credit)) * r);
    const k = `${l.account_code}|${l.partner_id ?? '0'}|${l.branch_code}`;
    const cur = byKey.get(k) ?? { o: 0, d: 0, c: 0 };
    if (l.posting_date < q.from || l.doc_type === 'opening') cur.o += d - c; else { cur.d += d; cur.c += c; }
    byKey.set(k, cur);
  }
  const sum = (f: (p: DongCap) => number) => fromCents(pairs.reduce((s, p) => s + toCents(f(p)), 0));
  return { applied: true, byKey, unmatched: sum((p) => p.unmatched), inTransit: sum((p) => p.inTransit), matched: sum((p) => Math.abs(p.matched)), pairs: pairs.length,
    forced: fromCents(forced), pairList: pairs };
}

/* ------------------------------------------------------------------ dữ liệu cho sổ thuế (chỉ đọc) */

/**
 * Phiếu chuyển kho giữa hai chi nhánh KHÁC MST, cho bot / plugin kéo sang sổ thuế. ERP không sinh phiếu bán / nhập riêng:
 * bot tự lập MỘT hoá đơn bán nội bộ mỗi NGÀY mỗi CẶP chi nhánh xuất → nhập (+ phiếu nhập bên kia), giá = giá vốn tạm tính lúc xuất.
 *   - Chỉ phiếu đã xuất (shipped / receiving / received), đầu xuất đang hiệu lực; bỏ nháp, từ chối, huỷ, chuyển kho Z (KHONG-HD) và dòng không hoá đơn.
 *   - MST theo NGÀY XUẤT: bên xuất = MST chụp trên dòng kho đầu xuất (thiếu thì tra), bên nhập = bizcity_tax_id_at (0121 / 0174). Cùng MST → không trả.
 *   - Số lượng xuất = dòng kho đầu xuất (phiên bản hiện hành); giá trị = Có kho (dòng giá vốn cost_fill='credit') của các bút toán còn hiệu lực
 *     của sự việc đầu xuất — giá vốn ước tính lúc ghi sổ, lần tính giá vốn tháng ghi đè. Chưa có lần tính nào → 0 (bot nên chờ / cảnh báo).
 *   - Đã nhận = dòng kho các lần nhận (in_doc_key, in_doc_key:n) còn hiệu lực.
 *   - versionHash băm nội dung hiện tại của nhóm: đổi khi điều chỉnh / nhận / huỷ một phiếu trong nhóm → bot lập lại / điều chỉnh hoá đơn.
 */
interface DongThue {
  id: string; doc_no: string; doc_date: string; status: string; from_code: string; from_name: string; to_code: string; to_name: string;
  from_tax: string; to_tax: string; ev_version: number; einvoice: unknown; sku: string; name: string; unit: string; qty: string; amount: string; received: string;
}
const round4 = (n: number) => Math.round(n * 10000) / 10000;
const KEY_RE = /^ck-mst:(\d{4}-\d{2}-\d{2}):([^:]+):([^:]+)$/;

async function dongThue(tenantId: string, from: string, to: string, scope: string[] | null, pair?: { from: string; to: string }) {
  return (await sql<DongThue>`
    WITH d AS (
      SELECT t.id, t.doc_no, t.doc_date, t.status, t.from_branch_code AS from_code, fb.name AS from_name, t.to_branch_code AS to_code, tb.name AS to_name,
             t.in_doc_key, t.einvoice, e.id AS ev_id, e.version AS ev_version,
             coalesce((SELECT max(im.tax_id) FROM inventory_movements im
                        WHERE im.tenant_id = t.tenant_id AND im.event_id = e.id AND bizcity_is_mst(im.tax_id)),
                      bizcity_tax_id_at(t.tenant_id, fb.id, fw.id, t.doc_date)) AS from_tax,
             bizcity_tax_id_at(t.tenant_id, tb.id, tw.id, t.doc_date) AS to_tax
        FROM stock_transfer_docs t
        JOIN branches fb ON fb.tenant_id = t.tenant_id AND fb.code = t.from_branch_code
        JOIN branches tb ON tb.tenant_id = t.tenant_id AND tb.code = t.to_branch_code
        LEFT JOIN warehouses fw ON fw.tenant_id = t.tenant_id AND fw.branch_id = fb.id AND fw.code = t.from_warehouse AND t.from_warehouse <> ''
        LEFT JOIN warehouses tw ON tw.tenant_id = t.tenant_id AND tw.branch_id = tb.id AND tw.code = t.to_warehouse AND t.to_warehouse <> ''
        JOIN accounting_events e ON e.tenant_id = t.tenant_id AND e.doc_key = t.out_doc_key AND e.status = 'posted'
       WHERE t.tenant_id = ${tenantId}::bigint AND t.doc_date BETWEEN ${from}::date AND ${to}::date
         AND t.status IN ('shipped', 'receiving', 'received') AND t.from_branch_code <> t.to_branch_code AND coalesce(t.reason_code, '') <> 'KHONG-HD'
         ${scope ? sql`AND (t.from_branch_code = ANY(${scope}::text[]) OR t.to_branch_code = ANY(${scope}::text[]))` : sql``}
         ${pair ? sql`AND t.from_branch_code = ${pair.from} AND t.to_branch_code = ${pair.to}` : sql``}
    )
    SELECT d.id::text, d.doc_no, d.doc_date::text AS doc_date, d.status, d.from_code, d.from_name, d.to_code, d.to_name, d.from_tax, d.to_tax, d.ev_version, d.einvoice,
           m.sku, m.name, m.unit, m.qty::text AS qty, coalesce(v.amount, 0)::text AS amount, coalesce(r.qty, 0)::text AS received
      FROM d
      JOIN LATERAL (SELECT im.sku, max(im.name) AS name, max(im.unit) AS unit, -sum(im.qty) AS qty FROM inventory_movements im
                     WHERE im.tenant_id = ${tenantId}::bigint AND im.event_id = d.ev_id AND im.kind = 'transfer_out' AND im.hoa_don IN ('co_hoa_don', 'bang_ke')
                     GROUP BY im.sku HAVING sum(im.qty) <> 0) m ON true
      LEFT JOIN LATERAL (SELECT sum(l.credit) AS amount FROM bizcity_read.ledger_lines l JOIN bizcity_read.ledger_entries le ON le.id = l.entry_id
                          WHERE le.tenant_id = ${tenantId}::bigint AND le.event_id = d.ev_id AND le.status = 'posted' AND NOT le.is_reversal
                            AND l.product_sku = m.sku AND l.cost_fill = 'credit') v ON true
      LEFT JOIN LATERAL (SELECT sum(im.qty) AS qty FROM inventory_movements im JOIN accounting_events e2 ON e2.id = im.event_id
                          WHERE e2.tenant_id = ${tenantId}::bigint AND (e2.doc_key = d.in_doc_key OR e2.doc_key LIKE d.in_doc_key || ':%') AND e2.status = 'posted'
                            AND im.kind = 'transfer_in' AND im.sku = m.sku) r ON true
     WHERE d.from_tax IS DISTINCT FROM d.to_tax
     ORDER BY d.doc_date, d.from_code, d.to_code, d.doc_no, m.sku`.execute(db)).rows;
}

export interface NhomThue {
  key: string; versionHash: string; date: string;
  from: { branchCode: string; branchName: string; taxId: string }; to: { branchCode: string; branchName: string; taxId: string };
  totalAmount: number; totalQty: number;
  docs: { id: number; docNo: string; status: string; version: number; qty: number; receivedQty: number; amount: number; einvoice: unknown }[];
  lines: { sku: string; name: string; unit: string; qty: number; unitCost: number; amount: number }[];
}

function gopNhom(rows: DongThue[]): NhomThue[] {
  const g = new Map<string, { head: DongThue; docs: Map<string, { r: DongThue; qty: number; rec: number; cents: number }>; lines: Map<string, { name: string; unit: string; qty: number; cents: number }> }>();
  for (const r of rows) {
    const key = `ck-mst:${r.doc_date}:${r.from_code}:${r.to_code}`;
    const n = g.get(key) ?? { head: r, docs: new Map(), lines: new Map() };
    const qty = toNumber(r.qty), cents = toCents(toNumber(r.amount));
    const d = n.docs.get(r.id) ?? { r, qty: 0, rec: 0, cents: 0 };
    d.qty = round4(d.qty + qty); d.rec = round4(d.rec + toNumber(r.received)); d.cents += cents;
    n.docs.set(r.id, d);
    const l = n.lines.get(r.sku) ?? { name: r.name, unit: r.unit, qty: 0, cents: 0 };
    l.qty = round4(l.qty + qty); l.cents += cents;
    n.lines.set(r.sku, l);
    g.set(key, n);
  }
  return [...g.entries()].map(([key, n]) => {
    const docs = [...n.docs.values()].map((d) => ({ id: Number(d.r.id), docNo: d.r.doc_no, status: d.r.status, version: Number(d.r.ev_version), qty: d.qty, receivedQty: d.rec,
      amount: fromCents(d.cents), einvoice: d.r.einvoice ?? null }));
    const lines = [...n.lines.entries()].map(([sku, l]) => ({ sku, name: l.name, unit: l.unit, qty: l.qty, unitCost: l.qty ? round4(fromCents(l.cents) / l.qty) : 0, amount: fromCents(l.cents) }));
    const h = n.head;
    const body = {
      key, date: h.doc_date, from: { branchCode: h.from_code, branchName: h.from_name, taxId: h.from_tax }, to: { branchCode: h.to_code, branchName: h.to_name, taxId: h.to_tax },
      totalAmount: fromCents(lines.reduce((s, l) => s + toCents(l.amount), 0)), totalQty: round4(lines.reduce((s, l) => s + l.qty, 0)), docs, lines,
    };
    return { ...body, versionHash: createHash('sha256').update(JSON.stringify(body)).digest('hex') };
  });
}
export const soThueService = {
  async danhSach(auth: AuthContext, q: { from: string; to: string; branchCodes?: string }) {
    if (q.from > q.to) throw Errors.validation('Từ ngày phải trước đến ngày', { fields: { from: 'Từ ngày sau đến ngày' } });
    if ((Date.parse(q.to) - Date.parse(q.from)) / 86_400_000 > 366) throw Errors.validation('Khoảng ngày tối đa 366 ngày', { fields: { to: 'Quá 366 ngày' } });
    const scope = await phamVi(auth.tenantId, codes(q.branchCodes));
    const groups = gopNhom(await dongThue(auth.tenantId, q.from, q.to, scope));
    return { from: q.from, to: q.to, scope: scope ?? [], groups, totals: { groups: groups.length, amount: fromCents(groups.reduce((s, x) => s + toCents(x.totalAmount), 0)) } };
  },
  async mot(auth: AuthContext, key: string) {
    const m = KEY_RE.exec(key);
    if (!m) throw Errors.validation('Khoá nhóm dạng ck-mst:<YYYY-MM-DD>:<chi nhánh xuất>:<chi nhánh nhập>', { fields: { key: 'Sai dạng' } });
    const g = gopNhom(await dongThue(auth.tenantId, m[1]!, m[1]!, null, { from: m[2]!, to: m[3]! }))[0];
    if (!g) throw Errors.notFound('nhóm chuyển kho khác MST');
    return g;
  },
};

/* ------------------------------------------------------------------ route */

const kyQ = z.object({ year: z.coerce.number().int().min(2000).max(2100), month: z.coerce.number().int().min(1).max(12), branchCodes: z.string().max(4000).optional() });
const idP = z.object({ id: z.coerce.number().int().positive() });
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);

export const loaiTruActions: AnyActionDef[] = [
  defineAction({
    id: 'ke-toan.internal-elimination.prepare', title: 'Lập bảng loại trừ nội bộ của kỳ (chụp số, không ghi sổ)', tags,
    get permission() { return perm('ke-toan:internal-elimination-create'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: kyQ, output: anyOut, expose: { http: { method: 'POST', path: '/api/v1/ke-toan/loai-tru-noi-bo' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'internal_elimination', objectId: (_i, o) => String((o as { id?: unknown } | null)?.id ?? '') || undefined },
    handler: async (ctx, input) => loaiTruService.lap(ctx.legacyAuth, input),
  }) as AnyActionDef,
  defineAction({
    id: 'ke-toan.internal-elimination.submit', title: 'Gửi duyệt bảng loại trừ nội bộ', tags,
    get permission() { return perm('ke-toan:internal-elimination-create'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: idP, output: anyOut, expose: { http: { method: 'POST', path: '/api/v1/ke-toan/loai-tru-noi-bo/bang/:id/gui-duyet' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'internal_elimination', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => loaiTruService.guiDuyet(ctx.legacyAuth, input.id),
  }) as AnyActionDef,
  defineAction({
    id: 'ke-toan.internal-elimination.approve', title: 'Duyệt bảng loại trừ nội bộ (người lập không tự duyệt)', tags,
    get permission() { return perm('ke-toan:internal-elimination-approve'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: idP, output: anyOut, expose: { http: { method: 'POST', path: '/api/v1/ke-toan/loai-tru-noi-bo/bang/:id/duyet' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'internal_elimination', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => loaiTruService.duyetBang(ctx.legacyAuth, input.id),
  }) as AnyActionDef,
  defineAction({
    id: 'ke-toan.internal-elimination.return', title: 'Trả lại bảng loại trừ nội bộ (ghi lý do)', tags,
    get permission() { return perm('ke-toan:internal-elimination-approve'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: idP.extend({ reason: z.string().trim().min(1, 'Ghi lý do trả lại').max(500) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/ke-toan/loai-tru-noi-bo/bang/:id/tra-lai' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'internal_elimination', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => loaiTruService.traLai(ctx.legacyAuth, input.id, input.reason),
  }) as AnyActionDef,
];

export async function loaiTruRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const read = requirePermission(perm('ke-toan:internal-elimination-read'));
  r.get('/api/v1/ke-toan/loai-tru-noi-bo', {
    preHandler: read,
    schema: { tags, summary: 'Bảng loại trừ nội bộ của kỳ: tính theo sổ hiện tại, ma trận đơn vị × đơn vị, các lần đã lập', querystring: kyQ },
    handler: async (req) => ok(await loaiTruService.xem(authOf(req), req.query)),
  });
  r.get('/api/v1/ke-toan/loai-tru-noi-bo/chi-tiet', {
    preHandler: read,
    schema: { tags, summary: 'Chứng từ hai bên của một ô bảng loại trừ', querystring: z.object({
      from: day, to: day, a: z.string().min(1).max(64), b: z.string().min(1).max(64),
      kind: z.enum(['cong_no', 'ban_noi_bo', 'tien_dang_chuyen', 'hang_dang_chuyen', 'von']).optional(), branchCodes: z.string().max(4000).optional(),
    }) },
    handler: async (req) => ok(await loaiTruService.chiTiet(authOf(req), req.query)),
  });
  r.get('/api/v1/ke-toan/loai-tru-noi-bo/bang/:id', {
    preHandler: read,
    schema: { tags, summary: 'Một lần lập bảng loại trừ nội bộ: số đã chụp, lịch sử', params: idP },
    handler: async (req) => ok(await loaiTruService.mot(authOf(req), req.params.id)),
  });
  const thue = requirePermission(perm('ke-toan:tax-feed-read'));
  r.get('/api/v1/ke-toan/so-thue/chuyen-kho-khac-mst', {
    preHandler: thue,
    schema: { tags, summary: 'Sổ thuế: chuyển kho giữa hai chi nhánh khác MST, gộp theo ngày xuất × cặp chi nhánh (giá vốn tạm tính đầu xuất)',
      querystring: z.object({ from: day, to: day, branchCodes: z.string().max(4000).optional() }) },
    handler: async (req) => ok(await soThueService.danhSach(authOf(req), req.query)),
  });
  r.get('/api/v1/ke-toan/so-thue/chuyen-kho-khac-mst/:key', {
    preHandler: thue,
    schema: { tags, summary: 'Sổ thuế: một nhóm chuyển kho khác MST theo khoá ck-mst:<ngày>:<chi nhánh xuất>:<chi nhánh nhập>', params: z.object({ key: z.string().min(1).max(200) }) },
    handler: async (req) => ok(await soThueService.mot(authOf(req), req.params.key)),
  });
  mountActions(app, loaiTruActions);
}
