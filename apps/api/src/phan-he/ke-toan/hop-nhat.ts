// @bizcity-layer D modules/ke-toan
// [2026-12-24 09:40 PM Nguyễn Văn Thủy] HOP-NHAT — Lần hợp nhất: chọn kỳ, chi nhánh gộp, bảng loại trừ đã duyệt, bật / tắt loại loại trừ, quyết định cặp lệch; chụp kết quả Cộng / Loại trừ / Hợp nhất; lập → gửi → duyệt / trả lại (đóng góp)
/**
 * LẦN HỢP NHẤT (docs/nghiep-vu/70-loai-tru-noi-bo.md mục "Lần hợp nhất"). Không ghi sổ.
 *
 *   GET  /api/v1/ke-toan/hop-nhat?year                  các lần của năm
 *   GET  /api/v1/ke-toan/hop-nhat/:id                   một lần: cấu hình, kết quả đã chụp, cặp lệch của bảng loại trừ, vết
 *   POST /api/v1/ke-toan/hop-nhat                       lập (kỳ + chi nhánh + bảng loại trừ đã duyệt + lựa chọn + quyết định cặp) → tính kết quả
 *   POST /api/v1/ke-toan/hop-nhat/:id/tinh-lai          sửa cấu hình (khi Nháp / Trả lại) và tính lại
 *   POST /api/v1/ke-toan/hop-nhat/:id/gui-duyet | /duyet | /tra-lai
 *
 * Người lập là kế toán tổng hợp; người xem báo cáo không thấy màn này — Bảng cân đối tài khoản / Tổng hợp công nợ tự dùng cấu hình của
 * lần ĐÃ DUYỆT của kỳ (report.service nguonCauHinh). Một kỳ chỉ một lần đã duyệt còn hiệu lực: duyệt lần mới thì lần cũ thành "Bị thay".
 * Đầu phiếu, lịch sử, gửi / duyệt / trả lại dùng chung khung của Bảng loại trừ nội bộ (loai-tru-noi-bo.ts).
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, mountActions, type AnyActionDef } from '@bizcity/platform/core/actions';
import { db, type Db } from '../../db/client.js';
import { authOf, requirePermission, type AuthContext } from '../../core/auth.js';
import { ok } from '../../core/http.js';
import { Errors } from '../../core/errors.js';
import { perm } from '../../modules/access/permissions.js';
import { boundaryAt } from './reports/internal-pairs.js';
import { kyThang, mocSo } from './reports/bctc-tong-hop.js';
import { reportService } from './reports/report.service.js';
import {
  LUA_CHON, MAC_DINH, PHIEU_LOAI_TRU, TEN_LOAI, datTrangThai, doiTrangThai, loaiTruService, motDoc, phamVi, putDoc,
  type CauHinhLoaiTru, type DocRow, type LoaiDong, type LoaiPhieu, type LuaChon, type Meta, type QuyetDinhCap, type TrangThaiBang,
} from './loai-tru-noi-bo.js';

const tags = ['Kế toán: Lần hợp nhất'];
const PHIEU: LoaiPhieu = { docType: 'accounting.consolidation_run', title: 'Lần hợp nhất', label: 'lần hợp nhất' };
const TRANG_THAI_BANG: Record<TrangThaiBang, string> = { nhap: 'draft', cho_duyet: 'submitted', tra_lai: 'returned', da_duyet: 'approved', thay_the: 'superseded' };
const KIND = ['cong_no', 'ban_noi_bo', 'tien_dang_chuyen', 'hang_dang_chuyen', 'von'] as const;

interface RunRow {
  id: string; document_id: string; period: string; unit_codes: string[]; elimination_document_id: string; options: Partial<Record<LuaChon, boolean>>;
  pair_decisions: QuyetDinhCap[]; result: KetQua | Record<string, never>; status: string; version: number;
}
interface So { debit: number; credit: number; closingDebit: number; closingCredit: number }
interface DongKetQua { code: string; name: string; level: number; cong: So; loaiTru: So; hopNhat: So }
interface KetQua {
  rows: DongKetQua[]; totals: { cong: So; loaiTru: So; hopNhat: So };
  summary: { matched: number; unmatched: number; inTransit: number; pairs: number; forced: number }; tinhLuc: string; moc: string;
}

const optionsOf = (o?: Partial<Record<LuaChon, boolean>> | null): Record<LuaChon, boolean> => ({ ...MAC_DINH, ...(o ?? {}), lai_chua_thuc_hien: false });
const so = (x?: Partial<So> | null): So => ({ debit: x?.debit ?? 0, credit: x?.credit ?? 0, closingDebit: x?.closingDebit ?? 0, closingCredit: x?.closingCredit ?? 0 });

/** Kết quả của cấu hình: Bảng cân đối tài khoản kỳ, phạm vi chi nhánh gộp, Loại trừ theo cấu hình; giữ TK cấp 1–3. */
async function tinhKetQua(auth: AuthContext, period: string, unitCodes: string[], cauHinh: CauHinhLoaiTru): Promise<KetQua> {
  const ky = kyThang(Number(period.slice(0, 4)), Number(period.slice(5, 7)));
  const tb = await reportService.trialBalance(auth, { from: ky.from, to: ky.to, branchCodes: unitCodes.length ? unitCodes : undefined, loaiTruNoiBo: true, cauHinhLoaiTru: cauHinh }) as unknown as {
    rows: (Partial<So> & { code: string; name: string; level: number; loaiTru?: Partial<So>; tongHop?: Partial<So> })[];
    totals: Partial<So> & { loaiTru?: Partial<So>; tongHop?: Partial<So> };
    loaiTruNoiBo?: { matched: number; unmatched: number; inTransit: number; pairs: number; forced: number };
  };
  const t = tb.loaiTruNoiBo;
  return {
    rows: tb.rows.filter((r) => r.level <= 3).map((r) => ({ code: r.code, name: r.name, level: r.level, cong: so(r), loaiTru: so(r.loaiTru), hopNhat: so(r.tongHop) })),
    totals: { cong: so(tb.totals), loaiTru: so(tb.totals.loaiTru), hopNhat: so(tb.totals.tongHop) },
    summary: { matched: t?.matched ?? 0, unmatched: t?.unmatched ?? 0, inTransit: t?.inTransit ?? 0, pairs: t?.pairs ?? 0, forced: t?.forced ?? 0 },
    tinhLuc: new Date().toISOString(), moc: await mocSo(auth.tenantId, ky.to),
  };
}

/** Bảng loại trừ phải ĐÃ DUYỆT, đúng kỳ, phạm vi bằng tập chi nhánh gộp (hoặc bảng lập cho mọi chi nhánh). */
async function kiemBang(auth: AuthContext, id: number, period: string, unitCodes: string[]) {
  const b = await motDoc(auth.tenantId, id, false, PHIEU_LOAI_TRU).catch(() => null); // nuot-loi: không thấy bảng → báo lỗi tại ô bên dưới
  const field = (msg: string) => Errors.validation(msg, { fields: { eliminationDocumentId: msg } });
  if (!b) throw field('Không có bảng loại trừ này');
  if (b.status_raw !== 'da_duyet') throw field('Chọn bảng loại trừ đã duyệt');
  if (b.meta.periodTo.slice(0, 7) !== period) throw field('Bảng loại trừ khác kỳ');
  const sc = [...(b.meta.scope ?? [])].sort().join(',');
  if (sc && sc !== [...unitCodes].sort().join(',')) throw field('Bảng loại trừ lập cho phạm vi chi nhánh khác');
  return b;
}

const lapQ = z.object({
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Kỳ dạng YYYY-MM'),
  unitCodes: z.array(z.string().trim().min(1).max(64)).max(500).default([]),
  eliminationDocumentId: z.coerce.number().int().positive({ message: 'Chọn bảng loại trừ đã duyệt' }),
  options: z.object(Object.fromEntries(LUA_CHON.map((k) => [k, z.boolean().optional()])) as Record<LuaChon, z.ZodOptional<z.ZodBoolean>>).partial().default({}),
  pairDecisions: z.array(z.object({
    unit_a: z.string().min(1).max(64), unit_b: z.string().min(1).max(64), kind: z.enum(KIND), decision: z.enum(['eliminate', 'keep']), note: z.string().max(500).optional(),
  })).max(2000).default([]),
});
type LapQ = z.infer<typeof lapQ>;

async function chuanHoa(auth: AuthContext, q: LapQ) {
  const scope = await phamVi(auth.tenantId, q.unitCodes);
  const unitCodes = scope ?? [];
  if (unitCodes.length === 1) throw Errors.validation('Chọn từ 2 chi nhánh trở lên (bỏ trống = mọi chi nhánh)', { fields: { unitCodes: 'Chọn từ 2 chi nhánh' } });
  const pairDecisions = q.pairDecisions.filter((x) => x.decision === 'eliminate' || x.note);
  const cauHinh: CauHinhLoaiTru = { options: optionsOf(q.options), pairDecisions: pairDecisions as QuyetDinhCap[] };
  return { unitCodes, cauHinh };
}

async function motRun(tenantId: string, documentId: number) {
  const r = (await sql<RunRow>`
    SELECT id::text, document_id::text, period, unit_codes, elimination_document_id::text, options, pair_decisions, result, status, version
      FROM consolidation_runs WHERE tenant_id = ${tenantId}::bigint AND document_id = ${documentId}::bigint`.execute(db)).rows[0];
  if (!r) throw Errors.notFound('lần hợp nhất');
  return r;
}

const capNhatTrangThai = (trx: Db, tenantId: string, documentId: string, sang: TrangThaiBang, actor: string) => sql`
  UPDATE consolidation_runs SET status = ${TRANG_THAI_BANG[sang]}, version = version + 1, updated_at = now(),
         submitted_at = CASE WHEN ${sang} = 'cho_duyet' THEN now() ELSE submitted_at END,
         approved_by = CASE WHEN ${sang} = 'da_duyet' THEN ${actor} ELSE approved_by END,
         approved_at = CASE WHEN ${sang} = 'da_duyet' THEN now() ELSE approved_at END
   WHERE tenant_id = ${tenantId}::bigint AND document_id = ${documentId}::bigint`.execute(trx);

const tomTat = (x: DocRow, r: RunRow) => ({
  id: Number(x.id), docNo: x.doc_no, lan: x.meta.lan, status: x.status_raw, period: r.period, label: x.meta.label, unitCodes: r.unit_codes,
  eliminationDocumentId: Number(r.elimination_document_id), options: optionsOf(r.options), preparer: x.meta.preparer.name, preparerActor: x.meta.preparer.actor,
  approver: x.meta.approver?.name ?? null, at: x.meta.history[x.meta.history.length - 1]?.at ?? null,
  totals: 'totals' in r.result ? r.result.totals : null,
});

export const hopNhatService = {
  async danhSach(auth: AuthContext, year: number) {
    const rows = (await sql<DocRow & Omit<RunRow, 'id' | 'result'> & { totals: KetQua['totals'] | null }>`
      SELECT d.id::text, d.doc_ref, d.doc_no, d.doc_date::text AS doc_date, d.status_raw, d.total::text, d.meta, d.created_at,
             c.document_id::text, c.period, c.unit_codes, c.elimination_document_id::text, c.options, c.pair_decisions, c.status, c.version, c.result -> 'totals' AS totals
        FROM business_documents d JOIN consolidation_runs c ON c.document_id = d.id AND c.tenant_id = d.tenant_id
       WHERE d.tenant_id = ${auth.tenantId}::bigint AND d.doc_type = ${PHIEU.docType} AND c.period LIKE ${`${year}-%`}
       ORDER BY c.period DESC, d.id DESC`.execute(db)).rows;
    return { year, rows: rows.map((x) => ({ ...tomTat(x, { ...x, id: x.id, result: {} } as RunRow), totals: x.totals })) };
  },

  async mot(auth: AuthContext, id: number) {
    const x = await motDoc(auth.tenantId, id, false, PHIEU);
    const r = await motRun(auth.tenantId, id);
    const bang = await loaiTruService.mot(auth, Number(r.elimination_document_id)).catch(() => null); // nuot-loi: bảng loại trừ bị xoá thì vẫn xem được lần hợp nhất
    const qd = new Map((r.pair_decisions ?? []).map((p) => [`${p.unit_a}|${p.unit_b}|${p.kind}`, p]));
    const capLech = (bang?.rows ?? []).filter((p) => p.state !== 'khop').map((p) => {
      const d = qd.get(`${p.unitA}|${p.unitB}|${p.kind}`);
      return { unitA: p.unitA, unitB: p.unitB, kind: p.kind as LoaiDong, kindName: TEN_LOAI[p.kind], state: p.state, diff: p.diff, inTransit: p.inTransit, unmatched: p.unmatched,
        decision: d?.decision ?? 'keep', note: d?.note ?? '' };
    });
    const moc = await mocSo(auth.tenantId, x.meta.periodTo);
    return { ...tomTat(x, r), pairDecisions: r.pair_decisions, result: r.result, capLech, history: x.meta.history,
      bangLoaiTru: bang ? { id: bang.id, docNo: bang.docNo, status: bang.status, units: bang.units } : null,
      sourceChanged: 'moc' in r.result && r.result.moc !== moc };
  },

  async lap(auth: AuthContext, q: LapQ) {
    const { unitCodes, cauHinh } = await chuanHoa(auth, q);
    await kiemBang(auth, q.eliminationDocumentId, q.period, unitCodes);
    const result = await tinhKetQua(auth, q.period, unitCodes, cauHinh);
    const ky = kyThang(Number(q.period.slice(0, 4)), Number(q.period.slice(5, 7)));
    return db.transaction().execute(async (trx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext(${`hop-nhat:${auth.tenantId}:${q.period}`}))`.execute(trx);
      const n = (await sql<{ n: string }>`SELECT count(*)::text AS n FROM consolidation_runs WHERE tenant_id = ${auth.tenantId}::bigint AND period = ${q.period}`.execute(trx)).rows[0]!.n;
      const lan = Number(n) + 1;
      const ref = `ke-toan.hop-nhat:${q.period}.${lan}`;
      const no = `HN${q.period.slice(2, 4)}${q.period.slice(5, 7)}-${lan}`;
      const meta: Meta = { periodFrom: ky.from, periodTo: ky.to, label: ky.label, scope: unitCodes, basis: await boundaryAt(auth.tenantId, ky.to), lan, moc: result.moc,
        preparer: { actor: auth.actor, name: auth.actorName }, history: [{ action: 'lap', actor: auth.actor, name: auth.actorName, at: new Date().toISOString() }],
        totals: { matched: result.summary.matched, inTransit: result.summary.inTransit, unmatched: result.summary.unmatched, pairs: result.summary.pairs } };
      await putDoc(trx, auth, { ref, no, date: ky.to, total: result.totals.loaiTru.closingDebit, status: 'nhap', meta,
        snapshot: { period: q.period, unitCodes, eliminationDocumentId: q.eliminationDocumentId, ...cauHinh } }, PHIEU);
      const docId = (await sql<{ id: string }>`SELECT id::text FROM business_documents WHERE tenant_id = ${auth.tenantId}::bigint AND doc_ref = ${ref}`.execute(trx)).rows[0]!.id;
      await sql`INSERT INTO consolidation_runs (tenant_id, document_id, period, unit_codes, elimination_document_id, options, pair_decisions, result, status, created_by)
        VALUES (${auth.tenantId}::bigint, ${docId}::bigint, ${q.period}, ${unitCodes}::text[], ${q.eliminationDocumentId}::bigint, ${JSON.stringify(cauHinh.options)}::jsonb,
                ${JSON.stringify(cauHinh.pairDecisions)}::jsonb, ${JSON.stringify(result)}::jsonb, 'draft', ${auth.actor})`.execute(trx);
      return { id: Number(docId), docNo: no, lan, status: 'nhap' as const, totals: result.totals };
    });
  },

  /** Sửa cấu hình (giữ kỳ) và tính lại — chỉ khi Nháp / Trả lại, chỉ người lập. */
  async tinhLai(auth: AuthContext, id: number, q: Omit<LapQ, 'period'>) {
    const r = await motRun(auth.tenantId, id);
    const { unitCodes, cauHinh } = await chuanHoa(auth, { ...q, period: r.period });
    await kiemBang(auth, q.eliminationDocumentId, r.period, unitCodes);
    const result = await tinhKetQua(auth, r.period, unitCodes, cauHinh);
    return db.transaction().execute(async (trx) => {
      const x = (await sql<DocRow>`
        SELECT id::text, doc_ref, doc_no, doc_date::text AS doc_date, status_raw, total::text, meta, created_at FROM business_documents
         WHERE tenant_id = ${auth.tenantId}::bigint AND id = ${id}::bigint AND doc_type = ${PHIEU.docType} FOR UPDATE`.execute(trx)).rows[0];
      if (!x) throw Errors.notFound(PHIEU.label);
      if (!['nhap', 'tra_lai'].includes(x.status_raw)) throw Errors.conflict('Chỉ tính lại lần đang Nháp hoặc bị Trả lại.');
      if (x.meta.preparer.actor !== auth.actor) throw Errors.conflict('Chỉ người lập mới sửa lần hợp nhất này.');
      const meta: Meta = { ...x.meta, scope: unitCodes, moc: result.moc,
        totals: { matched: result.summary.matched, inTransit: result.summary.inTransit, unmatched: result.summary.unmatched, pairs: result.summary.pairs },
        history: [...x.meta.history, { action: 'tinh_lai', actor: auth.actor, name: auth.actorName, at: new Date().toISOString() }] };
      await putDoc(trx, auth, { ref: x.doc_ref, no: x.doc_no, date: x.doc_date, total: result.totals.loaiTru.closingDebit, status: x.status_raw, meta,
        snapshot: { period: r.period, unitCodes, eliminationDocumentId: q.eliminationDocumentId, ...cauHinh }, created: new Date(x.created_at).toISOString() }, PHIEU);
      await sql`UPDATE consolidation_runs SET unit_codes = ${unitCodes}::text[], elimination_document_id = ${q.eliminationDocumentId}::bigint,
          options = ${JSON.stringify(cauHinh.options)}::jsonb, pair_decisions = ${JSON.stringify(cauHinh.pairDecisions)}::jsonb, result = ${JSON.stringify(result)}::jsonb,
          version = version + 1, updated_at = now()
        WHERE tenant_id = ${auth.tenantId}::bigint AND document_id = ${id}::bigint`.execute(trx);
      return { id, docNo: x.doc_no, status: x.status_raw, totals: result.totals };
    });
  },

  guiDuyet(auth: AuthContext, id: number) {
    return doiTrangThai(auth, id, ['nhap', 'tra_lai'], 'cho_duyet', { action: 'gui' }, async (x) => {
      if (x.meta.preparer.actor !== auth.actor) throw Errors.conflict('Chỉ người lập mới gửi duyệt lần hợp nhất này.');
      if (x.meta.moc !== await mocSo(auth.tenantId, x.meta.periodTo)) throw Errors.conflict('Sổ đã đổi sau khi tính — bấm Tính lại rồi mới gửi.');
    }, PHIEU, (trx, x) => capNhatTrangThai(trx, auth.tenantId, x.id, 'cho_duyet', auth.actor).then(() => undefined));
  },

  /** Duyệt: người lập không tự duyệt; lần đã duyệt cũ của kỳ thành "Bị thay". */
  duyetLan(auth: AuthContext, id: number) {
    return doiTrangThai(auth, id, ['cho_duyet'], 'da_duyet', { action: 'duyet' }, async (x) => {
      if (x.meta.preparer.actor === auth.actor) throw Errors.conflict('Người lập không được tự duyệt lần hợp nhất.');
      if (x.meta.moc !== await mocSo(auth.tenantId, x.meta.periodTo)) throw Errors.conflict('Sổ đã đổi sau khi tính — trả lại để tính lại.');
    }, PHIEU, async (trx, x) => {
      const r = await motRun(auth.tenantId, Number(x.id));
      const cu = (await sql<DocRow>`
        SELECT d.id::text, d.doc_ref, d.doc_no, d.doc_date::text AS doc_date, d.status_raw, d.total::text, d.meta, d.created_at
          FROM consolidation_runs c JOIN business_documents d ON d.id = c.document_id
         WHERE c.tenant_id = ${auth.tenantId}::bigint AND c.period = ${r.period} AND c.status = 'approved' AND c.document_id <> ${x.id}::bigint FOR UPDATE OF c`.execute(trx)).rows;
      for (const o of cu) {
        await capNhatTrangThai(trx, auth.tenantId, o.id, 'thay_the', auth.actor);
        await datTrangThai(trx, auth, o, 'thay_the', { action: 'thay_the', reason: `Thay bằng ${x.doc_no}` }, PHIEU);
      }
      await capNhatTrangThai(trx, auth.tenantId, x.id, 'da_duyet', auth.actor);
    });
  },

  traLai(auth: AuthContext, id: number, reason: string) {
    return doiTrangThai(auth, id, ['cho_duyet'], 'tra_lai', { action: 'tra_lai', reason }, () => undefined, PHIEU,
      (trx, x) => capNhatTrangThai(trx, auth.tenantId, x.id, 'tra_lai', auth.actor).then(() => undefined));
  },
};

/* ------------------------------------------------------------------ route */

const idP = z.object({ id: z.coerce.number().int().positive() });
const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);
const ev = { objectType: 'consolidation_run', objectId: (i: { id?: number }) => (i.id ? String(i.id) : undefined) };

export const hopNhatActions: AnyActionDef[] = [
  defineAction({
    id: 'ke-toan.consolidation-run.prepare', title: 'Lập lần hợp nhất của kỳ (cấu hình loại trừ, chụp kết quả, không ghi sổ)', tags,
    get permission() { return perm('ke-toan:consolidation-run-create'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: lapQ, output: anyOut, expose: { http: { method: 'POST', path: '/api/v1/ke-toan/hop-nhat' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'consolidation_run', objectId: (_i, o) => String((o as { id?: unknown } | null)?.id ?? '') || undefined },
    handler: async (ctx, input) => hopNhatService.lap(ctx.legacyAuth, input),
  }) as AnyActionDef,
  defineAction({
    id: 'ke-toan.consolidation-run.recalculate', title: 'Sửa cấu hình và tính lại lần hợp nhất', tags,
    get permission() { return perm('ke-toan:consolidation-run-create'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: lapQ.omit({ period: true }).extend({ id: z.coerce.number().int().positive() }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/ke-toan/hop-nhat/:id/tinh-lai' }, mcp: false, ai: 'deny' },
    evidence: ev, handler: async (ctx, input) => hopNhatService.tinhLai(ctx.legacyAuth, input.id, input),
  }) as AnyActionDef,
  defineAction({
    id: 'ke-toan.consolidation-run.submit', title: 'Gửi duyệt lần hợp nhất', tags,
    get permission() { return perm('ke-toan:consolidation-run-create'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: idP, output: anyOut, expose: { http: { method: 'POST', path: '/api/v1/ke-toan/hop-nhat/:id/gui-duyet' }, mcp: false, ai: 'deny' },
    evidence: ev, handler: async (ctx, input) => hopNhatService.guiDuyet(ctx.legacyAuth, input.id),
  }) as AnyActionDef,
  defineAction({
    id: 'ke-toan.consolidation-run.approve', title: 'Duyệt lần hợp nhất (người lập không tự duyệt; lần cũ của kỳ bị thay)', tags,
    get permission() { return perm('ke-toan:consolidation-run-approve'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: idP, output: anyOut, expose: { http: { method: 'POST', path: '/api/v1/ke-toan/hop-nhat/:id/duyet' }, mcp: false, ai: 'deny' },
    evidence: ev, handler: async (ctx, input) => hopNhatService.duyetLan(ctx.legacyAuth, input.id),
  }) as AnyActionDef,
  defineAction({
    id: 'ke-toan.consolidation-run.return', title: 'Trả lại lần hợp nhất (ghi lý do)', tags,
    get permission() { return perm('ke-toan:consolidation-run-approve'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: idP.extend({ reason: z.string().trim().min(1, 'Ghi lý do trả lại').max(500) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/ke-toan/hop-nhat/:id/tra-lai' }, mcp: false, ai: 'deny' },
    evidence: ev, handler: async (ctx, input) => hopNhatService.traLai(ctx.legacyAuth, input.id, input.reason),
  }) as AnyActionDef,
];

export async function hopNhatRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const read = requirePermission(perm('ke-toan:consolidation-run-read'));
  r.get('/api/v1/ke-toan/hop-nhat', {
    preHandler: read,
    schema: { tags, summary: 'Các lần hợp nhất của năm', querystring: z.object({ year: z.coerce.number().int().min(2000).max(2100) }) },
    handler: async (req) => ok(await hopNhatService.danhSach(authOf(req), req.query.year)),
  });
  r.get('/api/v1/ke-toan/hop-nhat/:id', {
    preHandler: read,
    schema: { tags, summary: 'Một lần hợp nhất: cấu hình, kết quả đã chụp, cặp lệch, vết', params: idP },
    handler: async (req) => ok(await hopNhatService.mot(authOf(req), req.params.id)),
  });
  mountActions(app, hopNhatActions);
}
