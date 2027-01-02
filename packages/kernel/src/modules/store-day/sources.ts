// @bizcity-layer K kernel/store-day
// [2027-01-02 01:08 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — danh sách nguồn phải giữ: mỗi nguồn một mục, mặc định tắt (ADR-0041, NGUON-CRM-STORE-DAY §4, §9)
/**
 * NGUỒN PHẢI GIỮ (`hold: 'all'`): mọi chứng từ của nguồn chờ tới khi phần ngày của nguồn được đóng và chuyển sổ, kể cả đơn chưa thu đủ,
 * phiếu thu và chứng từ tới muộn. Luật giữ thuộc về nguồn, không suy từ nội dung chứng từ.
 *
 * Quầy (POS, Kiot) KHÔNG nằm ở đây: vẫn là `registerStoreDayScope` với phần ngày rỗng và luật quầy hôm nay. Chứng từ không thuộc nguồn nào
 * trong danh sách này thì mọi hàm ở đây trả "không phải việc của tôi" và không đọc CSDL.
 *
 * Kernel biết sẵn `cake` (Open CRM). Chưa đăng ký hàm đọc cấu hình, hoặc cấu hình nói chưa bật ⇒ TỪ CHỐI, không lưu, không cho qua.
 * Đã bật mà cấu hình đọc lỗi ⇒ giữ chờ và báo. Không trường hợp nào được ghi.
 */
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import type { Db } from '@bizcity/platform/db/client';
import { intakeFinding, type IntakeFinding } from '@ketoan/contracts';

export interface HeldSource {
  /** Mã nguồn, cũng là `sourceSystem` của chứng từ. */
  source: string;
  /** Tiền tố docKey → loại chứng từ duy nhất được mang tiền tố đó. */
  prefixes: Readonly<Record<string, string>>;
  /** Phần ngày riêng của nguồn trong `store_days`; '' dành cho quầy. */
  dayPart: string;
  hold: 'all';
}
/** Một khoảng ngày nguồn được áp ở một chi nhánh; `until` null = chưa hẹn ngày tắt. */
export interface SourceWindow { branchCode: string; from: string; until: string | null }
/** null = đơn vị chưa bật nguồn này. */
export type SourceWindowsReader = (trx: Db, tenantId: string) => Promise<SourceWindow[] | null>;

export interface HeldDoc { docKey: string; docType: string; sourceSystem?: string; branchCode: string; docDate: string }

const held: HeldSource[] = [];
const readers = new Map<string, SourceWindowsReader>();

/** Khai một nguồn. Trùng mã, trùng phần ngày hoặc tiền tố chồng nhau ⇒ ném lỗi lúc nạp, ứng dụng không khởi động. */
export function declareHeldSource(def: HeldSource): void {
  const keys = Object.keys(def.prefixes);
  const bad = (why: string) => new Error(`Khai nguồn bán "${def.source}" sai: ${why}`);
  if (!/^[a-z][a-z0-9-]*$/.test(def.source)) throw bad('mã nguồn chỉ gồm chữ thường, số, dấu gạch');
  if (!def.dayPart) throw bad('thiếu phần ngày (rỗng là của quầy)');
  if (!keys.length || keys.some((p) => !p.startsWith(`${def.source}.`) || !p.endsWith(':'))) throw bad(`tiền tố phải dạng "${def.source}.<loại>:"`);
  for (const h of held) {
    if (h.source === def.source) throw bad('mã nguồn đã khai');
    if (h.dayPart === def.dayPart) throw bad(`phần ngày "${def.dayPart}" đã thuộc nguồn ${h.source}`);
  }
  const all = [...held.flatMap((h) => Object.keys(h.prefixes)), ...keys];
  for (const p of keys) if (all.filter((q) => q.startsWith(p) || p.startsWith(q)).length > 1) throw bad(`tiền tố "${p}" chồng tiền tố khác`);
  held.push(Object.freeze({ ...def, prefixes: Object.freeze({ ...def.prefixes }) }));
}

declareHeldSource({
  source: 'cake', // Open CRM, nguồn bán không quầy
  prefixes: { 'cake.order:': 'sale', 'cake.return:': 'sale_return', 'cake.receipt:': 'customer_payment' },
  dayPart: 'cake',
  hold: 'all',
});

export const heldSources = (): readonly HeldSource[] => held;

/** App đăng ký hàm đọc khoảng ngày đang áp của một nguồn. Truyền undefined để gỡ (nguồn trở về "chưa bật"). */
export function registerHeldSourceWindows(source: string, fn: SourceWindowsReader | undefined): void {
  if (!held.some((h) => h.source === source)) throw new Error(`Nguồn bán "${source}" chưa khai ở Kernel`);
  if (fn) readers.set(source, fn); else readers.delete(source);
}

/** Tiền tố docKey của một phần ngày (khác ''). */
export function prefixesOfDayPart(dayPart: string): string[] {
  const h = held.find((x) => x.dayPart === dayPart);
  if (!h) throw Errors.validation(`Phần ngày "${dayPart}" chưa khai`);
  return Object.keys(h.prefixes);
}

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();
/** Chủ của docKey: phần trước dấu "." hoặc ":" đầu tiên. */
const ownerOf = (docKey: unknown) => norm(docKey).split(/[.:]/, 1)[0]!;

/** Nguồn phải giữ của một docKey đã lưu (huỷ, trả mã chờ); không kiểm khớp. */
export function heldSourceOfKey(docKey: string): HeldSource | null {
  const o = ownerOf(docKey);
  return held.find((h) => h.source === o) ?? null;
}

type Mismatch = { field: 'docKey' | 'docType' | 'sourceSystem'; got: unknown; expected: string };
/** Chứng từ nhận mình thuộc nguồn nào (theo docKey HOẶC sourceSystem) và có khớp cả ba trường không. */
function claim(doc: { docKey?: unknown; docType?: unknown; sourceSystem?: unknown }): { source: HeldSource; mismatch?: Mismatch } | null {
  const byKey = heldSourceOfKey(String(doc.docKey ?? ''));
  const source = byKey ?? held.find((h) => h.source === norm(doc.sourceSystem)) ?? null;
  if (!source) return null;
  const keys = Object.keys(source.prefixes);
  const key = String(doc.docKey ?? '');
  const prefix = keys.find((p) => key.startsWith(p) && key.length > p.length);
  if (!prefix) return { source, mismatch: { field: 'docKey', got: doc.docKey, expected: keys.map((p) => `${p}<mã>`).join(' · ') } };
  if (source.prefixes[prefix] !== doc.docType) return { source, mismatch: { field: 'docType', got: doc.docType, expected: `${source.prefixes[prefix]} (theo tiền tố ${prefix})` } };
  if (doc.sourceSystem !== source.source) return { source, mismatch: { field: 'sourceSystem', got: doc.sourceSystem ?? null, expected: source.source } };
  return { source };
}

/** Nguồn phải giữ của chứng từ; null = không thuộc nguồn nào. Mã, loại, nguồn không khớp nhau ⇒ 400 nêu trường. */
export function heldSourceOf(doc: { docKey?: unknown; docType?: unknown; sourceSystem?: unknown }): HeldSource | null {
  const c = claim(doc);
  if (!c) return null;
  if (c.mismatch) {
    const m = c.mismatch;
    throw Errors.validation(`Chứng từ của nguồn ${c.source.source} sai ${m.field}: nhận "${String(m.got ?? '')}", cần ${m.expected}`, [`${m.field}: cần ${m.expected}`]);
  }
  return c.source;
}

export const NOT_ACTIVE = 'RETAIL_SOURCE_NOT_ACTIVE';
type Why = 'off' | 'branch' | 'before' | 'after';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const okWindow = (w: unknown): w is SourceWindow => {
  const x = w as SourceWindow | null;
  return Boolean(x && typeof x.branchCode === 'string' && x.branchCode && typeof x.from === 'string' && DATE.test(x.from) && (x.until === null || (typeof x.until === 'string' && DATE.test(x.until))));
};

/** Đọc cấu hình trong SAVEPOINT: câu SQL hỏng của hàm đọc không làm hỏng giao dịch đang giữ chứng từ. */
async function readWindows(trx: Db, tenantId: string, source: string): Promise<{ windows: SourceWindow[] | null } | { broken: string }> {
  const fn = readers.get(source);
  if (!fn) return { windows: null };
  await sql`SAVEPOINT nguon_ban_cau_hinh`.execute(trx);
  try {
    const w = await fn(trx, tenantId);
    await sql`RELEASE SAVEPOINT nguon_ban_cau_hinh`.execute(trx);
    if (w === null) return { windows: null };
    return Array.isArray(w) && w.every(okWindow) ? { windows: w } : { broken: 'sai khuôn' };
  } catch {
    // nuot-loi: cấu hình đọc lỗi không được thành "cho qua" hay làm mất chứng từ — báo lại cho người gọi để giữ chờ (STORE-DAY §7 dòng 16)
    await sql`ROLLBACK TO SAVEPOINT nguon_ban_cau_hinh`.execute(trx);
    await sql`RELEASE SAVEPOINT nguon_ban_cau_hinh`.execute(trx);
    return { broken: 'đọc lỗi' };
  }
}

// [2027-01-02 05:40 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — phạm vi của nguồn cho câu trả lời phễu và lệnh tắt: cùng nguồn khai, cùng hàm đọc cấu hình với cổng
/** Chứng từ của nguồn theo chi nhánh: ngày lớn nhất đã nhận, số còn chờ (chưa ghi sổ). Chứng từ đã huỷ không tính. */
export interface HeldSourceDocs { branchCode: string; lastDate: string; waiting: number }
export interface HeldSourceScope {
  source: string; dayPart: string; hold: 'all';
  /** Loại chứng từ cổng giữ. */
  holds: string[];
  /** null = đơn vị chưa bật, hoặc cấu hình đọc lỗi (khi đó `broken` có câu báo). */
  windows: SourceWindow[] | null;
  broken: string | null;
  docs: HeldSourceDocs[];
}
/** null = Kernel không giữ nguồn này. */
export async function heldSourceScope(trx: Db, tenantId: string, source: string): Promise<HeldSourceScope | null> {
  const h = held.find((x) => x.source === source);
  if (!h) return null;
  const r = await readWindows(trx, tenantId, source);
  const like = Object.keys(h.prefixes).map((p) => sql`e.doc_key LIKE ${`${p.replace(/[\\%_]/g, (m) => `\\${m}`)}%`}`);
  const docs = (await sql<{ b: string; d: string; n: string }>`SELECT b.code AS b, to_char(max(e.doc_date), 'YYYY-MM-DD') AS d, count(*) FILTER (WHERE e.status <> 'posted')::text AS n
    FROM accounting_events e JOIN branches b ON b.id = e.branch_id AND b.tenant_id = e.tenant_id
    WHERE e.tenant_id = ${tenantId} AND e.status <> 'cancelled' AND (${sql.join(like, sql` OR `)}) GROUP BY b.code ORDER BY b.code`.execute(trx)).rows;
  const broken = 'broken' in r ? r.broken : null;
  return { source, dayPart: h.dayPart, hold: h.hold, holds: [...new Set(Object.values(h.prefixes))], windows: 'broken' in r ? null : r.windows, broken: broken && brokenConfigNote(source, broken),
    docs: docs.map((x) => ({ branchCode: x.b, lastDate: x.d, waiting: Number(x.n) })) };
}

function whyNot(windows: SourceWindow[] | null, doc: HeldDoc): Why | null {
  if (!windows?.length) return 'off';
  const mine = windows.filter((w) => w.branchCode === doc.branchCode);
  if (!mine.length) return 'branch';
  const d = doc.docDate.slice(0, 10);
  if (mine.some((w) => w.from <= d && (w.until === null || d <= w.until))) return null;
  return mine.some((w) => d < w.from) ? 'before' : 'after';
}

const WORDS: Record<Why, (s: string, d: HeldDoc) => string> = {
  off: (s) => `Nguồn ${s} chưa bật ở đơn vị này`,
  branch: (s, d) => `Nguồn ${s} chưa bật ở chi nhánh ${d.branchCode}`,
  before: (s, d) => `Ngày ${d.docDate.slice(0, 10)} trước ngày bắt đầu nhận của nguồn ${s} ở chi nhánh ${d.branchCode}`,
  after: (s, d) => `Ngày ${d.docDate.slice(0, 10)} sau ngày cuối nhận của nguồn ${s} ở chi nhánh ${d.branchCode}`,
};

/** Câu báo khi cấu hình nguồn đọc lỗi (chứng từ được giữ chờ kèm câu này). */
export const brokenConfigNote = (source: string, why: string) => `Cấu hình nguồn ${source} ${why}: chứng từ được giữ, chưa ghi sổ; báo quản trị kiểm cấu hình nguồn bán`;

/**
 * Cửa nhận của nguồn phải giữ. Chưa bật, sai chi nhánh, ngoài khoảng ngày ⇒ 409 CONFLICT, mã riêng ở `details.retailSource` (không lưu chứng từ:
 * giao dịch của lời gọi bị huỷ). Cấu hình đọc lỗi ⇒ trả câu báo để cổng giữ chờ. Không thuộc nguồn nào ⇒ null, không đọc CSDL.
 */
export async function admitHeldSource(trx: Db, tenantId: string, doc: HeldDoc): Promise<{ source: HeldSource; broken: string | null } | null> {
  const source = heldSourceOf(doc);
  if (!source) return null;
  const r = await readWindows(trx, tenantId, source.source);
  if ('broken' in r) return { source, broken: brokenConfigNote(source.source, r.broken) };
  const why = whyNot(r.windows, doc);
  if (!why) return { source, broken: null };
  const message = WORDS[why](source.source, doc);
  throw Errors.conflict(`${message} (${NOT_ACTIVE})`, { retailSource: { code: NOT_ACTIVE, reason: why, source: source.source, message,
    hint: 'Dừng gửi và hỏi lại trạng thái nguồn; quản trị Kế toán bật nguồn cho đúng chi nhánh, đúng ngày rồi mới gửi.', help_code: `retail_source_not_active_${why}` } });
}

// [2027-01-02 01:08 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — cùng hàm với cửa nạp cho tiền kiểm (R-INTAKE-4)
/** Phát hiện của tiền kiểm trên chứng từ THÔ. Dùng mã IN-BIZ-003 có sẵn; mã riêng cho "nguồn chưa bật" cần thêm vào danh mục IN-* (tệp của dòng khác). */
export async function heldSourceFindings(trx: Db, tenantId: string, raw: { docKey?: unknown; docType?: unknown; sourceSystem?: unknown; branchCode?: unknown; docDate?: unknown }): Promise<IntakeFinding[]> {
  const c = claim({ ...raw, docKey: typeof raw.docKey === 'string' ? raw.docKey.trim() : raw.docKey });
  if (!c) return [];
  if (c.mismatch) return [intakeFinding('IN-BIZ-003', c.mismatch.field, { got: c.mismatch.got, expected: c.mismatch.expected })];
  if (typeof raw.branchCode !== 'string' || typeof raw.docDate !== 'string') return []; // khuôn đã báo thiếu trường
  const r = await readWindows(trx, tenantId, c.source.source);
  if ('broken' in r) return [];
  const doc = raw as HeldDoc;
  const why = whyNot(r.windows, doc);
  return why ? [intakeFinding('IN-BIZ-003', why === 'branch' ? 'branchCode' : why === 'off' ? 'sourceSystem' : 'docDate', { got: `${WORDS[why](c.source.source, doc)} (${NOT_ACTIVE}: ${why})`, expected: 'nguồn đang bật cho chi nhánh và ngày của chứng từ' })] : [];
}
