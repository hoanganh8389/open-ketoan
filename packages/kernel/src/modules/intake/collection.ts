// @bizcity-layer K kernel/intake
// [2026-12-20 11:32 PM Johnny Chu - Chu Hoàng Anh] BL-03 — một lần thu chỉ ghi tiền một lần (docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-03-DE-XUAT.md; silk cash.one-collection-one-entry)
/**
 * Cùng một lần thu có thể đến từ hai cửa: phiếu bán (`payments[]`) và phiếu thu (`customer_payment`). Bên nhận tiền cấp `collectionId`;
 * chứng từ định khoản trước giữ mã (bảng money_collections, chỉ mục duy nhất). Đến sau: phiếu thu → giữ chờ; phiếu bán / trả hàng →
 * ghi phần hàng, không ghi tiền lần nữa. Mã bill + số tiền + hình thức KHÔNG phải định danh: thiếu mã thì chỉ nhắc (hoặc chờ, nếu đơn vị bật nghiêm).
 */
import { toCents, type IngestDocument, type IntakeCode } from '@ketoan/contracts';
import { getSetting } from '@bizcity/platform/core/settings';
import type { Db } from '@bizcity/platform/db/client';
import { sql } from 'kysely';
import { ledgerRepository } from '../ledger/ledger.repository.js';

export const COLLECTION_CHECK_KEY = 'bizcity.intake.collection_check';

export interface Collection { id: string; direction: 'in' | 'out'; methodCode: string; amount: number; path: string }
export interface CollectionHold { code: Extract<IntakeCode, 'IN-BIZ-008' | 'IN-BIZ-009'>; path: string; collectionId: string; holderDocNo: string }
export interface CollectionResult {
  /** Mã lần thu đã ghi tiền ở chứng từ khác → số chứng từ đó; luật định khoản không sinh dòng tiền cho các mã này. */
  recorded: Map<string, string>;
  /** Phải giữ chờ cả chứng từ. */
  hold: CollectionHold | null;
}

interface Holder { id: string; event_id: string; branch_id: string; method_code: string; amount: string; doc_type: string; doc_no: string; invoice_keys: string[] }

/** Các lần thu / hoàn có mã trên chứng từ. Hình thức ghi nợ không phải tiền nên không tính. */
async function collectionsOf(trx: Db, tenantId: string, doc: IngestDocument): Promise<Collection[]> {
  if (doc.docType === 'customer_payment') {
    return doc.collectionId ? [{ id: doc.collectionId, direction: doc.direction ?? 'in', methodCode: doc.methodCode, amount: doc.totals.total, path: 'collectionId' }] : [];
  }
  if (doc.docType !== 'sale' && doc.docType !== 'sale_return') return [];
  const direction = doc.docType === 'sale' ? 'in' : 'out';
  const all = doc.payments.flatMap((p, i) => (p.collectionId && p.amount !== 0
    ? [{ id: p.collectionId, direction, methodCode: p.methodCode, amount: Math.abs(p.amount), path: `payments[${i}].collectionId` } satisfies Collection]
    : []));
  if (!all.length) return all;
  const debt = await sql<{ code: string }>`SELECT code FROM payment_methods WHERE tenant_id = ${tenantId} AND is_receivable AND code = ANY(${all.map((c) => c.methodCode)}::text[])`.execute(trx);
  const skip = new Set(debt.rows.map((r) => r.code));
  return all.filter((c) => !skip.has(c.methodCode));
}

async function holderOf(trx: Db, tenantId: string, c: Collection, lock: boolean): Promise<Holder | undefined> {
  const r = await sql<Holder>`
    SELECT m.id, m.event_id, m.branch_id, m.method_code, m.amount, ev.doc_type, ev.doc_no,
           ARRAY(SELECT l->>'invoiceDocKey' FROM jsonb_array_elements(COALESCE(ev.payload->'lines', '[]'::jsonb)) l WHERE l->>'invoiceDocKey' IS NOT NULL) AS invoice_keys
      FROM money_collections m JOIN accounting_events ev ON ev.id = m.event_id
     WHERE m.tenant_id = ${tenantId} AND m.collection_id = ${c.id} AND m.direction = ${c.direction}
     ${lock ? sql`FOR UPDATE OF m` : sql``}`.execute(trx);
  return r.rows[0];
}

/** Chứng từ giữ mã còn bút toán hiệu lực không (huỷ / bỏ định khoản thì đã nhả). */
const isLive = async (trx: Db, tenantId: string, h: Holder) => (await ledgerRepository.findActiveEntriesBySource(trx, tenantId, String(h.event_id))).length > 0;

/** Một chỗ luật cho cửa nạp và tiền kiểm: 'recorded' = không ghi tiền lần nữa; còn lại là mã giữ chờ. */
function judge(doc: IngestDocument, branchId: string, c: Collection, h: Holder): 'recorded' | CollectionHold['code'] {
  if (String(h.branch_id) !== String(branchId) || h.method_code !== c.methodCode || toCents(Number(h.amount)) !== toCents(c.amount)) return 'IN-BIZ-009';
  if (doc.docType === 'customer_payment') return 'IN-BIZ-008';
  // Phiếu bán đến sau phiếu thu của chính nó. Hai phiếu bán cùng mã, hoặc phiếu thu trỏ bill khác, là hai việc khác nhau: không bỏ tiền của ai.
  if (h.doc_type !== 'customer_payment' || (h.invoice_keys.length > 0 && !h.invoice_keys.includes(doc.docKey))) return 'IN-BIZ-009';
  return 'recorded';
}

const repeated = (list: Collection[]) => list.find((c, i) => list.findIndex((x) => x.id === c.id && x.direction === c.direction) !== i);

/**
 * Giữ các mã lần thu của chứng từ sắp định khoản, trong giao dịch định khoản. Mã cũ của chính chứng từ được nhả trước (phiên bản mới có thể bỏ mã).
 * Phải giữ chờ thì hoàn tác toàn bộ: chứng từ đang giữ bút toán phiên bản cũ vẫn giữ mã cũ.
 */
export async function claimCollections(trx: Db, tenantId: string, eventId: string, branchId: string, doc: IngestDocument): Promise<CollectionResult> {
  const list = await collectionsOf(trx, tenantId, doc);
  const recorded = new Map<string, string>();
  const twice = repeated(list);
  if (twice) return { recorded, hold: { code: 'IN-BIZ-009', path: twice.path, collectionId: twice.id, holderDocNo: doc.docNo } };
  await sql`SAVEPOINT bl03_lan_thu`.execute(trx);
  await sql`DELETE FROM money_collections WHERE tenant_id = ${tenantId} AND event_id = ${eventId}`.execute(trx);
  // Thứ tự cố định để hai chứng từ cùng nhiều mã không khoá chéo nhau.
  for (const c of [...list].sort((a, b) => `${a.direction}${a.id}`.localeCompare(`${b.direction}${b.id}`))) {
    // Bên kia đang giữ mã mà chưa commit: lệnh này chờ, rồi đọc thấy chủ mã.
    const taken = await sql<{ id: string }>`
      INSERT INTO money_collections (tenant_id, collection_id, direction, event_id, branch_id, method_code, amount)
      VALUES (${tenantId}, ${c.id}, ${c.direction}, ${eventId}, ${branchId}, ${c.methodCode}, ${String(c.amount)})
      ON CONFLICT (tenant_id, collection_id, direction) DO NOTHING RETURNING id`.execute(trx);
    if (taken.rows.length) continue;
    const h = (await holderOf(trx, tenantId, c, true))!;
    if (!(await isLive(trx, tenantId, h))) {
      await sql`UPDATE money_collections SET event_id = ${eventId}, branch_id = ${branchId}, method_code = ${c.methodCode}, amount = ${String(c.amount)}, created_at = now() WHERE id = ${h.id}`.execute(trx);
      continue;
    }
    const verdict = judge(doc, branchId, c, h);
    if (verdict === 'recorded') { recorded.set(c.id, h.doc_no); continue; }
    await sql`ROLLBACK TO SAVEPOINT bl03_lan_thu`.execute(trx);
    return { recorded: new Map(), hold: { code: verdict, path: c.path, collectionId: c.id, holderDocNo: h.doc_no } };
  }
  await sql`RELEASE SAVEPOINT bl03_lan_thu`.execute(trx);
  return { recorded, hold: null };
}

/** Chỉ đọc (tiền kiểm): mã nào sẽ làm chứng từ phải chờ. */
export async function collectionConflicts(trx: Db, tenantId: string, branchId: string, doc: IngestDocument): Promise<CollectionHold[]> {
  const list = await collectionsOf(trx, tenantId, doc);
  const twice = repeated(list);
  if (twice) return [{ code: 'IN-BIZ-009', path: twice.path, collectionId: twice.id, holderDocNo: doc.docNo }];
  const own = await trx.selectFrom('accounting_events').select('id').where('tenant_id', '=', tenantId).where('doc_key', '=', doc.docKey).executeTakeFirst();
  const out: CollectionHold[] = [];
  for (const c of list) {
    const h = await holderOf(trx, tenantId, c, false);
    if (!h || String(h.event_id) === String(own?.id) || !(await isLive(trx, tenantId, h))) continue;
    const verdict = judge(doc, branchId, c, h);
    if (verdict !== 'recorded') out.push({ code: verdict, path: c.path, collectionId: c.id, holderDocNo: h.doc_no });
  }
  return out;
}

/**
 * Nghi trùng khi thiếu mã: phiếu bán / trả hàng và phiếu thu / chi của cùng bill, cùng hình thức, cùng số tiền, ít nhất một bên không có mã.
 * Đây không phải định danh — hai lần trả thật cũng khớp — nên chỉ để người kiểm. Trả số chứng từ bên kia.
 */
export async function suspectedDuplicates(trx: Db, tenantId: string, doc: IngestDocument): Promise<string[]> {
  const found = new Set<string>();
  if (doc.docType === 'sale' || doc.docType === 'sale_return') {
    const direction = doc.docType === 'sale' ? 'in' : 'out';
    for (const p of doc.payments) {
      if (p.amount === 0) continue;
      const r = await sql<{ doc_no: string }>`
        SELECT doc_no FROM accounting_events
         WHERE tenant_id = ${tenantId} AND doc_type = 'customer_payment' AND posted_version IS NOT NULL AND status <> 'cancelled'
           AND payload->'lines' @> ${JSON.stringify([{ invoiceDocKey: doc.docKey }])}::jsonb
           AND payload->>'methodCode' = ${p.methodCode} AND COALESCE(payload->>'direction', 'in') = ${direction}
           AND (payload->'totals'->>'total')::numeric = ${String(Math.abs(p.amount))}::numeric
           AND (payload->>'collectionId' IS NULL OR ${p.collectionId ?? null}::text IS NULL)`.execute(trx);
      for (const x of r.rows) found.add(x.doc_no);
    }
  } else if (doc.docType === 'customer_payment') {
    const keys = doc.lines.map((l) => l.invoiceDocKey).filter((k): k is string => Boolean(k));
    if (!keys.length) return [];
    const r = await sql<{ doc_no: string }>`
      SELECT doc_no FROM accounting_events ev
       WHERE tenant_id = ${tenantId} AND doc_type = ${(doc.direction ?? 'in') === 'in' ? 'sale' : 'sale_return'} AND posted_version IS NOT NULL AND status <> 'cancelled'
         AND doc_key = ANY(${keys}::text[])
         AND EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(ev.payload->'payments', '[]'::jsonb)) p
                      WHERE p->>'methodCode' = ${doc.methodCode} AND abs((p->>'amount')::numeric) = ${String(doc.totals.total)}::numeric
                        AND (p->>'collectionId' IS NULL OR ${doc.collectionId ?? null}::text IS NULL))`.execute(trx);
    for (const x of r.rows) found.add(x.doc_no);
  }
  return [...found];
}

/** Đơn vị bật nghiêm thì nghi trùng phải chờ (R-GATE-9: mặc định cho qua và nhắc). */
export async function collectionCheckStrict(trx: Db, tenantId: string): Promise<boolean> {
  return (await getSetting(trx, tenantId, COLLECTION_CHECK_KEY)).value === 'strict';
}
