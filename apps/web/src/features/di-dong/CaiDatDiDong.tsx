// [2026-12-24 01:50 PM kiennt] NT-HT-007 — GĐ1: trang /m/cai-dat (không cần đăng nhập) hướng dẫn đưa app ra màn hình chính theo máy: Android có nút Cài, iPhone 3 bước, trình duyệt trong Zalo / Facebook thì chỉ cách mở bằng trình duyệt (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { GOC_DI_DONG, useChuDiDong } from './khung';
import { daCai, iosKhongSafari, laAndroid, laIos, trinhDuyetTrongApp, useCaiApp } from './caiApp';
import { HinhVe } from './HinhVe';

export function CaiDatDiDong() {
  const t = useChuDiDong();
  const { user } = useAuth();
  const [q] = useSearchParams();
  const cai = useCaiApp();
  const [daChep, setDaChep] = useState(false);
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const may = useMemo(() => ({ ios: laIos(ua), android: laAndroid(ua), trongApp: trinhDuyetTrongApp(ua), iosKhac: iosKhongSafari(ua), daCai: daCai() }), [ua]);

  // Đường dẫn có ?dv=<mã đơn vị>: điền sẵn mã đơn vị cho màn đăng nhập (cùng khoá với bản máy tính).
  useEffect(() => {
    const dv = q.get('dv')?.trim();
    if (!dv) return;
    try { localStorage.setItem('ketoan.tenant', dv); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — chỉ mất phần điền sẵn mã đơn vị */ }
  }, [q]);

  const chep = () => {
    // nuot-loi: không chép được thì người dùng tự chép từ thanh địa chỉ
    void navigator.clipboard?.writeText(window.location.href).then(() => setDaChep(true)).catch(() => undefined);
  };
  const tiep = user ? GOC_DI_DONG : `${GOC_DI_DONG}/dang-nhap`;

  return (
    <div className="dd-trang dd-dang-nhap">
      <header className="dd-dn-dau">
        <span className="dd-dn-hinh"><HinhVe k="cua-hang" co={30} /></span>
        <h1>{t('didong:cd.tieu_de')}</h1>
        <p>{t('didong:cd.mo_ta')}</p>
      </header>
      <main className="dd-dn-form">
        {may.daCai ? (
          <div className="dd-bao dd-bao-tot">{t('didong:cd.da_cai')}</div>
        ) : may.trongApp ? (
          <section className="dd-buoc">
            <div className="dd-bao">{t('didong:cd.trong_app', { app: may.trongApp })}</div>
            <p>{t('didong:cd.trong_app_cach')}</p>
            <button type="button" className="dd-nut dd-nut-phu" onClick={chep}>{daChep ? t('didong:cai.da_chep') : t('didong:cd.chep_mo')}</button>
          </section>
        ) : may.ios ? (
          <section className="dd-buoc">
            {may.iosKhac && <div className="dd-bao">{t('didong:cd.ios_safari')}</div>}
            <ol className="dd-ds-buoc">
              <li>{t('didong:cd.ios_b1')}</li>
              <li>{t('didong:cd.ios_b2')}</li>
              <li>{t('didong:cd.ios_b3')}</li>
            </ol>
          </section>
        ) : may.android ? (
          <section className="dd-buoc">
            {cai.coNut && <button type="button" className="dd-nut" onClick={cai.cai}>{t('didong:cd.android_nut')}</button>}
            <p>{t('didong:cd.android_cho')}</p>
          </section>
        ) : (
          <div className="dd-bao">{t('didong:cd.may_tinh')}</div>
        )}
        <Link className={may.daCai ? 'dd-nut' : 'dd-nut dd-nut-phu'} to={tiep}>{may.daCai ? t('didong:cd.vao_app') : t('didong:cd.bo_qua')}</Link>
      </main>
    </div>
  );
}
