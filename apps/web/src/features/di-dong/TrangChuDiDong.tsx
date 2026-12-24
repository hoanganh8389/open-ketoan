// [2026-12-24 02:15 PM kiennt] NT-HT-007 — bổ sung: trang chủ theo bản vẽ (việc cần làm hôm nay, số chờ nhận), thanh dưới Trang chủ · Tồn · Quét · Phiếu · Tôi, màn Tôi, màn Hàng sắp hết hạn (đóng góp)
/**
 * ============================================================================================================================
 * TRANG CHỦ, THANH DƯỚI, TÔI, HÀNG SẮP HẾT HẠN (/m, /m/toi, /m/sap-het-han)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Chỉ gọi API sẵn có, cùng quyền với bản máy tính:
 *  - Phiếu chờ nhận: ckApi.list (như màn Điều chuyển, dùng chung bộ đệm) — chỉ khi thấy ô Điều chuyển.
 *  - Hàng sắp hết hạn: GET /api/v1/lots (Báo cáo lô theo hạn) — chỉ khi thấy ô Xem tồn; máy chủ từ chối (403) thì ẩn mục.
 * Thanh dưới: Tồn và Quét theo ô Xem tồn, Phiếu theo ô Điều chuyển; Quét mở camera rồi tra mã ở Xem tồn.
 * ============================================================================================================================
 */
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { date, num } from '@/lib/format';
import { HelpDrawer } from '@/components/HelpDrawer';
import { NotificationBell } from '@bizcity/web-shell/notify-bell';
import { moDuongDan, thongBaoCall } from '@/layout/ThongBao';
import { ckApi } from '@/phan-he/kho/chuyen-kho/api';
import { GOC_DI_DONG, oDuocThay, useChuDiDong, type MaO } from './khung';
import { DauMan, VienChiNhanh, useCauLoi, useTenCn } from './KhungMan';
import { useCaiApp } from './caiApp';
import { nhoBanMayTinh } from './tuChuyen';
import { phieuChoNhan } from './dieuChuyen';
import { QuetCamera } from './QuetCamera';
import { OMaHang } from './OMaHang';
import { HinhVe, type TenHinh } from './HinhVe';
import { NGAY_SAP_HET_HAN, loSapHetHan, nhanHan, type LoTon } from './trangChu';

/** Ô đang thấy được (theo quyền + chi nhánh đang làm). */
function useCoO(): (ma: MaO) => boolean {
  const { can } = useAuth();
  const thay = new Set(oDuocThay(can).map((o) => o.ma));
  return (ma) => thay.has(ma);
}

/** Phiếu chuyển kho chờ shop nhận (cùng khoá bộ đệm với màn Điều chuyển). */
function usePhieuChoNhan(bat: boolean) {
  const { cn } = useTenCn();
  const q = useQuery({ queryKey: ['dd-ck', 'pending', cn], enabled: bat && !!cn, queryFn: () => ckApi.list({ status: 'pending', branchCodes: cn }) });
  return { ...q, ds: phieuChoNhan(q.data ?? [], cn) };
}

/** Lô sắp hết hạn tại shop (≤ 30 ngày, còn tồn). */
function useLoSapHetHan(bat: boolean) {
  const { cn } = useTenCn();
  const q = useQuery({ queryKey: ['dd-lo-han', cn], enabled: bat && !!cn, queryFn: () => api.get<LoTon[]>('/api/v1/lots', { branchCode: cn, stock: '1', expWithin: String(NGAY_SAP_HET_HAN) }) });
  return { ...q, ds: loSapHetHan(q.data ?? []) };
}

const tenVaMa = (ten: string, ma: string) => (ten && ten !== ma ? `${ten} · ${ma}` : ma);

// [2026-12-24 02:39 PM kiennt] NT-HT-007 — trang chủ đúng bản vẽ: đầu màn xanh có chuông thông báo + ô tìm, ô có hình, dải cài app nổi trên thanh dưới (đóng góp)
export function TrangChu() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const { can } = useAuth();
  const { cn, tenCn } = useTenCn();
  const coO = useCoO();
  const o = oDuocThay(can);
  const cho = usePhieuChoNhan(coO('dieu-chuyen'));
  const han = useLoSapHetHan(coO('xem-ton'));
  const [tim, setTim] = useState('');
  const coViec = cho.ds.length > 0 || han.ds.length > 0;
  return (
    <div className="dd-trang">
      <header className="dd-tc-dau">
        <div>
          <Link to={`${GOC_DI_DONG}/chi-nhanh`} className="dd-tc-cn" title={t('didong:tc.doi_tip')}>
            <span>{t('didong:tc.dang_lam_tai')}</span>
            <b>{tenVaMa(tenCn, cn)}<HinhVe k="xuong" co={16} net={2.2} /></b>
          </Link>
          <span className="dd-tc-chuong"><NotificationBell call={thongBaoCall} onOpenLink={(link) => moDuongDan(link, nav)} /></span>
        </div>
        {coO('xem-ton') && <OMaHang trang giaTri={tim} onDoi={setTim} goiY={t('didong:xt.o_ma_goi_y')} onGui={(ma) => nav(`${GOC_DI_DONG}/xem-ton?ma=${encodeURIComponent(ma)}`)} />}
      </header>
      <main className="dd-than dd-tc-than">
        {o.length ? (
          <ul className="dd-luoi">
            {o.map((x) => (
              <li key={x.ma}>
                <Link to={`${GOC_DI_DONG}/${x.ma}`} className="dd-tc-o">
                  <span className={`dd-tc-hinh dd-h-${x.ma}`}><HinhVe k={x.ma} /></span>
                  <span className="dd-ten"><b>{t(`didong:${x.ten}`)}</b><small>{t(`didong:${x.moTa}`)}</small></span>
                  <HinhVe k="toi" co={20} />
                  {x.ma === 'dieu-chuyen' && cho.ds.length > 0 && <em className="dd-tc-cho">{t('didong:tc.cho_nhan_dem', { n: cho.ds.length })}</em>}
                </Link>
              </li>
            ))}
          </ul>
        ) : <div className="dd-bao">{t('didong:tc.khong_o_nao')}</div>}
        {coViec && (
          <section className="dd-viec">
            <h2>{t('didong:tc.viec_hom_nay')}</h2>
            {cho.ds.slice(0, 3).map((d) => (
              <Link key={d.id} to={`${GOC_DI_DONG}/dieu-chuyen/nhan/${d.id}`}>
                <span>{t('didong:tc.nhan_hang', { so: d.docNo, tu: d.fromBranchCode })}</span>
                <b className={d.status === 'receiving' ? 'dd-cam' : undefined}>{t(d.status === 'receiving' ? 'didong:tc.nhan_tiep' : 'didong:tc.chua_nhan')}</b>
              </Link>
            ))}
            {cho.ds.length > 3 && (
              <Link to={`${GOC_DI_DONG}/dieu-chuyen`}><span>{t('didong:tc.con_phieu', { n: cho.ds.length - 3 })}</span><HinhVe k="toi" co={18} /></Link>
            )}
            {han.ds.length > 0 && (
              <Link to={`${GOC_DI_DONG}/sap-het-han`}>
                <span>{t('didong:tc.sap_het_han', { n: NGAY_SAP_HET_HAN })}</span>
                <b className="dd-do">{t('didong:tc.so_lo', { n: han.ds.length })}</b>
              </Link>
            )}
          </section>
        )}
      </main>
      <CaiApp />
      <ThanhDuoi dang="trang-chu" />
    </div>
  );
}

/** Dải "Cài ứng dụng": Android bấm Cài hiện lời mời của máy; iPhone mở trang hướng dẫn. Đã cài / đã đóng thì không hiện. */
function CaiApp() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const cai = useCaiApp();
  if (!cai.hien) return null;
  return (
    <section className="dd-cai">
      <span>{t('didong:tc.cai_mo_ta')}</span>
      <button type="button" onClick={() => (cai.coNut ? cai.cai() : nav(`${GOC_DI_DONG}/cai-dat`))}>{t('didong:tc.cai_nut')}</button>
      <button type="button" className="dd-cai-dong" aria-label={t('didong:tc.dong')} title={t('didong:tc.dong')} onClick={cai.dong}>×</button>
    </section>
  );
}

type Tab = 'trang-chu' | 'ton' | 'phieu' | 'toi';
const HINH_TAB: Record<Tab, TenHinh> = { 'trang-chu': 'trang-chu', ton: 'xem-ton', phieu: 'phieu', toi: 'nguoi' };

/** Thanh dưới: Trang chủ · Tồn · Quét · Phiếu · Tôi (mục theo quyền như ô trang chủ). */
export function ThanhDuoi({ dang }: { dang: Tab }) {
  const t = useChuDiDong();
  const nav = useNavigate();
  const coO = useCoO();
  const cho = usePhieuChoNhan(coO('dieu-chuyen'));
  const [quet, setQuet] = useState(false);
  const muc = (k: Tab, to: string, nhan: string, them?: ReactNode) => (
    <Link to={to} className={dang === k ? 'dd-td-muc dd-td-chon' : 'dd-td-muc'} aria-current={dang === k ? 'page' : undefined}><HinhVe k={HINH_TAB[k]} /><span>{nhan}</span>{them}</Link>
  );
  return (
    <>
      <nav className="dd-thanh-duoi" aria-label={t('didong:nav.nhan')}>
        {muc('trang-chu', GOC_DI_DONG, t('didong:nav.trang_chu'))}
        {coO('xem-ton') ? muc('ton', `${GOC_DI_DONG}/xem-ton`, t('didong:nav.ton')) : <span />}
        {coO('xem-ton') ? <button type="button" className="dd-td-quet" aria-label={t('didong:nav.quet')} title={t('didong:nav.quet')} onClick={() => setQuet(true)}><HinhVe k="quet" co={26} /></button> : <span />}
        {coO('dieu-chuyen') ? muc('phieu', `${GOC_DI_DONG}/dieu-chuyen`, t('didong:nav.phieu'), cho.ds.length > 0 ? <em className="dd-td-dem">{cho.ds.length}</em> : undefined) : <span />}
        {muc('toi', `${GOC_DI_DONG}/toi`, t('didong:nav.toi'))}
      </nav>
      {quet && <QuetCamera onDong={() => setQuet(false)} onMa={(ma) => { setQuet(false); nav(`${GOC_DI_DONG}/xem-ton?ma=${encodeURIComponent(ma)}`); }} />}
    </>
  );
}

/** Tôi: tài khoản, chi nhánh đang làm, hướng dẫn, cài app, bản máy tính, đăng xuất. */
export function ToiDiDong() {
  const t = useChuDiDong();
  const { user, logout } = useAuth();
  const { cn, tenCn } = useTenCn();
  const [huongDan, setHuongDan] = useState(false);
  const dong = (nhan: string) => <><b>{nhan}</b><HinhVe k="toi" co={20} /></>;
  return (
    <div className="dd-trang">
      <header className="dd-tc-dau">
        <div><span className="dd-tc-cn"><span>{user?.tenant.name}</span><b>{user?.fullName}</b></span></div>
      </header>
      <main className="dd-than dd-tc-than">
        <ul className="dd-ds">
          <li>
            <Link className="dd-the-hang dd-toi" to={`${GOC_DI_DONG}/chi-nhanh`}>
              <span className="dd-ten"><span>{t('didong:tc.dang_lam_tai')}</span><b>{tenVaMa(tenCn, cn)}</b></span>
              <span className="dd-nut-nho">{t('didong:tc.doi')}</span>
            </Link>
          </li>
          <li><button type="button" className="dd-the-hang dd-toi" onClick={() => setHuongDan(true)}>{dong(t('didong:tc.huong_dan'))}</button></li>
          <li><Link className="dd-the-hang dd-toi" to={`${GOC_DI_DONG}/cai-dat`}>{dong(t('didong:tc.cai_dat'))}</Link></li>
          <li><a className="dd-the-hang dd-toi" href="/" title={t('didong:tc.ban_may_tinh_tip')} onClick={() => nhoBanMayTinh(true)}>{dong(t('didong:tc.ban_may_tinh'))}</a></li>
        </ul>
        <button type="button" className="dd-nut dd-nut-phu" onClick={logout}>{t('didong:tc.dang_xuat')}</button>
      </main>
      <ThanhDuoi dang="toi" />
      {huongDan && <HelpDrawer guideKey="di-dong" onClose={() => setHuongDan(false)} />}
    </div>
  );
}

/** Hàng sắp hết hạn tại shop: hạn sớm trước; chạm một dòng mở Xem tồn của mã đó. */
export function SapHetHanDiDong() {
  const t = useChuDiDong();
  const cauLoi = useCauLoi();
  const han = useLoSapHetHan(true);
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:shh.tieu_de', { n: NGAY_SAP_HET_HAN })} phai={<VienChiNhanh />} />
      <main className="dd-than">
        {han.isLoading && <div className="dd-tai">{t('didong:dang_tai')}</div>}
        {han.isError && <div className="dd-bao dd-bao-loi">{cauLoi(han.error)}</div>}
        {han.isSuccess && !han.ds.length && <p className="dd-mo">{t('didong:shh.rong', { n: NGAY_SAP_HET_HAN })}</p>}
        <ul className="dd-ds">
          {han.ds.map((l) => {
            const h = nhanHan(l.daysLeft ?? 0);
            return (
              <li key={l.id}>
                <Link className="dd-the-phieu" to={`${GOC_DI_DONG}/xem-ton?ma=${encodeURIComponent(l.sku)}`}>
                  <div><b>{l.name}</b><span className={h.khoa === 'shh.con' ? 'dd-nhan-tt dd-tt-cam' : 'dd-nhan-tt dd-tt-do'}>{t(`didong:${h.khoa}`, { n: h.n })}</span></div>
                  <div className="dd-dong-phu"><span>{l.sku} · {l.lotNo ? t('didong:shh.lo', { lo: l.lotNo, ngay: date(l.expDate) }) : t('didong:shh.han', { ngay: date(l.expDate) })}</span><b>{num(l.stock)}</b></div>
                </Link>
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}
