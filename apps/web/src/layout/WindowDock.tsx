// [2026-11-06 03:20 AM Nguyễn Văn Thủy] MENU — bỏ ô Màn chính, thanh nằm trong vùng làm việc để không che menu trái
/**
 * THANH CỬA SỔ DƯỚI ĐÁY (như thanh tác vụ) — mọi hộp thoại (Modal, phiếu mua hàng, phiếu thu chi…) thu nhỏ được xuống đây:
 *   - nút "—" cạnh ✕ trên hộp thoại: ẩn hộp thoại nhưng GIỮ NGUYÊN mọi thứ đang gõ (component vẫn dựng, chỉ ẩn);
 *   - mỗi hộp thoại một ô: tên phiếu, chấm cam = chưa lưu; bấm ô = mở lại đúng chỗ đang dở (tự chuyển sang thẻ chứa nó);
 *     bấm ô đang mở = thu nhỏ; × trên ô = đóng như bấm ✕;
 *   - nút "Đóng tất cả" ở cuối và chuột phải vào ô (đóng ô này / các ô khác / tất cả, thu nhỏ tất cả); có phiếu chưa lưu thì hỏi lại.
 * Thanh chỉ hiện khi có ít nhất một hộp thoại (không chiếm chỗ khi không cần). Hộp thoại lồng trong hộp thoại khác (vd sửa
 * ĐVT mở từ phiếu) không tạo ô riêng — đi theo hộp thoại cha. Mở lại một hộp thoại thì hộp thoại khác cùng thẻ tự thu nhỏ.
 */
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useInRouterContext, useLocation, useNavigate } from 'react-router-dom';
import { Minus, X, XCircle } from 'lucide-react';
import { useT } from '@bizcity/web-shell/i18n';
import { createDockStore, type DockWin } from '@bizcity/web-shell/dock-kit';
import { BanGiaoPhieuDo } from './BanGiaoPhieuDo';
import { chuMay, dangKyTruocKetPhien, khoaTheoNguoi, theoDoiChuMay } from '@/lib/auth';
// [2026-12-22 11:36 AM Võ Hoàng] BL-24 — bản giữ đi theo người qua máy chủ (`core.draft.*`): đẩy lên khi gõ (gom 1,5 giây), kéo về khi đăng nhập, bàn giao / nhận (đóng góp)
import { cuaPhieuDo, gopVoiMayChu, quyenBanGiao, thanLuu, tuMayChu, type BanGiu, type PhieuDoHead } from '@/lib/phieu-do-may-chu';

// [2026-12-22 02:17 PM Võ Hoàng] S047-50 — kho cửa sổ là `createDockStore` của lõi (dock-kit): thêm / cập nhật / gỡ, thu nhỏ cửa sổ khác cùng thẻ, mở lại theo khoá; lớp phiếu dở (BL-24) giữ ở app; chữ của thanh qua t() (vùng khung) (đóng góp)
type Win = DockWin;
/** Kho cửa sổ của thanh dưới (một kho cho cả app). */
export const khoCuaSo = createDockStore();
const wins = () => khoCuaSo.snapshot();
const here = () => `${window.location.pathname}`;

// [2026-11-26 06:10 PM Nguyễn Văn Thủy] DOCK — GIỮ HỘP THOẠI QUA TẢI LẠI TRANG / MẤT ĐIỆN: hộp thoại có khai "giu" ghi bản nháp vào
// bộ nhớ máy (localStorage), mở lại trang thì màn chủ tự mở lại đúng phiếu, đúng nội dung đang nhập dở. Chỉ mất khi người dùng
// đóng hẳn (✕ / Thoát / Đóng tất cả) hoặc ghi xong đóng. Đóng THẺ chứa hộp thoại không mất: ô ở thanh dưới vẫn còn (mờ),
// bấm vào thì mở lại thẻ và phiếu (đóng góp)
/** BL-24: thêm `noi` (nơi lúc lập, không đổi theo ghế), `baseRev` (phiên bản chứng từ gốc lúc lưu), `docRef`, `may` (bản trên máy chủ). */
export type GiuHopThoai = BanGiu;
// [2026-12-21 11:48 AM Võ Hoàng] BL-20 — bản giữ theo bộ sổ và người dùng: khoá `ketoan.hop-thoai.v1:<id đơn vị>:<id người dùng>`; chưa đăng nhập thì không đọc,
// không ghi; đổi người (đăng nhập / đăng xuất / phiên hết hạn) thì đọc lại từ khoá của người mới (UAT81) (đóng góp)
const GIU_KEY = 'ketoan.hop-thoai.v1';
const giuSubs = new Set<() => void>();
const KHONG_CO: GiuHopThoai[] = [];
let giuCache: GiuHopThoai[] | null = null;
let giuCacheChu: string | null = null;
function docGiu(): GiuHopThoai[] {
  const chu = chuMay();
  if (!chu) return KHONG_CO;
  if (giuCache && giuCacheChu === chu) return giuCache;
  giuCacheChu = chu;
  try { const v = JSON.parse(localStorage.getItem(`${GIU_KEY}:${chu}`) ?? '[]') as GiuHopThoai[]; giuCache = Array.isArray(v) ? v.filter((x) => x && typeof x.key === 'string') : []; } catch { giuCache = []; }
  return giuCache;
}
function ghiGiu(list: GiuHopThoai[]) {
  const k = khoaTheoNguoi(GIU_KEY);
  if (!k) return; // chưa đăng nhập / vừa đăng xuất: không ghi phiếu dở không chủ
  giuCache = list;
  giuCacheChu = chuMay();
  try { localStorage.setItem(k, JSON.stringify(list)); } catch { /* nuot-loi: đầy bộ nhớ / chế độ riêng tư: vẫn chạy, chỉ không giữ được */ }
  giuSubs.forEach((f) => f());
}
theoDoiChuMay(() => {
  giuCache = null; giuCacheChu = null; choGhi.clear(); hen.forEach((t) => clearTimeout(t)); hen.clear(); coMayChu = undefined; datDuocGiao([]); giuSubs.forEach((f) => f());
  if (chuMay()) void dongBoPhieuDo(); // BL-24: đăng nhập (máy này hay máy khác) ⇒ kéo phiếu dở của mình từ máy chủ về
});
/** Nội dung đem lên máy chủ của một bản giữ (để biết có đổi gì từ lần đẩy trước). */
const noiDung = (r: GiuHopThoai) => JSON.stringify(thanLuu({ ...r, may: undefined }).payload);
/** Ghi bản giữ của một hộp thoại. Nơi lúc lập và chứng từ gốc giữ như lần đầu (FR68); có đổi nội dung thì hẹn đẩy lên máy chủ. */
export function datGiu(r: GiuHopThoai) {
  const cu = docGiu().find((x) => x.key === r.key);
  const moi: GiuHopThoai = { ...r, noi: cu?.noi ?? r.noi, docRef: cu?.docRef ?? r.docRef, baseRev: r.baseRev ?? cu?.baseRev, may: r.may ?? cu?.may };
  const doi = !cu || noiDung(cu) !== noiDung(moi);
  if (moi.may && doi) moi.may = { ...moi.may, daLen: false };
  ghiGiu([...docGiu().filter((x) => x.key !== r.key), moi]);
  if (doi) henDay(r.key);
}
/** Bỏ bản giữ (đóng hẳn hộp thoại); bản trên máy chủ cũng bỏ. */
export function boGiu(key: string) {
  const r = docGiu().find((x) => x.key === key);
  if (!r) return;
  ghiGiu(docGiu().filter((x) => x.key !== key));
  if (r.may) void cuaPhieuDo().discard(r.may.id).catch((e: unknown) => console.warn('BL-24: không bỏ được phiếu dở trên máy chủ', e));
}

// [2026-12-22 11:36 AM Võ Hoàng] BL-24 — đồng bộ phiếu dở với máy chủ (FR70, FR82); máy chủ chưa có `core.draft.*` (lõi cũ) thì chỉ giữ trên máy như trước (đóng góp)
/** Máy chủ có phiếu dở theo người không: chưa biết / có / không (404 — lõi đang ghim chưa có `core.draft.*`). */
let coMayChu: boolean | undefined;
const loi404 = (e: unknown) => (e as { status?: number } | null)?.status === 404;
const hen = new Map<string, ReturnType<typeof setTimeout>>();
const dangDay = new Map<string, Promise<void>>();
function henDay(key: string) {
  if (coMayChu === false || !chuMay()) return;
  clearTimeout(hen.get(key));
  hen.set(key, setTimeout(() => { hen.delete(key); void dayMot(key); }, 1500));
}
/** Đẩy một bản giữ lên máy chủ (mới hoặc phiên bản mới). Một bản một lượt; đang đẩy thì chờ lượt trước rồi xét lại. */
async function dayMot(key: string): Promise<void> {
  const truoc = dangDay.get(key);
  if (truoc) await truoc;
  const p = (async () => {
    const chu = chuMay();
    const r = docGiu().find((x) => x.key === key);
    if (!chu || !r || coMayChu === false || r.may?.daLen || r.may?.choNhan) return;
    try {
      const d = await cuaPhieuDo().save(thanLuu(r));
      coMayChu = true;
      if (chuMay() !== chu) return;
      const cur = docGiu().find((x) => x.key === key);
      // nuot-loi: bỏ bản trên máy chủ là dọn thêm; hỏng thì lần đồng bộ sau người đó vẫn thấy và tự bỏ được
      if (!cur) { await cuaPhieuDo().discard(d.id).catch(() => undefined); return; }
      const conDoi = noiDung(cur) !== noiDung(r);
      ghiGiu(docGiu().map((x) => (x.key === key ? { ...x, may: { id: d.id, version: d.version, daLen: !conDoi, choNhan: d.handoverTo } } : x)));
      if (conDoi) henDay(key);
    } catch (e) {
      if (loi404(e) && !r.may) { coMayChu = false; return; } // lõi chưa có core.draft.*: giữ trên máy
      if (r.may && (loi404(e) || (e as { status?: number }).status === 409)) {
        // Phiếu đã sang người khác / bị bỏ / lưu ở máy khác: thôi đẩy, lần đồng bộ sau theo máy chủ.
        ghiGiu(docGiu().map((x) => (x.key === key && x.may ? { ...x, may: { ...x.may, daLen: true } } : x)));
      }
      console.warn('BL-24: chưa đẩy được phiếu dở lên máy chủ, vẫn giữ trên máy', e);
    }
  })();
  dangDay.set(key, p);
  try { await p; } finally { if (dangDay.get(key) === p) dangDay.delete(key); }
}
/** Đẩy mọi bản giữ chưa lên máy chủ (đăng xuất chờ việc này — UAT70 "đẩy lên rồi xoá"). */
export async function dayHetPhieuDo(): Promise<void> {
  for (const [k, t] of hen) { clearTimeout(t); hen.delete(k); }
  for (const r of docGiu()) if (!r.may?.daLen && !r.may?.choNhan) await dayMot(r.key);
}
dangKyTruocKetPhien(dayHetPhieuDo);

let duocGiao: PhieuDoHead[] = [];
const giaoSubs = new Set<() => void>();
function datDuocGiao(ds: PhieuDoHead[]) { duocGiao = ds; giaoSubs.forEach((f) => f()); }
/** Phiếu dở người khác đã giao cho người đang đăng nhập, chờ bấm Nhận. */
export const phieuDuocGiao = (): PhieuDoHead[] => duocGiao;
export const theoDoiDuocGiao = (f: () => void) => { giaoSubs.add(f); return () => { giaoSubs.delete(f); }; };

let dangDongBo: Promise<{ coMayChu: boolean; incoming: PhieuDoHead[] }> | null = null;
/** Đồng bộ với máy chủ: đẩy bản chưa lên, rồi kéo danh sách của mình (thêm phiếu máy khác, bỏ phiếu đã giao đi), lấy phiếu chờ nhận. */
export function dongBoPhieuDo(): Promise<{ coMayChu: boolean; incoming: PhieuDoHead[] }> {
  if (dangDongBo) return dangDongBo;
  dangDongBo = (async () => {
    const chu = chuMay();
    if (!chu) return { coMayChu: false, incoming: [] };
    try {
      await dayHetPhieuDo();
      const ds = await cuaPhieuDo().mine();
      if (chuMay() !== chu) return { coMayChu: false, incoming: [] };
      if (!ds) { coMayChu = false; datDuocGiao([]); return { coMayChu: false, incoming: [] }; }
      coMayChu = true;
      const list = await gopVoiMayChu(docGiu(), ds.drafts, async (id) => (await cuaPhieuDo().get(id)).draft);
      if (chuMay() !== chu) return { coMayChu: false, incoming: [] };
      ghiGiu(list);
      datDuocGiao(ds.incoming);
      return { coMayChu: true, incoming: ds.incoming };
    } catch (e) {
      console.warn('BL-24: chưa đồng bộ được phiếu dở với máy chủ, dùng bản trên máy', e);
      return { coMayChu: coMayChu ?? false, incoming: duocGiao };
    }
  })().finally(() => { dangDongBo = null; });
  return dangDongBo;
}
/** Máy chủ có phiếu dở theo người không (sau lần đồng bộ đầu). */
export const mayChuCoPhieuDo = (): boolean | undefined => coMayChu;

/** Giao một phiếu dở cho người khác (FR82). Máy chủ kiểm người nhận làm được bước đó ở nơi của phiếu; phiếu chỉ chuyển khi người nhận bấm Nhận. */
export async function banGiaoPhieuDo(key: string, to: string): Promise<void> {
  if (!docGiu().find((x) => x.key === key)?.may?.daLen) await dayMot(key);
  const r = docGiu().find((x) => x.key === key);
  if (!r?.may) throw Object.assign(new Error('Máy chủ chưa có phiếu dở theo người'), { code: 'KHONG_CO_MAY_CHU' });
  const h = await cuaPhieuDo().handover(r.may.id, to, quyenBanGiao(r.kind));
  ghiGiu(docGiu().map((x) => (x.key === key && x.may ? { ...x, may: { ...x.may, version: h.version, daLen: true, choNhan: h.handoverTo } } : x)));
}
/** Nhận một phiếu dở được giao: từ đây phiếu là của mình, mở lại được ở màn của nó. */
export async function nhanPhieuDo(id: string): Promise<void> {
  const d = await cuaPhieuDo().accept(id);
  const rec = tuMayChu(d);
  const trung = docGiu().some((x) => x.key === rec.key && x.may?.id !== d.id);
  const ban = trung ? { ...rec, key: `${rec.key}:md${d.id}` } : rec;
  ghiGiu([...docGiu().filter((x) => x.key !== ban.key), ban]);
  datDuocGiao(duocGiao.filter((x) => x.id !== id));
}
/** Các hộp thoại đã giữ của một loại, thuộc một màn (đường dẫn) — màn chủ gọi lúc dựng để mở lại. */
export function layGiu(kind: string, pathname: string): GiuHopThoai[] { return docGiu().filter((x) => x.kind === kind && x.tab.split('?')[0] === pathname); }
// [2026-12-21 01:45 PM Võ Hoàng] BL-21 — hộp hỏi khi đủ 20 thẻ đánh dấu thẻ đang có phiếu dở (UAT72) (đóng góp)
/** Màn (đường dẫn) có phiếu dở: bản giữ của người đang đăng nhập, hoặc hộp thoại đang mở có thay đổi chưa lưu. */
export function coPhieuDo(pathname: string): boolean {
  const cung = (tab: string) => tab.split('?')[0] === pathname;
  return docGiu().some((x) => cung(x.tab)) || wins().some((w) => w.dirty && cung(w.tab));
}
/** Thẻ đang đóng (TabWorkspace báo trước khi gỡ): hộp thoại trong thẻ đó gỡ ra nhưng KHÔNG mất bản giữ. */
const dongThe = new Set<string>();
export function baoDongThe(pathnames: string[]) { pathnames.forEach((p) => dongThe.add(p)); setTimeout(() => pathnames.forEach((p) => dongThe.delete(p)), 1500); }
let dangRoiTrang = false;
/** Bản giữ đang chờ ghi (gõ chưa đủ 400ms): rời trang / ẩn trang thì ghi ngay, không mất chữ vừa gõ. */
const choGhi = new Map<string, () => void>();
const ghiNgay = () => { [...choGhi.values()].forEach((f) => f()); choGhi.clear(); };
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => { ghiNgay(); dangRoiTrang = true; });
  window.addEventListener('pagehide', () => { ghiNgay(); dangRoiTrang = true; });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') ghiNgay(); });
}
/** Màn chủ mở lại các hộp thoại đã giữ đúng một lần khi dựng. */
export function useMoLaiHopThoai(kind: string, pathname: string, mo: (list: GiuHopThoai[]) => void, san = true) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !san) return;
    done.current = true;
    const list = layGiu(kind, pathname).sort((a, b) => a.at - b.at);
    if (list.length) mo(list);
  }, [san]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Đặt bởi hộp thoại cha: hộp thoại con biết mình đang lồng nên không tạo ô riêng. */
const InWindow = createContext(false);
export function DockScope({ children }: { children: ReactNode }) { return <InWindow.Provider value>{children}</InWindow.Provider>; }

/**
 * Gắn vào một hộp thoại. headRef = phần tiêu đề (lấy chữ làm tên ô). Trả về minimized (ẩn hộp thoại bằng CSS, KHÔNG gỡ),
 * minimize (cho nút "—"), top (hộp thoại cấp ngoài cùng — chỉ nó có nút thu nhỏ).
 */
export function useDockWindow(onClose: () => void, dirty = false, key?: string, giu?: { kind: string; draft: () => unknown }) {
  const nested = useContext(InWindow);
  const routed = useInRouterContext();
  return useDockInner(onClose, dirty, !nested && routed, key, giu);
}

/** Mở lại hộp thoại theo khoá (vd `mh:<id phiếu>`) — bấm mở một phiếu đang mở (đã thu nhỏ) thì đưa nó lên, không mở trùng. */
export function restoreDock(key: string) { khoCuaSo.restore(key); }

/** Chữ của tiêu đề, các phần cách nhau một dấu cách (nhãn "Nháp", "Nhập ngoài đơn" không dính vào nhau); bỏ chữ của nút. */
function textOf(el: Node): string {
  if (el.nodeType === Node.TEXT_NODE) return el.textContent ?? '';
  if (el instanceof HTMLElement && (el.tagName === 'BUTTON' || el.tagName === 'SELECT' || el.classList.contains('modal-viewing') || el.classList.contains('ct-total'))) return '';
  return [...el.childNodes].map(textOf).join(' ');
}

function useDockInner(onClose: () => void, dirty: boolean, top: boolean, key?: string, giu?: { kind: string; draft: () => unknown }) {
  const id = useId();
  const [minimized, setMin] = useState(() => Boolean(key && giu && docGiu().find((x) => x.key === key)?.minimized));
  const giuRef = useRef(giu);
  giuRef.current = giu;
  const headRef = useRef<HTMLElement | null>(null);
  const loc = useLocationSafe(top);
  const nav = useNavigateSafe(top);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const tab = loc ? `${loc.pathname}${loc.search}` : here();
  const restore = useCallback(() => {
    // Hộp thoại khác đang mở cùng thẻ: thu nhỏ để không chồng lên nhau.
    khoCuaSo.yieldTab(id, tab);
    // [2026-11-25 Nguyễn Văn Thủy] mở lại = chuyển thẻ (state.tab), không chạy lại liên kết của thẻ (?moi=… mở phiếu mới đè phiếu đang dở) (đóng góp)
    if (nav && here() !== tab.split('?')[0]) nav(tab, { state: { tab: true } });
    setMin(false);
  }, [id, nav, tab]);
  useEffect(() => {
    if (!top) return;
    // Hộp thoại mới mở: hộp thoại khác đang mở cùng thẻ tự thu nhỏ (không chồng lên nhau).
    khoCuaSo.add({ id, key, label: '', tab, minimized: false, dirty, minimize: () => setMin(true), restore, close: () => closeRef.current() });
    return () => {
      khoCuaSo.remove(id);
      // Gỡ vì đóng hẳn → bỏ bản giữ; gỡ vì đóng thẻ / rời trang → giữ lại để mở lại sau.
      if (key && giuRef.current && !dangRoiTrang && !dongThe.has(tab.split('?')[0]!)) boGiu(key);
    };
  }, [top, id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ghi bản giữ (gom 400ms một lần cho đỡ nặng khi gõ).
  useEffect(() => {
    if (!top || !key || !giu) return;
    const ghi = () => {
      choGhi.delete(id);
      const w = wins().find((x) => x.id === id);
      try { datGiu({ key, kind: giu.kind, tab, label: w?.label || 'Hộp thoại', dirty, minimized, draft: giu.draft(), at: docGiu().find((x) => x.key === key)?.at ?? Date.now() }); } catch { /* nuot-loi: bản nháp không ghi được (dữ liệu vòng) — hộp thoại vẫn chạy */ }
    };
    choGhi.set(id, ghi);
    const t = setTimeout(ghi, 400);
    return () => { clearTimeout(t); choGhi.delete(id); };
  });
  // Cập nhật tên, trạng thái mỗi lần vẽ (chỉ báo khi có đổi).
  useEffect(() => {
    if (!top) return;
    if (!wins().some((x) => x.id === id)) return;
    const label = (headRef.current ? textOf(headRef.current) : '').replace(/\s+/g, ' ').trim().slice(0, 70) || 'Hộp thoại';
    khoCuaSo.update(id, { label, minimized, dirty, tab, restore }); // chỉ báo khi có đổi
  });
  return { minimized: top && minimized, minimize: () => setMin(true), headRef, top };
}
function useLocationSafe(on: boolean) { try { return on ? useLocation() : null; } catch { return null; } } // eslint-disable-line react-hooks/rules-of-hooks
function useNavigateSafe(on: boolean) { try { return on ? useNavigate() : null; } catch { return null; } } // eslint-disable-line react-hooks/rules-of-hooks

/** Nút "—" đặt cạnh nút ✕ ở tiêu đề hộp thoại. */
export function MinimizeButton({ onClick }: { onClick: () => void }) {
  const { t } = useT();
  return <button type="button" className="win-min" data-view-ok onClick={onClick} aria-label={t('khung:cua_so.thu_nho')} title={t('khung:cua_so.thu_nho_tip')}><Minus size={15} /></button>;
}

/** Thanh dưới đáy — đặt một lần ở khung trang. */
const subGiu = (f: () => void) => { giuSubs.add(f); return () => giuSubs.delete(f); };
/** Bản giữ của người đang đăng nhập (vẽ lại khi đổi). */
export function useBanGiu(): GiuHopThoai[] { return useSyncExternalStore(subGiu, docGiu); }
// [2026-12-23 09:00 PM Nguyễn Văn Thủy] LOI-HDSD-#35 — phiếu dở = có nội dung chưa ghi (hoặc đang chờ người nhận); phiếu chỉ mở xem không tính (đóng góp)
/** Bản giữ có tính là phiếu dở không (danh sách Phiếu dở, hỏi Kết phiên khi đăng xuất). */
export const laPhieuDo = (r: GiuHopThoai) => r.dirty || Boolean(r.may?.choNhan);
/** Phiếu dở người khác giao cho mình, chờ Nhận. */
export function useDuocGiao(): PhieuDoHead[] { return useSyncExternalStore(theoDoiDuocGiao, phieuDuocGiao); }
export function WindowDock() {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const list = useSyncExternalStore(khoCuaSo.subscribe, khoCuaSo.snapshot);
  const giu = useSyncExternalStore(subGiu, docGiu);
  const giao = useDuocGiao(); // BL-24: phiếu dở được giao cho mình
  const [banGiao, setBanGiao] = useState(false);
  const nav = useNavigateSafe(true);
  // Hộp thoại đã giữ mà chưa dựng (thẻ chứa nó đã đóng / màn chưa mở lại): ô mờ — bấm để mở lại thẻ, màn tự mở lại phiếu.
  const ghosts = giu.filter((r) => !list.some((w) => w.key === r.key));
  const [, force] = useState(0);
  const [menu, setMenu] = useState<{ x: number; y: number; id?: string } | null>(null);
  useEffect(() => {
    if (!menu) return;
    const off = () => setMenu(null);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null); };
    window.addEventListener('click', off); window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('click', off); window.removeEventListener('keydown', esc); };
  }, [menu]);
  // Đổi thẻ (đường dẫn) → vẽ lại để tô đúng ô thuộc thẻ đang xem.
  useEffect(() => { const f = () => force((n) => n + 1); window.addEventListener('popstate', f); const t = setInterval(f, 800); return () => { window.removeEventListener('popstate', f); clearInterval(t); }; }, []);
  // BL-24: đồng bộ phiếu dở với máy chủ mỗi phút và khi quay lại trang (thấy phiếu mới được giao, phiếu đã nhận đi).
  useEffect(() => {
    const f = () => { if (chuMay() && document.visibilityState !== 'hidden') void dongBoPhieuDo(); };
    const t = setInterval(f, 60_000); window.addEventListener('focus', f);
    return () => { clearInterval(t); window.removeEventListener('focus', f); };
  }, []);
  useEffect(() => { document.body.classList.toggle('has-dock', list.length + ghosts.length + giao.length > 0); return () => document.body.classList.remove('has-dock'); }, [list.length, ghosts.length, giao.length]);
  if (!list.length && !ghosts.length && !giao.length) return null;
  const cur = here();
  /** Đóng nhiều hộp thoại một lượt; có phiếu chưa lưu thì hỏi lại một lần. */
  const closeMany = (ws: Win[], gs: GiuHopThoai[] = []) => {
    const dirty = [...ws.filter((w) => w.dirty), ...gs.filter((g) => g.dirty)];
    if (dirty.length && !window.confirm(t('khung:cua_so.hoi_dong', { n: dirty.length, ds: dirty.map((w) => `• ${w.label}`).join('\n'), tong: ws.length + gs.length }))) return;
    ws.forEach((w) => w.close());
    gs.forEach((g) => boGiu(g.key));
    setMenu(null);
  };
  const moGhost = (g: GiuHopThoai) => {
    nav?.(g.tab, { state: { tab: true } });
    // BL-24: màn đang mở sẵn không dựng lại ⇒ báo cho màn tự mở lại phiếu dở này.
    setTimeout(() => window.dispatchEvent(new CustomEvent('ketoan:mo-phieu-do', { detail: g })), 0);
  };
  const ctx = (e: React.MouseEvent, id?: string) => { e.preventDefault(); setMenu({ x: Math.min(e.clientX, window.innerWidth - 230), y: e.clientY, id }); };
  const target = menu?.id ? list.find((w) => w.id === menu.id) : undefined;
  return (
    <nav className="win-dock" aria-label={t('khung:cua_so.nhan')} onContextMenu={(e) => ctx(e)}>
      {[...list].sort((a, b) => a.order - b.order).map((w) => {
        const active = !w.minimized && w.tab.split('?')[0] === cur;
        return (
          <span key={w.id} className={`win-chip${active ? ' on' : ''}${w.minimized ? ' min' : ''}`} title={`${w.label}${w.dirty ? ` — ${t('khung:cua_so.chua_luu')}` : ''}\n${active ? t('khung:cua_so.bam_thu_nho') : t('khung:cua_so.bam_mo_lai')}${w.tab.split('?')[0] !== cur ? ` ${t('khung:cua_so.o_the_khac')}` : ''}`}
            onClick={() => (active ? w.minimize() : w.restore())} onContextMenu={(e) => { e.stopPropagation(); ctx(e, w.id); }} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') (active ? w.minimize() : w.restore()); }}>
            {w.dirty && <i className="win-dirty" aria-label={t('dock.unsaved')} />}
            <span className="win-label">{w.label}</span>
            <button type="button" className="win-close" title={t('khung:cua_so.dong_mot')} onClick={(e) => { e.stopPropagation(); w.close(); }}><X size={12} /></button>
          </span>
        );
      })}
      {ghosts.map((g) => (
        <span key={`g-${g.key}`} className="win-chip min win-ghost" role="button" tabIndex={0}
          title={`${g.label}${g.dirty ? ` — ${t('khung:cua_so.chua_luu')}` : ''}\n${t('khung:cua_so.da_giu')}`}
          onClick={() => moGhost(g)} onKeyDown={(e) => { if (e.key === 'Enter') moGhost(g); }}>
          {g.dirty && <i className="win-dirty" aria-label={t('dock.unsaved')} />}
          <span className="win-label">{g.label}</span>
          <button type="button" className="win-close" title={t('khung:cua_so.bo_han')} onClick={(e) => { e.stopPropagation(); closeMany([], [g]); }}><X size={12} /></button>
        </span>
      ))}
      {giao.length > 0 && (
        <button type="button" className="win-chip win-ghost" onClick={() => setBanGiao(true)}>{t('phieudo:chip_duoc_giao', { n: giao.length })}</button>
      )}
      {banGiao && <BanGiaoPhieuDo onClose={() => setBanGiao(false)} />}
      <button type="button" className="win-chip win-closeall" title={t('khung:cua_so.dong_tat_ca_tip')} onClick={() => closeMany(list, ghosts)}>
        <XCircle size={14} /> {t('khung:cua_so.dong_tat_ca')}
      </button>
      {menu && (
        <div className="ctx-menu win-ctx" style={{ left: menu.x, bottom: 'calc(var(--dock-h) + 4px)' }} onClick={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
          {target && <>
            <div className="ctx-h">{target.label}{target.dirty ? ` · ${t('khung:cua_so.chua_luu')}` : ''}</div>
            <button type="button" onClick={() => { (!target.minimized && target.tab.split('?')[0] === cur ? target.minimize() : target.restore()); setMenu(null); }}>{!target.minimized && target.tab.split('?')[0] === cur ? t('khung:cua_so.thu_nho') : t('khung:cua_so.mo_lai')}</button>
            <button type="button" className="danger" onClick={() => closeMany([target])}>{t('khung:cua_so.dong_o')}</button>
            {list.length > 1 && <button type="button" className="danger" onClick={() => closeMany(list.filter((w) => w.id !== target.id))}>{t('khung:cua_so.dong_o_khac', { n: list.length - 1 })}</button>}
            <hr />
          </>}
          <button type="button" onClick={() => { list.forEach((w) => !w.minimized && w.minimize()); setMenu(null); }}>{t('khung:cua_so.thu_nho_tat_ca')}</button>
          <button type="button" className="danger" onClick={() => closeMany(list, ghosts)}>{t('khung:cua_so.dong_tat_ca_n', { n: list.length })}</button>
        </div>
      )}
    </nav>
  );
}
