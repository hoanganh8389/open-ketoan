// @bizcity-layer D modules/ke-toan
// [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — hợp đồng BẢN NHÁP cho các lane dùng mô hình Store Day: đọc (lane 2 · UI), nguồn (lane 3 · POS / sao kê), tóm tắt nghĩa vụ (lane 4 · Coverage). Chỉ kiểu + hàm thuần; KHÔNG route, KHÔNG bảng, KHÔNG nối luồng thật.
/**
 * Trạng thái hợp đồng: `@0-nhap` — đổi được tới khi chủ chốt các câu ở BL-30-UAT.md §4 (QR còn hạn, người mở lại, xác nhận không bán, tên mã lỗi).
 * Ba kết quả vẫn tách nhau (nguồn · kiểm · quyết định); không có cờ gộp kiểu "ok". Không suy "đã ghi sổ" từ "đã đóng": ghi sổ là việc của Kernel.
 */
import {
  decideClose, evaluateFindings, evaluateSources, nextRecheckAt,
  type CheckRecord, type CheckState, type CloseInput, type DayRecord, type DayState, type DecisionRecord, type Finding, type Reason, type SourceSlot, type SourceState, type Versions,
} from './store-day.js';

export const STORE_DAY_CONTRACT = 'store-day@0-nhap' as const;

/** Khoá một Store Day: bộ sổ (tenant) × cửa hàng × ngày kinh doanh theo lịch cửa hàng. */
export interface StoreDayRef { tenant: string; store: string; businessDate: string }

// ---------- Lane 3: nguồn (cổng ĐỌC mà lớp nối phải cung cấp; mô hình không tự đọc CSDL) ----------
/**
 * Lớp nối (chưa viết) cài đặt cổng này từ POS / sao kê / BL-08. Mỗi hàm đọc theo đúng `StoreDayRef`, không trộn tenant.
 * - `expected`: tập kỳ vọng quầy × ca × hình thức (BL-08 mức quầy/ca), kể cả cửa hàng im lặng — không được bỏ ô nào vì "không có dữ liệu".
 * - `receivedKeys`: các ô đã nhận (theo `slotKey`). Một lần thu đi hai đường (phiếu bán + phiếu thu) chỉ là MỘT ô (BL-03, L1-C22).
 * - `findings`: phát hiện của lần kiểm; mỗi chênh lệch một dòng, không bù trừ; tiền QR chưa đến hạn mang `waitingUntil`.
 * - `watermark`: mốc dữ liệu hiện hành; lệch giữa lúc kiểm và lúc ký ⇒ EVIDENCE_STALE.
 */
export interface StoreDaySourcePort {
  expected(ref: StoreDayRef): Promise<SourceSlot[]>;
  receivedKeys(ref: StoreDayRef): Promise<ReadonlySet<string>>;
  findings(ref: StoreDayRef): Promise<Finding[]>;
  watermark(ref: StoreDayRef): Promise<string>;
}

// ---------- Lane 2: bản đọc cho màn hình ----------
export interface StoreDayView extends StoreDayRef {
  contract: typeof STORE_DAY_CONTRACT;
  key: string; state: DayState; rev: number; needsReevaluation: boolean;
  source: { state: SourceState; missing: string[] };
  check: { state: CheckState; blocking: Pick<Finding, 'id' | 'code' | 'amount'>[]; waiting: Pick<Finding, 'id' | 'code' | 'amount' | 'waitingUntil'>[] };
  /** đóng được NGAY BÂY GIỜ với người đang xem; nếu không, `reasons` nói vì sao (đủ bốn trường R-ERROR-UX) */
  canClose: boolean; reasons: Reason[];
  /** lúc nên kiểm lại vì hạn QR (U30-16); null = không còn khoản chờ */
  nextRecheckAt: string | null;
  checks: CheckRecord[]; history: DecisionRecord[];
}

/** Dựng bản đọc từ bản ghi + dữ liệu lần kiểm hiện hành. Thuần: không đọc đồng hồ, không đọc CSDL. */
export function toView(ref: StoreDayRef, rec: DayRecord, input: Omit<CloseInput, keyof StoreDayRef>): StoreDayView {
  const d = decideClose({ ...ref, ...input });
  return {
    contract: STORE_DAY_CONTRACT, ...ref, key: d.key, state: rec.state, rev: rec.rev, needsReevaluation: rec.needsReevaluation,
    source: d.source,
    check: {
      state: d.check.state,
      blocking: d.check.blocking.map(({ id, code, amount }) => ({ id, code, amount })),
      waiting: d.check.waiting.map(({ id, code, amount, waitingUntil }) => ({ id, code, amount, waitingUntil })),
    },
    canClose: d.allowed && (rec.state !== 'da-dong' || rec.needsReevaluation), reasons: d.reasons,
    nextRecheckAt: nextRecheckAt(input.findings, input.now),
    checks: rec.checks, history: rec.decisions,
  };
}

// ---------- Lane 4: tóm tắt cho nghĩa vụ / Coverage ----------
/** Đếm, không gộp: thiếu nguồn, chặn và chờ là ba con số riêng. Cửa hàng im lặng hiện là thiếu, không phải 0. */
export interface StoreDayDutySummary extends StoreDayRef {
  state: DayState; needsReevaluation: boolean;
  missing: number; blocking: number; waiting: number;
}
export function toDutySummary(v: StoreDayView): StoreDayDutySummary {
  return { tenant: v.tenant, store: v.store, businessDate: v.businessDate, state: v.state, needsReevaluation: v.needsReevaluation,
    missing: v.source.missing.length, blocking: v.check.blocking.length, waiting: v.check.waiting.length };
}

/** Kiểm nhanh không cần người ký (cho danh sách): chỉ nguồn + kiểm, KHÔNG nói gì về quyền ký. */
export function evaluateDay(expected: SourceSlot[], receivedKeys: ReadonlySet<string>, findings: Finding[], now: string) {
  return { source: evaluateSources(expected, receivedKeys), check: evaluateFindings(findings, now) };
}

export type { Versions };
