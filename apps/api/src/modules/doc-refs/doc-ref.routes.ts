// @bizcity-layer P documents
// [2026-11-01 12:16 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — documents.* (PHASES 2.7): HTTP xem phiên bản / liên kết / đính kèm, gửi / gỡ tệp, tải tệp cho mọi chứng từ
// [2026-11-01 12:47 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — sha256 có thể null (tệp Mua hàng chuyển ở 0046); loại tệp nhận gạch dưới
// [2026-11-01 03:13 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — core.document-signature.list (documents.signatures, 0047)
// [2026-11-18 Nguyễn Văn Thủy] Sổ chứng từ chung business_documents (0156): danh sách + một chứng từ đủ đầu phiếu, phiên bản, liên kết, đính kèm (đóng góp)
/**
 * Chứng từ dùng chung qua HTTP (bizcity_document@1 §7) — cho giao diện; module dùng ctx.documents.* trong action của mình.
 *   GET  /api/v1/document-versions?docRef=                core.document-version.list      các phiên bản (không kèm nội dung)
 *   GET  /api/v1/document-versions/:version?docRef=       core.document-version.get       một phiên bản kèm nội dung
 *   GET  /api/v1/document-links?docRef=                   core.document-link.list         liên kết đi ra / đi vào
 *   GET  /api/v1/document-attachments?docRef=             core.document-attachment.list   tệp đang đính
 *   POST /api/v1/document-attachments                     core.document-attachment.add    gửi tệp (base64); cùng tệp gửi lại → tệp cũ
 *   POST /api/v1/document-attachments/:id/archive         core.document-attachment.archive gỡ tệp (không xoá cứng)
 *   GET  /api/v1/document-attachments/:id/file            tải nội dung (kiểm sha256 trước khi trả)
 *   GET  /api/v1/document-signatures?docRef=              core.document-signature.list    chữ ký theo vai (ký / huỷ ký: ctx.documents trong action của module)
 *   GET  /api/v1/business-documents                       core.business-document.list     sổ chứng từ chung: lọc loại, trạng thái chuẩn, chi nhánh, ngày, số (0156)
 *   GET  /api/v1/business-documents/detail?docRef=        core.business-document.get      một chứng từ: đầu phiếu + phiên bản + liên kết + đính kèm
 * Gửi qua HTTP giới hạn bởi bodyLimit 20 MB của máy chủ (base64 ≈ 4/3 tệp) — tệp gần 15 MB nên gửi từ action của module.
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { DOC_LINK_ROLES, docRefSchema } from '@ketoan/contracts';
import { db, type Db } from '../../db/client.js';
import { authOf, requirePermission } from '../../core/auth.js';
import { idParamSchema } from '../../core/http.js';
import { defineAction, mountActions } from '../../core/actions.js';
import { documents } from '../../core/documents.js';
import { Errors } from '../../core/errors.js';
import { sql } from 'kysely';
import { khoaCoCau, phamViCoCau } from '../co-cau/phat-sinh.js';
import { maskFields } from '@bizcity/platform/core/field-mask';
import type { Permission } from '../../core/auth.js';
import { perm } from '../access/permissions.js';

const tags = ['Chứng từ dùng chung'];
const versionOut = z.object({ version: z.number(), contentHash: z.string(), createdBy: z.string(), createdAt: z.string(), snapshot: z.unknown().optional() });
const attachmentOut = z.object({
  id: z.string(), docRef: z.string(), kind: z.string(), fileName: z.string(), contentType: z.string(), sizeBytes: z.number(),
  sha256: z.string().nullable(), note: z.string(), createdBy: z.string(), createdAt: z.string(),
});

const versionList = defineAction({
  id: 'core.document-version.list', title: 'Các phiên bản của chứng từ', tags,
  description: 'Phiên bản đã lưu của một chứng từ (docRef), cũ → mới: số phiên bản, băm nội dung, người lưu, lúc lưu.',
  permission: 'documents:read', effect: 'read', idempotency: 'none',
  input: z.object({ docRef: docRefSchema }),
  output: z.object({ docRef: z.string(), versions: z.array(versionOut) }),
  expose: { http: { method: 'GET', path: '/api/v1/document-versions' }, mcp: false, ai: 'read' },
  handler: async (ctx, q) => ({ docRef: q.docRef, versions: await documents.versions(ctx.data.tx, ctx.tenant.id, q.docRef) }),
});

const versionGet = defineAction({
  id: 'core.document-version.get', title: 'Một phiên bản chứng từ', tags,
  description: 'Nội dung chứng từ (docRef) tại một phiên bản.',
  permission: 'documents:read', effect: 'read', idempotency: 'none',
  input: z.object({ docRef: docRefSchema, version: z.coerce.number().int().positive() }),
  output: versionOut,
  expose: { http: { method: 'GET', path: '/api/v1/document-versions/:version' }, mcp: false, ai: 'read' },
  handler: (ctx, q) => documents.version(ctx.data.tx, ctx.tenant.id, q.docRef, q.version),
});

const linkList = defineAction({
  id: 'core.document-link.list', title: 'Liên kết của chứng từ', tags,
  description: 'Chứng từ liên quan: liên kết đi ra (from = docRef) và đi vào (to = docRef), kèm vai trò.',
  permission: 'documents:read', effect: 'read', idempotency: 'none',
  input: z.object({ docRef: docRefSchema }),
  output: z.object({ docRef: z.string(), links: z.array(z.object({ from: z.string(), to: z.string(), role: z.enum(DOC_LINK_ROLES), createdBy: z.string(), createdAt: z.string() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/document-links' }, mcp: false, ai: 'read' },
  handler: async (ctx, q) => ({ docRef: q.docRef, links: await documents.links(ctx.data.tx, ctx.tenant.id, q.docRef) }),
});

const attachmentList = defineAction({
  id: 'core.document-attachment.list', title: 'Tệp đính kèm của chứng từ', tags,
  description: 'Tệp đang đính vào chứng từ (docRef); tải nội dung ở /api/v1/document-attachments/:id/file.',
  permission: 'documents:read', effect: 'read', idempotency: 'none',
  input: z.object({ docRef: docRefSchema }),
  output: z.object({ docRef: z.string(), files: z.array(attachmentOut) }),
  expose: { http: { method: 'GET', path: '/api/v1/document-attachments' }, mcp: false, ai: 'read' },
  handler: async (ctx, q) => ({ docRef: q.docRef, files: await documents.attachments(ctx.data.tx, ctx.tenant.id, q.docRef) }),
});

const attachmentAdd = defineAction({
  id: 'core.document-attachment.add', title: 'Đính tệp vào chứng từ', tags,
  description: 'Gửi tệp (nội dung base64, tối đa 15 MB) đính vào chứng từ. Cùng nội dung đã đính vào chứng từ này thì trả lại tệp cũ.',
  permission: 'documents:write', effect: 'write', idempotency: 'natural', sideEffects: ['documents'],
  input: z.object({
    docRef: docRefSchema,
    kind: z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/).default('other').describe('Loại tệp, vd contract-scan, invoice, quote'),
    fileName: z.string().trim().min(1).max(200),
    contentType: z.string().max(120).default('application/octet-stream'),
    dataBase64: z.string().min(1).describe('Nội dung tệp mã hoá base64'),
    note: z.string().max(500).optional(),
  }),
  output: attachmentOut.extend({ created: z.boolean() }),
  expose: { http: { method: 'POST', path: '/api/v1/document-attachments', status: 201 }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'document_attachment', objectId: (_input, output) => (output as { id?: string } | undefined)?.id },
  handler: (ctx, b) => documents.attach(ctx.data.tx, ctx.tenant.id, b.docRef, { fileName: b.fileName, contentType: b.contentType, data: Buffer.from(b.dataBase64, 'base64') }, { kind: b.kind, note: b.note }, ctx.actor.id),
});

const attachmentArchive = defineAction({
  id: 'core.document-attachment.archive', title: 'Gỡ tệp khỏi chứng từ', tags,
  description: 'Gỡ tệp đính kèm (ghi archived_at, không xoá cứng — STD-DATA-9). Gỡ lại tệp đã gỡ thì giữ nguyên.',
  permission: 'documents:write', effect: 'write', idempotency: 'natural', sideEffects: ['documents'],
  input: idParamSchema,
  output: attachmentOut.extend({ archivedAt: z.string() }),
  expose: { http: { method: 'POST', path: '/api/v1/document-attachments/:id/archive' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'document_attachment', objectId: (input) => input.id },
  handler: (ctx, q) => documents.archiveAttachment(ctx.data.tx, ctx.tenant.id, q.id, ctx.actor.id),
});

const signatureList = defineAction({
  id: 'core.document-signature.list', title: 'Chữ ký trên chứng từ', tags,
  description: 'Chữ ký theo vai còn hiệu lực của chứng từ (docRef), mới → cũ; valid = ký đúng phiên bản hiện tại (phiên bản mới thì chữ ký cũ hết hiệu lực).',
  permission: 'documents:read', effect: 'read', idempotency: 'none',
  input: z.object({ docRef: docRefSchema }),
  output: z.object({ docRef: z.string(), currentVersion: z.number(), signatures: z.array(z.object({ role: z.string(), version: z.number(), signer: z.string(), signerName: z.string(), signedAt: z.string(), valid: z.boolean() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/document-signatures' }, mcp: false, ai: 'read' },
  handler: async (ctx, q) => ({ docRef: q.docRef, currentVersion: await documents.currentVersion(ctx.data.tx, ctx.tenant.id, q.docRef), signatures: await documents.signatures(ctx.data.tx, ctx.tenant.id, q.docRef) }),
});

const STATUS = ['draft', 'pending', 'approved', 'in_progress', 'done', 'cancelled'] as const;
const businessDocOut = z.object({
  docRef: z.string(), module: z.string(), docType: z.string(), docNo: z.string(), docDate: z.string().nullable(), branchCode: z.string(),
  partnerRef: z.string(), partnerName: z.string(), title: z.string(), total: z.number().nullable().describe('null = người xem không có quyền xem giá (BL-13)'), statusRaw: z.string(), status: z.enum(STATUS), version: z.number(),
  meta: z.record(z.string(), z.unknown()), createdBy: z.string(), createdAt: z.string(), updatedAt: z.string(),
  approvedBy: z.string(), approvedAt: z.string().nullable(),
});
type BusinessDocRow = {
  doc_ref: string; module: string; doc_type: string; doc_no: string; doc_date: string | null; branch_code: string; work_branch_code: string | null; partner_ref: string; title: string;
  total: string; status_raw: string; status: (typeof STATUS)[number]; version: number; meta: unknown; created_by: string; created_at: unknown; updated_at: unknown;
  approved_by: string; approved_at: unknown;
};
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
const toBusinessDoc = (r: BusinessDocRow, names: Map<string, string>) => ({
  docRef: r.doc_ref, module: r.module, docType: r.doc_type, docNo: r.doc_no, docDate: r.doc_date, branchCode: r.branch_code, workBranchCode: r.work_branch_code, partnerRef: r.partner_ref,
  partnerName: names.get(r.partner_ref) ?? '',
  title: r.title, total: Number(r.total), statusRaw: r.status_raw, status: r.status, version: r.version, meta: (r.meta ?? {}) as Record<string, unknown>,
  createdBy: r.created_by, createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
  approvedBy: r.approved_by ?? '', approvedAt: r.approved_at ? iso(r.approved_at) : null,
});
/** Tên đối tượng theo mã (partner_ref là mã đối tượng hoặc dt_…). */
async function partnerNames(tx: Db, tenantId: string, refs: string[]): Promise<Map<string, string>> {
  const keys = [...new Set(refs.filter(Boolean))];
  if (!keys.length) return new Map();
  const rows = await tx.selectFrom('partners').select(['code', 'uid', 'name']).where('tenant_id', '=', tenantId)
    .where((eb) => eb.or([eb('code', 'in', keys), eb('uid', 'in', keys)])).execute();
  const m = new Map<string, string>();
  for (const p of rows) { m.set(p.code, p.name); if (p.uid) m.set(p.uid, p.name); }
  return m;
}
// [2026-12-23 09:50 PM Nguyễn Văn Thủy] BL-13 — HT18: người thiếu kho:stock-value-read (thủ kho) thấy chứng từ và số lượng dòng kho, không thấy
//   tổng tiền / tiền hàng / thuế / thành tiền dòng — che ở máy chủ bằng maskFields của lõi (Q-07, L3-C02) (đóng góp)
const TIEN_META = ['totalBeforeTax', 'totalTax', 'subtotal', 'taxTotal', 'refundNet', 'refundTax'];
const luatGia = (goc: string): Record<string, Permission> => {
  const g = perm('kho:stock-value-read');
  return Object.fromEntries([`${goc}.total`, `${goc}.meta.lines.*.amount`, ...TIEN_META.map((k) => `${goc}.meta.${k}`)].map((k) => [k, g]));
};
/** Che tiền theo quyền người gọi; `masked` = trường bị che (màn bỏ cột Tổng tiền, tệp xuất không có giá). */
const cheGia = <T extends object>(can: (p: Permission) => boolean, value: T, goc: string): T & { masked: string[] } => {
  const r = maskFields(value, luatGia(goc), { can });
  return { ...r.value, masked: r.masked };
};
const BD_COLS = ['doc_ref', 'module', 'doc_type', 'doc_no', sql<string>`doc_date::text`.as('doc_date'), 'branch_code', 'work_branch_code', 'partner_ref', 'title', 'total', 'status_raw', 'status',
  'version', 'meta', 'created_by', 'created_at', 'updated_at', 'approved_by', 'approved_at'] as const;

// [2026-12-07 03:00 AM Nguyễn Văn Thủy] VD — lọc loại: một loại, tiền tố (inventory.) hoặc nhiều loại cách nhau dấu phẩy (mở từ số việc dở của trang Quy trình) (đóng góp)
function locLoai<T extends { where: (...a: never[]) => T }>(base: T, docType: string): T {
  const b = base as unknown as { where: (c: string, op: string, v: unknown) => T };
  const list = docType.split(',').map((x) => x.trim()).filter(Boolean);
  if (list.length > 1) return b.where('doc_type', 'in', list);
  return docType.endsWith('.') ? b.where('doc_type', 'like', `${docType}%`) : b.where('doc_type', '=', docType);
}
// [2026-12-07 08:00 PM Nguyễn Văn Thủy] VD — HT18 tra theo MẶT HÀNG / LÔ / MÃ TÀI SẢN (docs/nghiep-vu/44 §8): tìm từ dữ liệu Item thật — dòng sổ kho
//   (→ phiếu nhập / xuất kho + chứng từ cha nối ledger tới cùng sự việc), nội dung chứng từ không qua kho (đơn đặt, hợp đồng, chính sách,
//   hoá đơn: ảnh chụp phiên bản hiện hành có dòng mang mã), phiếu tài sản có mã tài sản. Không suy quan hệ nguồn gốc từ việc cùng mã (đóng góp)
const itemInput = {
  // [2026-12-17 09:40 PM Nguyễn Văn Thủy] DM16-GON — lọc theo mục của cơ cấu tổ chức, gồm cả bên trong (mở từ DM16 Xem dữ liệu phát sinh) (đóng góp)
  coCau: khoaCoCau.optional().describe('u:mã đơn vị, w:mã phân kho hoặc d:mã bộ phận; gồm cả các mục bên trong'),
  item: z.string().trim().max(100).optional().describe('Mã hàng, mã vạch, tên hàng hoặc mã tài sản / CCDC'),
  lot: z.string().trim().max(64).optional().describe('Số lô'),
  // [2026-12-23 04:00 AM Nguyễn Văn Thủy] BL-25 — lọc theo người tham gia: người lập / người duyệt (tên hoặc user:<id>) (đóng góp)
  nguoi: z.string().trim().max(100).optional().describe('Người tham gia: tên (chứa chữ) hoặc user:<id> — người lập hoặc người duyệt'),
};
/** Người tham gia: tên chứa chữ (dữ liệu cũ ghi tên) hoặc mã user:<id> của người có tên khớp. Chỉ mục 0265. */
async function locNguoi(tx: Db, t: string, nguoi: string) {
  const like = `%${nguoi}%`;
  const ids = (await sql<{ id: string }>`SELECT id::text FROM users WHERE tenant_id = ${t} AND full_name ILIKE ${like} LIMIT 200`.execute(tx)).rows.map((r) => `user:${r.id}`);
  if (/^user:\d+$/.test(nguoi)) ids.push(nguoi);
  return sql<boolean>`(created_by ILIKE ${like} OR approved_by ILIKE ${like} OR created_by = ANY(${ids}::text[]) OR approved_by = ANY(${ids}::text[]))`;
}
// [2026-12-19 11:23 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-14: lọc nơi nhận của phiếu chuyển (kho: meta.toBranch, tiền: meta.toBranchCode)
const noiNhan = (code: string) => sql<boolean>`(meta->>'toBranch' = ${code} OR meta->>'toBranchCode' = ${code})`;
async function itemRefs(tx: Db, t: string, q: { item?: string; lot?: string; from?: string; to?: string }): Promise<{ refs: string[]; skus: string[] } | null> {
  const item = q.item?.trim() || '';
  const lot = q.lot?.trim() || null;
  if (!item && !lot) return null;
  let skus: string[] = [];
  if (item) {
    skus = (await sql<{ sku: string }>`SELECT sku FROM products WHERE tenant_id = ${t} AND (sku = ${item} OR barcode = ${item})`.execute(tx)).rows.map((r) => r.sku);
    if (!skus.length) skus = (await sql<{ sku: string }>`SELECT sku FROM products WHERE tenant_id = ${t} AND name ILIKE ${`%${item}%`} ORDER BY sku LIMIT 50`.execute(tx)).rows.map((r) => r.sku);
    if (!skus.length) skus = [item];
  }
  const from = q.from ?? null;
  const to = q.to ?? null;
  const rows = (await sql<{ ref: string }>`
    WITH mv AS (
      SELECT DISTINCT e.doc_key, (m.qty > 0) AS vao FROM inventory_movements m JOIN accounting_events e ON e.id = m.event_id
       WHERE m.tenant_id = ${t} AND (${skus.length === 0} OR m.sku = ANY(${skus}::text[]))
         AND (${from}::date IS NULL OR m.doc_date >= ${from}::date) AND (${to}::date IS NULL OR m.doc_date <= ${to}::date)
         AND (${lot}::text IS NULL OR EXISTS (SELECT 1 FROM inventory_lot_moves lm JOIN item_lots il ON il.id = lm.lot_id WHERE lm.movement_id = m.id AND il.lot_no = ${lot}))
    )
    SELECT 'kho.' || CASE WHEN vao THEN 'nhap' ELSE 'xuat' END || ':' || doc_key AS ref FROM mv
    UNION SELECT l.from_ref FROM document_links l JOIN mv ON l.to_ref = 'ledger.event:' || mv.doc_key WHERE l.tenant_id = ${t} AND l.role = 'ledger'
    UNION SELECT b.doc_ref FROM business_documents b JOIN document_versions v ON v.tenant_id = b.tenant_id AND v.doc_ref = b.doc_ref AND v.version = b.version
     WHERE b.tenant_id = ${t} AND ${lot}::text IS NULL AND b.doc_type NOT LIKE 'stock.%'
       AND (${from}::date IS NULL OR b.doc_date >= ${from}::date) AND (${to}::date IS NULL OR b.doc_date <= ${to}::date)
       AND (EXISTS (SELECT 1 FROM jsonb_path_query(v.snapshot, 'lax $.**.sku') x(s) WHERE x.s #>> '{}' = ANY(${skus}::text[]))
            OR (b.meta->'assets') ? ${item})
    LIMIT 5000`.execute(tx)).rows;
  return { refs: rows.map((r) => r.ref), skus };
}
const businessDocList = defineAction({
  id: 'core.business-document.list', title: 'Sổ chứng từ chung', tags,
  description: 'Mọi chứng từ nghiệp vụ (đơn đặt, phiếu nhập, chuyển kho, đề nghị thanh toán…) ở một chỗ, theo trạng thái chuẩn draft / pending / approved / done / cancelled. Mới → cũ.',
  permission: 'documents:read', effect: 'read', idempotency: 'none',
  input: z.object({
    docType: z.string().max(600).optional().describe('Loại chứng từ, vd purchase.order, inventory.receipt, pricing.policy; hoặc tiền tố inventory.'),
    status: z.enum(STATUS).optional(), branchCode: z.string().max(60).optional(),
    toBranchCode: z.string().max(60).optional().describe('Nơi nhận của phiếu chuyển kho / chuyển tiền'),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    q: z.string().max(100).optional().describe('Tìm theo số chứng từ hoặc đối tượng'),
    ...itemInput,
    limit: z.coerce.number().int().min(1).max(1000).default(200),
  }),
  output: z.object({ items: z.array(businessDocOut), counts: z.record(z.string(), z.number()), itemSkus: z.array(z.string()).optional(), masked: z.array(z.string()).optional().describe('Trường bị che vì thiếu quyền xem giá (BL-13)') }),
  expose: { http: { method: 'GET', path: '/api/v1/business-documents' }, mcp: false, ai: 'read' },
  handler: async (ctx, q) => {
    let base = ctx.data.tx.selectFrom('business_documents').where('tenant_id', '=', ctx.tenant.id);
    if (q.docType) base = locLoai(base, q.docType);
    if (q.branchCode) base = base.where('branch_code', '=', q.branchCode);
    if (q.toBranchCode) base = base.where(noiNhan(q.toBranchCode));
    if (q.coCau) { const p = await phamViCoCau(ctx.data.tx as unknown as Db, ctx.tenant.id, q.coCau); base = base.where(sql<boolean>`${sql.ref(p.cot)} = ANY(${p.uids}::text[])`); }
    if (q.from) base = base.where('doc_date', '>=', q.from);
    if (q.to) base = base.where('doc_date', '<=', q.to);
    if (q.q) { const like = `%${q.q.trim()}%`; base = base.where((eb) => eb.or([eb('doc_no', 'ilike', like), eb('partner_ref', 'ilike', like)])); }
    if (q.nguoi) base = base.where(await locNguoi(ctx.data.tx as unknown as Db, ctx.tenant.id, q.nguoi));
    const it = await itemRefs(ctx.data.tx, ctx.tenant.id, q);
    if (it) base = base.where(sql<boolean>`doc_ref = ANY(${it.refs}::text[])`);
    const counts = await base.select(['status', sql<string>`count(*)`.as('n')]).groupBy('status').execute();
    const rows = await (q.status ? base.where('status', '=', q.status) : base).select([...BD_COLS])
      .orderBy('doc_date', 'desc').orderBy('id', 'desc').limit(q.limit).execute();
    const list = rows as unknown as BusinessDocRow[];
    const names = await partnerNames(ctx.data.tx, ctx.tenant.id, list.map((r) => r.partner_ref));
    return cheGia((p) => ctx.can(p), { items: list.map((r) => toBusinessDoc(r, names)), counts: Object.fromEntries(counts.map((c) => [c.status, Number(c.n)])), ...(it ? { itemSkus: it.skus } : {}) }, 'items.*');
  },
});

// [2026-12-07 03:00 AM Nguyễn Văn Thủy] VD — bước 5 lộ trình: số việc dở trên trang Quy trình của từng nhóm, đếm thẳng từ sổ chứng từ chung theo trạng thái (đóng góp)
const OPEN_STATUS = ['draft', 'pending', 'approved', 'in_progress'] as const;
const ASSET_KIND = new Set(['fixed_asset', 'tool']);
const businessDocCounts = defineAction({
  id: 'core.business-document.counts', title: 'Số chứng từ đang dở theo loại', tags,
  description: 'Số chứng từ chưa xong (nháp, chờ duyệt, đã duyệt, đang thực hiện) của từng loại — cho trang Quy trình. Loại `asset.*@tool` / `@fixed_asset` chỉ đếm phiếu tài sản có dòng thuộc loại tài sản đó. '
    + 'Kèm các chi nhánh có tài sản đang dùng mà kỳ trước chưa tính khấu hao / phân bổ.',
  permission: 'documents:read', effect: 'read', idempotency: 'none',
  input: z.object({
    docTypes: z.string().max(2000).describe('Các loại cách nhau dấu phẩy, vd finance.receipt,finance.cash_payment,asset.increase@tool'),
    branchCode: z.string().max(60).optional(),
    depreciation: z.enum(['0', '1']).default('0').describe('1 = kèm kiểm tra khấu hao / phân bổ kỳ trước'),
  }),
  output: z.object({
    counts: z.record(z.string(), z.record(z.string(), z.number())),
    depreciation: z.object({ period: z.string(), missing: z.array(z.object({ branchCode: z.string(), branchName: z.string(), assets: z.number() })) }).nullable(),
  }),
  expose: { http: { method: 'GET', path: '/api/v1/business-documents/counts' }, mcp: false, ai: 'read' },
  handler: async (ctx, q) => {
    const t = ctx.tenant.id;
    const keys = [...new Set(q.docTypes.split(',').map((s) => s.trim()).filter((s) => /^[a-z_]+\.[a-z_]+(@[a-z_]+)?$/.test(s)))].slice(0, 60);
    const counts: Record<string, Record<string, number>> = Object.fromEntries(keys.map((k) => [k, {}]));
    const plain = keys.filter((k) => !k.includes('@'));
    if (plain.length) {
      let qb = ctx.data.tx.selectFrom('business_documents').select(['doc_type', 'status', sql<string>`count(*)`.as('n')])
        .where('tenant_id', '=', t).where('doc_type', 'in', plain).where('status', 'in', [...OPEN_STATUS]);
      if (q.branchCode) qb = qb.where('branch_code', '=', q.branchCode);
      for (const r of await qb.groupBy(['doc_type', 'status']).execute()) counts[r.doc_type]![r.status] = Number(r.n);
    }
    // Phiếu tài sản dùng chung loại asset.* cho TSCĐ và CCDC: tách theo loại tài sản của các dòng (asset_events.doc_ref → assets.kind).
    for (const k of keys.filter((x) => x.includes('@'))) {
      const [docType, kind] = k.split('@') as [string, string];
      if (!ASSET_KIND.has(kind)) continue;
      const rows = (await sql<{ status: string; n: string }>`
        SELECT bd.status, count(*) AS n FROM business_documents bd
         WHERE bd.tenant_id = ${t} AND bd.doc_type = ${docType} AND bd.status = ANY(${[...OPEN_STATUS]}::text[])
           ${q.branchCode ? sql`AND bd.branch_code = ${q.branchCode}` : sql``}
           AND EXISTS (SELECT 1 FROM asset_events e JOIN assets a ON a.id = e.asset_id
                        WHERE e.tenant_id = ${t} AND e.doc_ref = bd.doc_ref AND a.kind = ${kind})
         GROUP BY bd.status`.execute(ctx.data.tx)).rows;
      for (const r of rows) counts[k]![r.status] = Number(r.n);
    }
    let depreciation: { period: string; missing: { branchCode: string; branchName: string; assets: number }[] } | null = null;
    if (q.depreciation === '1') {
      // Kỳ trước (tháng trước tháng hiện tại): chi nhánh có tài sản đang dùng đã bắt đầu trích mà chưa có chứng từ khấu hao kỳ đó (depreciation:<chi nhánh>:<YYYY-MM>).
      const rows = (await sql<{ period: string; code: string; name: string; n: string }>`
        WITH p AS (SELECT to_char(date_trunc('month', now()) - interval '1 month', 'YYYY-MM') AS ky, (date_trunc('month', now()) - interval '1 day')::date AS cuoi)
        SELECT p.ky AS period, b.code, b.name, count(a.id) AS n
          FROM p, branches b JOIN assets a ON a.tenant_id = b.tenant_id AND a.branch_id = b.id AND a.status = 'in_use'
         WHERE b.tenant_id = ${t} AND a.start_date <= p.cuoi ${q.branchCode ? sql`AND b.code = ${q.branchCode}` : sql``}
           AND NOT EXISTS (SELECT 1 FROM accounting_events ev WHERE ev.tenant_id = b.tenant_id AND ev.doc_key = 'depreciation:' || b.code || ':' || p.ky AND ev.status <> 'cancelled')
         GROUP BY p.ky, b.code, b.name ORDER BY b.code`.execute(ctx.data.tx)).rows;
      const period = rows[0]?.period ?? (await sql<{ ky: string }>`SELECT to_char(date_trunc('month', now()) - interval '1 month', 'YYYY-MM') AS ky`.execute(ctx.data.tx)).rows[0]!.ky;
      depreciation = { period, missing: rows.map((r) => ({ branchCode: r.code, branchName: r.name, assets: Number(r.n) })) };
    }
    return { counts, depreciation };
  },
});

// [2026-11-19 10:46 AM Võ Hoàng] NT-BH-033 — tên loại của định danh chứng từ bán (pos / phieu-ban / voucher / loyalty)
const SALES_REF_TEXT: [string, string][] = [
  ['pos.order:', 'Đơn bán máy POS'], ['pos.return:', 'Phiếu trả hàng máy POS'], ['phieu-ban.order:', 'Đơn đặt hàng bán'],
  ['phieu-ban.doc:', 'Phiếu bán / trả hàng'], ['voucher.campaign:', 'Chiến dịch voucher'], ['loyalty.program:', 'Chương trình tích điểm'],
];

/** Tên dễ đọc cho phía bên kia của mỗi liên kết: chứng từ (loại + số), chính sách (mã + tên), lô (mã hàng · lô · HSD), sự việc kế toán (số), kỳ hợp đồng. */
async function labelLinks(tx: Db, tenantId: string, self: string, links: Awaited<ReturnType<typeof documents.links>>) {
  const other = (l: (typeof links)[number]) => (l.from === self ? l.to : l.from);
  const refs = [...new Set(links.map(other))];
  const idsOf = (prefix: string) => refs.filter((r) => r.startsWith(prefix)).map((r) => r.slice(prefix.length)).filter((x) => /^\d+$/.test(x));
  const label = new Map<string, string>();
  const docs = await tx.selectFrom('business_documents').select(['doc_ref', 'title', 'doc_no']).where('tenant_id', '=', tenantId).where('doc_ref', 'in', refs.length ? refs : ['-']).execute();
  for (const d of docs) label.set(d.doc_ref, `${d.title} ${d.doc_no}`.trim());
  const pol = idsOf('mua-hang.policy:');
  if (pol.length) for (const p of (await sql<{ id: string; code: string; name: string }>`SELECT id::text, code, name FROM purchase_policies WHERE tenant_id = ${tenantId} AND id = ANY(${pol}::bigint[])`.execute(tx)).rows) label.set(`mua-hang.policy:${p.id}`, `Chính sách ${p.code} — ${p.name}`);
  const lots = idsOf('kho.lot:');
  if (lots.length) for (const x of (await sql<{ id: string; sku: string; lot_no: string; exp: string | null }>`SELECT id::text, sku, lot_no, exp_date::text AS exp FROM item_lots WHERE tenant_id = ${tenantId} AND id = ANY(${lots}::bigint[])`.execute(tx)).rows) label.set(`kho.lot:${x.id}`, `Lô ${x.lot_no} · ${x.sku}${x.exp ? ` · HSD ${x.exp}` : ''}`);
  const sch = idsOf('hop-dong.schedule:');
  if (sch.length) for (const x of (await sql<{ id: string; contract_code: string; seq: number }>`SELECT id::text, contract_code, seq FROM contract_schedules WHERE tenant_id = ${tenantId} AND id = ANY(${sch}::bigint[])`.execute(tx)).rows) label.set(`hop-dong.schedule:${x.id}`, `Hợp đồng ${x.contract_code} — kỳ ${x.seq}`);
  const keys = refs.filter((r) => r.startsWith('ledger.event:')).map((r) => r.slice('ledger.event:'.length));
  if (keys.length) for (const e of (await sql<{ doc_key: string; doc_no: string | null; doc_type: string }>`SELECT doc_key, doc_no, doc_type FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ANY(${keys}::text[])`.execute(tx)).rows) label.set(`ledger.event:${e.doc_key}`, `Chứng từ kế toán ${e.doc_no ?? e.doc_key} (${e.doc_type})`);
  // [2026-11-19 10:46 AM Võ Hoàng] NT-BH-033 — chứng từ bán chưa có trong sổ (module chưa cài / chưa nạp): tên loại + mã thay cho định danh thô
  for (const r of refs) {
    if (label.has(r)) continue;
    const name = SALES_REF_TEXT.find(([p]) => r.startsWith(p));
    if (name) label.set(r, `${name[1]} ${r.slice(name[0].length)}`);
  }
  const docSet = new Set(docs.map((d) => d.doc_ref));
  return links.map((l) => ({ ...l, label: label.get(other(l)) ?? other(l), openable: docSet.has(other(l)) }));
}

// [2026-12-19 11:23 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-14: sự việc kế toán của chứng từ (để mở bút toán) và phiên bản đã ghim của liên kết settles / adjusts (0258)
/** Sự việc kế toán của chứng từ: liên kết `ledger` đi ra, và chính sự việc có khoá = meta.docKey. */
async function suViecCua(tx: Db, t: string, docRef: string, docKey: string | null) {
  return (await sql<{ id: string; docKey: string; docNo: string | null; docType: string; docDate: string; status: string; version: number; leg: string | null }>`
    SELECT e.id::text, e.doc_key AS "docKey", e.doc_no AS "docNo", e.doc_type AS "docType", e.doc_date::text AS "docDate", e.status, e.version, e.payload->>'leg' AS leg
      FROM accounting_events e
     WHERE e.tenant_id = ${t} AND (e.doc_key = ${docKey} OR e.doc_key IN (
       SELECT substr(l.to_ref, ${'ledger.event:'.length + 1}::int) FROM document_links l
        WHERE l.tenant_id = ${t} AND l.from_ref = ${docRef} AND l.role = 'ledger' AND l.to_ref LIKE 'ledger.event:%'))
     ORDER BY e.doc_date, e.id`.execute(tx)).rows;
}
/** Liên kết có ghim phiên bản: đích ở phiên bản nào lúc nối, nay ở phiên bản nào. */
async function phienBanGhim(tx: Db, t: string, docRef: string) {
  return (await sql<{ to: string; role: string; version: number; current: number | null }>`
    SELECT l.to_ref AS "to", l.role, l.to_version AS version, COALESCE(e.version, b.version) AS current
      FROM document_links l
      LEFT JOIN accounting_events e ON e.tenant_id = l.tenant_id AND l.to_ref LIKE 'ledger.event:%' AND e.doc_key = substr(l.to_ref, ${'ledger.event:'.length + 1}::int)
      LEFT JOIN business_documents b ON b.tenant_id = l.tenant_id AND b.doc_ref = l.to_ref
     WHERE l.tenant_id = ${t} AND l.from_ref = ${docRef} AND l.to_version IS NOT NULL
     ORDER BY l.id`.execute(tx)).rows;
}

const businessDocGet = defineAction({
  id: 'core.business-document.get', title: 'Một chứng từ (sổ chứng từ chung)', tags,
  description: 'Đầu phiếu của chứng từ (docRef) kèm các phiên bản, chứng từ liên quan (lập từ, sự việc kế toán sinh ra…) và tệp đính kèm.',
  permission: 'documents:read', effect: 'read', idempotency: 'none',
  input: z.object({ docRef: docRefSchema }),
  output: z.object({
    document: businessDocOut, versions: z.array(versionOut),
    links: z.array(z.object({ from: z.string(), to: z.string(), role: z.enum(DOC_LINK_ROLES), createdBy: z.string(), createdAt: z.string(),
      label: z.string().describe('Tên dễ đọc của chứng từ / đối tượng phía bên kia'), openable: z.boolean().describe('Có trong sổ chứng từ chung (mở được)') })),
    files: z.array(attachmentOut),
    events: z.array(z.object({ id: z.string(), docKey: z.string(), docNo: z.string().nullable(), docType: z.string(), docDate: z.string(), status: z.string(), version: z.number(),
      leg: z.string().nullable().describe('Phiếu chuyển: out = đầu xuất, in = đầu nhận') }))
      .describe('Sự việc kế toán của chứng từ; bút toán đọc ở GET /api/v1/documents/:id'),
    pinned: z.array(z.object({ to: z.string(), role: z.string(), version: z.number(), current: z.number().nullable() }))
      .describe('Phiên bản của chứng từ đích lúc nối (settles / adjusts) và phiên bản hiện hành'),
    masked: z.array(z.string()).optional().describe('Trường bị che vì thiếu quyền xem giá (BL-13)'),
  }),
  expose: { http: { method: 'GET', path: '/api/v1/business-documents/detail' }, mcp: false, ai: 'read' },
  handler: async (ctx, q) => {
    const tx = ctx.data.tx;
    const r = await tx.selectFrom('business_documents').select([...BD_COLS]).where('tenant_id', '=', ctx.tenant.id).where('doc_ref', '=', q.docRef).executeTakeFirst();
    if (!r) throw Errors.notFound(`chứng từ ${q.docRef}`);
    return cheGia((p) => ctx.can(p), {
      document: toBusinessDoc(r as unknown as BusinessDocRow, await partnerNames(tx, ctx.tenant.id, [(r as unknown as BusinessDocRow).partner_ref])),
      versions: await documents.versions(tx, ctx.tenant.id, q.docRef),
      links: await labelLinks(tx, ctx.tenant.id, q.docRef, await documents.links(tx, ctx.tenant.id, q.docRef)),
      files: await documents.attachments(tx, ctx.tenant.id, q.docRef),
      events: await suViecCua(tx, ctx.tenant.id, q.docRef, typeof (r.meta as { docKey?: unknown } | null)?.docKey === 'string' ? String((r.meta as { docKey: string }).docKey) : null),
      pinned: await phienBanGhim(tx, ctx.tenant.id, q.docRef),
    }, 'document');
  },
});

// [2026-12-06 10:00 PM Nguyễn Văn Thủy] VD — HÀNH TRÌNH CHỨNG TỪ: chứng từ trong bộ lọc + mọi chứng từ cha / con nối với nó, thành cây cha – con (docs/nghiep-vu/41 §7) (đóng góp)
/**
 * Cạnh cha → con suy từ document_links (con là phía `from` của liên kết):
 *   source / attachesTo / settles / adjusts / replaces / reverses / applies: chứng từ bị trỏ tới là CHA (đơn đặt → phiếu nhập; hoá đơn → phiếu chi trả cho nó).
 *   ledger: chứng từ trỏ tới sự việc kế toán của một chứng từ khác (meta.docKey) là CHA của chứng từ đó (Thanh toán NCC → Giấy báo nợ).
 *   Đích là sự việc kế toán `ledger.event:<k>` → quy về chứng từ sở hữu sự việc đó (meta.docKey = k, không có thì chứng từ nối ledger tới k).
 * Không theo liên kết `applies` từ chứng từ cha xuống mọi chứng từ áp dụng (hợp đồng có hàng trăm phiếu) trừ khi chính cha nằm trong bộ lọc.
 */
const JOURNEY_MAX = 2000;
const businessDocJourney = defineAction({
  id: 'core.business-document.journey', title: 'Hành trình chứng từ', tags,
  description: 'Chứng từ trong bộ lọc kèm mọi chứng từ cha / con nối với nó (lập từ, sinh ra, thanh toán cho, đính kèm, điều chỉnh, áp hợp đồng), trả nút + cạnh cha → con để vẽ cây.',
  permission: 'documents:read', effect: 'read', idempotency: 'none',
  input: z.object({
    docType: z.string().max(600).optional(), status: z.enum(STATUS).optional(), branchCode: z.string().max(60).optional(), toBranchCode: z.string().max(60).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    q: z.string().max(100).optional(), docRef: docRefSchema.optional().describe('Chỉ hành trình của một chứng từ'), ...itemInput,
    limit: z.coerce.number().int().min(1).max(1000).default(300),
  }),
  output: z.object({
    items: z.array(businessDocOut),
    edges: z.array(z.object({ parent: z.string(), child: z.string(), role: z.string() })),
    seeds: z.array(z.string()), truncated: z.boolean(), itemSkus: z.array(z.string()).optional(), masked: z.array(z.string()).optional().describe('Trường bị che vì thiếu quyền xem giá (BL-13)'),
  }),
  expose: { http: { method: 'GET', path: '/api/v1/business-documents/journey' }, mcp: false, ai: 'read' },
  handler: async (ctx, q) => {
    const tx = ctx.data.tx;
    const t = ctx.tenant.id;
    let base = tx.selectFrom('business_documents').where('tenant_id', '=', t);
    if (q.docRef) base = base.where('doc_ref', '=', q.docRef);
    else {
      if (q.docType) base = locLoai(base, q.docType);
      if (q.branchCode) base = base.where('branch_code', '=', q.branchCode);
      if (q.toBranchCode) base = base.where(noiNhan(q.toBranchCode));
      if (q.coCau) { const p = await phamViCoCau(tx as unknown as Db, t, q.coCau); base = base.where(sql<boolean>`${sql.ref(p.cot)} = ANY(${p.uids}::text[])`); }
      if (q.from) base = base.where('doc_date', '>=', q.from);
      if (q.to) base = base.where('doc_date', '<=', q.to);
      if (q.status) base = base.where('status', '=', q.status);
      if (q.q) { const like = `%${q.q.trim()}%`; base = base.where((eb) => eb.or([eb('doc_no', 'ilike', like), eb('partner_ref', 'ilike', like)])); }
      if (q.nguoi) base = base.where(await locNguoi(tx as unknown as Db, t, q.nguoi));
    }
    const it = q.docRef ? null : await itemRefs(tx, t, q);
    if (it) base = base.where(sql<boolean>`doc_ref = ANY(${it.refs}::text[])`);
    const seedRows = (await base.select([...BD_COLS]).orderBy('doc_date', 'desc').orderBy('id', 'desc').limit(q.limit).execute()) as unknown as BusinessDocRow[];
    const known = new Map(seedRows.map((r) => [r.doc_ref, r]));
    const seeds = new Set(known.keys());
    const links = new Map<string, { from: string; to: string; role: string }>();
    const evKey = (r: BusinessDocRow) => (typeof (r.meta as Record<string, unknown> | null)?.docKey === 'string' ? String((r.meta as Record<string, unknown>).docKey) : null);
    let frontier = [...known.keys()];
    let truncated = false;
    for (let depth = 0; depth < 8 && frontier.length; depth++) {
      const keys = new Set(frontier.map((ref) => evKey(known.get(ref)!)).filter((k): k is string => Boolean(k)));
      const l1 = await tx.selectFrom('document_links').select(['from_ref', 'to_ref', 'role']).where('tenant_id', '=', t)
        .where((eb) => eb.or([eb('from_ref', 'in', frontier), eb('to_ref', 'in', frontier)])).execute();
      for (const l of l1) if (l.to_ref.startsWith('ledger.event:')) keys.add(l.to_ref.slice('ledger.event:'.length));
      const evRefs = [...keys].map((k) => `ledger.event:${k}`);
      const l2 = evRefs.length ? await tx.selectFrom('document_links').select(['from_ref', 'to_ref', 'role']).where('tenant_id', '=', t).where('to_ref', 'in', evRefs).execute() : [];
      const natives = keys.size ? ((await tx.selectFrom('business_documents').select([...BD_COLS]).where('tenant_id', '=', t)
        .where(sql<boolean>`meta->>'docKey' = ANY(${[...keys]}::text[])`).execute()) as unknown as BusinessDocRow[]) : [];
      const front = new Set(frontier);
      const want = new Set<string>();
      for (const l of [...l1, ...l2]) {
        links.set(`${l.from_ref}|${l.to_ref}|${l.role}`, { from: l.from_ref, to: l.to_ref, role: l.role });
        // Không đi từ cha (ngoài bộ lọc) xuống mọi chứng từ áp dụng nó.
        if (l.role === 'applies' && front.has(l.to_ref) && !seeds.has(l.to_ref)) continue;
        for (const ref of [l.from_ref, l.to_ref]) if (!ref.startsWith('ledger.event:') && !known.has(ref)) want.add(ref);
      }
      for (const n of natives) if (!known.has(n.doc_ref)) { known.set(n.doc_ref, n); want.delete(n.doc_ref); }
      const fresh = natives.filter((n) => !front.has(n.doc_ref)).map((n) => n.doc_ref);
      const wantList = [...want].slice(0, Math.max(0, JOURNEY_MAX - known.size));
      if (wantList.length < want.size) truncated = true;
      if (wantList.length) {
        const rows = (await tx.selectFrom('business_documents').select([...BD_COLS]).where('tenant_id', '=', t).where('doc_ref', 'in', wantList).execute()) as unknown as BusinessDocRow[];
        for (const r of rows) { known.set(r.doc_ref, r); fresh.push(r.doc_ref); }
      }
      frontier = [...new Set(fresh)].filter((r) => !front.has(r));
      if (known.size >= JOURNEY_MAX) { truncated = truncated || frontier.length > 0; break; }
    }
    // Chủ của sự việc kế toán: chứng từ có meta.docKey; không có thì chứng từ nối ledger tới sự việc đó.
    const nativeOf = new Map<string, string[]>();
    for (const r of known.values()) { const k = evKey(r); if (k) nativeOf.set(k, [...(nativeOf.get(k) ?? []), r.doc_ref]); }
    const ledgerOf = new Map<string, string[]>();
    for (const l of links.values()) if (l.role === 'ledger' && known.has(l.from)) {
      const k = l.to.slice('ledger.event:'.length);
      ledgerOf.set(k, [...(ledgerOf.get(k) ?? []), l.from]);
    }
    const edges = new Map<string, { parent: string; child: string; role: string }>();
    const add = (parent: string, child: string, role: string) => {
      if (parent !== child && known.has(parent) && known.has(child)) edges.set(`${parent}|${child}`, edges.get(`${parent}|${child}`) ?? { parent, child, role });
    };
    // Chứng từ vừa "sinh" sự việc kế toán X (ledger) vừa "lập từ" chính X (source) — vd. ghi tăng tài sản hạch toán kèm phiếu kế toán
    // cùng số: chỉ giữ cạnh ledger, bỏ cạnh ngược để không vòng.
    const ownLedger = new Set([...links.values()].filter((l) => l.role === 'ledger').map((l) => `${l.from}|${l.to}`));
    for (const l of links.values()) {
      if (l.role === 'uses') continue;
      if (l.role !== 'ledger' && ownLedger.has(`${l.from}|${l.to}`)) continue;
      if (l.role === 'ledger') { for (const n of nativeOf.get(l.to.slice('ledger.event:'.length)) ?? []) add(l.from, n, 'ledger'); continue; }
      const targets = l.to.startsWith('ledger.event:')
        ? (nativeOf.get(l.to.slice('ledger.event:'.length)) ?? ledgerOf.get(l.to.slice('ledger.event:'.length)) ?? []) : [l.to];
      for (const p of targets) add(p, l.from, l.role);
    }
    const list = [...known.values()];
    const names = await partnerNames(tx, t, list.map((r) => r.partner_ref));
    return cheGia((p) => ctx.can(p), { items: list.map((r) => toBusinessDoc(r, names)), edges: [...edges.values()], seeds: [...seeds], truncated, ...(it ? { itemSkus: it.skus } : {}) }, 'items.*');
  },
});

export const docRefActions = [versionList, versionGet, linkList, attachmentList, attachmentAdd, attachmentArchive, signatureList, businessDocList, businessDocCounts, businessDocGet, businessDocJourney];

export async function docRefRoutes(app: FastifyInstance): Promise<void> {
  mountActions(app, docRefActions);
  app.withTypeProvider<ZodTypeProvider>().get('/api/v1/document-attachments/:id/file', {
    preHandler: requirePermission('documents:read'),
    schema: { tags, summary: 'Tải nội dung tệp đính kèm (kiểm sha256 trước khi trả)', params: idParamSchema },
    handler: async (req, reply) => {
      const f = await documents.readAttachment(db, authOf(req).tenantId, req.params.id);
      return reply
        .header('content-type', f.contentType)
        .header('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(f.fileName)}`)
        .header('x-content-sha256', f.sha256 ?? '')
        .send(f.data);
    },
  });
}
