// @bizcity-layer K kernel/store-day
// [2026-12-24 02:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — lần chuyển sổ Store Day (chữ chốt BL-30-CONG-GHI-SO.md §2, §4)
/**
 * LẦN CHUYỂN SỔ. Đóng ngày là quyết định; chuyển sổ là ghi (STORE-DAY §7 dòng 2: tách hai bước).
 *   cấp  (grantTransfer): ngày phải đã đóng, không cần kiểm lại. Một lần chuyển cho một quyết định (rev): hai người cấp cùng lúc nhận CÙNG lần chuyển.
 *        Khoá danh sách chứng từ trong phạm vi của ngày đang chờ / lỗi, kèm PHIÊN BẢN tại lúc cấp.
 *   chạy (runTransfer): mỗi chứng từ một SAVEPOINT, ghi qua đúng cửa nạp `postDocumentIn` với biến giao dịch mang mã lần chuyển (cổng chỉ cho qua
 *        trong lần chuyển hợp lệ). Chạy lại cùng mã chỉ ghi phần còn thiếu; chứng từ đã ghi không ghi lại ⇒ không nhân đôi doanh thu, tiền, tồn.
 *   đối soát: khi mọi chứng từ đã ghi, so số chứng từ, phiên bản đã ghi, số bút toán, tổng tiền giữa lần chuyển và sổ.
 * Trạng thái lần chuyển: duoc-phep → dang-ghi → da-ghi-du | ghi-mot-phan; dung (dữ liệu muộn / mở lại). "Đã ghi đủ" chỉ khi đủ từng chứng từ.
 */
import { sql } from 'kysely';
import { AppError, Errors } from '@bizcity/platform/core/errors';
import { assertDateRules } from '@bizcity/platform/core/date-rules';
import type { AuthContext } from '@bizcity/platform/core/auth';
import type { Db } from '@bizcity/platform/db/client';
import { ingestDocumentSchema, type IngestDocument } from '@ketoan/contracts';
import { postDocumentIn } from '../documents/document.service.js';
import { dayPrefixes } from './day.js'; // [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — phần ngày
import { lockDay, TRANSFER_SETTING, type DayRow, type GateReason } from './gate.js';

const reason = (code: string, message: string, hint: string): GateReason => ({ code, message, hint, help_code: `store_day_${code.toLowerCase()}` });
const reject = (r: GateReason) => Errors.conflict(`${r.message} (${r.code})`, { storeDay: r });

export type TransferState = 'duoc-phep' | 'dang-ghi' | 'da-ghi-du' | 'ghi-mot-phan' | 'dung';
export interface TransferDoc { docKey: string; docNo: string; version: number; total: number; status: 'cho' | 'da-ghi' | 'loi'; error: string | null; postedAt: string | null; entryIds: string[] }
export interface TransferView {
  id: string; branchCode: string; businessDate: string; decisionRev: number; status: TransferState;
  total: number; posted: number; failed: number; pending: number; stoppedReason: string | null;
  grantedBy: string; grantedAt: string; lastRunAt: string | null; reconciledAt: string | null; reconciliation: unknown;
  docs: TransferDoc[];
}

/** Chứng từ trong phạm vi của ngày theo tiền tố, chi nhánh, ngày chứng từ. */
async function dayDocs(trx: Db, tenantId: string, branchId: string, date: string, prefixes: string[], statuses: string[]) {
  if (!prefixes.length) return [];
  const like = sql.join(prefixes.map((p) => sql`doc_key LIKE ${`${p.replace(/[\\%_]/g, (m) => `\\${m}`)}%`}`), sql` OR `);
  return (await sql<{ id: string; doc_key: string; version: number; total: string; status: string }>`
    SELECT id::text AS id, doc_key, version, total::text AS total, status FROM accounting_events
     WHERE tenant_id = ${tenantId} AND branch_id = ${branchId} AND doc_date = ${date} AND status IN (${sql.join(statuses)}) AND (${like})
     ORDER BY id`.execute(trx)).rows;
}

/** Cấp lần chuyển cho quyết định đóng hiện hành. Đã có ⇒ trả lần chuyển đó (idempotent theo ngày × rev). */
// [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — cấp lần chuyển cho một phần ngày
export async function grantTransfer(trx: Db, auth: AuthContext, branchId: string, date: string, dayPart = ''): Promise<string> {
  const day = await lockDay(trx, auth.tenantId, branchId, date, dayPart);
  assertDayTransferable(day, date);
  const found = (await sql<{ id: string }>`SELECT id::text AS id FROM store_day_transfers WHERE store_day_id = ${day.id} AND decision_rev = ${day.rev}`.execute(trx)).rows[0];
  if (found) return found.id;
  const docs = await dayDocs(trx, auth.tenantId, branchId, date, await dayPrefixes(trx, auth.tenantId, dayPart), ['pending', 'error']);
  const t = (await sql<{ id: string }>`INSERT INTO store_day_transfers (tenant_id, store_day_id, decision_rev, tong, cap_boi)
    VALUES (${auth.tenantId}, ${day.id}, ${day.rev}, ${docs.length}, ${auth.actor}) RETURNING id::text AS id`.execute(trx)).rows[0]!;
  if (docs.length) {
    await sql`INSERT INTO store_day_transfer_docs (transfer_id, tenant_id, event_id, doc_key, version, total)
      SELECT ${t.id}, ${auth.tenantId}, x.event_id::bigint, x.doc_key, x.version::int, x.total::numeric
        FROM jsonb_to_recordset(${JSON.stringify(docs.map((d) => ({ event_id: d.id, doc_key: d.doc_key, version: d.version, total: d.total })))}::jsonb)
             AS x(event_id text, doc_key text, version int, total text)`.execute(trx);
  }
  return t.id;
}

function assertDayTransferable(day: DayRow, date: string): void {
  if (day.trang_thai !== 'da-dong') {
    throw reject(reason('STORE_DAY_NOT_CLOSED', `Ngày ${date} ${day.trang_thai === 'da-mo-lai' ? 'đã mở lại' : 'chưa đóng'}: chưa được chuyển sổ`, 'Đóng ngày trước, rồi chuyển sổ.'));
  }
  if (day.can_kiem_lai) throw reject(reason('STORE_DAY_DECISION_STALE', `Ngày ${date} có dữ liệu đến muộn sau khi đóng: cần kiểm lại`, 'Kiểm lại và đóng lại ngày, rồi chuyển sổ.'));
}

/**
 * Chạy (hoặc chạy tiếp) lần chuyển: chỉ ghi chứng từ chưa ghi. Lỗi của một chứng từ không chặn chứng từ khác.
 * limit: ghi tối đa n chứng từ trong lượt này (ngày lớn: mỗi lượt một giao dịch ngắn, khoá dòng ngày không lâu); còn `pending` > 0 thì gọi tiếp.
 * Chứng từ chờ ghi trước, chứng từ lỗi thử lại sau, để chứng từ lỗi không chặn tiến độ.
 */
export async function runTransfer(trx: Db, auth: AuthContext, transferId: string, opts: { limit?: number } = {}): Promise<TransferView> {
  const t = (await sql<{ store_day_id: string; decision_rev: number; trang_thai: TransferState; branch_id: string; business_date: string; phan_ngay: string }>`
    SELECT t.store_day_id::text AS store_day_id, t.decision_rev, t.trang_thai, d.branch_id::text AS branch_id, to_char(d.business_date, 'YYYY-MM-DD') AS business_date, d.phan_ngay
      FROM store_day_transfers t JOIN store_days d ON d.id = t.store_day_id WHERE t.id = ${transferId} AND t.tenant_id = ${auth.tenantId}`.execute(trx)).rows[0];
  if (!t) throw Errors.notFound('lần chuyển sổ');
  const day = await lockDay(trx, auth.tenantId, t.branch_id, t.business_date, t.phan_ngay);
  if (t.trang_thai === 'dung' || t.decision_rev !== day.rev) {
    throw reject(reason('STORE_DAY_DECISION_STALE', `Lần chuyển ${transferId} đã dừng hoặc quyết định đóng đã đổi`, 'Kiểm lại và đóng lại ngày, rồi chuyển sổ bằng lần chuyển mới.'));
  }
  assertDayTransferable(day, t.business_date);
  if (t.trang_thai !== 'da-ghi-du') {
    await sql`UPDATE store_day_transfers SET trang_thai = 'dang-ghi', chay_luc = now() WHERE id = ${transferId}`.execute(trx);
    // [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — phần ngày của nguồn: đơn bán, phiếu trả, phiếu thu (phiếu trả ghi trước đơn gốc thì mất liên kết bút toán); quầy giữ thứ tự cũ
    const order = t.phan_ngay ? sql`(trang_thai = 'loi'), (SELECT CASE e.doc_type WHEN 'sale' THEN 0 WHEN 'sale_return' THEN 1 ELSE 2 END FROM accounting_events e WHERE e.id = event_id), event_id` : sql`(trang_thai = 'loi'), event_id`;
    const todo = (await sql<{ event_id: string; version: number }>`SELECT event_id::text AS event_id, version FROM store_day_transfer_docs
      WHERE transfer_id = ${transferId} AND trang_thai <> 'da-ghi' ORDER BY ${order}
      ${opts.limit ? sql`LIMIT ${opts.limit}` : sql``}`.execute(trx)).rows;
    for (const d of todo) await postOne(trx, auth, transferId, d.event_id, d.version);
    await finish(trx, transferId);
  }
  return (await getTransfer(trx, auth.tenantId, transferId))!;
}

async function postOne(trx: Db, auth: AuthContext, transferId: string, eventId: string, version: number): Promise<void> {
  await sql`SAVEPOINT store_day_chuyen`.execute(trx);
  try {
    await sql`SELECT set_config(${TRANSFER_SETTING}, ${transferId}, true)`.execute(trx);
    const row = (await sql<{ payload: unknown; version: number; doc_date: string; status: string; posted_version: number | null; cancel_requested_at: Date | null }>`
      SELECT payload, version, to_char(doc_date, 'YYYY-MM-DD') AS doc_date, status, posted_version, cancel_requested_at FROM accounting_events WHERE id = ${eventId} AND tenant_id = ${auth.tenantId}`.execute(trx)).rows[0];
    if (!row) throw Errors.notFound('chứng từ');
    // Chứng từ đã huỷ / đang xin huỷ sau khi cấp: không ghi (thông thường lần chuyển đã bị dừng ở storeDayOnCancel; chặn thêm ở đây).
    if (row.status === 'cancelled' || row.cancel_requested_at) throw reject(reason('STORE_DAY_DOC_CANCELLED', 'Chứng từ đã huỷ hoặc đang xin huỷ sau khi cấp lần chuyển', 'Kiểm lại và đóng lại ngày, rồi chuyển sổ bằng lần chuyển mới.'));
    let entryIds: string[] = [];
    // Đã ghi đúng phiên bản đã khoá (vd lượt trước ghi xong mà mất kết quả): không ghi lại.
    if (!(row.status === 'posted' && row.posted_version === version && row.version === version)) {
      const parsed = ingestDocumentSchema.safeParse(row.payload);
      if (!parsed.success) throw Errors.validation('Chứng từ không đúng khuôn, sửa ở ACC14');
      await assertDateRules(trx, auth, 'lập', [row.doc_date]);
      const r = await postDocumentIn(trx, auth, { ...parsed.data, version: row.version } as IngestDocument, { post: true, force: true });
      entryIds = r.entryIds ?? [];
    }
    await sql`SELECT set_config(${TRANSFER_SETTING}, '', true)`.execute(trx);
    await sql`UPDATE store_day_transfer_docs SET trang_thai = 'da-ghi', loi = NULL, ghi_luc = now() WHERE transfer_id = ${transferId} AND event_id = ${eventId}`.execute(trx);
    void entryIds;
    await sql`RELEASE SAVEPOINT store_day_chuyen`.execute(trx);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    await sql`ROLLBACK TO SAVEPOINT store_day_chuyen`.execute(trx);
    await sql`SELECT set_config(${TRANSFER_SETTING}, '', true)`.execute(trx);
    const message = `${err.message}${Array.isArray(err.details) ? `: ${(err.details as string[]).join('; ')}` : ''}`.slice(0, 1000);
    await sql`UPDATE store_day_transfer_docs SET trang_thai = 'loi', loi = ${message} WHERE transfer_id = ${transferId} AND event_id = ${eventId}`.execute(trx);
    // ACC14 thấy chứng từ lỗi kèm lý do; trạng thái chờ / lỗi không bao giờ được hiểu là đã ghi.
    await sql`UPDATE accounting_events SET status = 'error', error_code = ${err.code}, error_message = ${message} WHERE id = ${eventId} AND status <> 'posted'`.execute(trx);
  }
}

/** Đếm lại và đối soát sau ghi: "Đã ghi đủ" khi đủ từng chứng từ; đối soát khi số chứng từ, phiên bản, bút toán, tổng tiền khớp sổ. */
async function finish(trx: Db, transferId: string): Promise<void> {
  const c = (await sql<{ tong: string; da_ghi: string; loi: string }>`SELECT count(*)::text AS tong, count(*) FILTER (WHERE trang_thai = 'da-ghi')::text AS da_ghi,
      count(*) FILTER (WHERE trang_thai = 'loi')::text AS loi FROM store_day_transfer_docs WHERE transfer_id = ${transferId}`.execute(trx)).rows[0]!;
  const tong = Number(c.tong); const daGhi = Number(c.da_ghi); const loi = Number(c.loi);
  const du = daGhi === tong;
  let doiSoat: unknown = null;
  if (du) {
    const r = (await sql<{ docs: string; khop_phien_ban: string; co_but_toan: string; tong_khoa: string | null; tong_so: string | null }>`
      SELECT count(*)::text AS docs,
             count(*) FILTER (WHERE e.status = 'posted' AND e.posted_version = d.version AND e.version = d.version)::text AS khop_phien_ban,
             count(*) FILTER (WHERE EXISTS (SELECT 1 FROM ledger_entries le WHERE le.event_id = d.event_id AND le.status = 'posted' AND NOT le.is_reversal))::text AS co_but_toan,
             sum(d.total)::text AS tong_khoa, sum(e.total)::text AS tong_so
        FROM store_day_transfer_docs d JOIN accounting_events e ON e.id = d.event_id WHERE d.transfer_id = ${transferId}`.execute(trx)).rows[0]!;
    const khop = Number(r.khop_phien_ban) === tong && Number(r.co_but_toan) === tong && Number(r.tong_khoa ?? 0) === Number(r.tong_so ?? 0);
    doiSoat = { docs: tong, matchedVersion: Number(r.khop_phien_ban), withEntries: Number(r.co_but_toan), lockedTotal: Number(r.tong_khoa ?? 0), ledgerDocTotal: Number(r.tong_so ?? 0), ok: khop };
  }
  await sql`UPDATE store_day_transfers SET tong = ${tong}, da_ghi = ${daGhi}, loi = ${loi},
      trang_thai = ${du ? 'da-ghi-du' : 'ghi-mot-phan'},
      doi_soat = ${doiSoat === null ? null : JSON.stringify(doiSoat)}::jsonb,
      doi_soat_luc = ${du && (doiSoat as { ok: boolean }).ok ? sql`now()` : null}
    WHERE id = ${transferId}`.execute(trx);
}

/** Tra lại lần chuyển theo mã (mất kết nối giữa chừng: đọc kết quả thật trước khi thử lại). */
export async function getTransfer(trx: Db, tenantId: string, transferId: string): Promise<TransferView | null> {
  const t = (await sql<{ id: string; decision_rev: number; trang_thai: TransferState; tong: number; da_ghi: number; loi: number; ly_do_dung: string | null;
    cap_boi: string; cap_luc: Date; chay_luc: Date | null; doi_soat_luc: Date | null; doi_soat: unknown; branch_code: string; business_date: string }>`
    SELECT t.id::text AS id, t.decision_rev, t.trang_thai, t.tong, t.da_ghi, t.loi, t.ly_do_dung, t.cap_boi, t.cap_luc, t.chay_luc, t.doi_soat_luc, t.doi_soat,
           b.code AS branch_code, to_char(d.business_date, 'YYYY-MM-DD') AS business_date
      FROM store_day_transfers t JOIN store_days d ON d.id = t.store_day_id JOIN branches b ON b.id = d.branch_id
     WHERE t.id = ${transferId} AND t.tenant_id = ${tenantId}`.execute(trx)).rows[0];
  if (!t) return null;
  const docs = (await sql<{ doc_key: string; doc_no: string; version: number; total: string | null; trang_thai: TransferDoc['status']; loi: string | null; ghi_luc: Date | null; entry_ids: string[] | null }>`
    SELECT d.doc_key, e.doc_no, d.version, d.total::text AS total, d.trang_thai, d.loi, d.ghi_luc,
           (SELECT array_agg(le.id::text ORDER BY le.id) FROM ledger_entries le WHERE le.event_id = d.event_id AND le.status = 'posted' AND NOT le.is_reversal) AS entry_ids
      FROM store_day_transfer_docs d JOIN accounting_events e ON e.id = d.event_id WHERE d.transfer_id = ${transferId} ORDER BY d.event_id`.execute(trx)).rows;
  const posted = docs.filter((d) => d.trang_thai === 'da-ghi').length;
  const failed = docs.filter((d) => d.trang_thai === 'loi').length;
  return {
    id: t.id, branchCode: t.branch_code, businessDate: t.business_date, decisionRev: t.decision_rev, status: t.trang_thai,
    total: docs.length, posted, failed, pending: docs.length - posted - failed, stoppedReason: t.ly_do_dung,
    grantedBy: t.cap_boi, grantedAt: t.cap_luc.toISOString(), lastRunAt: t.chay_luc?.toISOString() ?? null,
    reconciledAt: t.doi_soat_luc?.toISOString() ?? null, reconciliation: t.doi_soat,
    docs: docs.map((d) => ({ docKey: d.doc_key, docNo: d.doc_no, version: d.version, total: Number(d.total ?? 0), status: d.trang_thai, error: d.loi,
      postedAt: d.ghi_luc?.toISOString() ?? null, entryIds: d.entry_ids ?? [] })),
  };
}

/** Các lần chuyển của một ngày (mới nhất trước). */
export async function transfersOfDay(trx: Db, tenantId: string, dayId: string): Promise<TransferView[]> {
  const ids = (await sql<{ id: string }>`SELECT id::text AS id FROM store_day_transfers WHERE tenant_id = ${tenantId} AND store_day_id = ${dayId} ORDER BY id DESC`.execute(trx)).rows;
  const out: TransferView[] = [];
  for (const r of ids) { const v = await getTransfer(trx, tenantId, r.id); if (v) out.push(v); }
  return out;
}

/** Chứng từ trong phạm vi của ngày theo trạng thái sổ (đọc cho màn hình): pending / posted / error là ba danh sách riêng. */
// [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đọc theo phần ngày
export async function docsOfDay(trx: Db, tenantId: string, branchId: string, date: string, dayPart = '') {
  const prefixes = await dayPrefixes(trx, tenantId, dayPart);
  const rows = (await sql<{ doc_key: string; doc_no: string; doc_type: string; version: number; status: string; posted_version: number | null; total: string; error_code: string | null; error_message: string | null }>`
    SELECT doc_key, doc_no, doc_type, version, status, posted_version, total::text AS total, error_code, error_message FROM accounting_events
     WHERE tenant_id = ${tenantId} AND branch_id = ${branchId} AND doc_date = ${date}
       AND (${prefixes.length ? sql.join(prefixes.map((p) => sql`doc_key LIKE ${`${p.replace(/[\\%_]/g, (m) => `\\${m}`)}%`}`), sql` OR `) : sql`false`})
     ORDER BY id`.execute(trx)).rows;
  const one = (r: (typeof rows)[number]) => ({ docKey: r.doc_key, docNo: r.doc_no, docType: r.doc_type, version: r.version, postedVersion: r.posted_version, total: Number(r.total), code: r.error_code, message: r.error_message });
  return {
    pending: rows.filter((r) => r.status === 'pending').map(one),
    posted: rows.filter((r) => r.status === 'posted').map(one),
    error: rows.filter((r) => r.status === 'error').map(one),
  };
}
