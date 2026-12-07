// @bizcity-layer D modules/kho
// [2026-12-07 Nguyễn Văn Thủy] PHIẾU NHẬP KHO / PHIẾU XUẤT KHO chuẩn (docs/nghiep-vu/44) — một nguồn dữ liệu: dòng sổ kho (đóng góp)
/**
 * PHIẾU NHẬP KHO / PHIẾU XUẤT KHO — hai chứng từ chuẩn của phân hệ Kho.
 *
 *   Dữ liệu gốc của hàng thực nhập / thực xuất là dòng sổ kho `inventory_movements` (cửa ghi sổ của lõi trải từ chứng từ đang
 *   hiệu lực, phân lô `inventory_lot_moves`). Phiếu là chứng từ ở sổ chứng từ chung (0214: kho.nhap:<docKey> / kho.xuat:<docKey>),
 *   tự sinh theo dòng sổ kho — mua hàng, bán hàng, chuyển kho, kiểm kê, xuất điều chỉnh… không lập bản sao dòng nhập / xuất thứ hai.
 *
 *   GET  /api/v1/kho/phieu?huong=nhap|xuat&from=&to=&branchCodes=&search=   danh sách mọi phiếu (lập ở Kho + sinh từ phân hệ khác)
 *   GET  /api/v1/kho/phieu/chi-tiet?ref=kho.nhap:<docKey>                    một phiếu: dòng (từ sổ kho), lô, chứng từ cha
 *   GET  /api/v1/kho/truy-vet?movementId=                                    truy vết một dòng hàng theo lô: mọi lần lô vào / ra kho
 *   GET  /api/v1/kho/phieu/ly-do?huong=nhap|xuat                             lý do nhập / xuất = danh mục Mục đích nhập xuất (stock_purposes)
 *   POST /api/v1/kho/phieu-nhap                                              lập phiếu nhập kho khác (không qua mua hàng) — ghi sổ ngay
 *   POST /api/v1/kho/phieu-nhap/huy {docKey, reason}                         huỷ phiếu nhập kho lập ở Kho (bút toán đảo, gỡ thẻ kho)
 *
 * Phiếu xuất kho lập ở Kho dùng form Xuất kho điều chỉnh (BH06, module xuat-dieu-chinh) — một khung, khác lý do.
 * Chống trùng: phiếu nhập lập ở Kho mang khoá `key` của form (sinh khi bấm Tạo mới); gửi lại cùng khoá trả phiếu đã ghi, không ghi lần hai.
 * Truy vết theo LÔ (dữ liệu thật): lô không số không chỉ ra nguồn cụ thể — không tự gán nguồn giả định.
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { ingestDocumentSchema, type IngestDocument } from '@ketoan/contracts';
import { zodIssueTexts } from '@bizcity/platform/core/http';
import { db, toNumber, type Db } from '../../db/client.js';
import { authOf, requirePermission, type AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { ok } from '../../core/http.js';
import { roundMoney } from '@ketoan/contracts';
import { defineAction, mountActions, type AnyActionDef } from '../../core/actions.js';
import { documentNumbers, documentService, documentStatusIn, postDocumentIn } from '../../kernel/public.js';

const tags = ['Kho'];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const SRC_LABEL: Record<string, string> = {
  purchase: 'Mua hàng', purchase_return: 'Trả hàng nhà cung cấp', sale: 'Bán hàng', sale_return: 'Hàng bán trả lại',
  transfer: 'Chuyển kho', stock_adjustment: 'Nhập xuất khác',
};

const lineSchema = z.object({
  lineKey: z.string().trim().min(1).max(64),
  sku: z.string().trim().min(1).max(64),
  name: z.string().trim().max(500).default(''),
  unit: z.string().trim().max(32).default(''),
  qty: z.number().positive(),
  price: z.number().min(0).default(0),
  lotNo: z.string().trim().max(64).optional(),
  expDate: day.optional(),
});
export const phieuNhapSchema = z.object({
  key: z.string().trim().regex(/^[A-Za-z0-9-]{8,64}$/, 'Khoá phiếu không hợp lệ'),
  docNo: z.string().trim().max(64).optional(),
  docDate: day,
  branchCode: z.string().trim().min(1).max(32),
  warehouseCode: z.string().trim().max(64).optional(),
  purposeCode: z.string().trim().min(1).max(32),
  partnerName: z.string().trim().max(255).default(''),
  description: z.string().trim().max(1000).default(''),
  lines: z.array(lineSchema).min(1).max(2000),
});
export type PhieuNhapInput = z.input<typeof phieuNhapSchema>;

const docKeyOf = (key: string) => `kho:nk:${key}`;

/** Lập phiếu nhập kho khác: chứng từ điều chỉnh tăng qua cửa ghi sổ của lõi, tài khoản đối ứng theo Mục đích nhập (stock_purposes). */
export async function lapPhieuNhap(trx: Db, auth: AuthContext, input: PhieuNhapInput) {
  const d = phieuNhapSchema.parse(input);
  const docKey = docKeyOf(d.key);
  const had = await documentStatusIn(trx, auth.tenantId, docKey);
  if (had && had.status !== 'cancelled') {
    // Bấm Ghi hai lần / gọi lại: trả phiếu đã ghi, không ghi lần hai.
    const e = (await sql<{ doc_no: string }>`SELECT doc_no FROM accounting_events WHERE tenant_id = ${auth.tenantId} AND doc_key = ${docKey}`.execute(trx)).rows[0];
    return { docKey, docNo: e?.doc_no ?? '', ref: `kho.nhap:${docKey}`, duplicate: true };
  }
  const md = (await sql<{ name: string; direction: string; is_active: boolean }>`
    SELECT name, direction, is_active FROM stock_purposes WHERE tenant_id = ${auth.tenantId} AND code = ${d.purposeCode}`.execute(trx)).rows[0];
  if (!md || !md.is_active) throw Errors.validation(`Lý do nhập ${d.purposeCode} không có trong danh mục Mục đích nhập xuất`);
  if (md.direction !== 'increase') throw Errors.validation(`"${md.name}" là mục đích xuất, không dùng cho phiếu nhập kho`);
  const b = (await sql<{ id: string }>`SELECT id FROM branches WHERE tenant_id = ${auth.tenantId} AND code = ${d.branchCode}`.execute(trx)).rows[0];
  if (!b) throw Errors.validation(`Không có đơn vị ${d.branchCode}`);
  if (d.warehouseCode) {
    const w = (await sql`SELECT 1 FROM warehouses WHERE tenant_id = ${auth.tenantId} AND branch_id = ${b.id} AND code = ${d.warehouseCode}`.execute(trx)).rows[0];
    if (!w) throw Errors.validation(`Kho ${d.warehouseCode} không thuộc đơn vị ${d.branchCode}`);
  }
  const seen = new Set<string>();
  for (const l of d.lines) { if (seen.has(l.lineKey)) throw Errors.validation(`Trùng khoá dòng ${l.lineKey}`); seen.add(l.lineKey); }
  const docNo = d.docNo || `NK${d.docDate.slice(2, 4)}${String(await documentNumbers.next(trx, auth.tenantId, 'kho:phieu-nhap', Number(d.docDate.slice(0, 4)))).padStart(5, '0')}`;
  const lines = d.lines.map((l) => ({ lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, amount: roundMoney(l.qty * l.price),
    warehouseCode: d.warehouseCode || undefined, lotNo: l.lotNo || undefined, expDate: l.expDate || undefined }));
  const raw = {
    docType: 'stock_adjustment', direction: 'increase', purposeCode: d.purposeCode, docKey, version: (had?.version ?? 0) + 1,
    branchCode: d.branchCode, docNo, docDate: d.docDate, sourceSystem: 'erp',
    sourceRef: { type: 'stock_receipt', id: d.key, label: docNo },
    description: d.description || `${md.name}${d.partnerName ? ` — ${d.partnerName}` : ''}`,
    lines, totals: { total: roundMoney(lines.reduce((s, l) => s + l.amount, 0)) },
  };
  const parsed = ingestDocumentSchema.safeParse(raw);
  if (!parsed.success) throw Errors.validation('Phiếu nhập kho không đúng khuôn', zodIssueTexts(parsed.error));
  await postDocumentIn(trx, auth, parsed.data as IngestDocument, { post: true, force: true });
  const e = (await sql<{ status: string; error_message: string | null }>`SELECT status, error_message FROM accounting_events WHERE tenant_id = ${auth.tenantId} AND doc_key = ${docKey}`.execute(trx)).rows[0];
  if (e?.status === 'error') throw Errors.posting(`Không ghi sổ được: ${e.error_message ?? ''}`);
  return { docKey, docNo, ref: `kho.nhap:${docKey}`, duplicate: false };
}

export async function huyPhieuNhap(trx: Db, auth: AuthContext, docKey: string, reason: string) {
  if (!docKey.startsWith('kho:nk:')) throw Errors.validation('Chỉ huỷ ở đây phiếu nhập kho lập ở Kho; phiếu sinh từ phân hệ khác huỷ ở chứng từ gốc');
  if (!reason.trim()) throw Errors.validation('Nhập lý do huỷ');
  const s = await documentStatusIn(trx, auth.tenantId, docKey);
  if (!s) throw Errors.notFound('phiếu nhập kho');
  if (s.status !== 'cancelled') await documentService.cancelIn(trx, auth, docKey, reason);
  return { docKey, status: 'cancelled' };
}

type PhieuRow = { doc_ref: string; doc_no: string; doc_date: string; branch_code: string; partner_ref: string; title: string; total: string; status: string; meta: Record<string, unknown>; parents: { ref: string; type: string; no: string; title: string }[] | null };

export async function dsPhieu(trx: Db, tenantId: string, q: { huong: 'nhap' | 'xuat'; from?: string; to?: string; branchCodes?: string; search?: string }) {
  const type = q.huong === 'nhap' ? 'stock.receipt' : 'stock.issue';
  const branches = (q.branchCodes ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const s = q.search?.trim() ? `%${q.search.trim()}%` : null;
  const rows = (await sql<PhieuRow>`
    SELECT b.doc_ref, b.doc_no, b.doc_date::text AS doc_date, b.branch_code, b.partner_ref, b.title, b.total::text AS total, b.status, b.meta,
           (SELECT jsonb_agg(jsonb_build_object('ref', p.doc_ref, 'type', p.doc_type, 'no', p.doc_no, 'title', p.title) ORDER BY p.doc_date)
              FROM document_links l JOIN business_documents p ON p.tenant_id = l.tenant_id AND p.doc_ref = l.to_ref
             WHERE l.tenant_id = b.tenant_id AND l.from_ref = b.doc_ref AND l.role = 'source') AS parents
      FROM business_documents b
     WHERE b.tenant_id = ${tenantId} AND b.doc_type = ${type}
       AND (${q.from ?? null}::date IS NULL OR b.doc_date >= ${q.from ?? null}::date)
       AND (${q.to ?? null}::date IS NULL OR b.doc_date <= ${q.to ?? null}::date)
       AND (${branches.length === 0} OR b.branch_code = ANY(${branches}::text[]))
       AND (${s}::text IS NULL OR b.doc_no ILIKE ${s} OR b.partner_ref ILIKE ${s} OR b.meta->>'lines' ILIKE ${s})
     ORDER BY b.doc_date DESC, b.doc_no DESC LIMIT 1000`.execute(trx)).rows;
  const purposes = new Map((await sql<{ code: string; name: string }>`SELECT code, name FROM stock_purposes WHERE tenant_id = ${tenantId}`.execute(trx)).rows.map((r) => [r.code, r.name]));
  const docKeys = rows.map((r) => String(r.meta.docKey ?? ''));
  const purposeOf = new Map((await sql<{ doc_key: string; p: string | null }>`
    SELECT doc_key, payload->>'purposeCode' AS p FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ANY(${docKeys}::text[])`.execute(trx)).rows.map((r) => [r.doc_key, r.p]));
  return rows.map((r) => {
    const src = String(r.meta.sourceDocType ?? '');
    const p = purposeOf.get(String(r.meta.docKey ?? ''));
    return {
      ref: r.doc_ref, docKey: String(r.meta.docKey ?? ''), docNo: r.doc_no, docDate: r.doc_date, branchCode: r.branch_code, partner: r.partner_ref,
      total: toNumber(r.total), status: r.status, lines: Number(r.meta.n ?? 0), source: src,
      reason: p ? purposes.get(p) ?? p : SRC_LABEL[src] ?? src, purposeCode: p ?? null,
      direct: String(r.meta.docKey ?? '').startsWith('kho:nk:'), parents: r.parents ?? [],
      // 0215: số dòng chưa có giá trị (chờ tính giá vốn định giá) — không coi 0 là giá nhập chính thức
      unpriced: Number(r.meta.unpriced ?? 0), parentNo: String(r.meta.parentNo ?? ''),
    };
  });
}

export async function chiTietPhieu(trx: Db, tenantId: string, ref: string) {
  const b = (await sql<PhieuRow & { doc_type: string }>`
    SELECT b.doc_ref, b.doc_type, b.doc_no, b.doc_date::text AS doc_date, b.branch_code, b.partner_ref, b.title, b.total::text AS total, b.status, b.meta,
           (SELECT jsonb_agg(jsonb_build_object('ref', p.doc_ref, 'type', p.doc_type, 'no', p.doc_no, 'title', p.title))
              FROM document_links l JOIN business_documents p ON p.tenant_id = l.tenant_id AND p.doc_ref = l.to_ref
             WHERE l.tenant_id = b.tenant_id AND l.from_ref = b.doc_ref AND l.role = 'source') AS parents
      FROM business_documents b WHERE b.tenant_id = ${tenantId} AND b.doc_ref = ${ref} AND b.doc_type IN ('stock.receipt', 'stock.issue')`.execute(trx)).rows[0];
  if (!b) throw Errors.notFound('phiếu kho');
  const docKey = String(b.meta.docKey ?? '');
  const inbound = b.doc_type === 'stock.receipt';
  // Dòng đọc thẳng từ sổ kho (nguồn), không từ ảnh chụp.
  const lines = (await sql<{ id: string; line_no: number; sku: string; name: string; unit: string; warehouse_code: string; qty: string; amount: string | null; lots: { lotNo: string; expDate: string | null; qty: number }[] | null }>`
    SELECT m.id::text AS id, m.line_no, m.sku, m.name, m.unit, m.warehouse_code, abs(m.qty)::text AS qty, abs(m.amount)::text AS amount,
           (SELECT jsonb_agg(jsonb_build_object('lotNo', il.lot_no, 'expDate', il.exp_date, 'qty', abs(lm.qty)) ORDER BY il.exp_date NULLS LAST)
              FROM inventory_lot_moves lm JOIN item_lots il ON il.id = lm.lot_id WHERE lm.movement_id = m.id) AS lots
      FROM inventory_movements m JOIN accounting_events e ON e.id = m.event_id
     WHERE m.tenant_id = ${tenantId} AND e.doc_key = ${docKey} AND (CASE WHEN ${inbound} THEN m.qty > 0 ELSE m.qty < 0 END)
     ORDER BY m.line_no, m.id`.execute(trx)).rows;
  return {
    ref: b.doc_ref, type: b.doc_type, docKey, docNo: b.doc_no, docDate: b.doc_date, branchCode: b.branch_code, partner: b.partner_ref, total: toNumber(b.total),
    status: b.status, source: String(b.meta.sourceDocType ?? ''), parents: b.parents ?? [],
    lines: lines.map((l) => ({ movementId: l.id, lineNo: l.line_no, sku: l.sku, name: l.name, unit: l.unit, warehouse: l.warehouse_code, qty: toNumber(l.qty), amount: l.amount === null ? null : toNumber(l.amount), lots: l.lots ?? [] })),
  };
}

/** Truy vết một dòng hàng: các lô của dòng → mọi lần lô đó vào / ra kho (mọi đơn vị), kèm phiếu kho. Lô không số: không chỉ ra nguồn. */
export async function truyVet(trx: Db, tenantId: string, movementId: string) {
  const lots = (await sql<{ lot_id: string; lot_no: string; exp_date: string | null; sku: string; purchase_name: string; first_doc_no: string; qty: string }>`
    SELECT il.id::text AS lot_id, il.lot_no, il.exp_date::text AS exp_date, il.sku, il.purchase_name, il.first_doc_no, abs(sum(lm.qty))::text AS qty
      FROM inventory_lot_moves lm JOIN item_lots il ON il.id = lm.lot_id
     WHERE lm.tenant_id = ${tenantId} AND lm.movement_id = ${movementId}::bigint GROUP BY il.id`.execute(trx)).rows;
  const out = [];
  for (const l of lots) {
    if (!l.lot_no) { out.push({ lotNo: '', expDate: l.exp_date, sku: l.sku, qty: toNumber(l.qty), traceable: false, note: 'Lô không số — không xác định được nguồn nhập cụ thể', moves: [] }); continue; }
    const moves = (await sql<{ doc_date: string; kind: string; branch: string; warehouse: string; qty: string; doc_key: string; doc_no: string }>`
      SELECT lm.doc_date::text AS doc_date, lm.kind, COALESCE(br.code, '') AS branch, lm.warehouse_code AS warehouse, sum(lm.qty)::text AS qty, e.doc_key, e.doc_no
        FROM inventory_lot_moves lm JOIN accounting_events e ON e.id = lm.event_id LEFT JOIN branches br ON br.id = lm.branch_id
       WHERE lm.tenant_id = ${tenantId} AND lm.lot_id = ${l.lot_id}::bigint
       GROUP BY lm.doc_date, lm.kind, br.code, lm.warehouse_code, e.doc_key, e.doc_no ORDER BY lm.doc_date, min(lm.id) LIMIT 500`.execute(trx)).rows;
    out.push({
      lotNo: l.lot_no, expDate: l.exp_date, sku: l.sku, purchaseName: l.purchase_name, firstDocNo: l.first_doc_no, qty: toNumber(l.qty), traceable: true,
      moves: moves.map((m) => { const q = toNumber(m.qty); return { date: m.doc_date, kind: m.kind, branch: m.branch, warehouse: m.warehouse, qty: q, docNo: m.doc_no, ref: `kho.${q > 0 ? 'nhap' : 'xuat'}:${m.doc_key}` }; }),
    });
  }
  return out;
}

export async function lyDo(trx: Db, tenantId: string, huong: 'nhap' | 'xuat') {
  return (await sql<{ code: string; name: string; account_code: string | null }>`
    SELECT code, name, account_code FROM stock_purposes WHERE tenant_id = ${tenantId} AND is_active AND direction = ${huong === 'nhap' ? 'increase' : 'decrease'}
     ORDER BY sort_order, code`.execute(trx)).rows.map((r) => ({ code: r.code, name: r.name, account: r.account_code }));
}

export async function phieuKhoRoutes(app: FastifyInstance) {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const read = requirePermission('documents:read');
  const huong = z.enum(['nhap', 'xuat']);
  r.get('/api/v1/kho/phieu', {
    preHandler: read,
    schema: { tags, summary: 'Phiếu nhập kho / phiếu xuất kho (lập ở Kho + sinh từ mua, bán, chuyển kho, kiểm kê…)', querystring: z.object({ huong, from: day.optional(), to: day.optional(), branchCodes: z.string().max(2000).optional(), search: z.string().max(100).optional() }) },
    handler: async (req) => { const rows = await dsPhieu(db, authOf(req).tenantId, req.query); return ok(rows, { total: rows.length, page: 1, pageSize: rows.length }); },
  });
  r.get('/api/v1/kho/phieu/chi-tiet', {
    preHandler: read,
    schema: { tags, summary: 'Một phiếu kho: dòng hàng đọc từ sổ kho, lô, chứng từ cha', querystring: z.object({ ref: z.string().regex(/^kho\.(nhap|xuat):[^\s]{1,190}$/) }) },
    handler: async (req) => ok(await chiTietPhieu(db, authOf(req).tenantId, req.query.ref)),
  });
  r.get('/api/v1/kho/phieu/ly-do', {
    preHandler: read,
    schema: { tags, summary: 'Lý do nhập / xuất (danh mục Mục đích nhập xuất)', querystring: z.object({ huong }) },
    handler: async (req) => ok(await lyDo(db, authOf(req).tenantId, req.query.huong)),
  });
  r.get('/api/v1/kho/truy-vet', {
    preHandler: read,
    schema: { tags, summary: 'Truy vết một dòng hàng theo lô (nguồn nhập, luân chuyển, xuất)', querystring: z.object({ movementId: z.string().regex(/^\d+$/) }) },
    handler: async (req) => ok(await truyVet(db, authOf(req).tenantId, req.query.movementId)),
  });
  mountActions(app, phieuKhoActions);
}

const huyBody = z.object({ docKey: z.string().min(3).max(160), reason: z.string().trim().max(500).default('') });
export const phieuKhoActions: AnyActionDef[] = [
  defineAction({
    id: 'kho.stock-receipt.create', title: 'Lập phiếu nhập kho khác (không qua mua hàng) — ghi sổ ngay; gửi lại cùng khoá không ghi lần hai', tags,
    permission: 'kho:dieu-chinh-lap', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    errors: ['NOT_FOUND', 'CONFLICT', 'FORBIDDEN', 'VALIDATION_ERROR', 'PERIOD_LOCKED', 'POSTING_FAILED'],
    input: phieuNhapSchema, output: z.any(),
    expose: { http: { method: 'POST', path: '/api/v1/kho/phieu-nhap' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_receipt', objectId: (i) => i.key },
    handler: (ctx, i) => lapPhieuNhap(ctx.data.tx, ctx.legacyAuth, i),
  }),
  defineAction({
    id: 'kho.stock-receipt.cancel', title: 'Huỷ phiếu nhập kho lập ở Kho (bút toán đảo, gỡ thẻ kho)', tags,
    permission: 'kho:dieu-chinh-huy', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    errors: ['NOT_FOUND', 'CONFLICT', 'FORBIDDEN', 'VALIDATION_ERROR', 'PERIOD_LOCKED', 'POSTING_FAILED'],
    input: huyBody, output: z.any(),
    expose: { http: { method: 'POST', path: '/api/v1/kho/phieu-nhap/huy' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_receipt', objectId: (i) => i.docKey },
    handler: (ctx, i) => huyPhieuNhap(ctx.data.tx, ctx.legacyAuth, i.docKey, i.reason),
  }),
];
