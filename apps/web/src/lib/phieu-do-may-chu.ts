// [2026-12-22 11:39 AM Võ Hoàng] BL-24 — cửa phiếu dở trên máy chủ (`core.draft.*` của lõi, ADR-0023): phiếu dở theo người, không theo máy (FR70),
//   nơi của phiếu không đổi theo ghế (FR68), nhớ phiên bản chứng từ gốc (FR71), bàn giao cho người đủ quyền và chỉ chuyển khi người nhận bấm nhận (FR82) (đóng góp)
/**
 * PHIẾU DỞ TRÊN MÁY CHỦ — một chỗ gọi `GET / PUT /api/v1/me/drafts`, `GET / DELETE /api/v1/me/drafts/:id`, `POST …/:id/handover`, `POST …/:id/accept`.
 *
 * - Máy chủ là nguồn chính; bộ nhớ trình duyệt (khoá `ketoan.hop-thoai.v1:<đơn vị>:<người>`, BL-20) giữ để mở lại ngay và khi mất mạng.
 * - Lõi đang ghim chưa có `core.draft.*` (0.9.8) thì máy chủ trả 404: cửa báo `null`, thanh phiếu dở chạy như trước (chỉ trên máy).
 * - Không tự hết hạn (ADR-0023, chủ đổi Q-12 ngày 21/12): phiếu dở còn tới khi người dùng ghi, bỏ hoặc bàn giao.
 * - Hàm ở đây chỉ đổi khuôn và gọi máy chủ; lưu trên máy và đồng bộ nằm ở `layout/WindowDock.tsx`.
 */
import { api, ApiError } from './api';

/** Đầu phiếu dở máy chủ trả (khuôn `core.draft.*`). */
export interface PhieuDoHead {
  id: string; docType: string; docRef: string | null; title: string; baseRev: string | null;
  branchId: string | null; warehouseId: string | null; version: number;
  status: 'draft' | 'handover'; handoverTo: string | null; handedFrom: string | null; updatedAt: string;
}
export interface PhieuDoDu extends PhieuDoHead { payload: Record<string, unknown> }

/** Nơi của phiếu lúc lập (FR68): đổi ghế không đổi. `branchCode` để hiện; `branchId` / `warehouseId` máy chủ giữ cố định. */
export interface NoiPhieu { branchId?: string; warehouseId?: string; branchCode?: string; warehouse?: string }
/** Phần máy chủ của một bản giữ: mã, phiên bản đã đọc, đã đẩy bản mới nhất lên chưa, đang chờ ai nhận. */
export interface MayChuCuaBan { id: string; version: number; daLen: boolean; choNhan?: string | null }

/** Khuôn bản giữ của thanh phiếu dở (WindowDock) — phần cửa này cần. */
export interface BanGiu {
  key: string; kind: string; tab: string; label: string; dirty: boolean; minimized: boolean; draft: unknown; at: number;
  noi?: NoiPhieu; baseRev?: string; docRef?: string; may?: MayChuCuaBan;
}

export interface ThanLuu {
  id?: string; expectedVersion?: number; docType: string; docRef?: string; title: string;
  payload: Record<string, unknown>; baseRev?: string; branchId?: string; warehouseId?: string;
}

/** Cửa gọi máy chủ (test thay bằng bản giả). `mine` trả `null` khi máy chủ chưa có `core.draft.*`. */
export interface CuaPhieuDo {
  mine(): Promise<{ drafts: PhieuDoHead[]; incoming: PhieuDoHead[] } | null>;
  get(id: string, currentRev?: string): Promise<{ draft: PhieuDoDu; sourceChanged: boolean }>;
  save(b: ThanLuu): Promise<PhieuDoDu>;
  discard(id: string): Promise<void>;
  handover(id: string, to: string, permission: string): Promise<PhieuDoHead>;
  accept(id: string): Promise<PhieuDoDu>;
}

export const cuaMayChu: CuaPhieuDo = {
  // Danh sách của chính mình không bao giờ 404; 404 = route không có (lõi cũ): coi như máy chủ chưa có phiếu dở.
  mine: () => api.getQuiet<{ drafts: PhieuDoHead[]; incoming: PhieuDoHead[] }>('/api/v1/me/drafts')
    .then((r) => r.data ?? null, (e: unknown) => { if (e instanceof ApiError && e.status === 404) return null; throw e; }),
  get: (id, currentRev) => api.get(`/api/v1/me/drafts/${encodeURIComponent(id)}`, currentRev ? { currentRev } : undefined),
  // [2026-12-23 03:35 PM Nguyễn Văn Thủy] LOI-HDSD-#46 — lưu dở tự động chạy nền: phiếu dở đã đóng ở máy khác (404 / 409) không báo như lỗi ghi phiếu (đóng góp)
  save: (b) => api.putQuiet<PhieuDoDu>('/api/v1/me/drafts', b),
  discard: (id) => api.delete(`/api/v1/me/drafts/${encodeURIComponent(id)}`).then(() => undefined),
  handover: (id, to, permission) => api.post<PhieuDoHead>(`/api/v1/me/drafts/${encodeURIComponent(id)}/handover`, { to, permission }),
  accept: (id) => api.post<PhieuDoDu>(`/api/v1/me/drafts/${encodeURIComponent(id)}/accept`, {}),
};

let cua: CuaPhieuDo = cuaMayChu;
/** Cửa đang dùng. */
export const cuaPhieuDo = (): CuaPhieuDo => cua;
/** Đổi cửa (test, kịch bản trình duyệt). */
export function datCuaPhieuDo(c: CuaPhieuDo): void { cua = c; }

/** Loại chứng từ của lõi cho một loại hộp thoại: `ketoan.<loại>` (khuôn `^[a-z][a-z0-9_-]*\.[a-z][a-z0-9_-]*$`). */
export function loaiChungTu(kind: string): string {
  const s = kind.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^[^a-z]+/, '');
  return `ketoan.${s || 'phieu'}`;
}

/** Quyền người nhận phải có để làm tiếp phiếu dở theo loại (máy chủ kiểm ở nơi của phiếu). Loại chưa khai: quyền ghi chứng từ. */
const QUYEN_THEO_LOAI: Record<string, string> = { 'ck-nhan': 'kho:transfer-receive' };
export const quyenBanGiao = (kind: string): string => QUYEN_THEO_LOAI[kind] ?? 'documents:write';

const so = (v: string | undefined) => (v && /^\d{1,18}$/.test(v) ? v : undefined);
/** Thân lưu một bản giữ lên máy chủ. Lưu lại thì gửi đúng nơi cũ (máy chủ từ chối đổi nơi, FR68). */
export function thanLuu(r: BanGiu): ThanLuu {
  return {
    ...(r.may ? { id: r.may.id, expectedVersion: r.may.version } : {}),
    docType: loaiChungTu(r.kind),
    ...(r.docRef ? { docRef: r.docRef } : {}),
    title: (r.label || 'Phiếu dở').slice(0, 200),
    payload: { key: r.key, kind: r.kind, tab: r.tab, dirty: r.dirty, minimized: r.minimized, draft: r.draft ?? null, at: r.at, noi: r.noi ?? null },
    ...(r.baseRev ? { baseRev: r.baseRev } : {}),
    ...(so(r.noi?.branchId) ? { branchId: r.noi!.branchId } : {}),
    ...(so(r.noi?.warehouseId) ? { warehouseId: r.noi!.warehouseId } : {}),
  };
}

/** Bản giữ dựng lại từ phiếu dở máy chủ (đăng nhập máy khác, nhận bàn giao). */
export function tuMayChu(d: PhieuDoDu): BanGiu {
  const p = d.payload ?? {};
  const str = (v: unknown, f: string) => (typeof v === 'string' && v ? v : f);
  return {
    key: str(p.key, `md:${d.id}`), kind: str(p.kind, d.docType.replace(/^ketoan\./, '')), tab: str(p.tab, '/'), label: d.title,
    dirty: p.dirty !== false, minimized: true, draft: p.draft ?? null, at: typeof p.at === 'number' ? p.at : Date.parse(d.updatedAt) || Date.now(),
    ...(p.noi && typeof p.noi === 'object' ? { noi: p.noi as NoiPhieu } : {}),
    ...(d.baseRev ? { baseRev: d.baseRev } : {}), ...(d.docRef ? { docRef: d.docRef } : {}),
    may: { id: d.id, version: d.version, daLen: true, choNhan: d.handoverTo },
  };
}

/**
 * Gộp bản giữ trên máy với danh sách máy chủ của người đang đăng nhập:
 *   - bản chưa lên máy chủ: giữ (chờ đẩy);
 *   - bản đã lên mà máy chủ không còn (người nhận đã nhận, bỏ ở máy khác): bỏ khỏi máy;
 *   - phiếu máy chủ có mà máy chưa có: thêm (lấy đủ nội dung bằng `layDu`).
 */
export async function gopVoiMayChu(may: readonly BanGiu[], drafts: readonly PhieuDoHead[], layDu: (id: string) => Promise<PhieuDoDu>): Promise<BanGiu[]> {
  const head = new Map(drafts.map((d) => [d.id, d]));
  const giu = may.filter((r) => !r.may || head.has(r.may.id) || !r.may.daLen)
    .map((r) => (r.may && head.has(r.may.id) ? { ...r, may: { ...r.may, choNhan: head.get(r.may.id)!.handoverTo, version: r.may.daLen ? head.get(r.may.id)!.version : r.may.version } } : r));
  const co = new Set(giu.flatMap((r) => (r.may ? [r.may.id] : [])));
  const them: BanGiu[] = [];
  for (const d of drafts) {
    if (co.has(d.id)) continue;
    const du = tuMayChu(await layDu(d.id));
    if (!giu.some((r) => r.key === du.key)) them.push(du);
  }
  return [...giu, ...them];
}

/** Lý do bàn giao bị từ chối, để màn nói bằng lời (không đưa nguyên câu máy chủ có mã người). */
export type LyDoBanGiao = { ma: 'khong_du_quyen'; quyen: string } | { ma: 'khong_co_nguoi' } | { ma: 'chinh_minh' } | { ma: 'khac'; loi: unknown };
export function lyDoBanGiao(e: unknown, quyen: string): LyDoBanGiao {
  if (e instanceof ApiError || (e && typeof e === 'object' && 'code' in e)) {
    const x = e as { code?: string; message?: string; details?: { field?: string } };
    if (x.code === 'VALIDATION_ERROR' && x.details?.field === 'to') {
      const m = x.message ?? '';
      if (/chính mình/i.test(m)) return { ma: 'chinh_minh' };
      if (/không làm được/i.test(m)) return { ma: 'khong_du_quyen', quyen };
      return { ma: 'khong_co_nguoi' };
    }
  }
  return { ma: 'khac', loi: e };
}
