// [2026-12-24 02:15 PM kiennt] NT-HT-007 — bổ sung: trang chủ theo bản vẽ (việc cần làm hôm nay, số chờ nhận), thanh dưới Trang chủ · Tồn · Quét · Phiếu · Tôi, màn Tôi, màn Hàng sắp hết hạn (đóng góp)
/**
 * ============================================================================================================================
 * TRANG CHỦ, THANH DƯỚI, TÔI (/m, /m/toi)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Chỉ gọi API sẵn có, cùng quyền với bản máy tính. "Chờ bạn xử lý" tính trên chi nhánh đang làm:
 *  - Phiếu nhập chờ ghi sổ (người có nút Ghi sổ MH11), phiếu đã ghi sổ thiếu hoá đơn: phiếu nhập 3 tháng gần đây.
 *  - Phiếu chuyển nhận lệch / chờ nhận: ckApi.list (dùng chung bộ đệm với màn Điều chuyển).
 *  - Khuyến mại chờ duyệt: bản nháp BH18 (người có nút Duyệt). Lô sắp hết hạn: GET /api/v1/lots, bị từ chối thì ẩn.
 * Thanh dưới: Trang chủ · Nhập mua · Điều chuyển · Tồn kho · Tôi (mục theo quyền như ô trang chủ).
 * ============================================================================================================================
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { money, num, today } from '@/lib/format';
import { workBranch } from '@/lib/workBranch';
import { HelpDrawer } from '@/components/HelpDrawer';
import { NotificationBell } from '@bizcity/web-shell/notify-bell';
import { moDuongDan, thongBaoCall } from '@/layout/ThongBao';
import { ckApi, type CkDoc } from '@/phan-he/kho/chuyen-kho/api';
import { useNames, type StoredDoc } from '@/phan-he/mua-hang/du-lieu';
import { GOC_DI_DONG, maManGoc, oDuocThay, quyenCua, useChuDiDong, type MaO } from './khung';
import { TU_TRANG_CHU, useChiNhanhCuaToi, useTenChiNhanh, useTenCn } from './KhungMan';
import { useCaiApp } from './caiApp';
import { nhoBanMayTinh } from './tuChuyen';
import { phieuChoNhan, phieuNhanLech } from './dieuChuyen';
import { GOC_NHAP, usePhieuNhap, useQuyenNhap } from './NhapMuaDanhSach';
import { dangDuyet, KY_3_THANG } from './nhapMua';
import { GOC_KM, useNhapKm } from './CtkmDanhSach';
import { banCuaShop, tuNhap } from './ctkm';
import { HinhVe, type TenHinh } from './HinhVe';
import { useNhiemVuDem } from './KiemKeDiDong';
import { GOC_KK } from './kiemKe';
import { dueText } from '../../../../../modules/kiem-ke-ksnb/web/lib';
import { NGAY_SAP_HET_HAN, loSapHetHan, soThieu, thieuHoaDon, type LoTon } from './trangChu';

/** Ô đang thấy được (theo quyền + chi nhánh đang làm). */
function useCoO(): (ma: MaO) => boolean {
  const { can } = useAuth();
  const thay = new Set(oDuocThay(can).map((o) => o.ma));
  return (ma) => thay.has(ma);
}

/** Phiếu chuyển kho chờ shop nhận, và phiếu nhận lệch của cả hai đầu (cùng khoá bộ đệm với màn Điều chuyển). */
function usePhieuChoNhan(bat: boolean) {
  const { cn } = useTenCn();
  const q = useQuery({ queryKey: ['dd-ck', 'pending', cn], enabled: bat && !!cn, queryFn: () => ckApi.list({ status: 'pending', branchCodes: cn }) });
  return { ...q, ds: phieuChoNhan(q.data ?? [], cn), lech: phieuNhanLech(q.data ?? [], cn) };
}

/** Lô sắp hết hạn tại chi nhánh (≤ 30 ngày, còn tồn). */
export function useLoSapHetHan(bat: boolean) {
  const { cn } = useTenCn();
  const q = useQuery({ queryKey: ['dd-lo-han', cn], enabled: bat && !!cn, queryFn: () => api.get<LoTon[]>('/api/v1/lots', { branchCode: cn, stock: '1', expWithin: String(NGAY_SAP_HET_HAN) }) });
  return { ...q, ds: loSapHetHan(q.data ?? []) };
}

export const tenVaMa = (ten: string, ma: string) => (ten && ten !== ma ? `${ten} · ${ma}` : ma);

// [2026-12-24 05:12 PM kiennt] NT-HT-007 — trang chủ theo thiết kế mới: đổi chi nhánh ngay trên đầu màn, Chờ bạn xử lý, ô nghiệp vụ kèm mã màn; bỏ ô tìm (đóng góp)
export function TrangChu() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const { can } = useAuth();
  const o = oDuocThay(can);
  return (
    <div className="dd-trang">
      <DauTrangChu>
        <span className="dd-tc-chuong"><NotificationBell call={thongBaoCall} onOpenLink={(link) => moDuongDan(link, nav)} /></span>
      </DauTrangChu>
      <main className="dd-than dd-tc-than">
        <ChoXuLy />
        <section className="dd-tc-muc">
          <h2>{t('didong:tc.nghiep_vu')}</h2>
          {o.length ? (
            <ul className="dd-luoi">
              {o.map((x) => (
                <li key={x.ma}>
                  <Link to={`${GOC_DI_DONG}/${x.ma}`} className="dd-tc-o">
                    <HinhVe k={x.ma} />
                    <span><b>{t(`didong:${x.ten}`)}</b><small>{maManGoc(x)}</small></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <div className="dd-bao">{t('didong:tc.khong_o_nao')}</div>}
        </section>
        <CaiApp />
      </main>
      <ThanhDuoi dang="trang-chu" />
    </div>
  );
}

/** Đầu trang chủ: tên chi nhánh đang làm, chạm vào mở danh sách để đổi ngay tại chỗ. */
function DauTrangChu({ children }: { children: ReactNode }) {
  const t = useChuDiDong();
  const qc = useQueryClient();
  const { cn, tenCn } = useTenCn();
  const { ds } = useChiNhanhCuaToi();
  const [mo, setMo] = useState(false);
  useEffect(() => {
    if (!mo) return;
    const phim = (e: KeyboardEvent) => { if (e.key === 'Escape') setMo(false); };
    window.addEventListener('keydown', phim);
    return () => window.removeEventListener('keydown', phim);
  }, [mo]);
  const chon = (code: string) => { setMo(false); if (code !== cn) { workBranch.set(code); void qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('dd-') }); } };
  return (
    <header className="dd-tc-dau">
      <div>
        <Link to={`${GOC_DI_DONG}/chi-nhanh`} className="dd-ve" aria-label={t('didong:tc.ve_chi_nhanh')} title={t('didong:tc.ve_chi_nhanh')}><HinhVe k="ve" net={2.2} /></Link>
        <button type="button" className="dd-tc-cn" aria-expanded={mo} title={t('didong:tc.doi_tip')} onClick={() => setMo(!mo)}><span>{tenCn}</span><HinhVe k="xuong" co={18} net={2.2} /></button>
        {children}
      </div>
      {mo && (
        <>
          <button type="button" className="dd-tc-nen" aria-label={t('didong:tc.dong')} title={t('didong:tc.dong')} onClick={() => setMo(false)} />
          <div className="dd-tc-ds" role="group" aria-label={t('didong:tc.doi_tip')}>
            {ds.map((b) => (
              <button key={b.code} type="button" aria-pressed={b.code === cn} onClick={() => chon(b.code)}>
                <span className="dd-ten"><b>{b.name}</b><span>{b.code}</span></span>{b.code === cn && <HinhVe k="tich" co={20} net={2.4} />}
              </button>
            ))}
          </div>
        </>
      )}
    </header>
  );
}

/** Việc chờ xử lý tại chi nhánh: mỗi loại một dòng; một phiếu thì mở thẳng phiếu, nhiều phiếu thì mở danh sách đã lọc. Máy chủ từ chối thì ẩn dòng. */
function ChoXuLy() {
  const t = useChuDiDong();
  const ten = useNames();
  const coO = useCoO();
  const { can } = useAuth();
  const { cn } = useTenCn();
  const { ghiSo } = useQuyenNhap();
  const quyenDuyet = quyenCua('pos.khuyen-mai', 'approve');
  const duyetKm = coO('ctkm') && !!quyenDuyet && can(quyenDuyet);
  const nm = usePhieuNhap(KY_3_THANG, coO('nhap-mua'));
  const ck = usePhieuChoNhan(coO('dieu-chuyen'));
  const km = useNhapKm(duyetKm);
  const han = useLoSapHetHan(coO('xem-ton'));
  const kk = useNhiemVuDem(coO('kiem-ke'));
  const choGhi = ghiSo ? nm.ds.filter((d) => dangDuyet(d.status)) : [];
  const thieuHd = nm.ds.filter(thieuHoaDon);
  // [2026-12-30 04:28 PM kiennt] NT-HT-007 — sát bản vẽ đợt 1: nhận lệch báo cả bên gửi (đóng góp)
  const lech = ck.lech;
  const tenCua = useTenChiNhanh();
  const chuaNhan = ck.ds.filter((d) => d.status === 'shipped');
  const choDuyet = banCuaShop(km.data ?? [], cn).filter((d) => d.status === 'pending');
  const loHan = han.ds;
  const conLai = (dau: string, n: number) => (n > 1 ? t('didong:tc.va_n_phieu', { dau, n: n - 1 }) : dau);
  const thieu = lech.map(soThieu);
  const dvtLech = new Set(thieu.map((x) => x.dvt));
  type Dong = { k: string; n: number; to: string; ten: string; phu: string; phai?: ReactNode };
  const dongNhap = (k: string, ds: StoredDoc[], tt: string): Dong => ({
    k, n: ds.length, to: ds.length === 1 ? `${GOC_NHAP}/${ds[0]!.id}` : `${GOC_NHAP}?ky=${KY_3_THANG}&tt=${tt}`, ten: t(`didong:tc.${k}`),
    phu: ds[0] ? conLai(`${ds[0].docNo}, ${ten.partnerName(ds[0].partnerCode)}`, ds.length) : '', phai: money(ds.reduce((a, d) => a + d.totals.total, 0)),
  });
  const dongCk = (k: string, ds: CkDoc[], phai?: ReactNode): Dong => ({
    k, n: ds.length, to: ds.length === 1 ? `${GOC_DI_DONG}/dieu-chuyen/${ds[0]!.toBranchCode === cn ? 'nhan' : 'xuat'}/${ds[0]!.id}` : `${GOC_DI_DONG}/dieu-chuyen`, ten: t(`didong:tc.${k}`),
    phu: ds[0] ? conLai((ds[0].toBranchCode === cn ? t('didong:tc.phieu_tu', { so: ds[0].docNo, tu: tenCua(ds[0].fromBranchCode) }) : t('didong:tc.phieu_den', { so: ds[0].docNo, den: tenCua(ds[0].toBranchCode) })), ds.length) : '', phai,
  });
  const km0 = choDuyet[0];
  const kk0 = kk.ds[0];
  const dong: Dong[] = [
    dongNhap('cho_ghi_so', choGhi, 'pending_approval'),
    dongNhap('thieu_hoa_don', thieuHd, 'thieu_hd'),
    dongCk('nhan_lech', lech, <span className="dd-cam">{t('didong:tc.thieu_n', { n: num(thieu.reduce((a, x) => a + x.n, 0)), dvt: dvtLech.size === 1 ? thieu[0]!.dvt : '' }).trim()}</span>),
    dongCk('cho_nhan', chuaNhan),
    // [2026-12-31 11:25 AM kiennt] NT-HT-007 — nhiệm vụ kiểm kê được giao, hạn sớm trước (đóng góp)
    { k: 'kk', n: kk.ds.length, to: kk.ds.length === 1 ? `${GOC_KK}/${kk0!.code}` : GOC_KK, ten: t('didong:tc.can_dem'), phu: kk0 ? conLai(t('didong:tc.can_dem_phu', { ma: kk0.code, han: dueText(kk0.dueAt) }), kk.ds.length) : '' },
    { k: 'km', n: choDuyet.length, to: choDuyet.length === 1 ? `${GOC_KM}/nhap/${km0!.id}` : `${GOC_KM}?tt=cho`, ten: t('didong:tc.km_cho_duyet'), phu: km0 ? conLai([km0.key, tuNhap(km0, today())?.name].filter(Boolean).join(', '), choDuyet.length) : '' },
    { k: 'lo', n: loHan.length, to: `${GOC_DI_DONG}/xem-ton?loc=sap-het`, ten: t('didong:tc.lo_sap_het'), phu: t('didong:tc.trong_n_ngay', { n: NGAY_SAP_HET_HAN }) },
  ].filter((x) => x.n > 0);
  const dangTai = nm.isLoading || ck.isLoading || km.isLoading || han.isLoading || kk.isLoading;
  return (
    <section className="dd-tc-muc">
      <h2>{t('didong:tc.cho_xu_ly')}</h2>
      <div className="dd-viec">
        {dong.map((x) => (
          <Link key={x.k} to={x.to} state={TU_TRANG_CHU}>
            <b>{x.n}</b><span className="dd-ten"><b>{x.ten}</b><span>{x.phu}</span></span><em>{x.phai}</em><HinhVe k="toi" co={18} />
          </Link>
        ))}
        {!dong.length && <p>{t(dangTai ? 'didong:dang_tai' : 'didong:tc.khong_viec')}</p>}
      </div>
    </section>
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

type Tab = 'trang-chu' | 'nhap-mua' | 'dieu-chuyen' | 'xem-ton' | 'toi';
const HINH_TAB: Record<Tab, TenHinh> = { 'trang-chu': 'trang-chu', 'nhap-mua': 'nhap-mua', 'dieu-chuyen': 'dieu-chuyen', 'xem-ton': 'xem-ton', toi: 'nguoi' };

/** Thanh dưới: Trang chủ · Nhập mua · Điều chuyển · Tồn kho · Tôi (mục theo quyền như ô trang chủ). */
export function ThanhDuoi({ dang }: { dang: Tab }) {
  const t = useChuDiDong();
  const coO = useCoO();
  const muc = (['trang-chu', 'nhap-mua', 'dieu-chuyen', 'xem-ton', 'toi'] as const).filter((k) => k === 'trang-chu' || k === 'toi' || coO(k));
  const duong = (k: Tab) => (k === 'trang-chu' ? GOC_DI_DONG : `${GOC_DI_DONG}/${k}`);
  const chu: Record<Tab, string> = { 'trang-chu': 'nav.trang_chu', 'nhap-mua': 'o.nhap_mua', 'dieu-chuyen': 'o.dieu_chuyen', 'xem-ton': 'o.xem_ton', toi: 'nav.toi' };
  return (
    <nav className="dd-thanh-duoi" aria-label={t('didong:nav.nhan')}>
      {muc.map((k) => <Link key={k} to={duong(k)} className={dang === k ? 'dd-td-muc dd-td-chon' : 'dd-td-muc'} aria-current={dang === k ? 'page' : undefined}><HinhVe k={HINH_TAB[k]} /><span>{t(`didong:${chu[k]}`)}</span></Link>)}
    </nav>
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
        <div><span className="dd-tc-ten"><span>{user?.tenant.name}</span><b>{user?.fullName}</b></span></div>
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
