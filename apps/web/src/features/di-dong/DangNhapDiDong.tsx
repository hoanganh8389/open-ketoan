// [2026-12-24 11:10 AM kiennt] NT-HT-007 — GĐ1: đăng nhập trên điện thoại — cùng login() / đăng nhập qua trang quản trị như LoginPage, giao diện cỡ điện thoại (đóng góp)
import { useEffect, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth, inFrame } from '@/lib/auth';
import { api, errorText } from '@/lib/api';
import { GOC_DI_DONG, useChuDiDong } from './khung';
import { HinhVe } from './HinhVe';

export function DangNhapDiDong() {
  const t = useChuDiDong();
  const { user, login } = useAuth();
  const [tenantCode, setTenant] = useState(() => { try { return localStorage.getItem('ketoan.tenant') ?? ''; } catch { return ''; } });
  const [doiDv, setDoiDv] = useState(() => !tenantCode.trim());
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

  // [2026-12-24 02:39 PM kiennt] NT-HT-007 — đăng nhập theo bản vẽ: mã đơn vị đã nhớ hiện dạng chữ + nút Đổi, nút mắt trong ô mật khẩu (đóng góp)
  return (
    <div className="dd-trang dd-dang-nhap">
      <header className="dd-dn-dau">
        <span className="dd-dn-hinh"><HinhVe k="cua-hang" co={30} /></span>
        <h1>{t('didong:dn.tieu_de')}</h1>
        <p>{t('didong:dn.mo_ta')}</p>
      </header>
      <form className="dd-dn-form" onSubmit={submit}>
        {doiDv ? (
          <label className="dd-dn-o">{t('didong:dn.ma_don_vi')}
            <input value={tenantCode} onChange={(e) => setTenant(e.target.value)} required autoComplete="organization" autoCapitalize="none" title={t('didong:dn.ma_don_vi_tip')} />
          </label>
        ) : (
          <div className="dd-dn-dv">
            <span>{t('didong:dn.ma_don_vi')}<b>{tenantCode}</b></span>
            <button type="button" className="dd-nut-chu" onClick={() => setDoiDv(true)}>{t('didong:tc.doi')}</button>
          </div>
        )}
        <label className="dd-dn-o">{t('didong:dn.email')}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" autoCapitalize="none" inputMode="email" placeholder={t('didong:dn.email_goi_y')} />
        </label>
        <div className="dd-dn-o">
          <label htmlFor="dd-mat-khau">{t('didong:dn.mat_khau')}</label>
          <span className="dd-dn-mk">
            <input id="dd-mat-khau" type={hienMk ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
            <button type="button" onClick={() => setHienMk((x) => !x)} aria-pressed={hienMk} aria-label={t('didong:dn.hien_mat_khau')} title={t('didong:dn.hien_mat_khau')}><HinhVe k="mat" co={20} /></button>
          </span>
        </div>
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
      </form>
    </div>
  );
}
