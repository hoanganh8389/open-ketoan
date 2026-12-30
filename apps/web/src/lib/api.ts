// [2026-11-01 09:28 PM Johnny Chu - Chu Hoàng Anh] PHASE-019 — W1: ApiError giữ requestId, traceId; mọi lỗi API ghi vào khay Mã tra cứu.
/**
 * Gọi API. Mọi màn hình gọi qua đây để thống nhất: gắn token, đọc khuôn { ok, data | error },
 * hết phiên thì đưa về trang đăng nhập.
 */
import { SU_KIEN_LOI, type LoiMayChu } from '@/components/kiemLoi';
import { CHU_MAT_KET_NOI, MA_MAT_KET_NOI, errorText as cauLoiTheoMa, type ApiFailure, type ApiSuccess } from '@ketoan/contracts';
import { localeSo } from './format';
import { docMaTuPhanHoi, khoMaTraCuu } from './maTraCuu';
import { ketNoi } from './ketNoi';
import { workBranch } from './workBranch';
import { khongGian } from './khongGian';
import { headerNhatKy } from './may'; // [2026-12-27 06:24 PM Johnny Chu - Chu Hoàng Anh] BL-29 — máy và ghế đang ngồi cho nhật ký lõi
// [2026-12-23 10:20 AM Võ Hoàng] H2 — H2-2: yêu cầu gắn tín hiệu huỷ của ngữ cảnh làm việc (đổi người / chi nhánh / ghế ⇒ cắt; về muộn thì bỏ) (đóng góp)
import { thaTinHieu, tinHieuChoYeuCau } from './phien-lam-viec';

const TOKEN_KEY = 'ketoan.token';

export class ApiError extends Error {
  /** Mã tra cứu (PHASE-019 W1): requestId luôn có khi máy chủ trả lời; traceId khi truy vết bật. */
  public requestId?: string;
  public traceId?: string;
  constructor(public code: string, message: string, public status: number, public details?: unknown, ids?: { requestId?: string; traceId?: string }) {
    super(message);
    this.requestId = ids?.requestId;
    this.traceId = ids?.traceId;
  }
}

/** Dựng ApiError + ghi khay Mã tra cứu. 401 không ghi (đã đưa về trang đăng nhập). */
function failure(res: Response, method: string, path: string, code: string, message: string, error?: ApiFailure['error'] | null, details?: unknown, quiet = false): ApiError {
  // [2026-11-22 02:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B4 (S038-9): mất kết nối máy chủ (GATEWAY_UNAVAILABLE, 502 / 503 không JSON) → một khay KhayMatKetNoi; khay Mã tra cứu chỉ ghi lần đầu, không mỗi lời gọi
  if (ketNoi.la({ status: res.status, json: error != null, code: error?.code ?? null })) {
    const maMat = docMaTuPhanHoi({ status: res.status, method, path, screen: window.location.pathname, error: error ?? { code: MA_MAT_KET_NOI }, headerRequestId: res.headers.get('x-request-id') });
    if (ketNoi.mat(maMat.requestId)) khoMaTraCuu.ghi(maMat);
    return new ApiError(MA_MAT_KET_NOI, CHU_MAT_KET_NOI.tieuDe, res.status, details, { requestId: maMat.requestId, traceId: maMat.traceId });
  }
  const ma = docMaTuPhanHoi({ status: res.status, method, path, screen: window.location.pathname, error: error ?? { code }, headerRequestId: res.headers.get('x-request-id') });
  // [2026-11-16 Nguyễn Văn Thủy] lời gọi phụ (quiet: số liệu tham khảo, không có quyền thì thôi) không bật hộp Mã tra cứu (đóng góp)
  // [2026-12-23 03:35 PM Nguyễn Văn Thủy] LOI-HDSD-#46 — lời ghi chạy nền (quiet, vd lưu phiếu dở lên máy chủ) hỏng thì không bật Mã tra cứu, không gắn lỗi đỏ vào phiếu đang mở (đóng góp)
  const imLang = quiet && (res.status === 403 || method !== 'GET');
  if (res.status !== 401 && !imLang) khoMaTraCuu.ghi(ma);
  // [2026-11-11 Nguyễn Văn Thủy] lỗi khi ghi (400 / 409 / 422…) → hộp thoại trên cùng gắn lỗi vào ô có nhãn khớp (components/kiemLoi.ts) (đóng góp)
  if (!quiet && method !== 'GET' && res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 403) {
    const list = Array.isArray(details) ? details.map((d) => (typeof d === 'string' ? d : (d as { message?: string })?.message ?? '')).filter(Boolean) : [];
    const ef = (error as unknown as { fields?: unknown } | null | undefined)?.fields;
    const fields = Array.isArray(ef) ? (ef as { path: string; message: string }[]) : [];
    window.dispatchEvent(new CustomEvent<LoiMayChu>(SU_KIEN_LOI, { detail: { message, details: list, fields, code, requestId: ma.requestId } }));
  }
  return new ApiError(code, message, res.status, details, { requestId: ma.requestId, traceId: ma.traceId });
}

export const tokenStore = {
  get: () => {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set: (t: string) => { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — chỉ mất phần ghi nhớ giao diện */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — chỉ mất phần ghi nhớ giao diện */ } },
};

// [2026-12-10 01:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a (Q046-13, DOT-2 §5d-2a): phiên đăng nhập của lõi (vé truy cập 30 phút + vé làm mới ở cookie HttpOnly bizcity_rt, cờ Secure).
//   Chỉ dùng ở ngữ cảnh an toàn (https / localhost): http qua IP / tên miền LAN thì trình duyệt bỏ cookie Secure ⇒ giữ khuôn cũ { token }.
export const dungPhienLoi = (): boolean => typeof window !== 'undefined' && window.isSecureContext === true;
/** Body thêm vào đăng nhập / đổi mật khẩu: có ⇒ máy chủ đi luồng lõi. */
export const theoPhienLoi = (): { refreshTransport?: 'cookie' } => (dungPhienLoi() ? { refreshTransport: 'cookie' } : {});
/** Vé từ phản hồi đăng nhập / đổi mật khẩu — khuôn lõi (accessToken) hoặc khuôn cũ (token). */
export const veTu = (r: { accessToken?: string; token?: string }): string | undefined => r.accessToken ?? r.token;

/** Làm mới vé truy cập một lần cho mọi yêu cầu đang chờ (vé làm mới xoay vòng: gửi lại vé cũ ⇒ lõi thu hồi cả họ phiên).
 * [2026-12-14 11:00 PM Nguyễn Văn Thủy] UXMH — hay bị đăng xuất (đóng góp):
 *   - nhiều thẻ cùng làm mới ⇒ thẻ sau gửi vé cũ, lõi thu hồi cả phiên → khoá chung giữa các thẻ (Web Locks): một thẻ làm mới,
 *     thẻ khác thấy vé trong máy đã đổi thì dùng luôn;
 *   - máy chủ đang dựng lại / mất mạng (5xx, không nối được) KHÔNG phải hết phiên → 'loi', không đăng xuất.
 *   Kết quả: 'ok' (có vé mới) · 'het' (phiên hết thật — đăng xuất) · 'loi' (lỗi tạm — giữ phiên). */
export type KetQuaLamMoi = 'ok' | 'het' | 'loi';
let dangLamMoi: Promise<KetQuaLamMoi> | null = null;
async function goiLamMoi(): Promise<KetQuaLamMoi> {
  try {
    const res = await fetch('/api/v1/auth/refresh', { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': newIdempotencyKey(), ...headerNhatKy(false) }, body: JSON.stringify({ refreshTransport: 'cookie' }), credentials: 'same-origin' });
    if (res.status >= 500 || res.status === 429) return 'loi';
    // nuot-loi: thân không phải JSON (proxy trả trang lỗi khi máy chủ đang dựng) = lỗi tạm, giữ phiên
    const json = (await res.json().catch(() => null)) as { ok?: boolean; data?: { accessToken?: string } } | null;
    if (!json) return 'loi';
    if (!res.ok || !json.ok || !json.data?.accessToken) return 'het';
    tokenStore.set(json.data.accessToken);
    return 'ok';
  } catch {
    return 'loi'; // không nối được máy chủ
  }
}
export function lamMoiPhien(veCu?: string | null): Promise<KetQuaLamMoi> {
  dangLamMoi ??= (async () => {
    try {
      const chay = async (): Promise<KetQuaLamMoi> => {
        // Thẻ khác vừa làm mới xong (vé trong máy đã khác vé mình gửi) ⇒ dùng luôn, không gửi lại vé làm mới cũ.
        const nay = tokenStore.get();
        if (veCu && nay && nay !== veCu) return 'ok';
        return goiLamMoi();
      };
      const locks = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: { request: (n: string, f: () => Promise<KetQuaLamMoi>) => Promise<KetQuaLamMoi> } }).locks : undefined;
      return locks ? await locks.request('ketoan-lam-moi-phien', chay) : await chay();
    } finally {
      dangLamMoi = null;
    }
  })();
  return dangLamMoi;
}

type Query = Record<string, string | number | boolean | undefined | null | string[]>;

function buildUrl(path: string, query?: Query): string {
  const url = new URL(path, window.location.origin);
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v === undefined || v === null || v === '') continue;
    url.searchParams.set(k, Array.isArray(v) ? v.join(',') : String(v));
  }
  return url.pathname + url.search;
}

/**
 * Khoá chống gửi lặp (Idempotency-Key, bizcity_action@1 §8): một khoá cho một ý định thao tác. crypto.randomUUID chỉ có ở https /
 * localhost; máy chủ LAN chạy http thì dựng từ getRandomValues.
 */
export function newIdempotencyKey(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

interface WriteOptions {
  /** Khoá giữ nguyên qua các lần bấm của cùng một form (bấm đúp, gửi lại sau lỗi mạng). Không truyền = khoá mới mỗi lần gọi. */
  idempotencyKey?: string;
}

async function request<T>(method: string, path: string, opts: { query?: Query; body?: unknown; signal?: AbortSignal; quiet?: boolean; daThuLamMoi?: boolean } & WriteOptions = {}): Promise<{ data: T; meta?: Record<string, unknown> }> {
  const token = tokenStore.get();
  // [2026-12-10 01:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a (Q046-13, DOT-2 §5d-2a): gửi lại đúng khoá chống gửi lặp nếu phải thử lại sau khi làm mới vé
  const idem = method !== 'GET' ? (opts.idempotencyKey ?? newIdempotencyKey()) : undefined;
  const signal = tinHieuChoYeuCau(path, opts.signal); // H2-2: cờ tắt ⇒ đúng tín hiệu của người gọi như trước
  // [2026-12-23 10:50 PM Võ Hoàng] H2 — H2-E2E-06c: xong yêu cầu thì gỡ người nghe của tín hiệu gộp tay (trình duyệt thiếu AbortSignal.any) (đóng góp)
  try {
    return await guiYeuCau<T>(method, path, opts, token, idem, signal);
  } finally {
    thaTinHieu(signal);
  }
}

async function guiYeuCau<T>(method: string, path: string, opts: { query?: Query; body?: unknown; signal?: AbortSignal; quiet?: boolean; daThuLamMoi?: boolean } & WriteOptions, token: string | null, idem: string | undefined, signal: AbortSignal | undefined): Promise<{ data: T; meta?: Record<string, unknown> }> {
  const res = await fetch(buildUrl(path, opts.query), {
    method,
    headers: {
      ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      // [2026-11-13 06:30 PM kiennt] PHAN-QUYEN — bản thử: chi nhánh đang làm việc → máy chủ tính quyền tại chi nhánh đó (đóng góp)
      ...(workBranch.get() ? { 'x-chi-nhanh': encodeURIComponent(workBranch.get()) } : {}),
      ...(khongGian.header() ? { 'x-ketoan-khong-gian': khongGian.header()! } : {}), // [2026-12-26 11:54 AM Nguyễn Văn Thủy] HT12-CHUAN — không gian làm việc (đóng góp)
      ...(idem ? { 'idempotency-key': idem } : {}),
      ...headerNhatKy(method !== 'GET'), // [2026-12-27 06:24 PM Johnny Chu - Chu Hoàng Anh] BL-29 — mã máy mọi yêu cầu; ghế đang ngồi khi ghi (lõi chỉ ghi vào bằng chứng, không thu hẹp quyền)
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal,
  });
  let json: ApiSuccess<T> | ApiFailure;
  try {
    json = await res.json();
  } catch (e) {
    if (signal?.aborted) throw e; // H2-2: bị huỷ giữa chừng — không phải thân hỏng, không ghi khay Mã tra cứu
    // Thân hỏng (proxy 502/504): requestId lấy từ header X-Request-Id nếu proxy chuyển lại.
    throw failure(res, method, path, 'INTERNAL_ERROR', res.status === 504 ? 'Quá thời gian chờ (504): báo cáo chạy lâu hơn giới hạn của máy chủ — thu hẹp chi nhánh / kho / kỳ rồi tìm lại' : `Máy chủ trả lỗi ${res.status}`, undefined, undefined, opts.quiet);
  }
  // H2-2: ngữ cảnh đã đổi trong lúc chờ ⇒ câu trả lời thuộc ngữ cảnh cũ, không đưa cho màn
  if (signal?.aborted) throw signal.reason ?? new DOMException('Đã huỷ', 'AbortError');
  if (!json.ok) {
    const laDuongDangNhap = path === '/api/v1/auth/login' || path === '/api/v1/auth/wp-sso' || path === '/api/v1/auth/refresh';
    // [2026-12-10 01:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a (Q046-13, DOT-2 §5d-2a): vé lõi hết hạn ⇒ làm mới một lần rồi gửi lại (cùng khoá chống gửi lặp)
    if (res.status === 401 && !laDuongDangNhap && !opts.daThuLamMoi && dungPhienLoi()) {
      const kq = await lamMoiPhien(token);
      // [2026-12-23 10:50 PM Võ Hoàng] H2 — H2-E2E-04g: ngữ cảnh đổi (hoặc người gọi huỷ) trong lúc làm mới vé ⇒ không gửi lại; lần gửi lại sẽ đi dưới chi nhánh / ghế mới (đóng góp)
      if (signal?.aborted) throw signal.reason ?? new DOMException('Đã huỷ', 'AbortError');
      if (kq === 'ok') return request<T>(method, path, { ...opts, idempotencyKey: idem, daThuLamMoi: true });
      // Máy chủ đang dựng lại / mất mạng: giữ phiên, báo lỗi tạm (không đăng xuất).
      if (kq === 'loi') throw failure(res, method, path, 'SERVICE_UNAVAILABLE', 'Máy chủ đang khởi động lại hoặc mất kết nối — thử lại sau ít giây', json.error, json.error.details, true);
    }
    if (res.status === 401 && !laDuongDangNhap) {
      tokenStore.clear();
      window.dispatchEvent(new Event('ketoan:logout'));
    }
    throw failure(res, method, path, json.error.code, json.error.message, json.error, json.error.details, opts.quiet);
  }
  ketNoi.daNoi(); // PHASE-038 B4: một lời gọi thành công = đã nối lại (không làm gì khi đang nối)
  return { data: json.data, meta: json.meta as Record<string, unknown> | undefined };
}

/** Tải tệp hỏng: thân lỗi vẫn là JSON của API thì lấy mã tra cứu từ đó. */
async function downloadFailure(res: Response, path: string): Promise<ApiError> {
  const json = (await res.json().catch(() => null)) as ApiFailure | null; // nuot-loi: thân trả về không phải JSON — dựng lỗi từ mã HTTP ở dưới
  return failure(res, 'GET', path, 'DOWNLOAD_FAILED', 'Không tải được tệp', json?.error ?? null);
}

export const api = {
  /** signal: huỷ được (react-query truyền vào queryFn) — báo cáo nặng bấm Huỷ thì trình duyệt cắt luôn yêu cầu. */
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => request<T>('GET', path, { query, signal }).then((r) => r.data),
  getPage: <T>(path: string, query?: Query) => request<T>('GET', path, { query }),
  /** GET số liệu phụ: không có quyền (403) thì im lặng, không bật hộp Mã tra cứu. */
  getQuiet: <T>(path: string, query?: Query) => request<T>('GET', path, { query, quiet: true }),
  post: <T>(path: string, body?: unknown, opts?: WriteOptions) => request<T>('POST', path, { body: body ?? {}, ...opts }).then((r) => r.data),
  // [2026-11-13 08:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-8a: ghi và lấy cả meta của phản hồi (previewToken của ?dryRun=1, backupId…)
  postMeta: <T>(path: string, body?: unknown, query?: Query, opts?: WriteOptions) => request<T>('POST', path, { body: body ?? {}, query, ...opts }),
  put: <T>(path: string, body: unknown, opts?: WriteOptions) => request<T>('PUT', path, { body, ...opts }).then((r) => r.data),
  /** PUT chạy nền (lưu phiếu dở…): hỏng thì người gọi tự xử, không bật hộp Mã tra cứu / lỗi đỏ trên hộp thoại đang mở. */
  putQuiet: <T>(path: string, body: unknown) => request<T>('PUT', path, { body, quiet: true }).then((r) => r.data),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, { body }).then((r) => r.data),
  delete: <T>(path: string) => request<T>('DELETE', path).then((r) => r.data),
  /** Lấy nội dung tệp (có gắn token) để xem ngay trên trang. */
  async blob(path: string, query: Query = {}): Promise<Blob> {
    const res = await fetch(buildUrl(path, query), { headers: { authorization: `Bearer ${tokenStore.get() ?? ''}` } });
    if (!res.ok) throw await downloadFailure(res, path);
    return res.blob();
  },
  /** Tải tệp (CSV…) có gắn token. */
  async download(path: string, query: Query, filename: string): Promise<void> {
    const res = await fetch(buildUrl(path, query), { headers: { authorization: `Bearer ${tokenStore.get() ?? ''}` } });
    if (!res.ok) throw await downloadFailure(res, path);
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  },
};

// [2026-12-26 12:45 AM Võ Hoàng] PHASE-047 — VFER-018 ở app: câu mặc định của mã lõi theo ngôn ngữ đang chọn (errorText(code, lang) của lõi); câu riêng máy chủ gửi giữ nguyên (đóng góp)
/**
 * Câu lỗi theo ngôn ngữ đang chọn: máy chủ gửi đúng câu mặc định tiếng Việt của mã lõi (`ERROR_CATALOG`)
 * thì đổi sang câu của ngôn ngữ đang chọn; câu riêng (có số liệu, tên trường…) và mã không thuộc lõi giữ nguyên.
 */
function cauTheoNgonNgu(code: string, message: string): string {
  const lang = localeSo();
  if (lang.startsWith('vi')) return message;
  if (cauLoiTheoMa(code, 'vi')?.message !== message) return message;
  return cauLoiTheoMa(code, lang)?.message ?? message;
}

/** Lấy thông điệp lỗi dễ đọc (kèm chi tiết dạng danh sách nếu có). */
export function errorText(err: unknown): string {
  if (err instanceof ApiError) {
    const cau = cauTheoNgonNgu(err.code, err.message);
    if (Array.isArray(err.details) && err.details.length) return `${cau}: ${err.details.map((d) => (typeof d === 'string' ? d : (d as { message?: string })?.message ?? JSON.stringify(d))).join('; ')}`;
    return cau;
  }
  return (err as Error)?.message ?? 'Có lỗi xảy ra';
}

/** Màn danh sách, sổ, báo cáo không phân trang: lấy toàn bộ kết quả lọc (bảng lưới chỉ vẽ phần đang thấy). */
export const ALL_ROWS = 1_000_000;
