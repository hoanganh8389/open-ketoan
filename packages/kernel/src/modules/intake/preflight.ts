// @bizcity-layer K kernel/intake
// [2026-11-02 07:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W1 (2.17, ADR-0014 D3, R-INTAKE-3/4/5): bộ tiền kiểm L1–L4 — gom MỌI phát hiện IN-* của một chứng từ bằng chính luật cửa nạp (zod khuôn nạp, totalsProblems, findBranch, ownDocument, phiên bản); chỉ đọc
// [2026-11-22 09:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B5 (R-LOG-2): chú thích lý do cho chỗ bỏ qua lỗi có chủ ý
/**
 * TIỀN KIỂM CHỨNG TỪ (ADR-0014 D3; RULE-INTAKE). Trả MỌI phát hiện của chứng từ — không dừng ở lỗi đầu — kèm điểm 0–100.
 * CHỈ ĐỌC: không ghi sự việc, không ghi bể chờ (W2), không ghi sổ.
 *
 *   L1 khuôn       ingestDocumentSchema (zod của packages/contracts) → mỗi issue thành IN-SHAPE-* (không đưa câu của zod ra ngoài)
 *   L2 số học      totalsProblems (cùng hàm cửa nạp dùng) → IN-SUM-001/002/005/006; kiểm hướng dẫn IN-SUM-003 (thuế suất),
 *                  IN-SUM-004 (đơn giá × số lượng). Khuôn hỏng thì vẫn chạy L2 trên phần đọc được (số ép kiểu)
 *   L3 danh mục    findBranch (cùng hàm cửa nạp) → IN-MD-001; mã hàng chưa có → IN-MD-004 (gợi ý); MST sai định dạng → IN-MD-005
 *   L4 nghiệp vụ   chủ chứng từ (ownDocument, khoá app) → IN-BIZ-003; phiên bản lùi → IN-BIZ-004; cùng phiên bản khác nội dung
 *                  → IN-BIZ-005; số hoá đơn trùng chứng từ khác → IN-BIZ-006; ngày hoá đơn xa ngày chứng từ → IN-BIZ-007
 *   L5             định khoản thử — W5 (PHASE-021), không ở đây
 *   Guard          dấu cấu hình (guard.ts); có dấu cũ khác dấu hiện hành + còn lỗi chặn → IN-GUARD-001 (PHASE-024 S024-29)
 *
 * R-INTAKE-4: mã `block` + `door` ⇔ cửa nạp từ chối cùng dữ liệu — kiểm bằng test cặp (apps/api/test/intake-preflight.test.ts).
 */
// [2026-12-24 02:21 PM Johnny Chu - Chu Hoàng Anh] L-233 — băm nội dung của lõi
import { contentHash } from '@bizcity/platform/core/documents';
import { sql } from 'kysely';
import { ingestDocumentSchema, intakeFinding, intakeScore, sortFindings, type IngestDocument, type IntakeFinding, type LibraryFindingEntry } from '@ketoan/contracts';
import { ownDocument } from '@bizcity/platform/core/actions';
import { AppError } from '@bizcity/platform/core/errors';
import type { AuthContext } from '@bizcity/platform/core/auth';
import type { Db } from '@bizcity/platform/db/client';
import { findBranch, totalsProblems } from '../documents/document.service.js';
import { collectionConflicts, suspectedDuplicates } from './collection.js';
import { draftItemFindings, itemAutoCreate } from './draft-items.js';
import { commitGuard } from './guard.js';
import { takeTrial, trialPosting } from './trial-posting.js';
import { taxFindings } from './tax-findings.js';
import { policyFindings } from './policy-check.js';
// [2026-11-09 08:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-51b (26 §4.2, K1): kiểm trường theo thư viện dùng chung — chỉ cảnh báo, kênh riêng
import { libraryFindings } from './library-check.js';
import { heldSourceFindings } from '../store-day/sources.js';

export interface PreflightResult {
  findings: IntakeFinding[];
  score: number;
  /** Có khi khuôn L1 đạt. */
  parsed?: IngestDocument;
  /** [2026-11-03 09:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-29: dấu cấu hình (Commit Guard) — gửi kèm lúc nộp để cửa nạp biết cấu hình có đổi sau lần kiểm này không. */
  guard: string;
  /** Có khi người gọi đưa dấu cũ: true = cấu hình đã đổi kể từ dấu đó. */
  guardChanged?: boolean;
  // [2026-11-03 01:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W5 (S021-22): L5 có chạy không — 'ran' đã định khoản thử; 'blocked' còn lỗi chặn ở L1–L4 nên không thử; 'rate' hết lượt thử trong phút; 'off' không yêu cầu
  l5: 'ran' | 'blocked' | 'rate' | 'off';
  /** [2026-11-09 08:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-51b: cảnh báo / nhắc theo thư viện dùng chung (không vào findings[] / score, không bao giờ chặn). */
  libraryFindings: LibraryFindingEntry[];
}

// [2026-12-04 05:53 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — zod 4: invalid_union (+ discriminator), invalid_value (values), invalid_format; invalid_type không còn received ⇒ xét giá trị thật
type ZodIssueLike = { code: string; path: (string | number)[]; received?: unknown; expected?: unknown; options?: unknown[]; values?: unknown[]; discriminator?: string; validation?: unknown; type?: string; message?: string };

const pathOf = (p: (string | number)[]) => p.reduce<string>((s, k) => (typeof k === 'number' ? `${s}[${k}]` : s ? `${s}.${k}` : k), '') || null;
const isDateField = (p: (string | number)[]) => /date$/i.test(String(p[p.length - 1] ?? ''));

/** issue zod → mã IN-SHAPE-* (L1). */
function shapeFinding(i: ZodIssueLike, raw: unknown): IntakeFinding {
  const path = pathOf(i.path);
  const got = valueAt(raw, i.path);
  switch (i.code) {
    case 'invalid_union_discriminator':
      return intakeFinding('IN-SHAPE-004', path, { got, expected: (i.options ?? []).join(', ') });
    case 'invalid_union':
      if (i.discriminator !== undefined) return intakeFinding('IN-SHAPE-004', path, { got, expected: (i.options ?? []).join(', ') });
      return intakeFinding('IN-SHAPE-002', path, { got });
    case 'invalid_type':
      return i.received === 'undefined' || (i.received === undefined && got === undefined)
        ? intakeFinding('IN-SHAPE-001', path, { expected: String(i.expected ?? '') })
        : intakeFinding('IN-SHAPE-002', path, { got, expected: String(i.expected ?? '') });
    case 'too_small':
      return intakeFinding('IN-SHAPE-001', path, { got });
    case 'too_big':
      return intakeFinding('IN-SHAPE-005', path, { got: typeof got === 'string' ? `${got.length} ký tự` : Array.isArray(got) ? `${got.length} phần tử` : got });
    case 'invalid_enum_value':
    case 'invalid_literal':
    case 'invalid_value':
      return intakeFinding('IN-SHAPE-006', path, { got, expected: (i.values ?? i.options ?? (i.expected !== undefined ? [i.expected] : [])).join(', ') });
    case 'invalid_string':
    case 'invalid_format':
      return isDateField(i.path) ? intakeFinding('IN-SHAPE-003', path, { got, expected: 'YYYY-MM-DD' }) : intakeFinding('IN-SHAPE-002', path, { got });
    default:
      return isDateField(i.path) ? intakeFinding('IN-SHAPE-003', path, { got, expected: 'YYYY-MM-DD' }) : intakeFinding('IN-SHAPE-002', path, { got });
  }
}

function valueAt(raw: unknown, p: (string | number)[]): unknown {
  let cur: unknown = raw;
  for (const k of p) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string | number, unknown>)[k];
  }
  return cur;
}

const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : 0);

/** Phần đọc được của chứng từ khi khuôn hỏng: số ép kiểu, đủ cho L2 (tổng tiền). */
function lenient(raw: unknown): IngestDocument | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.docType !== 'string' || !Array.isArray(r.lines) || !r.totals || typeof r.totals !== 'object') return null;
  const t = r.totals as Record<string, unknown>;
  return {
    ...r,
    lines: (r.lines as Record<string, unknown>[]).map((l) => ({ ...l, amount: num(l?.amount), amountBeforeTax: num(l?.amountBeforeTax), taxAmount: num(l?.taxAmount) })),
    totals: { beforeTax: num(t.beforeTax), tax: num(t.tax), total: num(t.total) },
  } as unknown as IngestDocument;
}

const MST_RE = /^\d{10}(-\d{3})?$/;
/** Loại chứng từ không mang mặt hàng (như skusOf của cửa nạp). */
// [2026-12-09 02:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3: bảng lương không mang mặt hàng
const CASH_TYPES = new Set(['cash_transfer', 'customer_payment', 'supplier_payment', 'manual_journal', 'payroll']);
const DAY_MS = 86_400_000;

/** Tiền kiểm một chứng từ thô (chưa parse). Đọc trong `trx` (RLS theo đơn vị của người gọi). */
// [2026-11-03 01:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W5: opts.post bật L5 (định khoản thử trong savepoint rồi hoàn tác, chỉ khi L1–L4 hết lỗi chặn)
export async function preflight(trx: Db, auth: AuthContext, raw: unknown, opts: { guard?: string; post?: boolean } = {}): Promise<PreflightResult> {
  const findings: IntakeFinding[] = [];

  // ── L1 khuôn ──
  const parsed = ingestDocumentSchema.safeParse(raw);
  if (!parsed.success) for (const i of parsed.error.issues as ZodIssueLike[]) findings.push(shapeFinding(i, raw));
  const doc = parsed.success ? parsed.data : lenient(raw);
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

  // ── L2 số học ──
  if (doc) {
    try {
      for (const p of totalsProblems(doc)) findings.push(intakeFinding(p.code, p.path, { got: p.message }));
    } catch { /* nuot-loi: phần đọc được không đủ để cộng — L1 đã báo */ }
    const docLines = (doc as { lines?: unknown }).lines;
    if (Array.isArray(docLines) && docLines.length && typeof docLines[0] === 'object' && 'taxCode' in (docLines[0] as object)) {
      const lines = docLines as unknown as { taxCode?: string; amountBeforeTax?: number; taxAmount?: number; unitPrice?: number; qty?: number; discount?: number }[];
      const codes = [...new Set(lines.map((l) => l.taxCode).filter((c): c is string => Boolean(c)))];
      const rates = codes.length
        ? new Map((await trx.selectFrom('tax_codes').select(['code', 'rate']).where('tenant_id', '=', auth.tenantId).where('code', 'in', codes).execute()).map((t) => [t.code, Number(t.rate)]))
        : new Map<string, number>();
      lines.forEach((l, n) => {
        const rate = l.taxCode ? rates.get(l.taxCode) : undefined;
        if (rate !== undefined && l.amountBeforeTax) {
          const want = Math.round((num(l.amountBeforeTax) * rate) / 100);
          if (Math.abs(want - num(l.taxAmount)) > 1) findings.push(intakeFinding('IN-SUM-003', `lines[${n}].taxAmount`, { got: num(l.taxAmount), expected: `${want} (= ${num(l.amountBeforeTax)} × ${rate}%)` }));
        }
        const price = num(l.unitPrice), qty = num(l.qty);
        if (price > 0 && qty !== 0) {
          const gross = Math.round(price * qty);
          const want = gross - num(l.discount);
          if (Math.abs(want - num(l.amountBeforeTax)) > 1 && Math.abs(gross - num(l.amountBeforeTax)) > 1) {
            findings.push(intakeFinding('IN-SUM-004', `lines[${n}].amountBeforeTax`, { got: num(l.amountBeforeTax), expected: `${want} (= ${price} × ${qty} − ${num(l.discount)})` }));
          }
        }
      });
    }
  }

  // ── L3 danh mục ──
  if (typeof r.branchCode === 'string' && r.branchCode.trim()) {
    try {
      await findBranch(trx, auth.tenantId, r.branchCode.trim());
    } catch (err) {
      findings.push(intakeFinding('IN-MD-001', 'branchCode', { got: r.branchCode, expected: err instanceof AppError ? err.message : 'mã chi nhánh đã khai' }));
    }
  }
  const skus = Array.isArray(r.lines) ? [...new Set((r.lines as { sku?: unknown }[]).map((l) => (typeof l?.sku === 'string' ? l.sku.trim() : '')).filter(Boolean))] : [];
  if (skus.length) {
    const have = new Set((await trx.selectFrom('products').select('sku').where('tenant_id', '=', auth.tenantId).where('sku', 'in', skus).execute()).map((p) => p.sku));
    // [2026-11-05 01:10 PM Nguyễn Văn Thủy] PHASE-026 — S026-20: mã cũ đã đổi / đã gộp vẫn hợp lệ, không phải mã lạ (0068) (đóng góp)
    const old = await sql<{ code: string }>`SELECT code FROM unnest(${skus.filter((s) => !have.has(s))}::text[]) AS code WHERE bizcity_item_code_taken(${auth.tenantId}::bigint, code) IS NOT NULL
      OR bizcity_is_provisional_code(${auth.tenantId}::bigint, code)`.execute(trx);
    // [2026-12-04 07:40 PM Nguyễn Văn Thủy] HD — mã tạm hàng NCC chưa ghép (0204) không phải mã lạ (đóng góp)
    for (const o of old.rows) have.add(o.code);
    // [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — D024-3: đơn vị tắt tự thêm mặt hàng → mã lạ là IN-ITEM-001 (chặn, cùng luật cửa nạp); bật → IN-MD-004 (gợi ý) như cũ
    const strict = !CASH_TYPES.has(String(r.docType)) && (await itemAutoCreate(trx, auth.tenantId)) === 'off';
    for (const s of skus) {
      if (!have.has(s)) findings.push(strict ? intakeFinding('IN-ITEM-001', 'lines[].sku', { got: s, expected: 'mặt hàng đã khai trong danh mục' }) : intakeFinding('IN-MD-004', 'lines[].sku', { got: s }));
    }
    // [2026-11-03 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-28: mặt hàng nháp → IN-ITEM-009 (cùng luật cửa nạp, R-INTAKE-4)
    findings.push(...(await draftItemFindings(trx, auth.tenantId, skus)));
  }
  const taxCode = (r.partner as { taxCode?: unknown } | undefined)?.taxCode;
  if (typeof taxCode === 'string' && taxCode.trim() && !MST_RE.test(taxCode.trim())) findings.push(intakeFinding('IN-MD-005', 'partner.taxCode', { got: taxCode, expected: '10 chữ số hoặc 10 chữ số-3 chữ số' }));

  // ── L4 nghiệp vụ ──
  const docKey = typeof r.docKey === 'string' ? r.docKey.trim() : '';
  if (auth.app && docKey) {
    try { ownDocument(auth.app, { docKey, sourceSystem: r.sourceSystem }, 'app'); } catch { findings.push(intakeFinding('IN-BIZ-003', 'docKey', { got: docKey, expected: `${auth.app}:…` })); }
  }
  findings.push(...(await heldSourceFindings(trx, auth.tenantId, r))); // [2027-01-02 02:18 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — cùng luật cửa nạp (R-INTAKE-4): nguồn phải giữ chưa bật / sai mã; nguồn khác: mảng rỗng, không đọc CSDL
  if (docKey) {
    const existing = await trx.selectFrom('accounting_events').select(['version', 'payload']).where('tenant_id', '=', auth.tenantId).where('doc_key', '=', docKey).executeTakeFirst();
    const version = parsed.success ? parsed.data.version : num(r.version) || 1;
    if (existing && existing.version > version) findings.push(intakeFinding('IN-BIZ-004', 'version', { got: version, expected: `> ${existing.version}` }));
    if (existing && existing.version === version && parsed.success) {
      // [2026-12-24 02:21 PM Johnny Chu - Chu Hoàng Anh] L-233 — cùng một phép so với cửa nạp (sameDocumentContent, R-INTAKE-4)
      if (!sameDocumentContent(existing.payload, parsed.data)) findings.push(intakeFinding('IN-BIZ-005', 'version', { got: version, expected: `${version + 1} (nội dung đã đổi)` }));
    }
  }
  // [2026-12-20 11:33 PM Johnny Chu - Chu Hoàng Anh] BL-03 — cùng luật mã lần thu của cửa nạp (R-INTAKE-4)
  if (parsed.success) {
    // nuot-loi: chi nhánh chưa khai — L3 đã báo IN-MD-001, không xét được mã lần thu
    const at = await findBranch(trx, auth.tenantId, parsed.data.branchCode).catch(() => null);
    if (at) for (const h of await collectionConflicts(trx, auth.tenantId, at.id, parsed.data)) findings.push(intakeFinding(h.code, h.path, { got: h.collectionId, expected: `chưa dùng (đang ở ${h.holderDocNo})` }));
    const suspects = await suspectedDuplicates(trx, auth.tenantId, parsed.data);
    if (suspects.length) findings.push(intakeFinding('IN-BIZ-010', null, { got: parsed.data.docNo, expected: `kiểm với ${suspects.join(', ')}` }));
  }
  const inv = (r.invoice ?? undefined) as { no?: unknown; date?: unknown } | undefined;
  if (inv && typeof inv.no === 'string' && inv.no.trim()) {
    const dup = await trx.selectFrom('accounting_events').select('doc_key').where('tenant_id', '=', auth.tenantId).where('invoice_no', '=', inv.no.trim())
      .where('doc_key', '!=', docKey || '').where('status', '!=', 'cancelled').executeTakeFirst();
    if (dup) findings.push(intakeFinding('IN-BIZ-006', 'invoice.no', { got: inv.no, expected: `chưa dùng (đang ở ${dup.doc_key})` }));
    if (typeof inv.date === 'string' && typeof r.docDate === 'string') {
      const gap = Math.abs(Date.parse(inv.date) - Date.parse(r.docDate)) / DAY_MS;
      if (Number.isFinite(gap) && gap > 5) findings.push(intakeFinding('IN-BIZ-007', 'invoice.date', { got: inv.date, expected: `trong 5 ngày quanh ${r.docDate}` }));
    }
  }

  // ── L4 thuế / hoá đơn / hồ sơ kế toán (S021-25): cảnh báo, cùng luật với tự chẩn đoán thuế ──
  if (parsed.success) findings.push(...await taxFindings(trx, auth.tenantId, parsed.data));

  // ── L4 tham chiếu chính sách ([2026-11-08 12:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W2a (S031-9), IN-POL-001..003): cảnh báo, cùng hàm với cửa nạp (R-INTAKE-4); không policyRefs → không gì ──
  findings.push(...(await policyFindings(trx, auth.tenantId, parsed.success ? parsed.data : (r as Record<string, unknown>))).findings);

  // ── Thư viện dùng chung (S030-51b): kênh riêng, không vào findings / score; lỗi bộ kiểm không làm hỏng tiền kiểm ──
  const libFindings = await libraryFindings(trx, auth.tenantId, parsed.success ? parsed.data : r).catch(() => [] as LibraryFindingEntry[]);

  // ── L5 định khoản thử (R-INTAKE-3, R-EVENT-11): chỉ khi L1–L4 không còn lỗi chặn; hoàn tác hết, giới hạn 3 giây + lượt mỗi phút ──
  let l5: PreflightResult['l5'] = 'off';
  if (opts.post) {
    if (!parsed.success || findings.some((f) => f.severity === 'block')) l5 = 'blocked';
    else if (!takeTrial(auth)) l5 = 'rate';
    else { findings.push(...await trialPosting(trx, auth, parsed.data)); l5 = 'ran'; }
  }

  // ── Commit Guard (R-GATE-8): dấu cũ khác dấu hiện hành VÀ còn lỗi chặn → IN-GUARD-001 (cùng điều kiện cửa nạp từ chối, R-INTAKE-4) ──
  const guard = await commitGuard(trx, auth.tenantId, raw);
  const guardChanged = opts.guard !== undefined ? opts.guard !== guard : undefined;
  if (guardChanged && findings.some((f) => f.severity === 'block')) findings.push(intakeFinding('IN-GUARD-001', null, { got: opts.guard, expected: guard }));

  const sorted = sortFindings(findings);
  return { findings: sorted, score: intakeScore(sorted), ...(parsed.success ? { parsed: parsed.data } : {}), guard, l5, libraryFindings: libFindings, ...(guardChanged !== undefined ? { guardChanged } : {}) };
}

// [2026-12-24 02:21 PM Johnny Chu - Chu Hoàng Anh] L-233 — băm nội dung chứng từ dùng chung cho tiền kiểm (IN-BIZ-005) và cửa nạp (BIZCITY-DOCUMENT-v1 §7.3)
/**
 * Băm nội dung chứng từ (`content_hash` của BIZCITY-DOCUMENT-v1 §7.3): `contentHash` của lõi trên bản đã đi qua JSON,
 * nên không phụ thuộc thứ tự khoá và coi khoá mang `undefined` như khoá vắng (giống `payload` đã lưu bằng JSON.stringify).
 * `stored` nhận cả chuỗi JSON lẫn đối tượng (cột jsonb).
 */
export function documentContentHash(value: unknown): string {
  const v = typeof value === 'string' ? JSON.parse(value) : value;
  return contentHash(JSON.parse(JSON.stringify(v ?? null)));
}

/** Hai bản cùng `docKey` + `version` có cùng nội dung không (cửa nạp và tiền kiểm dùng chung, R-INTAKE-4). */
export function sameDocumentContent(stored: unknown, incoming: unknown): boolean {
  return documentContentHash(stored) === documentContentHash(incoming);
}

/** JSON có khoá sắp xếp — so nội dung không phụ thuộc thứ tự khoá. */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v);
}
