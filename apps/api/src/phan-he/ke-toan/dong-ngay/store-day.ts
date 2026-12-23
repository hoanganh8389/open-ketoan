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
  | 'SOURCE_MISSING' | 'CHECK_BLOCKING' | 'SIGNER_NOT_AUTHORIZED' | 'EVIDENCE_STALE' | 'REV_CONFLICT' | 'REOPEN_NOT_AUTHORIZED' | 'NOT_CLOSED';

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
export interface Finding { id: string; code: string; amount: number; resolved?: boolean; blocking?: boolean; /** ISO UTC; trước mốc này chỉ là `chờ` */ waitingUntil?: string }
export type CheckState = 'khong-loi-chan' | 'co-loi-chan';
export function evaluateFindings(findings: Finding[], now: string): { state: CheckState; blocking: Finding[]; waiting: Finding[] } {
  const open = findings.filter((f) => !f.resolved);
  const waiting = open.filter((f) => f.waitingUntil !== undefined && Date.parse(f.waitingUntil) > Date.parse(now));
  const blocking = open.filter((f) => !waiting.includes(f) && f.blocking !== false);
  return { state: blocking.length ? 'co-loi-chan' : 'khong-loi-chan', blocking, waiting };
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
  key: string;
}
export const dayKey = (i: Pick<CloseInput, 'tenant' | 'store' | 'businessDate'>) => `${i.tenant}|${i.store}|${i.businessDate}`;

export function decideClose(i: CloseInput): CloseDecision {
  const source = evaluateSources(i.expected, i.receivedKeys);
  const check = evaluateFindings(i.findings, i.now);
  const reasons: Reason[] = [];
  if (source.state === 'thieu') reasons.push(reason('SOURCE_MISSING', `Còn ${source.missing.length} ô nguồn chưa nhận: ${source.missing.slice(0, 3).join(', ')}`, 'Nhận bù hoặc ghi xác nhận không bán cho đúng quầy, ca, hình thức rồi đóng lại.'));
  if (check.state === 'co-loi-chan') reasons.push(reason('CHECK_BLOCKING', `Còn ${check.blocking.length} phát hiện chặn: ${check.blocking.slice(0, 3).map((f) => f.code).join(', ')}`, 'Xử lý từng phát hiện (không bù trừ) rồi kiểm lại.'));
  const expired = i.signer.authorizedUntil != null && Date.parse(i.signer.authorizedUntil) <= Date.parse(i.now);
  if (!i.signer.canClose || expired) reasons.push(reason('SIGNER_NOT_AUTHORIZED', 'Người ký không đủ quyền đóng ngày tại thời điểm ký.', 'Nhờ người có quyền đóng ngày hoặc gia hạn ủy quyền.'));
  if (i.checkedAt.rule !== i.signingAt.rule || i.checkedAt.authz !== i.signingAt.authz || i.checkedAt.dataWatermark !== i.signingAt.dataWatermark) {
    reasons.push(reason('EVIDENCE_STALE', 'Quy tắc, quyền hoặc mốc dữ liệu đã đổi từ lúc kiểm đến lúc ký.', 'Kiểm lại với phiên bản hiện hành rồi ký.'));
  }
  return { allowed: reasons.length === 0, reasons, source, check, opensPeriod: false, key: dayKey(i) };
}

// ---------- Trạng thái của bản ghi Store Day (máy trạng thái tường minh) ----------
export type DayState = 'chua-dong' | 'da-dong' | 'da-mo-lai';
export interface DayRecord { key: string; state: DayState; rev: number; decisions: { rev: number; type: 'close' | 'reopen'; by: string }[]; checks: number; needsReevaluation: boolean }
export const newDay = (key: string): DayRecord => ({ key, state: 'chua-dong', rev: 0, decisions: [], checks: 1, needsReevaluation: false });

export type Event =
  | { type: 'close'; by: string; expectedRev: number; decision: CloseDecision }
  | { type: 'reopen'; by: string; expectedRev: number; canReopen: boolean }
  | { type: 'late-data' };
export type ApplyResult = { ok: true; record: DayRecord; noop?: boolean } | { ok: false; record: DayRecord; reason: Reason };

/** Chuyển trạng thái. Không sửa `rec` đầu vào. `late-data`: GIỮ lần kiểm cũ, thêm lần kiểm mới, bắt đánh giá lại; không mở kỳ. */
export function apply(rec: DayRecord, ev: Event): ApplyResult {
  if (ev.type === 'late-data') return { ok: true, record: { ...rec, checks: rec.checks + 1, needsReevaluation: rec.state === 'da-dong' } };
  if (ev.expectedRev !== rec.rev) return { ok: false, record: rec, reason: reason('REV_CONFLICT', 'Bản ghi đã đổi: có người vừa đóng hoặc mở lại.', 'Tải lại trạng thái ngày rồi thử lại.') };
  if (ev.type === 'close') {
    // [2026-12-22 09:09 AM Võ Hoàng] BL-30 — sửa build api (TS2322 noUncheckedIndexedAccess): quyết định từ chối mà rỗng lý do thì trả lý do chung CHECK_BLOCKING, không trả undefined (đóng góp)
    if (!ev.decision.allowed) return { ok: false, record: rec, reason: ev.decision.reasons[0] ?? reason('CHECK_BLOCKING', 'Chưa đủ điều kiện đóng ngày.', 'Kiểm lại nguồn, phát hiện chặn và quyền ký rồi đóng lại.') };
    if (rec.state === 'da-dong' && !rec.needsReevaluation) return { ok: true, record: rec, noop: true }; // đóng lại cùng điều kiện: không tạo quyết định thứ hai
    const rev = rec.rev + 1;
    return { ok: true, record: { ...rec, state: 'da-dong', rev, needsReevaluation: false, decisions: [...rec.decisions, { rev, type: 'close', by: ev.by }] } };
  }
  if (rec.state !== 'da-dong') return { ok: false, record: rec, reason: reason('NOT_CLOSED', 'Ngày chưa đóng nên không có gì để mở lại.', 'Không cần làm gì.') };
  if (!ev.canReopen) return { ok: false, record: rec, reason: reason('REOPEN_NOT_AUTHORIZED', 'Bạn không có quyền mở lại ngày đã đóng.', 'Nhờ người có quyền mở lại ngày.') };
  const rev = rec.rev + 1;
  return { ok: true, record: { ...rec, state: 'da-mo-lai', rev, decisions: [...rec.decisions, { rev, type: 'reopen', by: ev.by }] } };
}
