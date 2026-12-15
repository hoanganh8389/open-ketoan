/**
 * Màn hình của phân hệ Mua hàng. Đường dẫn là duy nhất trong cả phần mềm: menu phân hệ khác trỏ tới cũng mở đúng màn này.
 * Thêm màn: import + một <Route> ở đây, mục menu ở menu.ts cùng thư mục.
 */
import { Navigate, Route, useLocation, useParams } from 'react-router-dom';
import { VungChuan } from '@/components/khung';
import { HieuNghiepVuPage } from './HieuNghiepVuPage';
import { TongQuanMuaPage } from './tong-quan/TongQuanMuaPage';
import { HoaDonThayThePage } from './hoa-don/HoaDonThayThe';
import { ChungTuPage } from './chung-tu/ChungTuPage';
import { TongHopTheoChiNhanhPage, TongHopTheoHangPage } from './tong-hop/TongHopMuaPage';
import { SoKhoTheoMatHangPage, TonKhoTheoMatHangPage } from './bao-cao-kho/BaoCaoKhoPages';
import { ChinhSachPage } from './chinh-sach/ChinhSachPage';
import { ChiTietChinhSachPage } from './chinh-sach/ChiTietChinhSachPage';
import { HanMucPage } from './han-muc/HanMucPage';
import { ThuongPage } from './thuong/ThuongPage';
import { PhanBoPage } from './phan-bo/PhanBoPage';
import { LoHanPage } from './lo-han/LoHanPage';
import { QuaTangPage } from './qua-tang/QuaTangPage';
import { NhatKyMuaPage } from './nhat-ky/NhatKyMuaPage';
import { DoiChieuDonPage } from './doi-chieu/DoiChieuDonPage';
import { DoiChieuHoaDonPage } from './doi-chieu/DoiChieuHoaDonPage';
import { CaiDatMuaPage } from './cai-dat/CaiDatMuaPage';
import { BienTheMatHangPage } from './bien-the/BienTheMatHangPage';
import { DatHangPage } from './dat-hang/DatHangPage';
import { CsdlPage } from './csdl/CsdlPage';
import { KhoiDauPage } from './khoi-dau/KhoiDauPage';
import { TonMaxPage } from './ton-max/TonMaxPage';
import { DangKyMaxPage } from './ton-max/DangKyMaxPage';
import { CongThucPage } from './ton-max/CongThucPage';
import { ChuyenShopPage } from './ton-max/ChuyenShopPage';
import { HoaDonNccPage } from './hoa-don/HoaDonNccPage';
import { HopDongChiTietPage, HopDongMuaPage } from './hop-dong/HopDongPage';
// [2026-12-11 08:30 PM Nguyễn Văn Thủy] BGM — Bảng giá mua MH38 (đóng góp)
import { BangGiaMuaPage } from './bang-gia-mua/BangGiaMuaPage';
import { CongNoHopDongPage } from './hop-dong/CongNoHopDongPage';
import { ChiNhanhHopDongPage } from './hop-dong/ChiNhanhHopDongPage';
import { SoSanhChinhSachPage } from './chinh-sach/SoSanhChinhSachPage'; // [2026-12-12 12:30 AM Nguyễn Văn Thủy] SSCS — MH39 (đóng góp)
import { ChinhSachTheoHopDongPage, DoiChieuGiaHopDongPage, RaSoatHopDongPage, ThucHienChinhSachPage, ThucHienHopDongPage } from './hop-dong/BaoCaoHopDong';

// [2026-12-15 12:35 AM Võ Hoàng] PHASE-047 S047-31 — mọi màn Mua hàng trong vùng giao diện chuẩn .uxc (như MH11): một chỗ bọc, màn không phải sửa (đóng góp)
export const muaHangRoutes = (
  <Route element={<VungChuan />}>
    {/* [2026-11-30 06:00 AM Nguyễn Văn Thủy] bỏ màn Hồ sơ nhà cung cấp (MH01) — trùng danh mục Nhà cung cấp (DM13) + báo cáo; đường dẫn cũ chuyển sang DM13 (đóng góp) */}
    <Route path="mua-hang/nha-cung-cap" element={<Navigate to="/danh-muc/nha-cung-cap" replace />} />
    <Route path="mua-hang/nha-cung-cap/:code" element={<HoSoNccCu />} />
    {/* [2026-11-19 12:00 AM Nguyễn Văn Thủy] Hợp đồng mua hàng = thẻ "Hợp đồng" của MH11 Chứng từ mua hàng (đóng góp) */}
    {/* [2026-11-20 12:00 AM Nguyễn Văn Thủy] mở thẳng màn Hợp đồng (MH29); chuyển hướng sang MH11 bị trắng trang khi mở trong thẻ (đóng góp) */}
    <Route path="mua-hang/bang-gia-mua" element={<BangGiaMuaPage />} />
    <Route path="mua-hang/hop-dong" element={<HopDongMuaPage />} />
    <Route path="mua-hang/hop-dong/chi-tiet" element={<HopDongChiTietPage />} />
    <Route path="mua-hang/cong-no-hop-dong" element={<CongNoHopDongPage />} />
    <Route path="mua-hang/thuc-hien-chinh-sach" element={<ThucHienChinhSachPage />} />
    <Route path="mua-hang/chinh-sach-theo-hop-dong" element={<ChinhSachTheoHopDongPage />} />
    <Route path="mua-hang/so-sanh-chinh-sach" element={<SoSanhChinhSachPage />} />
    <Route path="mua-hang/doi-chieu-gia-hop-dong" element={<DoiChieuGiaHopDongPage />} />
    <Route path="mua-hang/thuc-hien-hop-dong" element={<ThucHienHopDongPage />} />
    <Route path="mua-hang/ra-soat-hop-dong" element={<RaSoatHopDongPage />} />
    <Route path="mua-hang/hop-dong-chi-nhanh" element={<ChiNhanhHopDongPage />} />
    <Route path="mua-hang/dat-hang" element={<DatHangPage />} />
    <Route path="mua-hang/ton-max" element={<TonMaxPage />} />
    <Route path="mua-hang/dang-ky-max" element={<DangKyMaxPage />} />
    <Route path="mua-hang/chuyen-shop" element={<ChuyenShopPage />} />
    <Route path="mua-hang/cong-thuc" element={<CongThucPage />} />
    {/* [2026-11-03 02:10 PM Nguyễn Văn Thủy] SDTC — bỏ MH15: phân cấp đi theo Sơ đồ tổ chức (DM16) */}
    <Route path="mua-hang/phan-cap" element={<Navigate to="/danh-muc/so-do-to-chuc" replace />} />
    <Route path="mua-hang/khoi-dau" element={<KhoiDauPage />} />
    <Route path="mua-hang/tong-quan" element={<TongQuanMuaPage />} />
    {/* MH03 Chứng từ mua hàng đã gộp vào MH11 Tổng hợp mua hàng — liên kết cũ (?mo, ?moi, ?loai…) chuyển sang, giữ tham số */}
    <Route path="mua-hang/chung-tu" element={<VeTongHop />} />
    <Route path="mua-hang/hoa-don-ncc" element={<HoaDonNccPage />} />
    <Route path="mua-hang/hoa-don-thay-the" element={<HoaDonThayThePage />} />
    <Route path="mua-hang/chinh-sach" element={<ChinhSachPage />} />
    <Route path="mua-hang/chi-tiet-chinh-sach" element={<ChiTietChinhSachPage />} />
    <Route path="mua-hang/han-muc" element={<HanMucPage />} />
    <Route path="mua-hang/thuong" element={<ThuongPage />} />
    <Route path="mua-hang/phan-bo" element={<PhanBoPage />} />
    <Route path="mua-hang/lo-han" element={<LoHanPage />} />
    <Route path="mua-hang/qua-tang" element={<QuaTangPage />} />
    <Route path="mua-hang/nhat-ky" element={<NhatKyMuaPage />} />
    <Route path="mua-hang/tong-hop" element={<ChungTuPage key="tong-hop" report="tong-hop" />} />
    <Route path="mua-hang/bao-cao" element={<ChungTuPage key="bao-cao" report="bao-cao" />} />
    <Route path="mua-hang/tong-hop-chi-nhanh" element={<TongHopTheoChiNhanhPage />} />
    <Route path="mua-hang/tong-hop-nhom-hang" element={<TongHopTheoHangPage />} />
    <Route path="mua-hang/tong-hop-mat-hang" element={<ChungTuPage key="tong-hop-mat-hang" report="bao-cao" theoMa />} />
    <Route path="mua-hang/so-kho" element={<SoKhoTheoMatHangPage />} />
    <Route path="mua-hang/ton-kho" element={<TonKhoTheoMatHangPage />} />
    <Route path="mua-hang/doi-chieu" element={<DoiChieuDonPage />} />
    <Route path="mua-hang/doi-chieu-hoa-don" element={<DoiChieuHoaDonPage />} />
    <Route path="mua-hang/cai-dat" element={<CaiDatMuaPage />} />
    <Route path="mua-hang/bien-the" element={<BienTheMatHangPage />} />
    {/* [2026-11-15 12:00 AM Nguyễn Văn Thủy] bỏ MH27 ĐVT Thùng đặt hàng: mua theo thùng thì khai ĐVT ở Danh mục mặt hàng (đóng góp) */}
    <Route path="mua-hang/dvt-thung" element={<Navigate to="/danh-muc/mat-hang" replace />} />
    <Route path="mua-hang/csdl" element={<CsdlPage />} />
    <Route path="mua-hang/hieu-nghiep-vu" element={<HieuNghiepVuPage />} />
    {/* Đường dẫn cũ (màn nhập nhanh dữ liệu giả, đã bỏ) → màn chứng từ mua hàng */}
    <Route path="mua-hang/phieu-mua" element={<Navigate to="/mua-hang/tong-hop" replace />} />
    <Route path="mua-hang/tra-ncc" element={<Navigate to="/mua-hang/tong-hop" replace />} />
  </Route>
);

function VeTongHop() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: '/mua-hang/tong-hop', search }} replace />;
}

/** Đường dẫn cũ /mua-hang/nha-cung-cap/:code → danh mục Nhà cung cấp, mở sẵn hồ sơ của mã đó. */
function HoSoNccCu() {
  const { code = '' } = useParams();
  return <Navigate to={`/danh-muc/nha-cung-cap?ma=${encodeURIComponent(code)}`} replace />;
}
