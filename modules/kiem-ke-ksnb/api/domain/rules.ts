/**
 * Quy tắc thuần của module kiem-ke-ksnb (NT-KHO-020) — không đọc CSDL, test được riêng.
 *   Ngưỡng đếm lần hai (GĐ-01), trạng thái nhiệm vụ / cảnh báo (GĐ-06), SLA, nhóm rủi ro (GĐ-03), chỉ số KSNB01.
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — quy tắc kiểm kê mù, đếm lần hai, cảnh báo, chỉ số (đóng góp)

export const NGUONG_PCT = 5;
export const NGUONG_GIA_TRI = 500_000;
export const NGUONG_CUA_HANG_PCT = 1;
export const CAN_HAN_NGAY = 7;
export const TOI_DA_DE_XUAT = 120;

export type TaskStatus = 'nhap' | 'da-giao' | 'dang-dem' | 'cho-dem-2' | 'cho-chot' | 'da-chot' | 'da-lap-bb' | 'hoan-thanh' | 'da-huy';
export const TASK_LABEL: Record<TaskStatus, string> = {
  nhap: 'Nháp', 'da-giao': 'Đã giao', 'dang-dem': 'Đang đếm', 'cho-dem-2': 'Chờ đếm lần hai', 'cho-chot': 'Chờ chốt',
  'da-chot': 'Đã chốt', 'da-lap-bb': 'Đã lập biên bản', 'hoan-thanh': 'Hoàn thành', 'da-huy': 'Đã huỷ',
};
export type TaskKind = 'luan-phien' | 'toan-bo' | 'dot-xuat';
export const KIND_LABEL: Record<TaskKind, string> = { 'luan-phien': 'Luân phiên', 'toan-bo': 'Toàn bộ', 'dot-xuat': 'Đột xuất' };
/** Nhiệm vụ còn mở: SKU của nó không được đưa vào nhiệm vụ khác cùng chi nhánh. */
export const OPEN_STATUSES: TaskStatus[] = ['nhap', 'da-giao', 'dang-dem', 'cho-dem-2', 'cho-chot', 'da-chot', 'da-lap-bb'];
/** Đã nộp kết quả lần một (đối chiếu được). */
export const afterSubmit = (s: TaskStatus) => !['nhap', 'da-giao', 'dang-dem', 'da-huy'].includes(s);

export const CAUSES = ['Hàng ở vị trí khác chưa đếm', 'Hàng hỏng/hủy chưa lập biên bản', 'Chứng từ nhập/xuất/điều chuyển chưa ghi nhận',
  'Nhầm quy cách khi bán hoặc nhập', 'Nghi thất thoát', 'Không xác định'] as const;
export const HANDLES = ['Điều chỉnh giảm', 'Điều chỉnh tăng', 'Chờ bổ sung chứng từ'] as const;
export const CAUSE_NEED_EXPL = new Set<string>(['Nghi thất thoát', 'Không xác định']);
export const NGHI_THAT_THOAT = 'Nghi thất thoát';
// [2026-12-30 09:34 AM kiennt] NT-KHO-020 — thất thoát chỉ có ở dòng thiếu; hàng thừa chọn nguyên nhân khác (đóng góp)
export const causeFits = (cause: string | undefined, diff: number) => cause !== NGHI_THAT_THOAT || diff < 0;
/** Lúc đếm thật của số gửi muộn (mất mạng): chênh quá 1 phút so với bây giờ thì tính tồn ở lúc đó; giờ máy sai (tương lai, trước `from`) thì kẹp lại. null = coi như vừa đếm. */
export function countedAt(at: string | undefined, from: Date, now = new Date()): string | null {
  const t = at ? Date.parse(at) : NaN;
  if (!Number.isFinite(t) || now.getTime() - t <= 60_000) return null;
  return new Date(Math.max(t, from.getTime())).toISOString();
}

const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** Kết quả cuối của dòng: lần hai nếu có, không thì lần một; chưa đếm → null. */
export const lineResult = (l: { c1: number | null; c2: number | null }) => (l.c2 != null ? l.c2 : l.c1);
export const lineDiff = (l: { c1: number | null; c2: number | null; book: number | null }) => {
  const q = lineResult(l);
  return q == null ? 0 : r4(q - (l.book ?? 0));
};
/** GĐ-01: vượt ngưỡng khi |lệch| ≥ 5% tồn sổ hoặc |lệch| × giá vốn ≥ 500.000 đ. Tồn sổ 0 mà có lệch → vượt. */
export function isOver(book: number, qty: number, cost: number): boolean {
  const d = Math.abs(qty - book);
  if (!d) return false;
  if (book <= 0) return true;
  return d >= (NGUONG_PCT / 100) * book - 1e-9 || d * cost >= NGUONG_GIA_TRI - 1e-6;
}
export type LineKind = 'Chưa đếm' | 'Khớp' | 'Lệch trong ngưỡng' | 'Vượt ngưỡng';
export function lineKind(l: { c1: number | null; c2: number | null; book: number | null; cost: number }): LineKind {
  const q = lineResult(l);
  if (q == null) return 'Chưa đếm';
  const d = lineDiff(l);
  if (!d) return 'Khớp';
  return isOver(l.book ?? 0, q, l.cost) ? 'Vượt ngưỡng' : 'Lệch trong ngưỡng';
}

/** Đếm thùng + lẻ quy ra ĐVT cơ sở; cộng thêm vào số đã đếm khi quét lại chọn Cộng thêm. */
export const quyDoi = (outer: number, loose: number, ratio: number, base = 0) => r4(base + outer * (ratio || 1) + loose);

// ------------------------------------------------------------------ biên bản

export type ReportRow = { cause?: string; expl?: string; handle?: string };
/** Lỗi gửi biên bản: dòng thiếu nguyên nhân / hướng xử lý (MSG-KK-11), dòng cần giải trình mà trống (AC2). */
export function reportErrors(skus: string[], rows: Record<string, ReportRow | undefined>) {
  const miss = skus.filter((s) => !rows[s]?.cause || !rows[s]?.handle);
  const needExpl = skus.filter((s) => CAUSE_NEED_EXPL.has(rows[s]?.cause ?? '') && !(rows[s]?.expl ?? '').trim());
  const badValue = skus.filter((s) => (rows[s]?.cause && !(CAUSES as readonly string[]).includes(rows[s]!.cause!))
    || (rows[s]?.handle && !(HANDLES as readonly string[]).includes(rows[s]!.handle!)));
  return { miss, needExpl, badValue };
}

// ------------------------------------------------------------------ cảnh báo

export type AlertLevel = 'cao' | 'trung-binh' | 'ra-soat';
export type AlertStatus = 'moi' | 'dang-xac-minh' | 'cho-giai-trinh' | 'da-ket-luan';
export type AlertKind = 'kk-vuot-nguong' | 'nghi-that-thoat' | 'can-han' | 'huy-kiem-ke' | 'thu-cong';
export type Conclusion = 'vi-pham' | 'khong-vi-pham' | 'loi-quy-trinh';
export const LEVEL_LABEL: Record<AlertLevel, string> = { cao: 'Cao', 'trung-binh': 'Trung bình', 'ra-soat': 'Rà soát' };
export const ALERT_LABEL: Record<AlertStatus, string> = { moi: 'Mới', 'dang-xac-minh': 'Đang xác minh', 'cho-giai-trinh': 'Chờ giải trình', 'da-ket-luan': 'Đã kết luận' };
export const KIND_ALERT_LABEL: Record<AlertKind, string> = {
  'kk-vuot-nguong': 'Chênh lệch kiểm kê vượt ngưỡng', 'nghi-that-thoat': 'Nghi thất thoát từ biên bản', 'can-han': 'Hàng cận hạn chưa xử lý', 'huy-kiem-ke': 'Huỷ nhiệm vụ đã đếm có chênh lệch', 'thu-cong': 'Thủ công',
};
export const CONCLUSION_LABEL: Record<Conclusion, string> = { 'vi-pham': 'Có vi phạm / thất thoát', 'khong-vi-pham': 'Không vi phạm', 'loi-quy-trinh': 'Lỗi quy trình' };
export const SLA_GIO: Record<AlertLevel, number> = { cao: 24, 'trung-binh': 72, 'ra-soat': 168 };
export const dueOf = (raisedAt: Date, level: AlertLevel) => new Date(raisedAt.getTime() + SLA_GIO[level] * 3_600_000);

export type AlertVerb = 'nhan' | 'yeu-cau' | 'giai-trinh' | 'ket-luan';
const FLOW: Record<AlertVerb, { from: AlertStatus[]; to: AlertStatus }> = {
  nhan: { from: ['moi'], to: 'dang-xac-minh' },
  'yeu-cau': { from: ['dang-xac-minh'], to: 'cho-giai-trinh' },
  'giai-trinh': { from: ['cho-giai-trinh'], to: 'dang-xac-minh' },
  'ket-luan': { from: ['dang-xac-minh'], to: 'da-ket-luan' },
};
/** Bước kế của cảnh báo; null = không làm được từ trạng thái này. */
export function nextAlert(status: AlertStatus, verb: AlertVerb): AlertStatus | null {
  return FLOW[verb].from.includes(status) ? FLOW[verb].to : null;
}

// ------------------------------------------------------------------ nhóm rủi ro (GĐ-03)

export type RiskInput = { sku: string; value: number; diffIn90: boolean; lastCounted: string | null };
export type RiskOut = { sku: string; risk: 'A' | 'B' | 'C'; due: boolean; reason: string };
export const CHU_KY_NGAY = { A: 7, B: 14, C: 30 } as const;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
/** A = 20% giá trị cao nhất hoặc từng lệch 90 ngày; B = 30% kế; C = còn lại. Đến hạn = chưa kiểm hoặc lần cuối cách hôm nay ≥ chu kỳ. */
export function classifyRisk(items: RiskInput[], today: string): RiskOut[] {
  const sorted = [...items].sort((a, b) => b.value - a.value || a.sku.localeCompare(b.sku));
  const n = sorted.length;
  const aCut = Math.ceil(n * 0.2), bCut = Math.ceil(n * 0.5);
  return sorted.map((x, i) => {
    const risk: 'A' | 'B' | 'C' = x.diffIn90 || i < aCut ? 'A' : i < bCut ? 'B' : 'C';
    const due = !x.lastCounted || daysBetween(x.lastCounted, today) >= CHU_KY_NGAY[risk];
    const reason = x.diffIn90 ? 'Từng chênh lệch trong 90 ngày' : risk === 'A' ? 'Giá trị tồn cao' : due ? `Đến hạn chu kỳ ${CHU_KY_NGAY[risk]} ngày` : 'Chưa đến hạn chu kỳ';
    return { sku: x.sku, risk, due, reason };
  });
}
/** Thứ tự đề xuất: đến hạn trước, rồi A → B → C, rồi giá trị (giữ thứ tự đầu vào đã theo giá trị). */
export function pickSuggestions(rows: RiskOut[], limit = TOI_DA_DE_XUAT): RiskOut[] {
  const rank = { A: 0, B: 1, C: 2 } as const;
  return rows.map((r, i) => ({ r, i })).sort((x, y) => Number(y.r.due) - Number(x.r.due) || rank[x.r.risk] - rank[y.r.risk] || x.i - y.i).slice(0, limit).map((x) => x.r);
}

// ------------------------------------------------------------------ chỉ số (KSNB01)

export type KpiKey = 'k1' | 'k2' | 'k3' | 'k4' | 'k5' | 'k6' | 'k7' | 'k8' | 'k9' | 'k10';
export type KpiDef = { k: KpiKey; code: string; name: string; unit: '%' | ''; d: number; lowGood: boolean; th: number | null; source: boolean };
export const KPIS: KpiDef[] = [
  { k: 'k1', code: 'KPI-01', name: 'Tỷ lệ thất thoát', unit: '%', d: 2, lowGood: true, th: 0.6, source: true },
  { k: 'k2', code: 'KPI-02', name: 'Độ chính xác tồn kho', unit: '%', d: 1, lowGood: false, th: 98, source: true },
  { k: 'k3', code: 'KPI-03', name: 'Tỷ lệ chênh lệch kiểm kê', unit: '%', d: 1, lowGood: true, th: NGUONG_CUA_HANG_PCT, source: true },
  { k: 'k4', code: 'KPI-04', name: 'Tỷ lệ huỷ hoá đơn', unit: '%', d: 1, lowGood: true, th: 1.5, source: false },
  { k: 'k5', code: 'KPI-05', name: 'Lô cận hạn chưa xử lý', unit: '', d: 0, lowGood: true, th: 3, source: true },
  { k: 'k6', code: 'KPI-06', name: 'Điều chỉnh tồn chờ duyệt', unit: '', d: 0, lowGood: true, th: 2, source: true },
  { k: 'k7', code: 'KPI-07', name: 'Chênh lệch nhận hàng NCC', unit: '%', d: 1, lowGood: true, th: 0.5, source: false },
  { k: 'k8', code: 'KPI-08', name: 'Hoàn thành kiểm kê', unit: '%', d: 1, lowGood: false, th: 90, source: true },
  { k: 'k9', code: 'KPI-09', name: 'Tỷ lệ dòng phải đếm lần hai', unit: '%', d: 1, lowGood: true, th: 6, source: true },
  { k: 'k10', code: 'KPI-10', name: 'Cảnh báo xử lý đúng hạn', unit: '%', d: 0, lowGood: false, th: 85, source: true },
];
/** Vượt ngưỡng xấu (tô đỏ). null = chưa có số. */
export function kpiBad(def: KpiDef, v: number | null): boolean {
  if (v == null || def.th == null) return false;
  return def.lowGood ? v > def.th : v < def.th;
}

/** Số liệu gộp của một cửa hàng trong kỳ — đầu vào tính chỉ số. */
export type StoreAgg = {
  counted: number; matched: number; over: number; bookValue: number; absDiffValue: number; lossValue: number;
  lotsNear: number; proposals: number; tasksDue: number; tasksOnTime: number; alertsConcluded: number; alertsOnTime: number;
};
export const emptyAgg = (): StoreAgg => ({ counted: 0, matched: 0, over: 0, bookValue: 0, absDiffValue: 0, lossValue: 0, lotsNear: 0, proposals: 0, tasksDue: 0, tasksOnTime: 0, alertsConcluded: 0, alertsOnTime: 0 });
const ratio = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100 * 1000) / 1000 : null);
export function computeKpis(a: StoreAgg): Record<KpiKey, number | null> {
  return {
    k1: ratio(a.lossValue, a.bookValue),
    k2: ratio(a.matched, a.counted),
    k3: ratio(a.absDiffValue, a.bookValue),
    k4: null,
    k5: a.lotsNear,
    k6: a.proposals,
    k7: null,
    k8: ratio(a.tasksOnTime, a.tasksDue),
    k9: ratio(a.over, a.counted),
    k10: ratio(a.alertsOnTime, a.alertsConcluded),
  };
}
export function sumAgg(list: StoreAgg[]): StoreAgg {
  const out = emptyAgg();
  for (const a of list) for (const k of Object.keys(out) as (keyof StoreAgg)[]) out[k] += a[k];
  return out;
}

// ------------------------------------------------------------------ mã số

export const taskSeries = (branch: string, date: string) => `KK-${branch}-${date.slice(2, 4)}${date.slice(5, 7)}${date.slice(8, 10)}`;
export const taskCode = (series: string, n: number) => `${series}-${String(n).padStart(2, '0')}`;
export const alertSeries = (date: string) => `CB-${date.slice(2, 4)}${date.slice(5, 7)}`;
export const alertCode = (series: string, n: number) => `${series}-${String(n).padStart(4, '0')}`;
/** Ngày hôm nay giờ Việt Nam (yyyy-mm-dd). */
export const todayVn = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
// [2026-12-21 04:19 PM kiennt] NT-KHO-020 — giờ ghi trong ghi chú cảnh báo theo giờ Việt Nam, không phải UTC (đóng góp)
/** 'YYYY-MM-DD HH:mm' theo giờ Việt Nam — dấu thời gian dòng ghi chú. */
export const nowVn = (d = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
};
export const pctText = (v: number, d = 1) => `${v.toFixed(d).replace('.', ',')}%`;
