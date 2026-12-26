// [2026-12-23 10:20 AM Võ Hoàng] H2 — H2-1 + H2-2 (Workspace Core First): phiên làm việc dùng createWorkspaceSession của lõi 0.9.11; session.onWipe huỷ yêu cầu của ngữ cảnh cũ và xoá bộ nhớ đệm; cờ tắt về đường cũ (đóng góp)
/**
 * PHIÊN LÀM VIỆC trên trình duyệt — lớp mỏng (adapter) nối app vào phiên của lõi (`createWorkspaceSession`, `@bizcity/web-shell`).
 *
 * Lõi giữ luật: đổi người / ghế / hiệu lực thì xoá màn trước, cắt yêu cầu đang chạy, bỏ câu trả lời về muộn. App chỉ làm hai việc:
 *   1. báo cho phiên khi ngữ cảnh đổi: người (chủ máy ở `auth.tsx`), chi nhánh đang làm (`workBranch.ts`), ghế đã chọn (`ghe.ts`);
 *   2. trong `session.onWipe` dọn phần của app: cắt mọi yêu cầu `lib/api.ts` đang chạy (tín hiệu huỷ dưới đây) và xoá `QueryClient`.
 *
 * Giới hạn (ghi rõ, không giả API): yêu cầu của app đi qua `lib/api.ts`, không qua `session.read` (WORKSPACE.md mục 4: "A request sent
 * around the session is not protected"). Vì vậy tín hiệu huỷ ở đây là của app, đổi mới mỗi lần phiên lõi xoá; lõi 0.9.11 không cho đọc
 * tín hiệu riêng của phiên. Nguồn ghế vẫn là `ghe.ts` của app (H2-3 mới chuyển sang ghế của lõi); app chưa gửi `x-bizcity-seat` (H2-6).
 *
 * Cờ tắt (WS-HK-14): biến web `VITE_TAT_PHIEN_LAM_VIEC=1` lúc dựng, hoặc `localStorage['ketoan.tat-phien-lam-viec'] = '1'` trên máy
 * (tải lại trang, không cần dựng lại). Tắt ⇒ không tạo phiên, không gắn `onWipe`, không nối tín hiệu: đường cũ chạy y nguyên.
 */
import { createWorkspaceSession, type WorkspaceSession, type WorkspaceTransport } from '@bizcity/web-shell/workspace-model';
import type { QueryClient } from '@tanstack/react-query';

/** Khoá máy để tắt phiên không cần dựng lại (giá trị `'1'`). */
export const KHOA_TAT_PHIEN = 'ketoan.tat-phien-lam-viec';

/** Phiên làm việc có bật không: tắt khi dựng với `VITE_TAT_PHIEN_LAM_VIEC=1` hoặc máy đặt khoá `KHOA_TAT_PHIEN`. */
export function phienLamViecBat(): boolean {
  if ((import.meta.env as Record<string, string | undefined> | undefined)?.VITE_TAT_PHIEN_LAM_VIEC === '1') return false;
  try { return localStorage.getItem(KHOA_TAT_PHIEN) !== '1'; } catch { return true; } // nuot-loi: trình duyệt chặn bộ nhớ — giữ mặc định (bật)
}

/** Tín hiệu huỷ của ngữ cảnh đang làm; `null` = phiên tắt (đường cũ). */
let boHuy: AbortController | null = null;

/** Tín hiệu huỷ của ngữ cảnh đang làm; `undefined` khi phiên tắt. */
export function tinHieuPhien(): AbortSignal | undefined { return boHuy?.signal; }

/** Đăng nhập / làm mới / đăng xuất không thuộc ngữ cảnh nào: đăng xuất phải tới được máy chủ để thu hồi phiên. */
const DUONG_PHIEN_DANG_NHAP = /^\/api\/v1\/auth\//;

/**
 * Tín hiệu cho một yêu cầu của `lib/api.ts`: tín hiệu của người gọi (react-query, nút Huỷ) gộp với tín hiệu của ngữ cảnh,
 * huỷ khi một trong hai huỷ. Phiên tắt hoặc đường đăng nhập: trả nguyên tín hiệu của người gọi (như trước H2).
 */
export function tinHieuChoYeuCau(path: string, signal?: AbortSignal): AbortSignal | undefined {
  const cuaPhien = tinHieuPhien();
  if (!cuaPhien || DUONG_PHIEN_DANG_NHAP.test(path)) return signal;
  if (!signal) return cuaPhien;
  // [2026-12-23 10:48 PM Võ Hoàng] H2 — H2-E2E-06c: trình duyệt thiếu AbortSignal.any thì tự gộp hai tín hiệu (trước đây trả nguyên tín hiệu người gọi ⇒ đổi ngữ cảnh không cắt, câu trả lời cũ về tới màn) (đóng góp)
  return typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, cuaPhien]) : gopTinHieu(signal, cuaPhien);
}

/** Việc gỡ người nghe của tín hiệu gộp tay (đường lùi khi thiếu `AbortSignal.any`), theo tín hiệu gộp. */
const goNghe = new WeakMap<AbortSignal, () => void>();

/** Gộp hai tín hiệu không cần `AbortSignal.any`: một trong hai huỷ ⇒ tín hiệu gộp huỷ, mang lý do của tín hiệu đã huỷ. */
function gopTinHieu(a: AbortSignal, b: AbortSignal): AbortSignal {
  if (a.aborted) return a;
  if (b.aborted) return b;
  const ac = new AbortController();
  const go = () => { a.removeEventListener('abort', huyA); b.removeEventListener('abort', huyB); goNghe.delete(ac.signal); };
  const huyA = () => { go(); ac.abort(a.reason); };
  const huyB = () => { go(); ac.abort(b.reason); };
  a.addEventListener('abort', huyA);
  b.addEventListener('abort', huyB);
  goNghe.set(ac.signal, go);
  return ac.signal;
}

/**
 * Yêu cầu đã xong: gỡ người nghe mà tín hiệu gộp tay gắn vào tín hiệu của phiên (tín hiệu phiên sống tới lần đổi ngữ cảnh — không gỡ thì
 * mỗi yêu cầu để lại một người nghe). Tín hiệu gộp bằng `AbortSignal.any` hay tín hiệu thường: không làm gì.
 */
export function thaTinHieu(signal: AbortSignal | undefined): void {
  if (signal) goNghe.get(signal)?.();
}

/** Ngữ cảnh làm việc như app đang giữ: chủ máy (`<id đơn vị>:<id người dùng>`), chi nhánh đang làm, ghế đã chọn. */
export interface NguonNguCanh {
  chu(): string | null;
  theoDoiChu(f: () => void): () => void;
  chiNhanh(): string;
  theoDoiChiNhanh(f: () => void): () => void;
  ghe(): string;
}

/** Phiên đã gắn vào app. */
export interface PhienLamViec {
  /** Phiên của lõi (H2-3 trở đi đọc ghế từ đây). */
  readonly session: WorkspaceSession;
  /** Xét lại ngữ cảnh (gọi khi ghế đã chọn có thể đã đổi — `ghe.ts` chỉ báo qua hook). */
  xet(): void;
  /** Gỡ phiên: thôi nghe, đóng phiên lõi, trả về đường cũ. */
  dung(): void;
}

/**
 * Xoá bộ nhớ đệm dữ liệu của app. Không còn người ⇒ xoá hết (dữ liệu lẫn lệnh ghi). Còn người (đổi người / chi nhánh / ghế) ⇒ bỏ khoá
 * không ai xem, khoá đang hiện thì về trạng thái đầu và hỏi lại theo ngữ cảnh mới (câu trả lời cũ còn bay về bị react-query bỏ).
 */
export function xoaBoNhoDem(qc: QueryClient, conNguoi: boolean): void {
  if (!conNguoi) { qc.clear(); return; }
  qc.removeQueries({ type: 'inactive' });
  void qc.resetQueries({ type: 'active' });
}

/**
 * Tạo phiên và gắn vào ngữ cảnh của app. Trả `null` khi cờ tắt (không tạo gì, đường cũ).
 * Chỉ một phiên mỗi lúc: tạo phiên mới thì phiên trước phải `dung()` trước (thành phần `GanPhienLamViec` lo việc này).
 */
export function taoPhienLamViec(o: { transport: WorkspaceTransport; queryClient: QueryClient; nguon: NguonNguCanh; bat?: boolean }): PhienLamViec | null {
  if (!(o.bat ?? phienLamViecBat())) return null;
  const { nguon, queryClient } = o;
  const session = createWorkspaceSession(o.transport);
  boHuy = new AbortController();
  let chu = nguon.chu(), chiNhanh = nguon.chiNhanh(), ghe = nguon.ghe();
  // Lõi gọi onWipe ngay sau khi cắt yêu cầu của chính nó, trước khi hỏi máy chủ lần mới.
  const boWipe = session.onWipe(() => {
    boHuy?.abort(new DOMException('Đổi người, chi nhánh hoặc ghế làm việc', 'AbortError'));
    boHuy = new AbortController();
    xoaBoNhoDem(queryClient, chu !== null);
  });
  const xet = () => {
    const c = nguon.chu(), cn = nguon.chiNhanh(), g = nguon.ghe();
    if (c !== chu) { chu = c; chiNhanh = cn; ghe = g; void session.setUser(c); return; }
    if (cn === chiNhanh && g === ghe) return;
    chiNhanh = cn; ghe = g;
    if (c) void session.open();
  };
  const boChu = nguon.theoDoiChu(xet), boChiNhanh = nguon.theoDoiChiNhanh(xet);
  if (chu) void session.setUser(chu);
  return {
    session,
    xet,
    dung() {
      boChu(); boChiNhanh(); boWipe();
      session.close();
      boHuy?.abort(new DOMException('Gỡ phiên làm việc', 'AbortError'));
      boHuy = null;
    },
  };
}
