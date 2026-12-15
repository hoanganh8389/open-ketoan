/**
 * Trạng thái đăng nhập dùng chung cho toàn giao diện.
 *   const { user, login, logout, can } = useAuth();
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, theoPhienLoi, tokenStore, veTu, dungPhienLoi } from './api';
import { useWorkBranch } from './workBranch';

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
      setUser(null);
      setLoading(false);
      return;
    }
    let thuLai = false;
    try {
      const me = await api.get<SessionUser>('/api/v1/auth/me');
      // [2026-12-10 03:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b (Q046-14, DOT-2 §5d-2b): còn mật khẩu tạm ⇒ cổng lõi chặn mọi đường khác, không hỏi quyền theo chi nhánh
      // nuot-loi: quyền theo chi nhánh là phần thêm; lỗi ⇒ coi như không có (như trước)
      const q = me.mustChangePassword ? null : await api.get<{ branches: string[] | null; theoChiNhanh: Record<string, string[]>; camTheoChiNhanh?: Record<string, string[]> }>('/api/v1/quyen-chi-nhanh').catch(() => null);
      setUser({ ...me, branches: q?.branches ?? null, theoChiNhanh: q?.theoChiNhanh ?? {}, camTheoChiNhanh: q?.camTheoChiNhanh ?? {} });
    } catch (e) {
      // [2026-12-14 11:00 PM Nguyễn Văn Thủy] UXMH — chỉ đăng xuất khi phiên hết thật (401 sau khi đã thử làm mới); máy chủ đang dựng lại / mất mạng
      //   thì giữ phiên, thử lại sau vài giây (trước đây lỗi gì cũng xoá phiên ⇒ build dở tải lại là bị đăng xuất) (đóng góp)
      const status = (e as { status?: number })?.status;
      if (status === 401 || status === 403) { tokenStore.clear(); setUser(null); }
      else { thuLai = true; setTimeout(() => void loadMe(), 3000); }
    } finally {
      if (!thuLai) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMe();
    const onLogout = () => { setUser(null); askParentLogin(); };
    window.addEventListener('ketoan:logout', onLogout);
    return () => window.removeEventListener('ketoan:logout', onLogout);
  }, [loadMe]);

  const login = useCallback(async (tenantCode: string, email: string, password: string) => {
    // [2026-12-10 01:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a (Q046-13, DOT-2 §5d-2a): ngữ cảnh an toàn ⇒ khuôn lõi (accessToken + cookie làm mới); http thường ⇒ khuôn cũ
    const res = await api.post<{ accessToken?: string; token?: string }>('/api/v1/auth/login', { tenantCode, email, password, ...theoPhienLoi() });
    const ve = veTu(res);
    if (ve) tokenStore.set(ve);
    try { localStorage.setItem('ketoan.tenant', tenantCode); } catch { /* bỏ qua */ }
    await loadMe();
  }, [loadMe]);

  const logout = useCallback(() => {
    // [2026-12-10 01:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a (Q046-13, DOT-2 §5d-2a): thu hồi phiên lõi ở máy chủ (xoá cookie làm mới); lỗi mạng không giữ người dùng lại
    // nuot-loi: thu hồi phiên ở máy chủ là phần thêm; mạng lỗi vẫn đăng xuất ở máy (vé truy cập tự hết hạn sau 30 phút)
    if (dungPhienLoi() && tokenStore.get()) void api.post('/api/v1/auth/logout').catch(() => undefined);
    tokenStore.clear();
    setUser(null);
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

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải nằm trong AuthProvider');
  return ctx;
}
