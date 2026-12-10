// @bizcity-layer D modules/mua-hang
// [2026-11-01 12:47 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — đính kèm NCC / chứng từ / chính sách / hoá đơn đi qua đính kèm chung (documents.attachments, 0046); gỡ = lưu trữ
/**
 * NHÀ CUNG CẤP — mọi việc mua hàng đi từ NCC:
 *   supplierList     mỗi NCC một dòng: nợ (331 theo sổ), quá hạn / sắp đến hạn, hạn mức đã dùng, điều khoản, số chính sách,
 *                    hợp đồng còn hiệu lực đến ngày, lần nhập gần nhất, mua tháng này, số chứng từ, số tệp đính kèm
 *   supplierProfile  hồ sơ một NCC: thông tin danh mục + các con số trên + mua theo tháng + nhật ký thay đổi của NCC
 *   attachments      tệp đính kèm (hợp đồng, CO, CQ, báo giá, chứng từ…) — đính kèm chung documents.attachments (0046), docRef
 *                    mua-hang.<partner|document|policy|invoice>:<mã>; gỡ tệp = lưu trữ, không xoá cứng
 */
import { sql } from 'kysely';
import { creditStatus, findPolicy, orderProgress, termFromRule, termText } from '@bizcity/mua-hang-domain';
import { unitsForOrders } from './gia-mua.js';
import { toNumber, type Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { documents } from '../../core/documents.js';
import { openDueOf, type Ctx } from './analysis.js';
import { readLog } from './log.js';
import { purchaseContractTypes } from './hop-dong.js';

const today = () => new Date().toISOString().slice(0, 10);
const plus = (d: string, n: number) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

export interface SupplierRow {
  code: string; name: string; taxCode: string | null; groupCode: string | null; phone: string | null; address: string | null; isActive: boolean;
  /** Người tạo, ngày giờ tạo NCC. */
  createdBy: string; createdAt: string | null;
  /** advance: tiền đã ứng / trả trước NCC chưa đối trừ vào hoá đơn (bên Nợ 331 còn lại) — đã trừ trong debt, KHÔNG trừ trong overdue. */
  debt: number; overdue: number; dueSoon: number; advance: number; creditLimit: number | null; creditUsed: number; creditPolicy?: string;
  /** Đơn vị cha / đơn vị gốc của nhóm (cha – con 0132); hạn mức dùng chung của cả nhóm thì creditPool = mã đơn vị mẹ khai hạn mức. */
  parentCode: string | null; rootCode: string; creditPool?: string;
  term: string; policies: number; items: number; contractTo?: string; contractNo?: string; lastReceipt?: string; monthPurchase: number; documents: number; attachments: number; openOrders: number;
}

/** scope = 'active': NCC có chính sách / chứng từ / công nợ 331; 'all': mọi đối tượng loại nhà cung cấp. */
export async function supplierList(trx: Db, tenantId: string, ctx: Ctx, scope: 'active' | 'all' = 'active', asOf = today()): Promise<SupplierRow[]> {
  const debts = await trx.selectFrom('debt_items as i').innerJoin('partners as p', 'p.id', 'i.partner_id')
    .select(['p.code',
      sql<string>`SUM(CASE WHEN i.side = 'credit' THEN i.amount - i.settled_amount ELSE -(i.amount - i.settled_amount) END)`.as('debt'),
      sql<string>`SUM(CASE WHEN i.side = 'debit' THEN i.amount - i.settled_amount ELSE 0 END)`.as('advance')])
    .where('i.tenant_id', '=', tenantId).where('i.account_code', 'like', '331%').groupBy('p.code').execute();
  const debtOf = new Map(debts.map((d) => [d.code, d]));
  // Quá hạn / sắp đến hạn theo hạn thật (lịch trả từng đợt, công nợ cố định không có hạn) — như Công nợ đến hạn (MH05).
  const soonTo = plus(asOf, ctx.settings.warnDays ?? 3);
  const dueBy = new Map<string, { overdue: number; dueSoon: number }>();
  for (const x of await openDueOf(trx, tenantId, ctx.docs, asOf)) {
    const cur = dueBy.get(x.partnerCode) ?? { overdue: 0, dueSoon: 0 };
    if (x.dueDate && x.dueDate < asOf) cur.overdue += x.remaining;
    else if (x.dueDate && x.dueDate <= soonTo) cur.dueSoon += x.remaining;
    dueBy.set(x.partnerCode, cur);
  }
  const itemRows = await trx.selectFrom('supplier_products').select(['partner_code', sql<string>`COUNT(DISTINCT sku)`.as('n')]).where('tenant_id', '=', tenantId).where('is_active', '=', true).where('partner_code', 'is not', null).groupBy('partner_code').execute();
  const itemsOf = new Map(itemRows.map((r) => [r.partner_code!, toNumber(r.n)]));
  const atts = await trx.selectFrom('document_attachments').select(['doc_ref', sql<string>`COUNT(*)`.as('n')]).where('tenant_id', '=', tenantId).where('doc_ref', 'like', 'mua-hang.partner:%').where('archived_at', 'is', null).groupBy('doc_ref').execute();
  const attOf = new Map(atts.map((a) => [a.doc_ref.slice('mua-hang.partner:'.length), toNumber(a.n)]));
  const active = new Set<string>([...ctx.policies.map((p) => p.scope.partnerCode ?? ''), ...ctx.docs.map((d) => d.partnerCode), ...debts.filter((d) => Math.abs(toNumber(d.debt)) > 0.5).map((d) => d.code), ...attOf.keys(), ...itemsOf.keys()].filter(Boolean));
  // [2026-11-13 12:00 AM Nguyễn Văn Thủy] cha – con: kèm đơn vị cha, gốc nhóm; đơn vị mẹ của NCC đang giao dịch cũng hiện để gộp nhóm (đóng góp)
  const tree = await sql<{ code: string; parent: string | null; root: string }>`
    WITH RECURSIVE t AS (
      SELECT uid, code, parent_uid, code AS root, 0 AS d FROM partners WHERE tenant_id = ${tenantId} AND parent_uid IS NULL
      UNION ALL
      SELECT p.uid, p.code, p.parent_uid, t.root, t.d + 1 FROM partners p JOIN t ON p.parent_uid = t.uid WHERE p.tenant_id = ${tenantId} AND t.d < 20
    ) SELECT t.code, (SELECT pp.code FROM partners pp WHERE pp.uid = t.parent_uid) AS parent, t.root FROM t WHERE t.d > 0 OR EXISTS (SELECT 1 FROM partners c WHERE c.parent_uid = t.uid)`.execute(trx);
  const treeOf = new Map(tree.rows.map((r) => [r.code, r]));
  for (const c of [...active]) { let x = treeOf.get(c); for (let i = 0; x?.parent && i < 20; i++) { active.add(x.parent); x = treeOf.get(x.parent); } }
  let q = trx.selectFrom('partners').select(['code', 'name', 'company_name', 'tax_code', 'group_code', 'phone', 'address', 'company_address', 'is_active', 'credit_limit', 'payment_term_days', 'kind', 'created_by', 'created_at']).where('tenant_id', '=', tenantId);
  q = scope === 'all' ? q.where((eb) => eb.or([eb('kind', '=', 'supplier'), sql<boolean>`'supplier' = ANY(also_kinds)`, eb('code', 'in', [...active, ''])])) : q.where('code', 'in', [...active, '']);
  const partners = await q.orderBy('code').execute();
  const orderUnits = await unitsForOrders(trx, tenantId, ctx.docs);
  const month = asOf.slice(0, 7);
  // Hợp đồng mua đang hiệu lực mới nhất của mỗi NCC (Danh mục hợp đồng, 0163).
  const contractOf = new Map<string, { code: string; endDate: string | null }>();
  for (const c of (await sql<{ code: string; partner: string; end_date: string | null }>`
      SELECT code, extra->>'partnerCode' AS partner, NULLIF(extra->>'endDate', '') AS end_date FROM dimensions
       WHERE tenant_id = ${tenantId} AND kind = 'contract' AND extra->>'type' = ANY(${(await purchaseContractTypes(trx, tenantId)).framework}::text[]) AND COALESCE(extra->>'status', 'active') = 'active'
       ORDER BY COALESCE(NULLIF(extra->>'endDate', ''), '9999-12-31') DESC, code`.execute(trx)).rows) if (c.partner && !contractOf.has(c.partner)) contractOf.set(c.partner, { code: c.code, endDate: c.end_date });
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] nợ còn mở của các phiếu THEO hợp đồng, theo NCC — hạn mức ngoài hợp đồng không tính phần này (đóng góp)
  const evHd = new Map<string, string>();
  for (const d of ctx.docs) if (d.contractCode && d.status === 'approved') for (const l of d.links) if (l.eventId) evHd.set(l.eventId, d.partnerCode);
  const hdOpen = new Map<string, number>();
  if (evHd.size) for (const r of await trx.selectFrom('debt_items').select(['event_id', sql<string>`SUM(CASE WHEN side = 'credit' THEN amount - settled_amount ELSE -(amount - settled_amount) END)`.as('open')])
    .where('tenant_id', '=', tenantId).where('event_id', 'in', [...evHd.keys()]).where('account_code', 'like', '331%').groupBy('event_id').execute()) {
    const pc = evHd.get(String(r.event_id))!; hdOpen.set(pc, (hdOpen.get(pc) ?? 0) + toNumber(r.open));
  }
  return partners.map((p) => {
    const pols = ctx.policies.filter((x) => x.scope.partnerCode === p.code && x.isActive);
    const docs = ctx.docs.filter((d) => d.partnerCode === p.code && d.status !== 'cancelled');
    const d = debtOf.get(p.code);
    const debt = toNumber(d?.debt ?? 0);
    // Hạn mức: của chính NCC, không có thì hạn mức đơn vị mẹ "áp cho cả đơn vị con" (cả nhóm dùng chung).
    const lim = findPolicy(ctx.policies.filter((x) => x.isActive && x.scope.partnerCode && !x.scope.brandCode), 'credit_limit', { date: asOf, partnerCode: p.code });
    const pooled = lim && lim.scope.partnerCode !== p.code ? [lim.scope.partnerCode!, ...(lim.familyCodes ?? [])] : null;
    // Không có hạn mức chung (ngoài hợp đồng) mà có hạn mức trong hợp đồng → hiện tổng hạn mức các hợp đồng đang hiệu lực (đánh dấu theo hợp đồng).
    const hmHd = lim ? [] : ctx.policies.filter((x) => x.kind === 'credit_limit' && x.isActive && x.scope.partnerCode === p.code && x.scope.contractCode && !x.scope.brandCode
      && (!x.validFrom || x.validFrom <= asOf) && (!x.validTo || x.validTo >= asOf));
    const limit = lim ? (Number(lim.rule.limit) || 0) : hmHd.length ? hmHd.reduce((t, x) => t + (Number(x.rule.limit) || 0), 0) : p.credit_limit ? toNumber(p.credit_limit) : null;
    const openOrders = docs.filter((x) => x.kind === 'order' && x.status === 'approved' && !orderProgress(x, ctx.docs, undefined, orderUnits).done);
    const pendOf = (codes: string[]) => { const ds = ctx.docs.filter((d) => codes.includes(d.partnerCode) && d.status !== 'cancelled');
      return ds.filter((x) => x.status === 'pending_approval' && (x.kind === 'receipt' || x.kind === 'order')).reduce((s, x) => s + x.totals.total, 0)
        + ds.filter((x) => x.kind === 'order' && x.status === 'approved').reduce((s, x) => { const pr = orderProgress(x, ctx.docs, undefined, orderUnits); return s + (pr.done || !pr.ordered ? 0 : (x.totals.total * pr.remaining) / pr.ordered); }, 0); };
    const pending = pendOf([p.code]);
    // Hạn mức ngoài hợp đồng: nợ + chờ của phiếu không theo hợp đồng; NCC chỉ có hạn mức trong hợp đồng: nợ + chờ của phiếu theo hợp đồng.
    const pendKhongHd = docs.filter((x) => !x.contractCode && x.status === 'pending_approval' && (x.kind === 'receipt' || x.kind === 'order')).reduce((s, x) => s + x.totals.total, 0);
    const used = pooled ? pooled.reduce((s, c) => s + toNumber(debtOf.get(c)?.debt ?? 0) - (hdOpen.get(c) ?? 0), 0) + pendOf(pooled)
      : hmHd.length ? (hdOpen.get(p.code) ?? 0) + Math.max(0, pending - pendKhongHd)
      : debt - (hdOpen.get(p.code) ?? 0) + pendKhongHd;
    // Điều khoản chung / ngoài hợp đồng; NCC chỉ khai trong hợp đồng thì hiện bản của hợp đồng (ghi rõ hợp đồng nào).
    const termPol = pols.find((x) => x.kind === 'payment_term' && !x.scope.contractCode) ?? pols.find((x) => x.kind === 'payment_term');
    const contract = contractOf.get(p.code);
    const receipts = docs.filter((x) => x.kind === 'receipt' && x.status === 'approved');
    return {
      // NCC là doanh nghiệp: tên / địa chỉ chính thức (trên hoá đơn) = khối công ty, chưa có thì lấy tên / địa chỉ chung.
      code: p.code, name: p.company_name || p.name, taxCode: p.tax_code, groupCode: p.group_code, phone: p.phone, address: p.company_address || p.address, isActive: p.is_active,
      createdBy: p.created_by ?? '', createdAt: p.created_at ? new Date(p.created_at as unknown as string).toISOString() : null,
      debt, advance: Math.round(toNumber(debtOf.get(p.code)?.advance ?? 0)), overdue: dueBy.get(p.code)?.overdue ?? 0, dueSoon: dueBy.get(p.code)?.dueSoon ?? 0, creditLimit: limit, creditUsed: Math.round(used), creditPolicy: lim?.code ?? (hmHd.length ? hmHd.map((x) => x.code).join(', ') : undefined), ...(hmHd.length ? { creditByContract: hmHd.map((x) => x.scope.contractCode!) } : {}),
      parentCode: treeOf.get(p.code)?.parent ?? null, rootCode: treeOf.get(p.code)?.root ?? p.code, ...(pooled ? { creditPool: lim!.scope.partnerCode } : {}),
      term: termPol ? `${termText(termFromRule(termPol.rule))}${termPol.scope.contractCode ? ` (hợp đồng ${termPol.scope.contractCode})` : ''}` : p.payment_term_days ? `${p.payment_term_days} ngày (danh mục đối tượng)` : '',
      policies: pols.length, items: Math.max(itemsOf.get(p.code) ?? 0, new Set(docs.flatMap((x) => (x.kind === 'receipt' || x.kind === 'order' ? x.lines.map((l) => l.sku) : []))).size), contractTo: contract?.endDate ?? undefined, contractNo: contract?.code,
      lastReceipt: receipts.map((x) => x.docDate).sort().pop(), monthPurchase: receipts.filter((x) => x.docDate.startsWith(month)).reduce((s, x) => s + x.totals.beforeTax, 0),
      documents: docs.length, attachments: attOf.get(p.code) ?? 0, openOrders: openOrders.length,
    };
  });
}

export async function supplierProfile(trx: Db, tenantId: string, ctx: Ctx, code: string) {
  const row = (await supplierList(trx, tenantId, { ...ctx }, 'all')).find((r) => r.code === code);
  const p = await trx.selectFrom('partners').selectAll().where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  if (!p) throw Errors.notFound('nhà cung cấp');
  const lim = findPolicy(ctx.policies.filter((x) => x.scope.partnerCode === code && !x.scope.brandCode), 'credit_limit', { date: today(), partnerCode: code });
  const credit = row?.creditLimit ? creditStatus(lim ?? { id: 'dm13', code: 'DM13', kind: 'credit_limit', name: 'Hạn mức ở danh mục', scope: { partnerCode: code }, isActive: true, rule: { limit: row.creditLimit, warnPct: 90 } }, row.debt, row.creditUsed - row.debt, 0) : undefined;
  // Mua theo tháng (12 tháng gần nhất) từ phiếu nhập đã duyệt.
  const byMonth = new Map<string, number>();
  for (const d of ctx.docs.filter((x) => x.partnerCode === code && x.kind === 'receipt' && x.status === 'approved')) byMonth.set(d.docDate.slice(0, 7), (byMonth.get(d.docDate.slice(0, 7)) ?? 0) + d.totals.beforeTax);
  const months = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-12).map(([month, amount]) => ({ month, amount }));
  const policyCodes = new Set(ctx.policies.filter((x) => x.scope.partnerCode === code).map((x) => x.code));
  const docNos = new Set(ctx.docs.filter((x) => x.partnerCode === code).map((x) => x.docNo));
  const logs = (await readLog(tenantId, {})).filter((l) => (l.data as { partnerCode?: string })?.partnerCode === code || policyCodes.has(l.docNo) || docNos.has(l.docNo)).slice(0, 300);
  return {
    partner: { code: p.code, name: p.name, taxCode: p.tax_code, address: p.address, phone: p.phone, email: p.email, contactName: p.contact_name, bankAccount: p.bank_account_no, bankName: p.bank_name, groupCode: p.group_code, kind: p.kind, isActive: p.is_active },
    summary: row, credit, months, logs,
  };
}

/* ------------------------------------------------------------------ nhãn hàng NCC bán */

/**
 * Các nhãn hàng của NCC — suy từ mặt hàng NCC bán (mặt hàng & giá mua) và đã nhập (phiếu mua), nhãn lấy theo danh mục mặt
 * hàng. Không khai riêng ở NCC: dùng để gợi ý nhãn khi lập chính sách và hiện ở hồ sơ NCC.
 */
export async function supplierBrandList(trx: Db, tenantId: string, code: string): Promise<{ brandCode: string; name: string; skus: number }[]> {
  const r = await sql<{ brand: string; name: string; n: string }>`
    SELECT p.brand_code AS brand, max(c.name) AS name, count(DISTINCT p.sku) AS n FROM products p
    JOIN item_classes c ON c.tenant_id = p.tenant_id AND c.kind = 'brand' AND c.code = p.brand_code
    WHERE p.tenant_id = ${tenantId} AND p.brand_code IS NOT NULL AND p.sku IN (
      SELECT sku FROM supplier_products WHERE tenant_id = ${tenantId} AND partner_code = ${code}
      UNION SELECT l->>'sku' FROM purchase_documents d, jsonb_array_elements(d.data->'lines') l WHERE d.tenant_id = ${tenantId} AND d.partner_code = ${code} AND d.status <> 'cancelled')
    GROUP BY p.brand_code ORDER BY n DESC, brand`.execute(trx);
  return r.rows.map((x) => ({ brandCode: x.brand, name: x.name, skus: Number(x.n) }));
}

/* ------------------------------------------------------------------ tệp đính kèm */

export const ATTACHMENT_KINDS: Record<string, string> = { hop_dong: 'Hợp đồng / phụ lục', co: 'CO (xuất xứ)', cq: 'CQ (chất lượng)', bao_gia: 'Báo giá', thong_bao: 'Thông báo chương trình', hoa_don: 'Hoá đơn (ảnh / PDF)', hoa_don_xml: 'Hoá đơn XML gốc', chung_tu_10: 'Chứng từ số 10', chung_tu_11: 'Chứng từ số 11', bien_ban: 'Biên bản', khac: 'Khác' };
/** Đính kèm đi qua đính kèm chung (documents.attachments, 0046): chứng từ mua-hang.<loại chủ>:<mã chủ>. */
const docRefOf = (ownerType: string, ownerId: string) => `${ownerType === 'contract' ? 'hop-dong' : 'mua-hang'}.${ownerType}:${ownerId.trim().replace(/\s+/g, '_').slice(0, 200)}`;
/** Tệp phải thuộc Mua hàng — API này không đọc / gỡ tệp của module khác. */
async function ownAttachment(trx: Db, tenantId: string, id: string) {
  const r = await trx.selectFrom('document_attachments').select(['id', 'doc_ref']).where('tenant_id', '=', tenantId).where('id', '=', id).executeTakeFirst();
  if (!r || !(r.doc_ref.startsWith('mua-hang.') || r.doc_ref.startsWith('hop-dong.contract:'))) throw Errors.notFound('tệp đính kèm');
}

export async function listAttachments(trx: Db, tenantId: string, ownerType: string, ownerId: string) {
  const files = await documents.attachments(trx, tenantId, docRefOf(ownerType, ownerId));
  return files.reverse().map((a) => ({ id: a.id, kind: a.kind, kindLabel: ATTACHMENT_KINDS[a.kind] ?? a.kind, fileName: a.fileName, mime: a.contentType, size: a.sizeBytes, note: a.note, uploadedBy: a.createdBy, createdAt: a.createdAt }));
}

export async function addAttachment(trx: Db, tenantId: string, actor: string, a: { ownerType: 'partner' | 'document' | 'policy' | 'invoice' | 'contract'; ownerId: string; kind: string; fileName: string; mime: string; dataBase64: string; note?: string }) {
  const out = await documents.attach(trx, tenantId, docRefOf(a.ownerType, a.ownerId), { fileName: a.fileName.slice(0, 200), contentType: a.mime || 'application/octet-stream', data: Buffer.from(a.dataBase64, 'base64') },
    { kind: ATTACHMENT_KINDS[a.kind] ? a.kind : 'khac', note: a.note }, actor);
  return { id: out.id };
}

export async function readAttachment(trx: Db, tenantId: string, id: string) {
  await ownAttachment(trx, tenantId, id);
  const f = await documents.readAttachment(trx, tenantId, id);
  return { fileName: f.fileName, mime: f.contentType, data: f.data };
}

/** Gỡ tệp: ghi archived_at (không xoá cứng, STD-DATA-9); tệp trên ổ giữ lại. */
export async function deleteAttachment(trx: Db, tenantId: string, id: string, actor = '') {
  await ownAttachment(trx, tenantId, id);
  await documents.archiveAttachment(trx, tenantId, id, actor);
}

