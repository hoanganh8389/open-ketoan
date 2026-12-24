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
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { useWorkBranch, workBranch } from '@/lib/workBranch';
import { useBranches } from '@/components/filters';
import { useMyBranches } from '@/components/ChiNhanhLamViec';
import { HelpDrawer } from '@/components/HelpDrawer';
import { DangNhapDiDong } from './DangNhapDiDong';
import { CaiDatDiDong } from './CaiDatDiDong';
import { GOC_DI_DONG, O_TRANG_CHU, duongDanMayTinh, ganApp, oDuocThay, useChuDiDong, type MaO } from './khung';
import { useCaiApp } from './caiApp';
// [2026-12-24 11:35 AM kiennt] NT-HT-007 — GĐ2: ô Xem tồn mở màn điện thoại /m/xem-ton (cùng điều kiện quyền với ô) (đóng góp)
import { XemTonDiDong } from './XemTonDiDong';
// [2026-12-24 12:55 PM kiennt] NT-HT-007 — GĐ3: màn Điều chuyển (chờ nhận / nhận hàng / đề nghị) (đóng góp)
import { DeNghiMoiDiDong, DieuChuyenDiDong, NhanHangDiDong } from './DieuChuyenDiDong';
// [2026-12-24 01:30 PM kiennt] NT-HT-007 — GĐ3: màn Giá bán (đóng góp)
import { GiaBanDiDong } from './GiaBanDiDong';
// [2026-12-24 12:35 PM kiennt] NT-HT-007 — GĐ3: Bản máy tính = nhớ không tự chuyển; mở lại /m = bỏ nhớ (đóng góp)
import { nhoBanMayTinh } from './tuChuyen';
// [2026-12-24 11:45 AM kiennt] NT-HT-007 — GĐ3: màn Nhập mua (đóng góp)
import { NhapMuaDiDong } from './NhapMuaDiDong';
// [2026-12-24 12:20 PM kiennt] NT-HT-007 — GĐ3: màn CTKM (danh sách của shop + tạo mới 4 bước) (đóng góp)
import { CtkmDiDong, CtkmMoiDiDong } from './CtkmDiDong';
import './di-dong.css';

export function DiDongApp() {
  useEffect(() => { nhoBanMayTinh(false); return ganApp(); }, []);
  return (
    <div className="dd-app">
      <MatMang />
      <Routes>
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
  return mat ? <div className="dd-mat-mang" role="status">{t('didong:mang.mat')}</div> : null;
}

function CanDangNhap() {
  const t = useChuDiDong();
  const { user, loading } = useAuth();
  // Như AppLayout: khung lưu chi nhánh làm việc theo đơn vị × người dùng.
  workBranch.setScope(user ? `${user.tenant.id}:${user.id}` : '');
  if (loading) return <div className="dd-tai">{t('didong:dang_tai')}</div>;
  if (!user) return <Navigate to={`${GOC_DI_DONG}/dang-nhap`} replace />;
  // Mật khẩu tạm / chưa giao nơi làm việc: bản máy tính có màn xử lý riêng — chuyển sang đó.
  if (user.mustChangePassword) return <Navigate to="/" replace />;
  return (
    <Routes>
      <Route path="chi-nhanh" element={<ChonChiNhanhDiDong />} />
      <Route path="" element={<CanChiNhanh><TrangChu /></CanChiNhanh>} />
      <Route path="xem-ton" element={<CanChiNhanh><CanQuyenO ma="xem-ton"><XemTonDiDong /></CanQuyenO></CanChiNhanh>} />
      <Route path="dieu-chuyen" element={<CanChiNhanh><CanQuyenO ma="dieu-chuyen"><DieuChuyenDiDong /></CanQuyenO></CanChiNhanh>} />
      <Route path="dieu-chuyen/nhan/:id" element={<CanChiNhanh><CanQuyenO ma="dieu-chuyen"><NhanHangDiDong /></CanQuyenO></CanChiNhanh>} />
      <Route path="dieu-chuyen/de-nghi-moi" element={<CanChiNhanh><CanQuyenO ma="dieu-chuyen"><DeNghiMoiDiDong /></CanQuyenO></CanChiNhanh>} />
      <Route path="gia-ban" element={<CanChiNhanh><CanQuyenO ma="gia-ban"><GiaBanDiDong /></CanQuyenO></CanChiNhanh>} />
      <Route path="nhap-mua" element={<CanChiNhanh><CanQuyenO ma="nhap-mua"><NhapMuaDiDong /></CanQuyenO></CanChiNhanh>} />
      <Route path="ctkm" element={<CanChiNhanh><CanQuyenO ma="ctkm"><CtkmDiDong /></CanQuyenO></CanChiNhanh>} />
      <Route path="ctkm/moi" element={<CanChiNhanh><CanQuyenO ma="ctkm"><CtkmMoiDiDong /></CanQuyenO></CanChiNhanh>} />
      <Route path=":ma" element={<CanChiNhanh><ManDiDong /></CanChiNhanh>} />
      <Route path="*" element={<ManChiMayTinh />} />
    </Routes>
  );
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

/** Chi nhánh được làm việc: gán tại chi nhánh thì chỉ các chi nhánh đó, không giới hạn thì mọi chi nhánh đang dùng. */
function useChiNhanhCuaToi() {
  const all = useBranches();
  const mine = useMyBranches();
  const ds = (all.data ?? []).filter((b) => b.isActive && (!mine || mine.includes(b.code)));
  return { ds, dangTai: all.isLoading };
}

function ChonChiNhanhDiDong() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const { logout } = useAuth();
  const dangLam = useWorkBranch();
  const { ds, dangTai } = useChiNhanhCuaToi();
  const chon = (code: string) => { workBranch.set(code); nav(GOC_DI_DONG, { replace: true }); };
  return (
    <div className="dd-trang">
      <header className="dd-dau">
        <h1>{t('didong:cn.tieu_de')}</h1>
        <p>{t('didong:cn.mo_ta')}</p>
      </header>
      <main className="dd-than">
        {dangTai && <div className="dd-tai">{t('didong:cn.dang_tai')}</div>}
        {!dangTai && !ds.length && <div className="dd-bao">{t('didong:cn.khong_co')}</div>}
        <ul className="dd-ds-cn">
          {ds.map((b) => (
            <li key={b.code}>
              <button type="button" className={b.code === dangLam ? 'dd-cn dd-cn-chon' : 'dd-cn'} onClick={() => chon(b.code)} aria-pressed={b.code === dangLam}>
                <span className="dd-cn-ma">{b.code}</span>
                <span className="dd-cn-ten">{b.name}</span>
                {b.code === dangLam && <span className="dd-the">{t('didong:cn.dang_chon')}</span>}
              </button>
            </li>
          ))}
        </ul>
      </main>
      <footer className="dd-chan">
        <button type="button" className="dd-nut dd-nut-phu" onClick={logout}>{t('didong:cn.dang_xuat')}</button>
      </footer>
    </div>
  );
}

function TrangChu() {
  const t = useChuDiDong();
  const { user, can, logout } = useAuth();
  const cn = useWorkBranch();
  const { ds } = useChiNhanhCuaToi();
  const tenCn = ds.find((b) => b.code === cn)?.name ?? '';
  const o = oDuocThay(can);
  const [huongDan, setHuongDan] = useState(false);
  return (
    <div className="dd-trang">
      <header className="dd-dau dd-dau-chinh">
        <div className="dd-dau-hang">
          <div className="dd-dau-cn">
            <span className="dd-nhan">{t('didong:tc.chi_nhanh')}</span>
            <b>{cn}{tenCn ? ` · ${tenCn}` : ''}</b>
          </div>
          <Link to={`${GOC_DI_DONG}/chi-nhanh`} className="dd-nut-nho" title={t('didong:tc.doi_tip')}>{t('didong:tc.doi')}</Link>
        </div>
        <span className="dd-nguoi">{user?.fullName} · {user?.tenant.name}</span>
      </header>
      <main className="dd-than">
        <CaiApp />
        {o.length ? (
          <ul className="dd-o-ds">
            {o.map((x) => (
              <li key={x.ma}>
                <Link to={`${GOC_DI_DONG}/${x.ma}`} className={`dd-o dd-o-${x.ma}`}>
                  <b>{t(`didong:${x.ten}`)}</b>
                  <span>{t(`didong:${x.moTa}`)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <div className="dd-bao">{t('didong:tc.khong_o_nao')}</div>}
      </main>
      <footer className="dd-chan dd-chan-ngang">
        <button type="button" className="dd-nut-nho" onClick={() => setHuongDan(true)}>{t('didong:tc.huong_dan')}</button>
        <a href="/" className="dd-nut-nho" title={t('didong:tc.ban_may_tinh_tip')} onClick={() => nhoBanMayTinh(true)}>{t('didong:tc.ban_may_tinh')}</a>
        <button type="button" className="dd-nut-nho" onClick={logout}>{t('didong:tc.dang_xuat')}</button>
      </footer>
      {huongDan && <HelpDrawer guideKey="di-dong" onClose={() => setHuongDan(false)} />}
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
        <span>{cai.ios ? t('didong:tc.cai_ios') : t('didong:tc.cai_dat_mo_ta')}</span>
      </div>
      <div className="dd-cai-nut">
        {cai.coNut && <button type="button" className="dd-nut" onClick={cai.cai}>{t('didong:tc.cai_nut')}</button>}
        <button type="button" className="dd-nut-nho" onClick={cai.dong}>{t('didong:tc.dong')}</button>
      </div>
    </section>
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
