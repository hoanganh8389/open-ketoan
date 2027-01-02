/** Kiểu + hằng dùng chung của các màn kiểm kê / KSNB (NT-KHO-020). */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — kiểu, quyền, hàng đợi đếm ngoại tuyến (đóng góp)
// [2026-12-22 03:37 PM kiennt] NT-KHO-020 — kiểu nhiệm vụ khi kiểm kê mù (RS-01) (đóng góp)

// [2026-12-22 03:45 PM kiennt] NT-KHO-020 — ảnh chụp nén tới dưới trần chung (RS-02) (đóng góp)
// [2026-12-23 08:24 AM kiennt] NT-KHO-020 — mã quyền module sang tiếng Anh theo khung phân quyền mới (đóng góp)
import { useEffect, useState } from 'react';
import { MAX_PHOTO_CHARS } from '../api/domain/photo';
export const M = '/api/v1/m/kiem-ke-ksnb';
/** Lập biên bản kiểm kê KHO02 nháp (POST /api/v1/kho/kiem-ke) bằng phiên người lập — đề xuất điều chỉnh của KK07. */
export const KHO02 = '/api/v1/kho/kiem-ke';
export const P = {
  kkXem: 'kiem-ke-ksnb:count-task-read', kkLap: 'kiem-ke-ksnb:count-task-manage', kkDem: 'kiem-ke-ksnb:count-entry-create',
  ksnbXem: 'kiem-ke-ksnb:control-read', ksnbXuLy: 'kiem-ke-ksnb:alert-handle', giaiTrinh: 'kiem-ke-ksnb:alert-explain',
} as const;

export type TaskStatus = 'nhap' | 'da-giao' | 'dang-dem' | 'cho-dem-2' | 'cho-chot' | 'da-chot' | 'da-lap-bb' | 'hoan-thanh' | 'da-huy';
export type TaskKind = 'luan-phien' | 'toan-bo' | 'dot-xuat';
export type AlertLevel = 'cao' | 'trung-binh' | 'ra-soat';
export type AlertStatus = 'moi' | 'dang-xac-minh' | 'cho-giai-trinh' | 'da-ket-luan';
export type AlertKind = 'kk-vuot-nguong' | 'nghi-that-thoat' | 'can-han' | 'huy-kiem-ke' | 'thu-cong';
export type Conclusion = 'vi-pham' | 'khong-vi-pham' | 'loi-quy-trinh';
export type Person = { id: string; name: string };
// [2027-01-02 09:25 AM kiennt] NT-KHO-020 — người có quyền đếm tại chi nhánh, kèm vai trò ở HT12 (đóng góp)
export type Counter = Person & { role: string };

export const TASK: Record<TaskStatus, string> = {
  nhap: 'Nháp', 'da-giao': 'Đã giao', 'dang-dem': 'Đang đếm', 'cho-dem-2': 'Chờ đếm lần hai', 'cho-chot': 'Chờ chốt', 'da-chot': 'Đã chốt',
  'da-lap-bb': 'Đã lập biên bản', 'hoan-thanh': 'Hoàn thành', 'da-huy': 'Đã huỷ',
};
export const KIND: Record<TaskKind, string> = { 'luan-phien': 'Luân phiên', 'toan-bo': 'Toàn bộ', 'dot-xuat': 'Đột xuất' };
export const LEVEL: Record<AlertLevel, string> = { cao: 'Cao', 'trung-binh': 'Trung bình', 'ra-soat': 'Rà soát' };
export const ALERT: Record<AlertStatus, string> = { moi: 'Mới', 'dang-xac-minh': 'Đang xác minh', 'cho-giai-trinh': 'Chờ giải trình', 'da-ket-luan': 'Đã kết luận' };
export const ALERT_KIND: Record<AlertKind, string> = {
  'kk-vuot-nguong': 'Chênh lệch kiểm kê vượt ngưỡng', 'nghi-that-thoat': 'Nghi thất thoát từ biên bản', 'can-han': 'Hàng cận hạn chưa xử lý', 'huy-kiem-ke': 'Huỷ nhiệm vụ đã đếm có chênh lệch', 'thu-cong': 'Thủ công',
};
export const CONCLUSION: Record<Conclusion, string> = { 'vi-pham': 'Có vi phạm / thất thoát', 'khong-vi-pham': 'Không vi phạm', 'loi-quy-trinh': 'Lỗi quy trình' };
/** Trạng thái phía cửa hàng (KSNB06): chỉ còn việc phải làm hay đã gửi, không lộ bước xử lý của kiểm soát nội bộ. */
export const storeState = (a: { status: AlertStatus }) => (a.status === 'cho-giai-trinh' ? ALERT[a.status] : 'Đã gửi giải trình');
export const CAUSES = ['Hàng ở vị trí khác chưa đếm', 'Hàng hỏng/hủy chưa lập biên bản', 'Chứng từ nhập/xuất/điều chuyển chưa ghi nhận',
  'Nhầm quy cách khi bán hoặc nhập', 'Nghi thất thoát', 'Không xác định'] as const;
export const CAUSE_NEED_EXPL = new Set<string>(['Nghi thất thoát', 'Không xác định']);
export const HANDLES = ['Điều chỉnh giảm', 'Điều chỉnh tăng', 'Chờ bổ sung chứng từ'] as const;

export type Task = {
  id: string; code: string; branchCode: string; warehouseCode: string; kind: TaskKind; countDate: string; dueAt: string; note: string; counters: Person[]; forShop?: boolean;
  counter2: Person | null; status: TaskStatus; startedAt: string | null; submittedAt: string | null; submitted2At: string | null; closedAt: string | null;
  cancelReason: string | null; reportSentAt: string | null; proposal: { id: string; docNo: string } | null; version: number; createdByName: string; createdAt: string;
};
/** `blind`: kiểm kê mù (BR-01) — nhiệm vụ chưa chốt, người xem không lập / không kiểm soát: máy chủ không trả số lệch. */
export type TaskItem = Task & { total: number; counted: number; over: number | null; diff: number | null; diffValue: number | null; blind: boolean; late: boolean };
export type Line = {
  sku: string; name: string; baseUnit: string; outerUnit: string; outerRatio: number; group: string; risk: 'A' | 'B' | 'C'; reason: string; book: number | null;
  bookAt: string | null; cost: number; c1: number | null; c1By: string | null; c1At: string | null; c2: number | null; c2By: string | null; c2At: string | null;
  over: boolean; notFound: boolean; photos: number; note: string; result: number | null; diff: number; diffValue: number; bookValue: number;
  kind: 'Chưa đếm' | 'Khớp' | 'Lệch trong ngưỡng' | 'Vượt ngưỡng';
};
export type Log = { at: string; sku: string | null; who: string; action: string; value: string; device: string };
export type ReportRow = { cause?: string; expl?: string; handle?: string };
export type FullTask = {
  task: Task; branchName: string; lines: Line[]; outside: { code: string; name: string; qty: number | null; note: string; photos: number; by: string; at: string }[];
  logs: Log[]; report: Record<string, ReportRow>; reportErrors: { miss: string[]; needExpl: string[]; badValue: string[] };
  summary: { total: number; counted: number; matched: number; over: number; diff: number; plusValue: number; minusValue: number; bookValue: number };
  kho02?: Record<string, unknown> | null; blind?: false;
};
// [2026-12-30 02:37 PM kiennt] NT-KHO-020 — dòng đếm của mọi phiếu, tab Phiếu kiểm kê KSNB01 (đóng góp)
export type CountedLine = {
  taskCode: string; branchCode: string; warehouseCode: string; countDate: string; status: TaskStatus; outside: boolean; sku: string; name: string; unit: string; book: number | null;
  c1: number | null; c1By: string; c1At: string | null; c1Device: string; c2: number | null; c2By: string; c2At: string | null; c2Device: string;
  result: number | null; diff: number | null; diffValue: number | null; over: boolean; notFound: boolean; photos: number; note: string;
};
/** Nhiệm vụ khi kiểm kê mù: chỉ tiến độ, không tồn sổ / số đếm / chênh lệch. */
export type BlindTask = Pick<FullTask, 'task' | 'branchName' | 'outside' | 'logs'> & {
  blind: true; lines: (Pick<Line, 'sku' | 'name' | 'baseUnit' | 'group' | 'photos'> & { done: boolean })[]; summary: { total: number; counted: number };
};
export type Alert = {
  id: string; code: string; kind: AlertKind; branchCode: string; object: string; level: AlertLevel; raisedAt: string; dueAt: string; leftHours: number | null;
  overdue: boolean; assignee: Person | null; status: AlertStatus; rule: string; taskCode: string | null; sku: string | null; docRef: string | null;
  conclusion: Conclusion | null; reason: string | null; concludedAt: string | null; notes: string; explanation: string; value: number; createdBy: string; version: number;
};
export type KpiKey = 'k1' | 'k2' | 'k3' | 'k4' | 'k5' | 'k6' | 'k7' | 'k8' | 'k9' | 'k10';
export type KpiDef = { k: KpiKey; code: string; name: string; unit: '%' | ''; d: number; lowGood: boolean; th: number | null; source: boolean };
export type Kpis = Record<KpiKey, number | null>;
export type DiffLine = { taskCode: string; branchCode: string; countDate: string; sku: string; name: string; book: number; result: number; diff: number; cost: number; diffValue: number };
export type DanhMuc = { branches: { code: string; name: string }[]; today: string; me: Person; can: { lap: boolean; dem: boolean; ksnb: boolean; xuLy: boolean; giaiTrinh: boolean } };

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const monthStart = () => `${today().slice(0, 8)}01`;
export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const qtyText = (n: number | null | undefined) => (n == null ? '—' : Number.isInteger(n) ? n.toLocaleString('vi-VN') : n.toLocaleString('vi-VN', { maximumFractionDigits: 4 }));
export const moneyText = (n: number | null | undefined) => (n == null ? '—' : `${n.toLocaleString('vi-VN', { maximumFractionDigits: 0 })} đ`);
export const dateText = (s: string | null | undefined) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '');
export const timeText = (s: string | null | undefined) => (s ? new Date(s).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '');
// [2026-12-30 03:43 PM kiennt] NT-KHO-020 — hạn nhiệm vụ trên điện thoại: "12:00 hôm nay" (đóng góp)
export function dueText(s: string, now = new Date()): string {
  const ngay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  const d = new Date(s);
  const gio = d.toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
  const hieu = Math.round((Date.parse(ngay(d)) - Date.parse(ngay(now))) / 86_400_000);
  return `${gio} ${hieu === 0 ? 'hôm nay' : hieu === 1 ? 'ngày mai' : hieu === -1 ? 'hôm qua' : dateText(ngay(d))}`;
}
export const leftText = (h: number | null) => (h == null ? '' : h < 0 ? `Quá hạn ${Math.abs(h)} giờ` : h < 48 ? `Còn ${h} giờ` : `Còn ${Math.floor(h / 24)} ngày`);
export function kpiText(def: KpiDef, v: number | null): string {
  if (!def.source) return '—';
  if (v == null) return '—';
  return def.unit === '%' ? `${v.toFixed(def.d).replace('.', ',')}%` : v.toLocaleString('vi-VN');
}
export function kpiBad(def: KpiDef, v: number | null): boolean {
  if (v == null || def.th == null || !def.source) return false;
  return def.lowGood ? v > def.th : v < def.th;
}
/** Lỗi máy chủ → { ô: câu báo } (details.findings). */
export const fieldErrors = (err: unknown): Record<string, string> => {
  const f = (err as { details?: { findings?: { field?: string; title?: string }[] } } | null)?.details?.findings ?? [];
  return Object.fromEntries(f.filter((x) => x.field).map((x) => [x.field!, x.title ?? '']));
};
// [2026-12-23 09:26 AM kiennt] NT-KHO-020 — dòng bị trả lại để đếm bổ sung (KK03, KK04) (đóng góp)
export type Returned = { sku: string; reason: string; by: string };
/** "Bị trả lại để đếm bổ sung — OCK-025: lý do (người trả lại)"; các mã cùng lý do gộp một cụm. */
export function returnText(list: readonly Returned[]): string {
  const g = new Map<string, { skus: string[]; by: string }>();
  for (const x of list) { const e = g.get(x.reason) ?? { skus: [], by: x.by }; if (!e.skus.includes(x.sku)) e.skus.push(x.sku); g.set(x.reason, e); }
  return `Bị trả lại để đếm bổ sung — ${[...g].map(([reason, e]) => `${e.skus.join(', ')}: ${reason} (${e.by})`).join('; ')}`;
}
export const uid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);

// ------------------------------------------------------------------ hàng đợi đếm ngoại tuyến (GĐ-10)

export * from './queue';

/** Thu nhỏ ảnh chụp (cạnh dài ≤ 1280, JPEG 0,7) trước khi lưu — ảnh vị trí hàng trên kệ (KK-05). */
export async function compressPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, 1280 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    let out = c.toDataURL('image/jpeg', 0.7);
    for (let q = 0.55; out.length > MAX_PHOTO_CHARS && q > 0.1; q -= 0.15) out = c.toDataURL('image/jpeg', q);
    return out;
  } finally { URL.revokeObjectURL(url); }
}

// [2026-12-22 02:10 PM kiennt] NT-KHO-020 — màn đếm: máy tính (rộng ≥ 900px) hiện bố cục máy tính, điện thoại giữ bố cục một cột (đóng góp)
/** Màn rộng (máy tính / máy tính bảng ngang) — dùng để chọn bố cục máy tính thay cho bố cục điện thoại. */
export function useWide(min = 900): boolean {
  const query = `(min-width: ${min}px)`;
  const get = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(query).matches;
  const [wide, setWide] = useState(get);
  useEffect(() => {
    if (!window.matchMedia) return;
    const m = window.matchMedia(query);
    const on = () => setWide(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return wide;
}

// [2026-12-23 09:38 AM kiennt] NT-KHO-020 — cột / dòng Người đếm: nhiệm vụ giao cho cửa hàng thì ghi Cửa hàng (đóng góp)
export const countersText = (t: { status: string; branchCode: string; counters: Person[] }) =>
  t.counters.map((c) => c.name).join(', ') || (t.status === 'nhap' ? '—' : `Cửa hàng ${t.branchCode}`);
