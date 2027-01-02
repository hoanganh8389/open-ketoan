// @bizcity-layer K kernel/store-day
// [2026-12-24 02:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — cổng ghi sổ Store Day ở Accounting Kernel (chữ chốt BL-30-CONG-GHI-SO.md §3)
/**
 * CỔNG GHI SỔ STORE DAY. `postDocumentInner` gọi `storeDayGate` MỘT lần, ngay trước bước định khoản; mọi đường ghi chứng từ nghiệp vụ
 * (ACC14 một / nhiều, tự ghi khi nhận, API trực tiếp, cổng sổ của module, xác nhận nhận tiền, bể chờ) đều qua đó, nên chặn ở đây là đủ.
 *
 * Phạm vi do app đăng ký (`registerStoreDayScope`): chủ chốt 24/12 (STORE-DAY §7 dòng 1) là MỘT cờ — chế độ ghi sổ POS. Chưa đăng ký ⇒
 * cổng không làm gì. Ngoài cổng, ghi ngay như hiện hành (§7 dòng 3, 4, 7, 10): đơn ghi nợ, thu nợ tại quầy, chứng từ đến sau khi ngày đã đóng
 * (ghi ngay + bắt đánh giá lại ngày), cửa hàng ngoại lệ. Kernel tự nhận ra các ngoại lệ từ nội dung chứng từ và trạng thái ngày.
 *
 * Trong phạm vi:
 *   - ngày chưa đóng / đã mở lại: nhận ⇒ giữ `pending` (mã SD-HOLD), ghi ⇒ từ chối STORE_DAY_TRANSFER_REQUIRED. Sổ cái không đổi.
 *   - ngày đã đóng: chỉ ghi được trong lần chuyển hợp lệ (biến giao dịch `bizcity.store_day_transfer`, không gửi được qua API), đúng phiên bản
 *     đã khoá, quyết định còn hiệu lực. Chứng từ / phiên bản MỚI tới sau khi đóng là dữ liệu muộn: ghi ngay, thêm lần kiểm, bắt đánh giá lại,
 *     dừng lần chuyển chưa xong.
 *
 * Nguồn phải giữ (`sources.ts`, vd Open CRM) đi nhánh riêng `heldSourceGate`: luật "ghi ngay" ở trên không áp, phần ngày riêng, chứng từ muộn cũng chờ.
 */
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import type { AuthContext } from '@bizcity/platform/core/auth';
import type { Db } from '@bizcity/platform/db/client';
import { emitEvent } from '@bizcity/platform/core/events';
// [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — cổng theo nguồn
import { admitHeldSource, heldSourceOf, heldSourceOfKey, heldSourceScope, registerHeldSourceWindows, type HeldSource, type HeldSourceScope, type SourceWindowsReader } from './sources.js';

/** Phạm vi Store Day của một đơn vị: tiền tố docKey thuộc phạm vi, chi nhánh ngoại lệ ghi ngay. null = đơn vị không áp Store Day. */
export interface StoreDayScope { prefixes: string[]; exceptBranches: string[] }
export type StoreDayScopeResolver = (trx: Db, tenantId: string) => Promise<StoreDayScope | null>;

let resolver: StoreDayScopeResolver | undefined;
// [2027-01-02 05:40 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — cùng hai hàm đăng ký / hỏi phạm vi, thêm dạng có mã nguồn cho nguồn phải giữ; gọi không có mã nguồn = phạm vi quầy, không đổi
/** App đăng ký một lần (thứ tự bật: BL-30-CONG-GHI-SO §8). Truyền undefined để gỡ. Có mã nguồn: hàm đọc khoảng ngày đang áp của nguồn phải giữ đó. */
export function registerStoreDayScope(fn: StoreDayScopeResolver | undefined): void;
export function registerStoreDayScope(source: string, fn: SourceWindowsReader | undefined): void;
export function registerStoreDayScope(a: string | StoreDayScopeResolver | undefined, fn?: SourceWindowsReader): void {
  if (typeof a === 'string') registerHeldSourceWindows(a, fn); else resolver = a;
}
/** Phạm vi đang áp. Không có mã nguồn: của quầy. Có mã nguồn: của nguồn phải giữ đó, null = Kernel không giữ nguồn này. */
export async function storeDayScopeOf(trx: Db, tenantId: string): Promise<StoreDayScope | null>;
export async function storeDayScopeOf(trx: Db, tenantId: string, source: string): Promise<HeldSourceScope | null>;
export async function storeDayScopeOf(trx: Db, tenantId: string, source?: string): Promise<StoreDayScope | HeldSourceScope | null> {
  if (source !== undefined) return heldSourceScope(trx, tenantId, source);
  return resolver ? resolver(trx, tenantId) : null;
}

/** Biến giao dịch mang mã lần chuyển đang chạy (set_config(…, true): chỉ sống trong giao dịch, nguồn ngoài không đặt được). */
export const TRANSFER_SETTING = 'bizcity.store_day_transfer';
/** Mã giữ chứng từ chờ Store Day ở ACC14 (accounting_events.error_code). Tên nháp, chờ chủ chốt (Q-G4). */
export const HOLD_CODE = 'SD-HOLD';
// [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — nguồn phải giữ: chứng từ tới khi phần ngày đã đóng thì chờ, không ghi ngay như quầy (STORE-DAY §7 dòng 20)
export const LATE_CODE = 'SD-LATE';

/** Lý do nhìn thấy được (R-ERROR-UX), cùng khuôn `Reason` của mô hình BL-30. */
export interface GateReason { code: string; message: string; hint: string; help_code: string }
const reason = (code: string, message: string, hint: string): GateReason => ({ code, message, hint, help_code: `store_day_${code.toLowerCase()}` });
const reject = (r: GateReason) => Errors.conflict(`${r.message} (${r.code})`, { storeDay: r });

export interface GateDoc {
  docKey: string; docType: string; branchCode: string; docDate: string; version: number;
  payments?: readonly { amount: number; methodCode?: string }[]; totals: { total: number };
}

/**
 * Đơn ghi nợ và thu nợ tại quầy: ghi ngay (STORE-DAY §7 dòng 3). "Ghi nợ" = có phần thanh toán bằng hình thức ghi nợ
 * (payment_methods.is_receivable, như CONGNO — cùng cách quy tắc bán hàng và intake/collection nhận ra nợ) hoặc tổng thanh toán < tổng tiền.
 * Định nghĩa chờ chủ xác nhận (Q-G6).
 */
export async function postsNowByPolicy(trx: Db, tenantId: string, doc: GateDoc): Promise<boolean> {
  if (doc.docType === 'customer_payment') return true;
  if (doc.docType !== 'sale') return false;
  const pays = doc.payments ?? [];
  const paid = pays.reduce((s, p) => s + Math.round(Number(p.amount) * 100), 0);
  if (paid < Math.round(Number(doc.totals.total) * 100)) return true;
  const codes = [...new Set(pays.map((p) => p.methodCode).filter((c): c is string => Boolean(c)))];
  if (!codes.length) return false;
  const r = await sql<{ code: string }>`SELECT code FROM payment_methods WHERE tenant_id = ${tenantId} AND is_receivable AND code = ANY(${codes}::text[]) LIMIT 1`.execute(trx);
  return r.rows.length > 0;
}

export function inScope(scope: StoreDayScope | null, doc: Pick<GateDoc, 'docKey' | 'branchCode'>): boolean {
  return Boolean(scope && scope.prefixes.some((p) => doc.docKey.startsWith(p)) && !scope.exceptBranches.includes(doc.branchCode));
}

export interface DayRow { id: string; trang_thai: 'chua-dong' | 'da-dong' | 'da-mo-lai'; rev: number; can_kiem_lai: boolean }

/** Khoá dòng ngày (tạo nếu chưa có) cho tới hết giao dịch: đóng, mở lại, chuyển và cổng cùng xếp hàng trên một dòng. */
// [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — phần ngày: '' = ngày của quầy như cũ (0283)
export async function lockDay(trx: Db, tenantId: string, branchId: string, date: string, dayPart = ''): Promise<DayRow> {
  await sql`INSERT INTO store_days (tenant_id, branch_id, business_date, phan_ngay) VALUES (${tenantId}, ${branchId}, ${date}, ${dayPart})
            ON CONFLICT (tenant_id, branch_id, business_date, phan_ngay) DO NOTHING`.execute(trx);
  const r = (await sql<DayRow>`SELECT id::text AS id, trang_thai, rev, can_kiem_lai FROM store_days
    WHERE tenant_id = ${tenantId} AND branch_id = ${branchId} AND business_date = ${date} AND phan_ngay = ${dayPart} FOR UPDATE`.execute(trx)).rows[0];
  if (!r) throw new Error('Không khoá được dòng ngày Store Day');
  return r;
}

/** Dừng các lần chuyển chưa xong của ngày (dữ liệu muộn, mở lại). Phần đã ghi giữ nguyên. */
export async function stopTransfers(trx: Db, dayId: string, why: string): Promise<number> {
  const r = await sql`UPDATE store_day_transfers SET trang_thai = 'dung', ly_do_dung = ${why}
    WHERE store_day_id = ${dayId} AND trang_thai IN ('duoc-phep', 'dang-ghi', 'ghi-mot-phan')`.execute(trx);
  return Number(r.numAffectedRows ?? 0);
}

// [2026-12-24 09:00 PM Johnny Chu - Chu Hoàng Anh] BL-30-HOITU-L1 — L1-H2: báo dữ liệu muộn ra ngoài để nghĩa vụ lõi pos.close-day được kiểm lại (BL-30-HOI-TU-LANE-2 §2 bước 6)
/** Sự kiện phát cùng giao dịch khi ngày đã đóng nhận dữ liệu muộn hoặc bị huỷ chứng từ; app nghe để gọi reevaluateDuties. */
export const STORE_DAY_LATE_EVENT = 'ke-toan.store-day.late';

/** Dữ liệu muộn của ngày đã đóng (U30-05): thêm MỘT lần kiểm (giữ lần cũ), bắt đánh giá lại, dừng lần chuyển chưa xong. Không mở lại ngày, không mở kỳ. */
async function markLate(trx: Db, day: DayRow, docNo: string, where: { tenantId: string; branchId: string; date: string; dayPart?: string }, cause: 'du-lieu-muon' | 'huy-chung-tu' = 'du-lieu-muon'): Promise<void> {
  const at = new Date().toISOString();
  await sql`UPDATE store_days SET can_kiem_lai = true, updated_at = now(),
              lan_kiem = lan_kiem || jsonb_build_array(jsonb_build_object('no', jsonb_array_length(lan_kiem) + 1, 'cause', ${cause}::text, 'at', ${at}::text, 'docNo', ${docNo}::text))
            WHERE id = ${day.id}`.execute(trx);
  await stopTransfers(trx, day.id, `${cause === 'huy-chung-tu' ? 'Huỷ chứng từ' : 'Dữ liệu đến muộn'}: ${docNo}`);
  await emitEvent(trx, { tenantId: where.tenantId, type: STORE_DAY_LATE_EVENT, source: 'ke-toan', subject: `store-day:${day.id}`,
    dedupeKey: `store-day-late:${day.id}:${at}:${docNo}`, actor: { kind: 'system', id: 'kernel:store-day' },
    data: { storeDayId: day.id, branchId: where.branchId, businessDate: where.date, docNo, cause, ...(where.dayPart ? { dayPart: where.dayPart } : {}) } });
}

// [2026-12-24 05:10 PM Johnny Chu - Chu Hoàng Anh] BL-30 — huỷ chứng từ của ngày đã đóng là thay đổi dữ liệu ngày (S0 ĐG-13 của lane 2)
/**
 * Huỷ (hoặc xin huỷ) một chứng từ trong phạm vi khi ngày của nó đã đóng: như dữ liệu muộn — thêm lần kiểm, bắt đánh giá lại, dừng lần chuyển
 * chưa xong. Lần chuyển cũ không ghi được chứng từ đã đổi; đóng lại ngày thì lần chuyển mới lấy đúng tập còn chờ. Ngày chưa đóng: không làm gì.
 */
export async function storeDayOnCancel(trx: Db, tenantId: string, row: { doc_key: string; doc_no: string; branch_id: string | number | null; doc_date: string | Date }): Promise<void> {
  if (row.branch_id == null) return;
  // [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — chứng từ của nguồn phải giữ: xét phần ngày của nguồn, không hỏi cấu hình (nguồn đã tắt vẫn phải kiểm lại)
  const dayPart = heldSourceOfKey(row.doc_key)?.dayPart ?? '';
  if (!dayPart && !(await cancelInScope(trx, tenantId, row.doc_key, row.branch_id))) return;
  const date = row.doc_date instanceof Date ? row.doc_date.toISOString().slice(0, 10) : String(row.doc_date).slice(0, 10);
  const day = (await sql<DayRow>`SELECT id::text AS id, trang_thai, rev, can_kiem_lai FROM store_days
    WHERE tenant_id = ${tenantId} AND branch_id = ${row.branch_id} AND business_date = ${date} AND phan_ngay = ${dayPart} FOR UPDATE`.execute(trx)).rows[0];
  if (day?.trang_thai === 'da-dong') await markLate(trx, day, row.doc_no, { tenantId, branchId: String(row.branch_id), date, dayPart }, 'huy-chung-tu');
}

async function cancelInScope(trx: Db, tenantId: string, docKey: string, branchId: string | number): Promise<boolean> {
  const scope = await storeDayScopeOf(trx, tenantId);
  if (!scope) return false;
  const b = (await sql<{ code: string }>`SELECT code FROM branches WHERE id = ${branchId} AND tenant_id = ${tenantId}`.execute(trx)).rows[0];
  return Boolean(b && inScope(scope, { docKey, branchCode: b.code }));
}

export type GateResult = { pass: true; late?: boolean } | { pass: false; code: typeof HOLD_CODE | typeof LATE_CODE; message: string };

export interface GateCall { branchId: string; docId: string; explicit: boolean; newVersion: boolean; preview?: boolean }

/**
 * explicit = lời gọi muốn ghi ngay (ACC14, `post`); newVersion = lời gọi này vừa lưu chứng từ mới / phiên bản mới; preview = giao dịch sẽ huỷ.
 */
export async function storeDayGate(trx: Db, auth: AuthContext, doc: GateDoc & { docNo?: string; sourceSystem?: string }, c: GateCall): Promise<GateResult> {
  if (c.preview) return { pass: true };
  // [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — nguồn phải giữ rẽ ra trước khi hỏi phạm vi quầy; nguồn khác đi tiếp đúng đường cũ
  const held = await heldSourceGate(trx, auth, doc, c);
  if (held) return held;
  const scope = await storeDayScopeOf(trx, auth.tenantId);
  if (!inScope(scope, doc) || await postsNowByPolicy(trx, auth.tenantId, doc)) return { pass: true };
  const date = doc.docDate.slice(0, 10);
  const day = await lockDay(trx, auth.tenantId, c.branchId, date);
  const where = `${doc.branchCode} ngày ${date}`;

  const transferId = await runningTransfer(trx);
  if (transferId) { await assertInTransfer(trx, auth, doc, c, day, where, transferId); return { pass: true }; }

  if (day.trang_thai === 'da-dong') {
    // STORE-DAY §7 dòng 4, 7: bill / phiên bản đến sau khi đóng ghi ngay, tạo lần kiểm mới, bắt đánh giá lại ngày.
    if (c.newVersion) { await markLate(trx, day, doc.docNo ?? doc.docKey, { tenantId: auth.tenantId, branchId: c.branchId, date }); return { pass: true, late: true }; }
    throw reject(day.can_kiem_lai
      ? reason('STORE_DAY_DECISION_STALE', `Ngày ${where} có dữ liệu đến muộn, cần kiểm lại trước khi chuyển sổ`, 'Kiểm lại và đóng lại ngày, rồi chuyển sổ.')
      : reason('STORE_DAY_TRANSFER_REQUIRED', `Ngày ${where} đã đóng: chứng từ ghi sổ qua lần chuyển, không ghi lẻ`, 'Chuyển sổ ngày này ở màn Store Day.'));
  }
  const why = day.trang_thai === 'da-mo-lai' ? `Ngày ${where} đã mở lại` : `Ngày ${where} chưa đóng`;
  if (c.explicit) throw reject(reason('STORE_DAY_TRANSFER_REQUIRED', `${why}: chứng từ chỉ ghi sổ sau khi ngày được đóng và chuyển sổ`, 'Đóng ngày, rồi chuyển sổ.'));
  return { pass: false, code: HOLD_CODE, message: `Chờ Store Day: ${why}; ghi sổ sau khi đóng ngày và chuyển sổ (${HOLD_CODE})` };
}

/** Mã lần chuyển của giao dịch đang chạy; null = không ở trong lần chuyển. */
async function runningTransfer(trx: Db): Promise<string | null> {
  return (await sql<{ v: string | null }>`SELECT nullif(current_setting(${TRANSFER_SETTING}, true), '') AS v`.execute(trx)).rows[0]?.v ?? null;
}

// [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — tách nguyên văn từ storeDayGate để hai nhánh dùng chung
/** Chứng từ chỉ qua cổng khi đúng ngày, đúng quyết định còn hiệu lực, đúng phiên bản đã khoá của lần chuyển. */
async function assertInTransfer(trx: Db, auth: AuthContext, doc: GateDoc, c: GateCall, day: DayRow, where: string, transferId: string): Promise<void> {
  const t = (await sql<{ decision_rev: number; trang_thai: string }>`SELECT decision_rev, trang_thai FROM store_day_transfers
    WHERE id = ${transferId} AND tenant_id = ${auth.tenantId} AND store_day_id = ${day.id}`.execute(trx)).rows[0];
  if (!t) throw reject(reason('STORE_DAY_TRANSFER_REQUIRED', `Chứng từ ${doc.docKey} không thuộc ngày của lần chuyển ${transferId}`, 'Chuyển sổ đúng ngày của chứng từ.'));
  const live = ['duoc-phep', 'dang-ghi', 'ghi-mot-phan'].includes(t.trang_thai);
  if (day.trang_thai !== 'da-dong' || day.can_kiem_lai || t.decision_rev !== day.rev || !live) {
    throw reject(reason('STORE_DAY_DECISION_STALE', `Quyết định đóng ${where} không còn hiệu lực cho lần chuyển ${transferId}`, 'Kiểm lại và đóng lại ngày, rồi chuyển sổ bằng lần chuyển mới.'));
  }
  const d = (await sql<{ version: number }>`SELECT version FROM store_day_transfer_docs WHERE transfer_id = ${transferId} AND event_id = ${c.docId}`.execute(trx)).rows[0];
  if (!d) throw reject(reason('STORE_DAY_TRANSFER_REQUIRED', `Chứng từ ${doc.docKey} không nằm trong lần chuyển ${transferId}`, 'Đóng lại ngày để lần chuyển mới gồm chứng từ này.'));
  if (d.version !== doc.version) {
    throw reject(reason('STORE_DAY_VERSION_STALE', `Lần chuyển ${transferId} khoá phiên bản ${d.version} của ${doc.docKey}, chứng từ đang ở phiên bản ${doc.version}`, 'Kiểm lại ngày với phiên bản mới rồi đóng lại.'));
  }
}

/**
 * Cổng của nguồn phải giữ. null = chứng từ không thuộc nguồn nào như vậy (POS, Kiot, chứng từ nội bộ): người gọi đi tiếp đường cũ, chưa đọc CSDL.
 *   - lời gọi ghi lẻ luôn bị từ chối; chỉ lần chuyển của đúng phần ngày mới ghi được;
 *   - nhận mới: xét nguồn có đang bật (`admitHeldSource`), rồi giữ chờ — SD-HOLD khi ngày chưa đóng, SD-LATE khi đã đóng (ngày phải kiểm lại).
 */
export async function heldSourceGate(trx: Db, auth: AuthContext, doc: GateDoc & { docNo?: string; sourceSystem?: string }, c: GateCall): Promise<GateResult | null> {
  if (c.preview) return null;
  const source: HeldSource | null = heldSourceOf(doc);
  if (!source) return null;
  const transferId = await runningTransfer(trx);
  // Chứng từ đã nhận rồi thì việc ghi không phụ thuộc cấu hình hiện thời: tắt nguồn không được nhả hay khoá chứng từ đang chờ.
  const admitted = transferId || (c.explicit && !c.newVersion) ? null : await admitHeldSource(trx, auth.tenantId, doc);
  const date = doc.docDate.slice(0, 10);
  const day = await lockDay(trx, auth.tenantId, c.branchId, date, source.dayPart);
  const where = `${doc.branchCode} ngày ${date} của nguồn ${source.source}`;
  if (transferId) { await assertInTransfer(trx, auth, doc, c, day, where, transferId); return { pass: true }; }

  const closed = day.trang_thai === 'da-dong';
  if (c.explicit) {
    throw reject(closed
      ? reason('STORE_DAY_TRANSFER_REQUIRED', `Ngày ${where} đã đóng: chứng từ ghi sổ qua lần chuyển, không ghi lẻ`, 'Chuyển sổ phần ngày này; có dữ liệu muộn thì kiểm lại và đóng lại trước.')
      : reason('STORE_DAY_TRANSFER_REQUIRED', `Ngày ${where} ${day.trang_thai === 'da-mo-lai' ? 'đã mở lại' : 'chưa đóng'}: chứng từ chỉ ghi sổ sau khi ngày được đóng và chuyển sổ`, 'Đóng phần ngày của nguồn, rồi chuyển sổ.'));
  }
  const config = admitted?.broken ? `. ${admitted.broken}` : '';
  if (closed) {
    // Gửi lại đúng bản đã khoá trong lần chuyển (vd bản ghi lỗi) không phải dữ liệu mới; bản mới hoặc chứng từ đã huỷ nay gửi lại thì phải kiểm lại ngày.
    const revived = !c.newVersion && (await sql<{ s: string }>`SELECT status AS s FROM accounting_events WHERE id = ${c.docId}`.execute(trx)).rows[0]?.s === 'cancelled';
    if (c.newVersion || revived) await markLate(trx, day, doc.docNo ?? doc.docKey, { tenantId: auth.tenantId, branchId: c.branchId, date, dayPart: source.dayPart });
    if (c.newVersion || revived || day.can_kiem_lai) return { pass: false, code: LATE_CODE, message: `Ngày ${where} đã đóng: chứng từ tới muộn, chờ kiểm lại và đóng lại ngày (${LATE_CODE})${config}` };
    return { pass: false, code: HOLD_CODE, message: `Chờ Store Day: ngày ${where} đã đóng, chờ chuyển sổ (${HOLD_CODE})${config}` };
  }
  return { pass: false, code: HOLD_CODE, message: `Chờ Store Day: ngày ${where} ${day.trang_thai === 'da-mo-lai' ? 'đã mở lại' : 'chưa đóng'}; ghi sổ sau khi đóng ngày và chuyển sổ (${HOLD_CODE})${config}` };
}

// Ba hàm nhỏ cho cửa nạp (documents/document.service.ts): luật ở đây, cửa nạp chỉ gọi.
/** Xét nguồn trước khi cửa nạp chạm danh mục khách. Ghi lại chứng từ đã nhận (ACC14, lần chuyển, định khoản thử) không xét ở đây; cổng vẫn xét. */
export async function admitAtDoor(trx: Db, auth: AuthContext, doc: GateDoc & { sourceSystem?: string }, opts: { post?: boolean; force?: boolean }): Promise<void> {
  if (!(opts.post && opts.force)) await admitHeldSource(trx, auth.tenantId, doc);
}
/** Gửi lại đúng bản đang chờ của nguồn phải giữ: trả kèm mã đang chờ. Nguồn khác: không thêm gì. */
export function heldNote(row: { doc_key: string; status: string; error_code: string | null; error_message: string | null }): { error?: { code: string; message: string } } {
  return row.status === 'pending' && row.error_code && heldSourceOfKey(row.doc_key) ? { error: { code: row.error_code, message: row.error_message ?? '' } } : {};
}
/** Huỷ ngay hay vào "Chờ huỷ": chưa từng ghi sổ thì huỷ luôn, đã ghi thì kế toán quyết. undefined = nguồn khác, theo chế độ loại chứng từ. */
export function heldSourceCancelNow(row: { doc_key: string; posted_version: number | null }): boolean | undefined {
  return heldSourceOfKey(row.doc_key) ? row.posted_version == null : undefined;
}
