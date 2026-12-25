// [2026-12-24 01:50 PM kiennt] NT-HT-007 — GĐ1: trang /m/cai-dat (không cần đăng nhập) hướng dẫn đưa app ra màn hình chính theo máy: Android có nút Cài, iPhone 3 bước, trình duyệt trong Zalo / Facebook thì chỉ cách mở bằng trình duyệt (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { GOC_DI_DONG, useChuDiDong } from './khung';
import { daCai, iosKhongSafari, laAndroid, kieuSafari, laIos, tachTenNut, trinhDuyetTrongApp, useCaiApp } from './caiApp';
import { HinhVe, type TenHinh } from './HinhVe';

// [2026-12-24 03:39 PM kiennt] NT-HT-007 — câu hướng dẫn: tên nút in đậm, tên tiếng Anh nhạt trong ngoặc (đóng góp)
function CauNut({ cau }: { cau: string }) {
  return <>{tachTenNut(cau).map((d, i) => (d.nut ? <b key={i}>{d.chu}{d.anh && <span className="dd-ten-anh"> ({d.anh})</span>}</b> : <span key={i}>{d.chu}</span>))}</>;
}

const HINH_CHIA_SE: Record<ReturnType<typeof kieuSafari>, TenHinh[]> = { cu: ['chia-se'], moi: ['ba-cham', 'chia-se'], 'ca-hai': ['chia-se', 'ba-cham'] };

/** Các bước trên Safari của iPhone, kèm hình nút cần bấm. */
function BuocIphone({ kieu }: { kieu: ReturnType<typeof kieuSafari> }) {
  const t = useChuDiDong();
  const buoc = kieu === 'cu' ? 'didong:cd.ios_cu' : kieu === 'moi' ? 'didong:cd.ios_moi' : 'didong:cd.ios_ca_hai';
  return (
    <ol className="dd-ds-buoc dd-buoc-ios">
      <li>
        <div><CauNut cau={t(buoc)} />{kieu !== 'ca-hai' && <small>{t('didong:cd.ios_an')}</small>}</div>
        <span className="dd-hinh-nut">{HINH_CHIA_SE[kieu].map((k) => <i key={k}><HinhVe k={k} /></i>)}</span>
      </li>
      <li>
        <div><CauNut cau={t('didong:cd.ios_them')} /><small><CauNut cau={t('didong:cd.ios_xem_them')} /></small></div>
        <span className="dd-hinh-nut"><i><HinhVe k="them-mh" /></i></span>
      </li>
      <li>
        <div><CauNut cau={t('didong:cd.ios_xong')} /><small><CauNut cau={t('didong:cd.ios_web_app')} /></small></div>
      </li>
    </ol>
  );
}

/** Mũi tên ở đáy trang chỉ về nút của Safari (thanh Safari nằm ngay dưới trang). */
function MuiTenSafari({ moi }: { moi: boolean }) {
  const t = useChuDiDong();
  return (
    <div className={moi ? 'dd-chi-xuong dd-chi-phai' : 'dd-chi-xuong'} aria-hidden="true">
      <span><CauNut cau={t(moi ? 'didong:cd.ios_o_day_moi' : 'didong:cd.ios_o_day_cu')} /></span>
      <HinhVe k="mui-xuong" co={20} net={3} />
    </div>
  );
}

export function CaiDatDiDong() {
  const t = useChuDiDong();
  const { user } = useAuth();
  const [q] = useSearchParams();
  const cai = useCaiApp();
  const [daChep, setDaChep] = useState(false);
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const may = useMemo(() => ({ ios: laIos(ua), android: laAndroid(ua), trongApp: trinhDuyetTrongApp(ua), iosKhac: iosKhongSafari(ua), safari: kieuSafari(ua), daCai: daCai() }), [ua]);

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
  const coBuocIphone = may.ios && !may.daCai && !may.trongApp;
  const tiep = user ? GOC_DI_DONG : `${GOC_DI_DONG}/dang-nhap`;

  return (
    <div className="dd-trang dd-dang-nhap dd-cai-dat">
      <header className="dd-dn-dau">
        <span className="dd-dn-hinh"><HinhVe k="cua-hang" co={26} /></span>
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
            {may.iosKhac ? (
              <>
                <div className="dd-bao"><CauNut cau={t('didong:cd.ios_safari')} /></div>
                <button type="button" className="dd-nut" onClick={chep}>{daChep ? t('didong:cai.da_chep') : t('didong:cai.chep')}</button>
              </>
            ) : <BuocIphone kieu={may.safari} />}
          </section>
        ) : may.android ? (
          <section className="dd-buoc">
            {cai.coNut && <button type="button" className="dd-nut" onClick={cai.cai}>{t('didong:cd.android_nut')}</button>}
            <p><CauNut cau={t('didong:cd.android_cho')} /></p>
          </section>
        ) : (
          <div className="dd-bao">{t('didong:cd.may_tinh')}</div>
        )}
        <Link className={may.daCai ? 'dd-nut' : 'dd-nut dd-nut-phu'} to={tiep}>{may.daCai ? t('didong:cd.vao_app') : t('didong:cd.bo_qua')}</Link>
        {coBuocIphone && may.safari !== 'ca-hai' && <MuiTenSafari moi={may.safari === 'moi'} />}
      </main>
    </div>
  );
}
