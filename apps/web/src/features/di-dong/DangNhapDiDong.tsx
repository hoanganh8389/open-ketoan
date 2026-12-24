// [2026-12-24 11:10 AM kiennt] NT-HT-007 — GĐ1: đăng nhập trên điện thoại — cùng login() / đăng nhập qua trang quản trị như LoginPage, giao diện cỡ điện thoại (đóng góp)
import { useEffect, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth, inFrame } from '@/lib/auth';
import { api, errorText } from '@/lib/api';
import { GOC_DI_DONG, useChuDiDong } from './khung';

export function DangNhapDiDong() {
  const t = useChuDiDong();
  const { user, login } = useAuth();
  const [tenantCode, setTenant] = useState(() => { try { return localStorage.getItem('ketoan.tenant') ?? ''; } catch { return ''; } });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [hienMk, setHienMk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ssoUrl, setSsoUrl] = useState<string | null>(null);
  const [dangChuyen, setDangChuyen] = useState(false);

  useEffect(() => {
    if (user || inFrame) return;
    // nuot-loi: máy chủ không cấu hình đăng nhập qua trang quản trị ⇒ chỉ đăng nhập bằng mật khẩu
    void api.get<{ loginUrl: string | null }>('/api/v1/auth/wp-sso').then((r) => setSsoUrl(r.loginUrl)).catch(() => undefined);
  }, [user]);

  if (user) return <Navigate to={GOC_DI_DONG} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(tenantCode.trim(), email.trim(), password);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  const quaTrangQuanTri = () => {
    if (!ssoUrl) return;
    setDangChuyen(true);
    const ve = `${window.location.origin}${GOC_DI_DONG}/`;
    window.location.href = `${ssoUrl}${ssoUrl.includes('?') ? '&' : '?'}return=${encodeURIComponent(ve)}`;
  };

  return (
    <div className="dd-trang dd-dang-nhap">
      <header className="dd-dn-dau">
        <img src="/m/icon.svg" alt="" width={56} height={56} />
        <h1>{t('didong:dn.tieu_de')}</h1>
        <p>{t('didong:dn.mo_ta')}</p>
      </header>
      <form className="dd-than dd-form" onSubmit={submit}>
        <label className="dd-o-nhap">
          <span>{t('didong:dn.ma_don_vi')}</span>
          <input value={tenantCode} onChange={(e) => setTenant(e.target.value)} required autoComplete="organization" autoCapitalize="none" title={t('didong:dn.ma_don_vi_tip')} />
        </label>
        <label className="dd-o-nhap">
          <span>{t('didong:dn.email')}</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" autoCapitalize="none" inputMode="email" />
        </label>
        <label className="dd-o-nhap">
          <span>{t('didong:dn.mat_khau')}</span>
          <span className="dd-mk">
            <input type={hienMk ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
            <button type="button" className="dd-nut-nho" onClick={() => setHienMk((x) => !x)} aria-pressed={hienMk}>
              {hienMk ? t('didong:dn.an_mat_khau') : t('didong:dn.hien_mat_khau')}
            </button>
          </span>
        </label>
        {error && <div className="dd-bao dd-bao-loi" role="alert">{error}</div>}
        <button type="submit" className="dd-nut" disabled={busy || dangChuyen} title={busy || dangChuyen ? t('didong:dn.cho_tip') : undefined}>{busy ? t('didong:dn.dang_vao') : t('didong:dn.nut')}</button>
        {ssoUrl && (
          <>
            <div className="dd-hoac">{t('didong:dn.hoac')}</div>
            <button type="button" className="dd-nut dd-nut-phu" onClick={quaTrangQuanTri} disabled={busy || dangChuyen} title={t('didong:dn.qua_trang_quan_tri_tip')}>
              {dangChuyen ? t('didong:dn.dang_chuyen') : t('didong:dn.qua_trang_quan_tri')}
            </button>
          </>
        )}
        <p className="dd-ghi-chu">{t('didong:dn.ghi_chu')}</p>
      </form>
    </div>
  );
}
