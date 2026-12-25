// @bizcity-layer D modules/ke-toan
// [2026-12-21 07:30 PM Johnny Chu - Chu Hoàng Anh] BL-30 — mô hình thuần của Đóng ngày theo cửa hàng (Store Day). KHÔNG route, KHÔNG bảng, KHÔNG nối vào luồng thật.
/**
 * Store Day = bộ sổ × cửa hàng × ngày kinh doanh theo lịch của cửa hàng (STORE-DAY.md §1). Ba kết quả TÁCH NHAU (§2): nguồn · kiểm · quyết định đóng.
 * Hàm thuần: không đọc CSDL, không đọc đồng hồ (nhận `now`), không sinh id. Mục đích: khoá luật bằng vector trước khi có mã nối (ca U30-xx ở BL-30-UAT.md).
 *
 * Không làm ở đây (cố ý): mở kỳ kế toán (đóng ngày KHÔNG bao giờ mở kỳ), sửa số (chỉ qua chứng từ + Kernel), đọc sao kê (BL-18), nhận ra trùng thanh toán (BL-03).
 * Cổng bật thật: BL-03 (D10), BL-08 mức quầy/ca, BL-18 (UAT43–45) — xem BL-30-UAT.md §1. Mô hình này không bật gì.
 */

/** Lỗi nhìn thấy được (R-ERROR-UX): đủ bốn trường. */
export interface Reason { code: StoreDayCode; message: string; hint: string; help_code: string }
export type StoreDayCode =
  | 'SOURCE_MISSING' | 'CHECK_BLOCKING' | 'SIGNER_NOT_AUTHORIZED' | 'EVIDENCE_STALE' | 'REV_CONFLICT' | 'REOPEN_NOT_AUTHORIZED' | 'NOT_CLOSED'
  // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — L1-C25: mở lại phải có lý do (mã nháp, chờ chủ chốt tên mã ở BL-30-UAT §4)
  | 'REOPEN_REASON_REQUIRED';

// [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — L1-C23/C25: tên hai quyền như STORE-DAY / BA-G3-1 đã chốt; câu từ chối nêu đúng quyền còn thiếu
export const CLOSE_PERMISSION = 'pos:close-day';
export const REOPEN_PERMISSION = 'pos:close-day-reopen';

const reason = (code: StoreDayCode, message: string, hint: string): Reason => ({ code, message: message.slice(0, 120), hint, help_code: `store_day_${code.toLowerCase()}` });

/** Một ô nguồn phải có: quầy × ca × hình thức. `noSaleConfirmed` = có biên bản xác nhận không bán / huỷ hợp lệ. */
export interface SourceSlot { counter: string; shift: string; method: string; noSaleConfirmed?: boolean }
export const slotKey = (s: Pick<SourceSlot, 'counter' | 'shift' | 'method'>) => `${s.counter}|${s.shift}|${s.method}`;

export type SourceState = 'du' | 'thieu';
/** Thiếu = còn ô kỳ vọng chưa nhận và chưa có xác nhận không bán. Cửa hàng không gửi gì ⇒ mọi ô thiếu (không phải 0, không biến mất). */
export function evaluateSources(expected: SourceSlot[], receivedKeys: ReadonlySet<string>): { state: SourceState; missing: string[] } {
  const missing = expected.filter((s) => !s.noSaleConfirmed && !receivedKeys.has(slotKey(s))).map(slotKey).sort();
  // Không có ô kỳ vọng nào ⇒ không chứng minh được "đủ": coi là thiếu (tập kỳ vọng rỗng không được tô xanh).
  if (expected.length === 0) return { state: 'thieu', missing: ['(không có lịch dự kiến)'] };
  return { state: missing.length ? 'thieu' : 'du', missing };
}

/** Một phát hiện của lần kiểm. Mỗi cái đứng riêng: +200.000 và −200.000 là HAI phát hiện, không bù nhau. */
export interface Finding { id: string; code: string; amount: number; resolved?: boolean; blocking?: boolean; /** ISO UTC; trước mốc này chỉ là `chờ` */ waitingUntil?: string; /** ISO UTC; lúc khoản QR bắt đầu chờ báo có — hạn chờ tính từ đây theo cấu hình (withQrWait) */ pendingSince?: string }
export type CheckState = 'khong-loi-chan' | 'co-loi-chan';
export function evaluateFindings(findings: Finding[], now: string): { state: CheckState; blocking: Finding[]; waiting: Finding[] } {
  const open = findings.filter((f) => !f.resolved);
  const waiting = open.filter((f) => f.waitingUntil !== undefined && Date.parse(f.waitingUntil) > Date.parse(now));
  const blocking = open.filter((f) => !waiting.includes(f) && f.blocking !== false);
  return { state: blocking.length ? 'co-loi-chan' : 'khong-loi-chan', blocking, waiting };
}

// [2026-12-24 06:40 PM Johnny Chu - Chu Hoàng Anh] BL-30-SUA — giờ chờ QR theo cấu hình (STORE-DAY §7 dòng 6, chủ chốt 24/12: mặc định 24 giờ, quản trị đổi ở HT13)
export const QR_WAIT_DEFAULT_HOURS = 24;
/** Số giờ chờ QR hợp lệ (1–720); giá trị lạ / thiếu ⇒ mặc định 24. */
export function qrWaitHoursOf(v: unknown): number {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && n >= 1 && n <= 720 ? n : QR_WAIT_DEFAULT_HOURS;
}
/** Khoản có `pendingSince` mà nguồn chưa tự đặt hạn ⇒ hạn = pendingSince + số giờ chờ. Nguồn đã đặt `waitingUntil` thì giữ nguyên. */
export function withQrWait(findings: Finding[], hours: number): Finding[] {
  return findings.map((f) => (f.pendingSince !== undefined && f.waitingUntil === undefined
    ? { ...f, waitingUntil: new Date(Date.parse(f.pendingSince) + hours * 3_600_000).toISOString() }
    : f));
}

// [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — U30-16: mốc gần nhất một khoản đang "chờ" (QR chưa đến hạn) hết hạn. Đồng hồ ngoài mô hình hẹn giờ theo mốc này rồi gửi sự kiện `qr-due`; null = không còn gì chờ.
export function nextRecheckAt(findings: Finding[], now: string): string | null {
  const t = findings.filter((f) => !f.resolved && f.waitingUntil !== undefined && Date.parse(f.waitingUntil) > Date.parse(now)).map((f) => Date.parse(f.waitingUntil as string));
  return t.length ? new Date(Math.min(...t)).toISOString() : null;
}

/** Ngày kinh doanh của một thời điểm theo múi giờ + mốc cắt của CỬA HÀNG (không theo ngày máy chủ). `cutoffMinutes` = số phút sau 00:00 giờ cửa hàng mà ngày mới bắt đầu. */
export function businessDateOf(instantIso: string, tzOffsetMinutes: number, cutoffMinutes = 0): string {
  return new Date(Date.parse(instantIso) + (tzOffsetMinutes - cutoffMinutes) * 60_000).toISOString().slice(0, 10);
}

export interface Versions { rule: string; authz: string; dataWatermark: string }
export interface Signer { id: string; canClose: boolean; /** ISO UTC; hết quyền TỪ mốc này (loại trừ) */ authorizedUntil?: string | null }
export interface CloseInput {
  tenant: string; store: string; businessDate: string;
  expected: SourceSlot[]; receivedKeys: ReadonlySet<string>;
  findings: Finding[]; now: string;
  signer: Signer;
  /** phiên bản lúc KIỂM và lúc KÝ: lệch ⇒ buộc kiểm lại (U30-11) */
  checkedAt: Versions; signingAt: Versions;
}
export interface CloseDecision {
  allowed: boolean; reasons: Reason[];
  source: ReturnType<typeof evaluateSources>; check: ReturnType<typeof evaluateFindings>;
  /** đóng ngày không bao giờ mở kỳ kế toán */
  opensPeriod: false;
  // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — L1-C26: đóng ngày cũng không khoá kỳ (khoá kỳ là việc riêng của ACC2)
  locksPeriod: false;
  key: string;
  // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — L1-C23: quyết định mang theo lúc ký và phiên bản lúc ký để bản ghi lưu lại
  at: string; versions: Versions;
}
export const dayKey = (i: Pick<CloseInput, 'tenant' | 'store' | 'businessDate'>) => `${i.tenant}|${i.store}|${i.businessDate}`;

export function decideClose(i: CloseInput): CloseDecision {
  const source = evaluateSources(i.expected, i.receivedKeys);
  const check = evaluateFindings(i.findings, i.now);
  const reasons: Reason[] = [];
  if (source.state === 'thieu') reasons.push(reason('SOURCE_MISSING', `Còn ${source.missing.length} ô nguồn chưa nhận: ${source.missing.slice(0, 3).join(', ')}`, 'Nhận bù hoặc ghi xác nhận không bán cho đúng quầy, ca, hình thức rồi đóng lại.'));
  if (check.state === 'co-loi-chan') reasons.push(reason('CHECK_BLOCKING', `Còn ${check.blocking.length} phát hiện chặn: ${check.blocking.slice(0, 3).map((f) => f.code).join(', ')}`, 'Xử lý từng phát hiện (không bù trừ) rồi kiểm lại.'));
  const expired = i.signer.authorizedUntil != null && Date.parse(i.signer.authorizedUntil) <= Date.parse(i.now);
  // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — L1-C23: câu từ chối nêu quyền còn thiếu (thiếu hẳn / hết hạn đúng lúc ký)
  if (!i.signer.canClose) reasons.push(reason('SIGNER_NOT_AUTHORIZED', `Người ký thiếu quyền ${CLOSE_PERMISSION} để đóng ngày.`, `Nhờ người có quyền ${CLOSE_PERMISSION} ký đóng.`));
  else if (expired) reasons.push(reason('SIGNER_NOT_AUTHORIZED', `Ủy quyền ${CLOSE_PERMISSION} của người ký đã hết hạn lúc ký.`, `Gia hạn ủy quyền ${CLOSE_PERMISSION} hoặc nhờ người khác ký.`));
  if (i.checkedAt.rule !== i.signingAt.rule || i.checkedAt.authz !== i.signingAt.authz || i.checkedAt.dataWatermark !== i.signingAt.dataWatermark) {
    reasons.push(reason('EVIDENCE_STALE', 'Quy tắc, quyền hoặc mốc dữ liệu đã đổi từ lúc kiểm đến lúc ký.', 'Kiểm lại với phiên bản hiện hành rồi ký.'));
  }
  return { allowed: reasons.length === 0, reasons, source, check, opensPeriod: false, locksPeriod: false, key: dayKey(i), at: i.now, versions: i.signingAt };
}

// ---------- Trạng thái của bản ghi Store Day (máy trạng thái tường minh) ----------
export type DayState = 'chua-dong' | 'da-dong' | 'da-mo-lai';
// [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — L1-C23/C24/C25: lịch sử đủ để đọc lại — mỗi lần kiểm là một bản (không ghi đè), quyết định đóng giữ lúc ký · phiên bản · kết quả kiểm, mở lại giữ lý do
// [2026-12-24 05:10 PM Johnny Chu - Chu Hoàng Anh] BL-30 — huy-chung-tu: Kernel ghi khi huỷ chứng từ của ngày đã đóng (storeDayOnCancel)
export type CheckCause = 'dau' | 'du-lieu-muon' | 'het-han-qr' | 'huy-chung-tu';
export interface CheckRecord { no: number; cause: CheckCause; at?: string }
export interface DecisionRecord {
  rev: number; type: 'close' | 'reopen'; by: string; at?: string;
  versions?: Versions; check?: { source: SourceState; check: CheckState; missing: number; blocking: number; waiting: number };
  reason?: string; opensPeriod: false;
}
export interface DayRecord { key: string; state: DayState; rev: number; decisions: DecisionRecord[]; checks: CheckRecord[]; needsReevaluation: boolean }
export const newDay = (key: string): DayRecord => ({ key, state: 'chua-dong', rev: 0, decisions: [], checks: [{ no: 1, cause: 'dau' }], needsReevaluation: false });

export type Event =
  | { type: 'close'; by: string; expectedRev: number; decision: CloseDecision }
  | { type: 'reopen'; by: string; expectedRev: number; canReopen: boolean; reason?: string; at?: string }
  | { type: 'late-data'; at?: string }
  // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — U30-16: hạn QR tới (đồng hồ gửi), không cần giao dịch mới
  | { type: 'qr-due'; at?: string };
export type ApplyResult = { ok: true; record: DayRecord; noop?: boolean } | { ok: false; record: DayRecord; reason: Reason };

/** Chuyển trạng thái. Không sửa `rec` đầu vào. `late-data`: GIỮ lần kiểm cũ, thêm lần kiểm mới, bắt đánh giá lại; không mở kỳ. */
export function apply(rec: DayRecord, ev: Event): ApplyResult {
  // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — U30-05/16: dữ liệu muộn hoặc hạn QR tới ⇒ thêm MỘT lần kiểm mới (giữ các lần cũ), ngày đã đóng bị đánh giá lại; không tự mở lại, không mở kỳ
  if (ev.type === 'late-data' || ev.type === 'qr-due') {
    const check: CheckRecord = { no: rec.checks.length + 1, cause: ev.type === 'late-data' ? 'du-lieu-muon' : 'het-han-qr', ...(ev.at ? { at: ev.at } : {}) };
    return { ok: true, record: { ...rec, checks: [...rec.checks, check], needsReevaluation: rec.needsReevaluation || rec.state === 'da-dong' } };
  }
  if (ev.expectedRev !== rec.rev) return { ok: false, record: rec, reason: reason('REV_CONFLICT', 'Bản ghi đã đổi: có người vừa đóng hoặc mở lại.', 'Tải lại trạng thái ngày rồi thử lại.') };
  if (ev.type === 'close') {
    // [2026-12-22 09:09 AM Võ Hoàng] BL-30 — sửa build api (TS2322 noUncheckedIndexedAccess): quyết định từ chối mà rỗng lý do thì trả lý do chung CHECK_BLOCKING, không trả undefined (đóng góp)
    if (!ev.decision.allowed) return { ok: false, record: rec, reason: ev.decision.reasons[0] ?? reason('CHECK_BLOCKING', 'Chưa đủ điều kiện đóng ngày.', 'Kiểm lại nguồn, phát hiện chặn và quyền ký rồi đóng lại.') };
    if (rec.state === 'da-dong' && !rec.needsReevaluation) return { ok: true, record: rec, noop: true }; // đóng lại cùng điều kiện: không tạo quyết định thứ hai
    const rev = rec.rev + 1;
    const d = ev.decision;
    const check = { source: d.source.state, check: d.check.state, missing: d.source.missing.length, blocking: d.check.blocking.length, waiting: d.check.waiting.length };
    return { ok: true, record: { ...rec, state: 'da-dong', rev, needsReevaluation: false, decisions: [...rec.decisions, { rev, type: 'close', by: ev.by, at: d.at, versions: d.versions, check, opensPeriod: false }] } };
  }
  if (rec.state !== 'da-dong') return { ok: false, record: rec, reason: reason('NOT_CLOSED', 'Ngày chưa đóng nên không có gì để mở lại.', 'Không cần làm gì.') };
  if (!ev.canReopen) return { ok: false, record: rec, reason: reason('REOPEN_NOT_AUTHORIZED', `Bạn thiếu quyền ${REOPEN_PERMISSION} để mở lại ngày đã đóng.`, `Nhờ người có quyền ${REOPEN_PERMISSION} mở lại ngày.`) };
  // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — L1-C25: mở lại cần lý do, lý do vào lịch sử; mở lại ngày không mở kỳ kế toán
  const why = (ev.reason ?? '').trim();
  if (!why) return { ok: false, record: rec, reason: reason('REOPEN_REASON_REQUIRED', 'Mở lại ngày đã đóng cần ghi lý do.', 'Nhập lý do mở lại rồi gửi lại.') };
  const rev = rec.rev + 1;
  return { ok: true, record: { ...rec, state: 'da-mo-lai', rev, decisions: [...rec.decisions, { rev, type: 'reopen', by: ev.by, reason: why, ...(ev.at ? { at: ev.at } : {}), opensPeriod: false }] } };
}
