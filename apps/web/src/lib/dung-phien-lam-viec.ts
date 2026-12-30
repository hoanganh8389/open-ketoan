// [2026-12-23 10:36 PM Võ Hoàng] H2 — bàn giao cho lane 3 / lane 4: một hook đọc phiên làm việc (ghế đang ngồi, phạm vi, trạng thái, onDoiGhe, đọc dữ liệu gắn tín hiệu theo ngữ cảnh); chỉ đọc phiên, không chọn ghế (đóng góp)
/**
 * DÙNG PHIÊN LÀM VIỆC — một cửa cho màn / khối muốn đọc dữ liệu THEO GHẾ mà không tự chọn ghế.
 *
 *   const p = usePhienLamViec();
 *   p.trangThai                 // 'chua-dang-nhap' | 'dang-tai' | 'loi' | 'khong-ghe' | 'san-sang'
 *   p.ghe, p.gheId              // ghế đang ngồi (khuôn GheDto của app) — ai quyết: xem "Nguồn ghế" dưới
 *   p.phamVi                    // { kind: 'all' | 'some' | 'empty' | 'unknown', chiNhanh, lyDo } — bốn câu trả lời KHÔNG gộp (hợp đồng lõi WorkspaceScope)
 *   p.queryKey('khoi', key)     // khoá react-query có ngữ cảnh (người · chi nhánh · ghế): đổi ghế ⇒ khoá mới, số ghế cũ không bao giờ hiện cho ghế mới
 *   p.doc(path, { query, signal, kemGhe })   // GET qua lib/api.ts, gắn tín hiệu của ngữ cảnh: đổi ghế ⇒ yêu cầu cũ bị cắt, câu trả lời về muộn bị bỏ
 *   p.onDoiGhe((moi, cu) => …)  // nghe đổi ngữ cảnh (sau khi màn đã vẽ ngữ cảnh mới); trả hàm thôi nghe
 *
 * Nguồn ghế (không có nguồn quyết định thứ hai):
 *   - Trên dev hôm nay (trước H2-3): ghế đang ngồi = `gheDangNgoi()` của `lib/ghe.ts` (đúng hàm dải ghế đang dùng). `gheIdLoi` = null vì id ghế của app
 *     (id lần gán / 'chinh') KHÔNG phải id ghế của lõi ⇒ `doc(…, { kemGhe: true })` không gửi `seat`, máy chủ dùng ghế lõi đang nhớ.
 *   - Khi H2-3 vào dev (`lib/ghe-loi.ts`): thay thân `useNguonGhe()` bằng `tuGheLamViec(useGheLamViec())` — một dòng; hàm `tuGheLamViec` và test của nó
 *     đã có sẵn ở đây. Người dùng hook không phải sửa gì.
 * Hook chỉ ĐỌC. Đổi ghế vẫn là việc của dải ghế / hộp Đổi nơi làm việc; máy chủ vẫn chặn quyền ở từng yêu cầu (phạm vi ở đây chỉ để vẽ đúng trạng thái).
 *
 * Tín hiệu huỷ: `lib/api.ts` đã gộp tín hiệu của phiên lõi (H2-2, chỉ khi phiên bật). Hook thêm một tín hiệu riêng theo KHOÁ ngữ cảnh, nên cắt được cả khi
 * phiên lõi tắt (cờ WS-HK-14) và cả khi chỉ ghế đổi mà chi nhánh giữ nguyên.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { api } from './api';
import { useAuth } from './auth';
import { gheChonDuoc, gheDangNgoi, useGheCuaToi, useGheDaChon, type GheDto } from './ghe';
import { phienLamViecBat } from './phien-lam-viec';
import { useWorkBranch } from './workBranch';

/** Trạng thái phiên cho màn — mỗi giá trị vẽ một kiểu, không gộp "đang tải" với "không có ghế". */
export type TrangThaiPhienDung = 'chua-dang-nhap' | 'dang-tai' | 'loi' | 'khong-ghe' | 'san-sang';

/**
 * Phạm vi đọc của ghế đang ngồi, theo bốn câu của hợp đồng lõi (`WorkspaceScope`, opensilk_workspace@1):
 * `all` = cả đơn vị · `some` = các chi nhánh trong `chiNhanh` · `empty` = biết chắc không có gì (kèm `lyDo`) · `unknown` = không tính được (đừng vẽ 0).
 */
export interface PhamViPhien {
  kind: 'all' | 'some' | 'empty' | 'unknown';
  chiNhanh: string[];
  /** Mã lý do của lõi (`WS-*`) khi `empty` / `unknown`. */
  lyDo: string | null;
}

/** Nguồn ghế đã chuẩn hoá — đúng các trường hook cần, lấy từ `lib/ghe.ts` (hôm nay) hoặc `useGheLamViec()` của `lib/ghe-loi.ts` (H2-3). */
export interface NguonGhe {
  nguon: 'app' | 'loi';
  ngoi: GheDto | undefined;
  dangTai: boolean;
  loi: boolean;
  /** Id ghế của lõi (gửi được làm `seat`); `null` khi nguồn là app. */
  gheIdLoi: string | null;
}

/** Phạm vi của một ghế (thuần, test được). */
export function phamViCuaGhe(g: GheDto | undefined): PhamViPhien {
  if (!g) return { kind: 'empty', chiNhanh: [], lyDo: 'WS-NO-SEAT' };
  if (!gheChonDuoc(g).duoc) return { kind: 'empty', chiNhanh: [], lyDo: g.lyDo ?? 'WS-SEAT-UNKNOWN' };
  if (g.phamVi.kieu === 'tenant' || g.phamVi.chiNhanh === null) return { kind: 'all', chiNhanh: [], lyDo: null };
  if (!g.phamVi.chiNhanh.length) return { kind: 'unknown', chiNhanh: [], lyDo: 'WS-SEAT-SCOPE-UNSET' };
  return { kind: 'some', chiNhanh: [...g.phamVi.chiNhanh], lyDo: null };
}

/** Trạng thái phiên từ nguồn ghế (thuần). */
export function trangThaiPhien(o: { coNguoi: boolean; nguon: NguonGhe }): TrangThaiPhienDung {
  if (!o.coNguoi) return 'chua-dang-nhap';
  if (o.nguon.dangTai) return 'dang-tai';
  if (o.nguon.loi && !o.nguon.ngoi) return 'loi';
  return o.nguon.ngoi ? 'san-sang' : 'khong-ghe';
}

/** Khoá ngữ cảnh: người · chi nhánh đang làm · ghế đang ngồi. Đổi một trong ba ⇒ khoá khác. */
export const khoaNguCanh = (chu: string | null, chiNhanh: string, gheId: string | null): string => `${chu ?? '-'}|${chiNhanh || '-'}|${gheId ?? '-'}`;

/**
 * Khuôn `useGheLamViec()` của `lib/ghe-loi.ts` (H2-3, nhánh local/h2-3-5-ghe-loi) — khai cấu trúc ở đây để hook đổi nguồn mà không cần tệp đó có trên dev.
 * Khi H2-3 vào dev: `useNguonGhe = () => tuGheLamViec(useGheLamViec())`.
 */
export interface GheLamViecGiong {
  nguon: 'loi' | 'app';
  ngoi: GheDto | undefined;
  dangTai: boolean;
  phien: { getState(): { phase: string; current: string | null; seats: readonly unknown[] } } | null;
}

/** Nguồn ghế từ phiên lõi (H2-3). Ghế đang ngồi do lõi quyết (`current`); id gửi làm `seat` là id ghế của lõi. */
export function tuGheLamViec(g: GheLamViecGiong): NguonGhe {
  const st = g.nguon === 'loi' ? g.phien?.getState() ?? null : null;
  return {
    nguon: g.nguon,
    ngoi: g.ngoi,
    dangTai: g.dangTai,
    loi: !!st && st.phase === 'error',
    gheIdLoi: g.nguon === 'loi' ? st?.current ?? g.ngoi?.id ?? null : null,
  };
}

/** Nguồn ghế hôm nay (trước H2-3): `lib/ghe.ts` — cùng hàm `gheDangNgoi` dải ghế dùng, không chọn theo cách khác. */
function useNguonGhe(): NguonGhe {
  const q = useGheCuaToi();
  const cn = useWorkBranch();
  const daChon = useGheDaChon();
  const ngoi = useMemo(() => (q.data ? gheDangNgoi(q.data.ghe, cn, daChon) : undefined), [q.data, cn, daChon]);
  return { nguon: 'app', ngoi, dangTai: q.isLoading, loi: q.isError, gheIdLoi: null };
}

type Query = Parameters<typeof api.get>[1];

/** Lý do huỷ khi ngữ cảnh đổi: `name = 'AbortError'` để react-query và `lib/api.ts` coi là huỷ, không phải lỗi. */
const lyDoDoi = () => new DOMException('Đổi người, chi nhánh hoặc ghế làm việc', 'AbortError');

/**
 * Bộ đọc theo ngữ cảnh — phần thuần của hook (test không cần React).
 * Mỗi khoá ngữ cảnh một bộ huỷ; `datKhoa` sang khoá mới ⇒ cắt mọi yêu cầu của khoá cũ. Câu trả lời của khoá cũ về sau khi đã đổi ⇒ ném AbortError.
 */
export function taoBoDoc(o: { khoa: string; get?: (path: string, query: Query, signal: AbortSignal | undefined) => Promise<unknown> }) {
  let khoa = o.khoa;
  let boHuy = new AbortController();
  const get = o.get ?? ((path, query, signal) => api.get(path, query, signal));
  const nghe = new Set<(moi: string, cu: string) => void>();
  return {
    khoa: () => khoa,
    tinHieu: () => boHuy.signal,
    /** Sang ngữ cảnh mới: cắt mọi yêu cầu của khoá cũ. Cùng khoá thì không làm gì. Không báo người nghe (gọi được lúc vẽ) — báo bằng `bao`. */
    datKhoa(moi: string) {
      if (moi === khoa) return;
      boHuy.abort(lyDoDoi());
      boHuy = new AbortController();
      khoa = moi;
    },
    /** Báo người nghe `onDoiGhe` (gọi sau khi màn đã vẽ ngữ cảnh mới — trong effect). */
    bao(moi: string, cu: string) { for (const f of [...nghe]) f(moi, cu); },
    queryKey: (...phan: unknown[]): unknown[] => ['phien', khoa, ...phan],
    async doc<T>(path: string, opt: { query?: Query; signal?: AbortSignal } = {}): Promise<T> {
      const khoaLucGui = khoa;
      const cuaKhoa = boHuy.signal;
      const signal = opt.signal && typeof AbortSignal.any === 'function' ? AbortSignal.any([opt.signal, cuaKhoa]) : cuaKhoa;
      const kq = (await get(path, opt.query, signal)) as T;
      if (khoaLucGui !== khoa || cuaKhoa.aborted) throw lyDoDoi(); // về muộn: thuộc ghế cũ, không đưa cho màn
      return kq;
    },
    onDoiGhe(f: (moi: string, cu: string) => void): () => void { nghe.add(f); return () => { nghe.delete(f); }; },
    /** Gỡ (màn đóng): cắt yêu cầu đang chạy, mở bộ huỷ mới (StrictMode gắn lại thì đọc tiếp được). Người nghe tự thôi nghe bằng hàm `onDoiGhe` trả về. */
    dung() { boHuy.abort(lyDoDoi()); boHuy = new AbortController(); },
  };
}
export type BoDoc = ReturnType<typeof taoBoDoc>;

/** Kết quả của `usePhienLamViec()`. */
export interface PhienDung {
  nguon: 'app' | 'loi';
  /** Phiên lõi (`createWorkspaceSession`) có bật không — cờ WS-HK-14. Tắt thì hook vẫn chạy bằng tín hiệu theo khoá. */
  phienLoiBat: boolean;
  trangThai: TrangThaiPhienDung;
  ghe: GheDto | undefined;
  gheId: string | null;
  /** Id ghế của lõi cho `?seat=`; `null` trước H2-3. */
  gheIdLoi: string | null;
  chiNhanh: string;
  phamVi: PhamViPhien;
  khoa: string;
  queryKey: (...phan: unknown[]) => unknown[];
  doc: <T>(path: string, opt?: { query?: Query; signal?: AbortSignal; kemGhe?: boolean }) => Promise<T>;
  onDoiGhe: (f: (moi: string, cu: string) => void) => () => void;
}

/** Hook dùng chung: đọc phiên, không chọn ghế. Xem đầu tệp. */
export function usePhienLamViec(): PhienDung {
  const { user } = useAuth();
  const chu = user ? `${user.tenant.id}:${user.id}` : null;
  const cn = useWorkBranch();
  const nguon = useNguonGhe();
  const gheId = nguon.ngoi?.id ?? null;
  const khoa = khoaNguCanh(chu, cn, nguon.gheIdLoi ?? gheId);
  const bo = useRef<BoDoc | null>(null);
  if (!bo.current) bo.current = taoBoDoc({ khoa });
  // Đổi khoá NGAY lúc vẽ (trước khi react-query gửi yêu cầu của khoá mới) để yêu cầu của khoá cũ bị cắt trước — không chờ effect.
  bo.current.datKhoa(khoa);
  const daBao = useRef(khoa);
  useEffect(() => {
    if (daBao.current === khoa) return;
    const cu = daBao.current;
    daBao.current = khoa;
    bo.current?.bao(khoa, cu);
  }, [khoa]);
  useEffect(() => () => bo.current?.dung(), []);
  const gheIdLoi = nguon.gheIdLoi;
  const doc = useCallback(<T,>(path: string, opt: { query?: Query; signal?: AbortSignal; kemGhe?: boolean } = {}) => {
    const query = opt.kemGhe && gheIdLoi ? { ...(opt.query ?? {}), seat: gheIdLoi } : opt.query;
    return bo.current!.doc<T>(path, { query, signal: opt.signal });
  }, [gheIdLoi]);
  const queryKey = useCallback((...phan: unknown[]) => ['phien', khoa, ...phan], [khoa]);
  const onDoiGhe = useCallback((f: (moi: string, cu: string) => void) => bo.current!.onDoiGhe(f), []);
  return {
    nguon: nguon.nguon,
    phienLoiBat: phienLamViecBat(),
    trangThai: trangThaiPhien({ coNguoi: !!user, nguon }),
    ghe: nguon.ngoi,
    gheId,
    gheIdLoi,
    chiNhanh: cn,
    phamVi: phamViCuaGhe(nguon.ngoi),
    khoa,
    queryKey,
    doc,
    onDoiGhe,
  };
}
