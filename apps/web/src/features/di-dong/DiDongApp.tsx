// [2026-12-24 11:00 AM kiennt] NT-HT-007 — GĐ1: khung app cửa hàng trên điện thoại /m — đăng nhập, chọn chi nhánh, trang chủ 5 ô theo quyền (đóng góp)
/**
 * ============================================================================================================================
 * APP CỬA HÀNG TRÊN ĐIỆN THOẠI (/m) — phiếu docs/nghiem-thu/he-thong/NT-HT-007-pwa-cua-hang.md
 * ----------------------------------------------------------------------------------------------------------------------------
 * Cùng đăng nhập (useAuth), cùng chi nhánh làm việc (lib/workBranch), cùng quyền (`can()` + sổ màn src/screens) với bản máy tính.
 * Không có menu trái, không có màn nào ngoài 5 việc của cửa hàng; đường dẫn khác dưới /m báo "Màn này dùng trên máy tính".
 * Màn điện thoại của từng ô (GĐ2–6) đặt trong thư mục này (ADR-0024), số liệu lấy từ API của màn máy tính gốc; ô chưa có màn
 * điện thoại thì trỏ về màn máy tính. GĐ2: Xem tồn.
 * ============================================================================================================================
 */
import { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { useWorkBranch, workBranch } from '@/lib/workBranch';
import { ChonHoSoDiDong, DangNhapDiDong } from './DangNhapDiDong';
import { hetDangNhapTam } from './vaiTro';
import { CaiDatDiDong } from './CaiDatDiDong';
import { GOC_DI_DONG, O_TRANG_CHU, duongDanMayTinh, ganApp, oDuocThay, useChuDiDong, type MaO } from './khung';
// [2026-12-24 11:35 AM kiennt] NT-HT-007 — GĐ2: ô Xem tồn mở màn điện thoại /m/xem-ton (cùng điều kiện quyền với ô) (đóng góp)
import { XemTonDiDong } from './XemTonDiDong';
// [2026-12-24 11:14 AM kiennt] NT-HT-007 — GĐ3: màn Điều chuyển (chờ nhận / nhận hàng / đề nghị) (đóng góp)
import { DaXuatDiDong, DeNghiChiTietDiDong, DieuChuyenDiDong, NhanHangDiDong } from './DieuChuyenDiDong';
import { LapPhieuDiDong } from './LapPhieuDiDong';
// [2026-12-24 11:18 AM kiennt] NT-HT-007 — GĐ3: màn Giá bán (đóng góp)
import { GiaBanDiDong } from './GiaBanDiDong';
// [2026-12-24 11:37 AM kiennt] NT-HT-007 — GĐ3: Bản máy tính = nhớ không tự chuyển; mở lại /m = bỏ nhớ (đóng góp)
import { nhoBanMayTinh } from './tuChuyen';
// [2026-12-24 11:27 AM kiennt] NT-HT-007 — GĐ3: màn Nhập mua (đóng góp)
import { NhapMuaMoi, NhapMuaSua } from './NhapMuaDiDong';
import { NhapMuaChiTiet, NhapMuaDanhSach } from './NhapMuaDanhSach';
// [2026-12-24 11:34 AM kiennt] NT-HT-007 — GĐ3: màn CTKM (danh sách của shop + tạo mới 4 bước) (đóng góp)
import { CtkmMoi, CtkmSua } from './CtkmDiDong';
import { CtkmDanhSach, CtkmXem, CtkmXemNhap } from './CtkmDanhSach';
// [2026-12-24 05:02 PM kiennt] NT-HT-007 — thiết kế mới: chọn hồ sơ, trang chủ "Chờ bạn xử lý", Tồn kho là danh sách (đóng góp)
import { ToiDiDong, TrangChu } from './TrangChuDiDong';
import { TonKhoDiDong } from './TonKhoDiDong';
import { XinHangDiDong } from './XinHangDiDong';
// [2026-12-31 11:25 AM kiennt] NT-HT-007 — đếm kiểm kê theo khu vực (đóng góp)
import { KiemKeDaKiem, KiemKeDanhSach, KiemKeNhiemVu } from './KiemKeDiDong';
import { useChiNhanhCuaToi } from './KhungMan';
import { HinhVe } from './HinhVe';
import './di-dong.css';

export function DiDongApp() {
  useEffect(() => { nhoBanMayTinh(false); return ganApp(); }, []);
  return (
    <div className="dd-app">
      <MatMang />
      <Routes>
        <Route path="ho-so" element={<ChonHoSoDiDong />} />
        <Route path="dang-nhap" element={<DangNhapDiDong />} />
        <Route path="cai-dat" element={<CaiDatDiDong />} />
        <Route path="*" element={<CanDangNhap />} />
      </Routes>
    </div>
  );
}

/** Báo mất mạng ở đầu màn (số liệu không lấy từ bộ đệm). */
function MatMang() {
  const t = useChuDiDong();
  const [mat, setMat] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    const doi = () => setMat(navigator.onLine === false);
    window.addEventListener('online', doi);
    window.addEventListener('offline', doi);
    return () => { window.removeEventListener('online', doi); window.removeEventListener('offline', doi); };
  }, []);
  // Màn đếm kiểm kê vẫn làm việc khi mất mạng và có lời báo riêng.
  const o = useLocation().pathname;
  const dangDem = o.startsWith(`${GOC_DI_DONG}/kiem-ke/`) && !o.startsWith(`${GOC_DI_DONG}/kiem-ke/da-kiem/`);
  return mat && !dangDem ? <div className="dd-mat-mang" role="status">{t('didong:mang.mat')}</div> : null;
}

function CanDangNhap() {
  const t = useChuDiDong();
  const { user, loading, logout } = useAuth();
  // Lần đăng nhập trước bỏ tích Lưu đăng nhập và app đã đóng ⇒ đăng nhập lại
  const hetTam = !!user && hetDangNhapTam();
  useEffect(() => { if (hetTam) logout(); }, [hetTam, logout]);
  // Như AppLayout: khung lưu chi nhánh làm việc theo đơn vị × người dùng.
  workBranch.setScope(user ? `${user.tenant.id}:${user.id}` : '');
  if (loading || hetTam) return <div className="dd-tai">{t('didong:dang_tai')}</div>;
  if (!user) return <Navigate to={`${GOC_DI_DONG}/dang-nhap`} replace />;
  // Mật khẩu tạm / chưa giao nơi làm việc: bản máy tính có màn xử lý riêng — chuyển sang đó.
  if (user.mustChangePassword) return <Navigate to="/" replace />;
  return (
    <Routes>
      <Route path="chi-nhanh" element={<ChonChiNhanhDiDong />} />
      <Route path="" element={<CanChiNhanh><TrangChu /></CanChiNhanh>} />
      <Route path="toi" element={<CanChiNhanh><ToiDiDong /></CanChiNhanh>} />
      <Route path="sap-het-han" element={<Navigate to={`${GOC_DI_DONG}/xem-ton?loc=sap-het`} replace />} />
      <Route path="xem-ton" element={<CanChiNhanh><CanQuyenO ma="xem-ton"><TonHoacChiTiet /></CanQuyenO></CanChiNhanh>} />
      <Route path="dieu-chuyen" element={<CanChiNhanh><CanQuyenO ma="dieu-chuyen"><DieuChuyenDiDong /></CanQuyenO></CanChiNhanh>} />
      <Route path="dieu-chuyen/nhan/:id" element={<CanChiNhanh><CanQuyenO ma="dieu-chuyen"><NhanHangDiDong /></CanQuyenO></CanChiNhanh>} />
      {/* [2026-12-30 04:10 PM kiennt] NT-HT-007 — màn 3a lập phiếu (quyền tự kiểm theo KHO01 / KHO04); đường dẫn đề nghị cũ chuyển sang 3a chọn sẵn Xin hàng về (đóng góp) */}
      <Route path="dieu-chuyen/tao" element={<CanChiNhanh><LapPhieuDiDong /></CanChiNhanh>} />
      <Route path="dieu-chuyen/de-nghi-moi" element={<Navigate to="../dieu-chuyen/tao?kieu=ve" replace />} />
      <Route path="dieu-chuyen/xin-hang" element={<CanChiNhanh><XinHangDiDong /></CanChiNhanh>} />
      <Route path="dieu-chuyen/xuat/:id" element={<CanChiNhanh><CanQuyenO ma="dieu-chuyen"><DaXuatDiDong /></CanQuyenO></CanChiNhanh>} />
      <Route path="dieu-chuyen/de-nghi/:id" element={<CanChiNhanh><CanQuyenO ma="dieu-chuyen"><DeNghiChiTietDiDong /></CanQuyenO></CanChiNhanh>} />
      <Route path="gia-ban" element={<CanChiNhanh><CanQuyenO ma="gia-ban"><GiaBanDiDong /></CanQuyenO></CanChiNhanh>} />
      <Route path="nhap-mua" element={<CanChiNhanh><CanQuyenO ma="nhap-mua"><NhapMuaDanhSach /></CanQuyenO></CanChiNhanh>} />
      <Route path="nhap-mua/moi" element={<CanChiNhanh><CanQuyenO ma="nhap-mua"><NhapMuaMoi /></CanQuyenO></CanChiNhanh>} />
      <Route path="nhap-mua/:id" element={<CanChiNhanh><CanQuyenO ma="nhap-mua"><NhapMuaChiTiet /></CanQuyenO></CanChiNhanh>} />
      <Route path="nhap-mua/:id/sua" element={<CanChiNhanh><CanQuyenO ma="nhap-mua"><NhapMuaSua /></CanQuyenO></CanChiNhanh>} />
      <Route path="ctkm" element={<CanChiNhanh><CanQuyenO ma="ctkm"><CtkmDanhSach /></CanQuyenO></CanChiNhanh>} />
      <Route path="ctkm/moi" element={<CanChiNhanh><CanQuyenO ma="ctkm"><CtkmMoi /></CanQuyenO></CanChiNhanh>} />
      <Route path="ctkm/xem/:key" element={<CanChiNhanh><CanQuyenO ma="ctkm"><CtkmXem /></CanQuyenO></CanChiNhanh>} />
      <Route path="ctkm/nhap/:id" element={<CanChiNhanh><CanQuyenO ma="ctkm"><CtkmXemNhap /></CanQuyenO></CanChiNhanh>} />
      <Route path="ctkm/nhap/:id/sua" element={<CanChiNhanh><CanQuyenO ma="ctkm"><CtkmSua /></CanQuyenO></CanChiNhanh>} />
      <Route path="kiem-ke" element={<CanChiNhanh><CanQuyenO ma="kiem-ke"><KiemKeDanhSach /></CanQuyenO></CanChiNhanh>} />
      <Route path="kiem-ke/da-kiem/:ma" element={<CanChiNhanh><CanQuyenO ma="kiem-ke"><KiemKeDaKiem /></CanQuyenO></CanChiNhanh>} />
      <Route path="kiem-ke/:ma/*" element={<CanChiNhanh><CanQuyenO ma="kiem-ke"><KiemKeNhiemVu /></CanQuyenO></CanChiNhanh>} />
      <Route path=":ma" element={<CanChiNhanh><ManDiDong /></CanChiNhanh>} />
      <Route path="*" element={<ManChiMayTinh />} />
    </Routes>
  );
}

/** /m/xem-ton: danh sách tồn; có ?ma= là chi tiết một mã. */
function TonHoacChiTiet() {
  const [tham] = useSearchParams();
  return tham.get('ma') ? <XemTonDiDong /> : <TonKhoDiDong />;
}

/** Chưa chọn chi nhánh làm việc ⇒ chọn trước (phiếu lập trên điện thoại tự điền chi nhánh này). */
function CanChiNhanh({ children }: { children: JSX.Element }) {
  const cn = useWorkBranch();
  if (!cn) return <Navigate to={`${GOC_DI_DONG}/chi-nhanh`} replace />;
  return children;
}

/** Màn điện thoại của một ô: mở khi người dùng thấy được ô đó (cùng quyền màn × nút), không thì báo không có quyền. */
function CanQuyenO({ ma, children }: { ma: MaO; children: JSX.Element }) {
  const t = useChuDiDong();
  const { can } = useAuth();
  if (oDuocThay(can).some((x) => x.ma === ma)) return children;
  return (
    <div className="dd-trang">
      <main className="dd-than dd-giua">
        <p className="dd-bao">{t('didong:cc.khong_quyen')}</p>
        <Link className="dd-nut dd-nut-phu" to={GOC_DI_DONG}>{t('didong:cc.ve_trang_chu')}</Link>
      </main>
    </div>
  );
}

function ChonChiNhanhDiDong() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const { user, logout } = useAuth();
  const dangLam = useWorkBranch();
  const { ds, dangTai } = useChiNhanhCuaToi();
  const chon = (code: string) => { workBranch.set(code); nav(GOC_DI_DONG, { replace: true }); };
  return (
    <div className="dd-trang">
      <header className="dd-cn-dau">
        {dangLam && <Link to={GOC_DI_DONG} className="dd-ve" aria-label={t('didong:chung.quay_lai')} title={t('didong:chung.quay_lai')}><HinhVe k="ve" net={2.2} /></Link>}
        <div>
          <span>{t('didong:cn.xin_chao', { ten: user?.fullName ?? '' })}</span>
          <h1>{t('didong:cn.tieu_de')}</h1>
        </div>
      </header>
      <main className="dd-than dd-cn-than">
        {dangTai && <div className="dd-tai">{t('didong:cn.dang_tai')}</div>}
        {!dangTai && !ds.length && <div className="dd-bao">{t('didong:cn.khong_co')}</div>}
        <ul className="dd-ds">
          {ds.map((b) => (
            <li key={b.code}>
              <button type="button" className={b.code === dangLam ? 'dd-cn dd-cn-chon' : 'dd-cn'} onClick={() => chon(b.code)} aria-pressed={b.code === dangLam}>
                <span className="dd-cn-hinh"><HinhVe k={/^kho\b/i.test(b.name) ? 'xem-ton' : 'cua-hang'} /></span>
                <span className="dd-ten"><b>{b.name}</b><span>{b.code}</span></span>
                {b.code === dangLam && <HinhVe k="tich" co={20} net={2.4} />}
              </button>
            </li>
          ))}
        </ul>
      </main>
      <footer className="dd-cn-chan"><button type="button" onClick={logout}>{t('didong:cn.dang_xuat')}</button></footer>
    </div>
  );
}

/** Ô của trang chủ. GĐ1: màn điện thoại chưa có ⇒ mở màn máy tính gốc. Không có quyền ⇒ báo, không mở. */
function ManDiDong() {
  const t = useChuDiDong();
  const { can } = useAuth();
  const { ma } = useParams<{ ma: MaO }>();
  const o = O_TRANG_CHU.find((x) => x.ma === ma);
  if (!o) return <ManChiMayTinh />;
  const duoc = oDuocThay(can).some((x) => x.ma === o.ma);
  const mayTinh = duongDanMayTinh(o, can);
  return (
    <div className="dd-trang">
      <main className="dd-than dd-giua">
        {duoc ? (
          <>
            <h1>{t('didong:cc.dang_lam_tieu_de', { ten: t(`didong:${o.ten}`) })}</h1>
            <p>{t('didong:cc.dang_lam_mo_ta')}</p>
            {mayTinh && <a className="dd-nut" href={mayTinh}>{t('didong:cc.mo_ban_may_tinh')}</a>}
          </>
        ) : <p className="dd-bao">{t('didong:cc.khong_quyen')}</p>}
        <Link className="dd-nut dd-nut-phu" to={GOC_DI_DONG}>{t('didong:cc.ve_trang_chu')}</Link>
      </main>
    </div>
  );
}

function ManChiMayTinh() {
  const t = useChuDiDong();
  return (
    <div className="dd-trang">
      <main className="dd-than dd-giua">
        <h1>{t('didong:cc.chi_may_tinh_tieu_de')}</h1>
        <p>{t('didong:cc.chi_may_tinh_mo_ta')}</p>
        <Link className="dd-nut" to={GOC_DI_DONG}>{t('didong:cc.ve_trang_chu')}</Link>
      </main>
    </div>
  );
}
