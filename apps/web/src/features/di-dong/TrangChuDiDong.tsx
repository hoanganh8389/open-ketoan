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
import { ckApi } from '@/phan-he/kho/chuyen-kho/api';
import { GOC_DI_DONG, oDuocThay, useChuDiDong, type MaO } from './khung';
import { DauMan, useCauLoi, useTenCn } from './KhungMan';
import { useCaiApp } from './caiApp';
import { nhoBanMayTinh } from './tuChuyen';
import { phieuChoNhan } from './dieuChuyen';
import { QuetCamera } from './QuetCamera';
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

export function TrangChu() {
  const t = useChuDiDong();
  const { can } = useAuth();
  const { cn, tenCn } = useTenCn();
  const coO = useCoO();
  const o = oDuocThay(can);
  const cho = usePhieuChoNhan(coO('dieu-chuyen'));
  const han = useLoSapHetHan(coO('xem-ton'));
  const coViec = cho.ds.length > 0 || han.ds.length > 0;
  return (
    <div className="dd-trang">
      <header className="dd-dau dd-dau-chinh">
        <div className="dd-dau-hang">
          <div className="dd-dau-cn">
            <span className="dd-nhan">{t('didong:tc.dang_lam_tai')}</span>
            <b>{tenCn && tenCn !== cn ? `${tenCn} · ${cn}` : cn}</b>
          </div>
          <Link to={`${GOC_DI_DONG}/chi-nhanh`} className="dd-nut-nho" title={t('didong:tc.doi_tip')}>{t('didong:tc.doi')}</Link>
        </div>
      </header>
      <main className="dd-than">
        {o.length ? (
          <ul className="dd-o-ds">
            {o.map((x) => (
              <li key={x.ma}>
                <Link to={`${GOC_DI_DONG}/${x.ma}`} className={`dd-o dd-o-${x.ma}`}>
                  <b>{t(`didong:${x.ten}`)}</b>
                  <span>{t(`didong:${x.moTa}`)}</span>
                  {x.ma === 'dieu-chuyen' && cho.ds.length > 0 && <em className="dd-dem" title={t('didong:tc.cho_nhan_dem', { n: cho.ds.length })} aria-label={t('didong:tc.cho_nhan_dem', { n: cho.ds.length })}>{cho.ds.length}</em>}
                </Link>
              </li>
            ))}
          </ul>
        ) : <div className="dd-bao">{t('didong:tc.khong_o_nao')}</div>}
        {coViec && (
          <section className="dd-viec">
            <h2>{t('didong:tc.viec_hom_nay')}</h2>
            {cho.ds.slice(0, 3).map((d) => (
              <Link key={d.id} className="dd-viec-dong" to={`${GOC_DI_DONG}/dieu-chuyen/nhan/${d.id}`}>
                <span>{t('didong:tc.nhan_hang', { so: d.docNo, tu: d.fromBranchCode })}</span>
                <b className={d.status === 'receiving' ? 'dd-viec-cam' : undefined}>{t(d.status === 'receiving' ? 'didong:tc.nhan_tiep' : 'didong:tc.chua_nhan')}</b>
              </Link>
            ))}
            {cho.ds.length > 3 && (
              <Link className="dd-viec-dong" to={`${GOC_DI_DONG}/dieu-chuyen`}><span>{t('didong:tc.con_phieu', { n: cho.ds.length - 3 })}</span><b>›</b></Link>
            )}
            {han.ds.length > 0 && (
              <Link className="dd-viec-dong" to={`${GOC_DI_DONG}/sap-het-han`}>
                <span>{t('didong:tc.sap_het_han', { n: NGAY_SAP_HET_HAN })}</span>
                <b className="dd-viec-do">{t('didong:tc.so_lo', { n: han.ds.length })}</b>
              </Link>
            )}
          </section>
        )}
        <CaiApp />
      </main>
      <ThanhDuoi dang="trang-chu" />
    </div>
  );
}

/** Thẻ "Cài app ra màn hình chính": Android có nút Cài; iPhone chỉ cách thêm bằng tay. Đã cài / đã đóng thì không hiện. */
function CaiApp() {
  const t = useChuDiDong();
  const cai = useCaiApp();
  if (!cai.hien) return null;
  return (
    <section className="dd-cai">
      <div>
        <b>{t('didong:tc.cai_dat')}</b>
        {cai.ios && <span>{t('didong:tc.cai_ios')}</span>}
      </div>
      <div className="dd-cai-nut">
        {cai.coNut && <button type="button" className="dd-nut" onClick={cai.cai}>{t('didong:tc.cai_nut')}</button>}
        <button type="button" className="dd-nut-nho" onClick={cai.dong}>{t('didong:tc.dong')}</button>
      </div>
    </section>
  );
}

type Tab = 'trang-chu' | 'ton' | 'phieu' | 'toi';

const HINH: Record<Tab | 'quet', ReactNode> = {
  'trang-chu': <path d="M3 11l9-8 9 8v10H3z" />,
  ton: <><path d="M3 7l9-4 9 4v10l-9 4-9-4z" /><path d="M3 7l9 4 9-4M12 11v10" /></>,
  phieu: <><path d="M7 3h10v18H7z" /><path d="M10 8h4M10 12h4M10 16h2" /></>,
  toi: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  quet: <path d="M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M8 8v8M11 8v8M14 8v8M17 8v8" />,
};
const Hinh = ({ k }: { k: Tab | 'quet' }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{HINH[k]}</svg>
);

/** Thanh dưới: Trang chủ · Tồn · Quét · Phiếu · Tôi (mục theo quyền như ô trang chủ). */
export function ThanhDuoi({ dang }: { dang: Tab }) {
  const t = useChuDiDong();
  const nav = useNavigate();
  const coO = useCoO();
  const cho = usePhieuChoNhan(coO('dieu-chuyen'));
  const [quet, setQuet] = useState(false);
  const muc = (k: Tab, to: string, nhan: string, them?: ReactNode) => (
    <Link to={to} className={dang === k ? 'dd-td-muc dd-td-chon' : 'dd-td-muc'} aria-current={dang === k ? 'page' : undefined}><Hinh k={k} /><span>{nhan}</span>{them}</Link>
  );
  return (
    <>
      <nav className="dd-thanh-duoi" aria-label={t('didong:nav.nhan')}>
        {muc('trang-chu', GOC_DI_DONG, t('didong:nav.trang_chu'))}
        {coO('xem-ton') ? muc('ton', `${GOC_DI_DONG}/xem-ton`, t('didong:nav.ton')) : <span />}
        {coO('xem-ton') ? <button type="button" className="dd-td-quet" aria-label={t('didong:nav.quet')} title={t('didong:nav.quet')} onClick={() => setQuet(true)}><Hinh k="quet" /></button> : <span />}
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
  return (
    <div className="dd-trang">
      <header className="dd-dau dd-dau-chinh">
        <b>{user?.fullName}</b>
        <span className="dd-nguoi">{user?.tenant.name}</span>
      </header>
      <main className="dd-than">
        <ul className="dd-ds-the">
          <li>
            <Link className="dd-the-dong dd-toi-dong" to={`${GOC_DI_DONG}/chi-nhanh`}>
              <span><span className="dd-nhan">{t('didong:tc.dang_lam_tai')}</span><b>{tenCn && tenCn !== cn ? `${tenCn} · ${cn}` : cn}</b></span>
              <span className="dd-nut-nho">{t('didong:tc.doi')}</span>
            </Link>
          </li>
          <li><button type="button" className="dd-the-dong dd-toi-dong" onClick={() => setHuongDan(true)}><span>{t('didong:tc.huong_dan')}</span><span>›</span></button></li>
          <li><Link className="dd-the-dong dd-toi-dong" to={`${GOC_DI_DONG}/cai-dat`}><span>{t('didong:tc.cai_dat')}</span><span>›</span></Link></li>
          <li><a className="dd-the-dong dd-toi-dong" href="/" title={t('didong:tc.ban_may_tinh_tip')} onClick={() => nhoBanMayTinh(true)}><span>{t('didong:tc.ban_may_tinh')}</span><span>›</span></a></li>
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
  const { tenCn } = useTenCn();
  const cauLoi = useCauLoi();
  const han = useLoSapHetHan(true);
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:shh.tieu_de', { n: NGAY_SAP_HET_HAN })} phai={tenCn} />
      <main className="dd-than">
        {han.isLoading && <div className="dd-tai">{t('didong:dang_tai')}</div>}
        {han.isError && <div className="dd-bao dd-bao-loi">{cauLoi(han.error)}</div>}
        {han.isSuccess && !han.ds.length && <p className="dd-mo">{t('didong:shh.rong', { n: NGAY_SAP_HET_HAN })}</p>}
        <ul className="dd-ds-the">
          {han.ds.map((l) => {
            const h = nhanHan(l.daysLeft ?? 0);
            return (
              <li key={l.id}>
                <Link className="dd-the-dong" to={`${GOC_DI_DONG}/xem-ton?ma=${encodeURIComponent(l.sku)}`}>
                  <div className="dd-the-dau"><b>{l.name}</b><span className={h.khoa === 'shh.con' ? 'dd-the dd-the-cam' : 'dd-the dd-the-do'}>{t(`didong:${h.khoa}`, { n: h.n })}</span></div>
                  <div className="dd-the-dau dd-mo"><span>{l.sku} · {l.lotNo ? t('didong:shh.lo', { lo: l.lotNo, ngay: date(l.expDate) }) : t('didong:shh.han', { ngay: date(l.expDate) })}</span><b>{num(l.stock)}</b></div>
                </Link>
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}
