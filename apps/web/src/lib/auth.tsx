/**
 * Trạng thái đăng nhập dùng chung cho toàn giao diện.
 *   const { user, login, logout, can } = useAuth();
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, theoPhienLoi, tokenStore, veTu } from './api';
import { useWorkBranch } from './workBranch';
import { screenByPath } from '../screens';

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
  tenant: { id: string; code: string; name: string };
  permissions: string[];
  /** [2026-11-13 06:30 PM kiennt] PHAN-QUYEN — bản thử: chi nhánh được làm việc (null = mọi chi nhánh) và quyền thêm ở từng chi nhánh (vai trò gán tại chi nhánh). */
  branches?: string[] | null;
  theoChiNhanh?: Record<string, string[]>;
  /** [2026-11-14 07:30 PM kiennt] PHAN-QUYEN — luật Cấm của vai trò gán tại từng chi nhánh (vd Hạn chế tại CN02) — trừ khi làm việc ở đó (đóng góp) */
  camTheoChiNhanh?: Record<string, string[]>;
  /** [2026-12-10 03:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b (Q046-14, DOT-2 §5d-2b): đang dùng mật khẩu tạm (khuôn lõi của /auth/me) — phải đổi trước khi làm việc khác */
  mustChangePassword?: boolean;
}

/** Mẫu quyền của luật Cấm: `*` khớp một vế `[a-z0-9-]*`, không vượt dấu `:` (như máy chủ). */
const khopMau = (mau: string, p: string): boolean =>
  mau.includes('*') ? new RegExp(`^${mau.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[a-z0-9-]*')}$`).test(p) : mau === p;

interface AuthState {
  user: SessionUser | null;
  loading: boolean;
  login: (tenantCode: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  /** Tải lại thông tin phiên (sau khi đổi tên đơn vị, vai trò…). */
  reload: () => Promise<void>;
  /** Có quyền không (ví dụ can('catalog:write')). */
  can: (permission: string) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

// [2026-12-21 11:48 AM Võ Hoàng] BL-20 — thẻ và phiếu dở tách theo bộ sổ và người dùng; đăng xuất dọn khỏi máy (UAT81, FR81) (đóng góp)
/**
 * CHỦ CỦA BỘ NHỚ MÁY: thẻ đang mở và phiếu dở lưu trên trình duyệt có khoá `<gốc>:<id đơn vị>:<id người dùng>`, nên người sau
 * dùng chung máy không đọc được của người trước. Chưa đăng nhập thì không có chủ: không đọc, không ghi.
 * Kết phiên (đăng xuất) dọn sạch thẻ và phiếu dở của người đó. Phiên hết hạn thì chỉ bỏ chủ, KHÔNG dọn: chính người đó vào lại còn phiếu dở.
 */
let chuMayHienTai: string | null = null;
const chuMaySubs = new Set<() => void>();
/** Khoá gốc của bộ nhớ máy theo người — kết phiên dọn các khoá này. */
const KHOA_THEO_NGUOI = ['ketoan.tabs', 'ketoan.hop-thoai.v1'] as const;
/** Chủ của bộ nhớ máy cho một phiên. */
export const chuCua = (u: Pick<SessionUser, 'id' | 'tenant'>): string => `${u.tenant.id}:${u.id}`;
/** Chủ hiện tại (`<id đơn vị>:<id người dùng>`), null = chưa đăng nhập. */
export function chuMay(): string | null { return chuMayHienTai; }
/** Báo khi đổi chủ (đăng nhập, đăng xuất, phiên hết hạn). */
export function theoDoiChuMay(f: () => void): () => void { chuMaySubs.add(f); return () => { chuMaySubs.delete(f); }; }
/** Đặt chủ của bộ nhớ máy. */
export function datChuMay(chu: string | null): void {
  if (chu === chuMayHienTai) return;
  chuMayHienTai = chu;
  chuMaySubs.forEach((f) => f());
}
/** Khoá lưu của người đang đăng nhập; null khi chưa có ai (không đọc, không ghi). */
export function khoaTheoNguoi(goc: string): string | null { return chuMayHienTai ? `${goc}:${chuMayHienTai}` : null; }
function xoaKhoa(k: string) {
  try { localStorage.removeItem(k); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — không có gì để dọn */ }
  try { sessionStorage.removeItem(k); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — không có gì để dọn */ }
}
/** Kết phiên trên máy: dọn thẻ và phiếu dở của người đang đăng nhập rồi bỏ chủ. */
export function ketPhienMay(): void {
  const chu = chuMayHienTai;
  datChuMay(null);
  if (chu) for (const g of KHOA_THEO_NGUOI) xoaKhoa(`${g}:${chu}`);
}
// [2026-12-22 11:35 AM Võ Hoàng] BL-24 — UAT70 "đẩy lên rồi xoá": đăng xuất chờ đẩy phiếu dở lên máy chủ trước khi dọn; người khác đăng nhập thì xoá hết khoá phiếu dở của người trước (đóng góp)
/** Việc phải xong trước khi kết phiên (đẩy phiếu dở lên máy chủ). Thanh phiếu dở tự đăng ký; đăng xuất chờ tối đa `TRAN_CHO_KET_PHIEN` ms. */
const truocKetPhien = new Set<() => Promise<void>>();
export const TRAN_CHO_KET_PHIEN = 4000;
/** Đăng ký một việc chạy trước khi kết phiên. */
export function dangKyTruocKetPhien(f: () => Promise<void>): () => void { truocKetPhien.add(f); return () => { truocKetPhien.delete(f); }; }
/** Chạy các việc trước kết phiên; mạng chậm thì thôi chờ sau `TRAN_CHO_KET_PHIEN` ms (không giữ người dùng lại). */
export async function chayTruocKetPhien(): Promise<void> {
  const het = new Promise<void>((ok) => setTimeout(ok, TRAN_CHO_KET_PHIEN));
  // nuot-loi: mỗi việc tự ghi log lỗi của mình; kết phiên vẫn tiếp tục
  await Promise.race([Promise.allSettled([...truocKetPhien].map((f) => f())).then(() => undefined), het]);
}
/** Khoá theo người của người KHÁC trên máy (cả hai kho trình duyệt). */
function khoaNguoiKhac(goc: string, chu: string): string[] {
  const ra: string[] = [];
  for (const st of [localStorage, sessionStorage]) {
    try {
      if (typeof st?.length !== 'number' || typeof st.key !== 'function') continue;
      for (let i = 0; i < st.length; i++) { const k = st.key(i); if (k && k.startsWith(`${goc}:`) && k !== `${goc}:${chu}`) ra.push(k); }
    } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — không có gì để dọn */ }
  }
  return ra;
}
/** Người khác đăng nhập vào máy: xoá phiếu dở người trước để lại (phiên hết hạn không đăng xuất). Phiếu đã đẩy lên máy chủ vẫn còn cho người đó. */
export function donPhieuDoNguoiKhac(chu: string): void { for (const k of khoaNguoiKhac('ketoan.hop-thoai.v1', chu)) xoaKhoa(k); }

/** Khoá cũ không chủ (trước BL-20): không biết của ai nên không hiện cho ai — xoá khi mở trang. */
export function donKhoaKhongChu(): void { for (const g of KHOA_THEO_NGUOI) xoaKhoa(g); }
donKhoaKhongChu();

/** Đang mở trong khung của trang quản trị. */
export const inFrame = (() => { try { return window.parent !== window; } catch { return true; } })();

/** Xin trang quản trị cấp vé đăng nhập mới (phiên hết hạn / chưa đăng nhập) — trang quản trị nạp lại khung kèm vé. */
export function askParentLogin(): void {
  if (inFrame) window.parent.postMessage({ type: 'ketoan:need-login', path: window.location.pathname + window.location.search }, '*');
}

/** Vé đăng nhập trên địa chỉ (#sso=…) do trang quản trị gắn khi mở khung; lấy ra rồi xoá khỏi địa chỉ. */
function takeSsoTicket(): string | null {
  // _t: tham số chống lưu đệm trang quản trị gắn khi mở khung — bỏ khỏi địa chỉ.
  const q = new URLSearchParams(window.location.search);
  const hadT = q.has('_t');
  q.delete('_t');
  const search = q.toString() ? '?' + q.toString() : '';
  const m = /(?:^#|&)sso=([^&]+)/.exec(window.location.hash);
  if (!m) {
    if (hadT) history.replaceState(null, '', window.location.pathname + search + window.location.hash);
    return null;
  }
  history.replaceState(null, '', window.location.pathname + search);
  return decodeURIComponent(m[1] ?? '');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const loadMe = useCallback(async () => {
    const ticket = takeSsoTicket();
    if (ticket) {
      try {
        // [2026-12-11 09:01 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-23 SSO: ngữ cảnh an toàn ⇒ phiên lõi (accessToken + cookie làm mới, đăng xuất thu hồi được); http thường ⇒ khuôn cũ
        const res = await api.post<{ accessToken?: string; token?: string }>('/api/v1/auth/wp-sso', { ticket, ...theoPhienLoi() });
        const ve = veTu(res);
        if (ve) tokenStore.set(ve); else tokenStore.clear();
      } catch {
        tokenStore.clear();
      }
    }
    if (!tokenStore.get()) {
      datChuMay(null);
      setUser(null);
      setLoading(false);
      return;
    }
    let thuLai = false;
    try {
      const me = await api.get<SessionUser>('/api/v1/auth/me');
      // [2026-12-10 03:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b (Q046-14, DOT-2 §5d-2b): còn mật khẩu tạm ⇒ cổng lõi chặn mọi đường khác, không hỏi quyền theo chi nhánh
      // nuot-loi: quyền theo chi nhánh là phần thêm; lỗi ⇒ coi như không có (như trước)
      const q = me.mustChangePassword ? null : await api.get<{ branches: string[] | null; theoChiNhanh: Record<string, string[]>; camTheoChiNhanh?: Record<string, string[]>; rong?: boolean }>('/api/v1/quyen-chi-nhanh').catch(() => null);
      datChuMay(chuCua(me)); // trước setUser: màn dựng sau đó đọc đúng thẻ, phiếu dở của người này
      donPhieuDoNguoiKhac(chuCua(me)); // BL-24 — UAT70: không để phiếu dở của người trước trên máy
      setUser({ ...me, branches: q?.branches ?? null, theoChiNhanh: q?.theoChiNhanh ?? {}, camTheoChiNhanh: q?.camTheoChiNhanh ?? {} });
    } catch (e) {
      // [2026-12-14 11:00 PM Nguyễn Văn Thủy] UXMH — chỉ đăng xuất khi phiên hết thật (401 sau khi đã thử làm mới); máy chủ đang dựng lại / mất mạng
      //   thì giữ phiên, thử lại sau vài giây (trước đây lỗi gì cũng xoá phiên ⇒ build dở tải lại là bị đăng xuất) (đóng góp)
      const status = (e as { status?: number })?.status;
      if (status === 401 || status === 403) { tokenStore.clear(); datChuMay(null); setUser(null); }
      else { thuLai = true; setTimeout(() => void loadMe(), 3000); }
    } finally {
      if (!thuLai) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMe();
    const onLogout = () => { datChuMay(null); setUser(null); askParentLogin(); }; // phiên hết hạn: bỏ chủ, không dọn
    window.addEventListener('ketoan:logout', onLogout);
    return () => window.removeEventListener('ketoan:logout', onLogout);
  }, [loadMe]);

  const login = useCallback(async (tenantCode: string, email: string, password: string) => {
    // [2026-12-10 01:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a (Q046-13, DOT-2 §5d-2a): ngữ cảnh an toàn ⇒ khuôn lõi (accessToken + cookie làm mới); http thường ⇒ khuôn cũ
    const res = await api.post<{ accessToken?: string; token?: string }>('/api/v1/auth/login', { tenantCode, email, password, ...theoPhienLoi() });
    const ve = veTu(res);
    if (ve) tokenStore.set(ve);
    try { localStorage.setItem('ketoan.tenant', tenantCode); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — chỉ mất phần điền sẵn mã đơn vị lần sau */ }
    await loadMe();
  }, [loadMe]);

  const logout = useCallback(() => {
    void (async () => {
      await chayTruocKetPhien(); // BL-24: đẩy phiếu dở lên máy chủ khi vé còn dùng được, rồi mới dọn khỏi máy
      // [2026-12-10 01:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a (Q046-13, DOT-2 §5d-2a): thu hồi phiên lõi ở máy chủ (xoá cookie làm mới); lỗi mạng không giữ người dùng lại
      // nuot-loi: thu hồi phiên ở máy chủ là phần thêm; mạng lỗi vẫn đăng xuất ở máy (vé truy cập tự hết hạn sau 30 phút)
      // [2026-12-27 06:24 PM Johnny Chu - Chu Hoàng Anh] BL-29 — luôn gọi đăng xuất lõi (cả khuôn vé cũ) để kết phiên có một dòng nhật ký: người, máy, giờ (UAT83; chủ chốt 27/12). Không chờ trả lời: mạng chậm không giữ người dùng lại
      if (tokenStore.get()) void api.post('/api/v1/auth/logout').catch(() => undefined); // vé đọc ngay lúc gọi, nên xoá vé ở dưới không làm mất người đăng xuất
      tokenStore.clear();
      ketPhienMay(); // BL-20: người sau dùng chung máy không thấy thẻ, phiếu dở của người này
      setUser(null);
    })();
  }, []);

  // Quyền = quyền toàn đơn vị + quyền của vai trò gán tại chi nhánh đang làm việc (đổi chi nhánh → menu / nút đổi theo).
  const wb = useWorkBranch();
  // Cấm của vai trò gán tại chi nhánh đang làm việc thắng (máy chủ còn trừ cả quyền chi tiết kéo theo từ quyền gốc bị Cấm).
  const can = useCallback((p: string) => {
    if (user?.camTheoChiNhanh?.[wb]?.some((m) => khopMau(m, p))) return false;
    return Boolean(user?.permissions.includes(p) || user?.theoChiNhanh?.[wb]?.includes(p));
  }, [user, wb]);

  return <AuthContext.Provider value={{ user, loading, login, logout, can, reload: loadMe }}>{children}</AuthContext.Provider>;
}

// [2026-12-26 03:26 PM Nguyễn Văn Thủy] PHAN-QUYEN — khai là phải dùng: nút In / Xuất Excel của mọi màn theo mã print / export của màn đang mở (đóng góp)
/**
 * In / Xuất Excel của màn đang mở (theo đường dẫn, src/screens): màn khai nút print / export thì người dùng phải giữ đúng mã đó;
 * màn không khai → được. Ngoài AuthProvider (thử giao diện) → được.
 */
export function useInXuatMan(): { inDuoc: boolean; xuatDuoc: boolean } {
  const ctx = useContext(AuthContext);
  const path = typeof window === 'undefined' ? '' : window.location.pathname;
  return useMemo(() => {
    const a = screenByPath(path)?.actions ?? {};
    const ok = (p?: string) => !ctx || !p || ctx.can(p);
    return { inDuoc: ok(a.print?.permission), xuatDuoc: ok(a.export?.permission) };
  }, [ctx, path]);
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải nằm trong AuthProvider');
  return ctx;
}
