/** Nhân sự (PHASE-044) — phần máy chủ. Mọi action khai ở đây VÀ trong bizcity.module.json (`actions`). */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): đăng ký action B1 (đóng góp)
// [2026-12-09 11:15 AM khanhtd] PHASE-044 — B2 (S044-4): đăng ký action bảng lương (đóng góp)
// [2026-12-12 11:05 AM khanhtd] PHASE-044 — B6 (S044-8): đăng ký action ca, bảng công, đơn từ (đóng góp)
// [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03 / G07: đăng ký action đổi số tài khoản, tạm ứng nhiều người (đóng góp)
import { defineModule } from '@bizcity/module-sdk';
import manifest from '../bizcity.module.json' with { type: 'json' };
// [2026-12-17 09:30 AM khanhtd] PHASE-044 — G15: đăng ký action báo cáo bảng trích bảo hiểm, người phụ thuộc (đóng góp)
// [2026-12-18 09:58 AM khanhtd] PHASE-044 — G24 / NT-NS-010: action báo cáo chi phí nhân sự / doanh thu (đóng góp)
import baoCaoChiPhiNhanSu from './actions/bao-cao-chi-phi-nhan-su.js';
import baoCaoNguoiPhuThuoc from './actions/bao-cao-nguoi-phu-thuoc.js';
import baoCaoBangKe20 from './actions/bao-cao-bang-ke-20.js';
import baoCaoBienDongLuong from './actions/bao-cao-bien-dong-luong.js';
import baoCaoQuyLuong from './actions/bao-cao-quy-luong.js';
import baoCaoTrichBh from './actions/bao-cao-trich-bh.js';
import bangCongChot from './actions/bang-cong-chot.js';
import bangCongGet from './actions/bang-cong-get.js';
import bangCongHuy from './actions/bang-cong-huy.js';
import bangCongLap from './actions/bang-cong-lap.js';
import bangCongList from './actions/bang-cong-list.js';
import bangCongMoLai from './actions/bang-cong-mo-lai.js';
import bangCongNgay from './actions/bang-cong-ngay.js';
import bangCongLayPos from './actions/bang-cong-lay-pos.js';
import nhanVienTaiKhoanWp from './actions/nhan-vien-tai-khoan-wp.js';
import nhanVienTaiKhoanWpGet from './actions/nhan-vien-tai-khoan-wp-get.js';
import taiKhoanWpYeuCau from './actions/tai-khoan-wp-yeu-cau.js';
import taiKhoanWpKetQua from './actions/tai-khoan-wp-ket-qua.js';
import bangCongSua from './actions/bang-cong-sua.js';
import bangLuongBoGhiSo from './actions/bang-luong-bo-ghi-so.js';
import bangLuongDuyet from './actions/bang-luong-duyet.js';
import bangLuongGet from './actions/bang-luong-get.js';
import bangLuongGhiSo from './actions/bang-luong-ghi-so.js';
import bangLuongGuiDuyet from './actions/bang-luong-gui-duyet.js';
import bangLuongHuy from './actions/bang-luong-huy.js';
import bangLuongLap from './actions/bang-luong-lap.js';
import bangLuongList from './actions/bang-luong-list.js';
import bangLuongTinh from './actions/bang-luong-tinh.js';
import bangLuongTraLai from './actions/bang-luong-tra-lai.js';
import caList from './actions/ca-list.js';
import caSave from './actions/ca-save.js';
import caiDatGet from './actions/cai-dat-get.js';
import chiLuongConPhaiChi from './actions/chi-luong-con-phai-chi.js';
import chiLuongDoiChieu from './actions/chi-luong-doi-chieu.js';
import chiLuongHuy from './actions/chi-luong-huy.js';
import chiLuongList from './actions/chi-luong-list.js';
import chiLuongNop from './actions/chi-luong-nop.js';
import chiLuongTamUng from './actions/chi-luong-tam-ung.js';
import danhMucGet from './actions/danh-muc-get.js';
import donViBhxhList from './actions/don-vi-bhxh-list.js';
import donViBhxhSave from './actions/don-vi-bhxh-save.js';
import nopBhPhaiNop from './actions/nop-bh-phai-nop.js';
import nopBhNop from './actions/nop-bh-nop.js';
import nopBhList from './actions/nop-bh-list.js';
import nopBhXem from './actions/nop-bh-xem.js';
import nopBhHuy from './actions/nop-bh-huy.js';
import nopBhD02 from './actions/nop-bh-d02.js';
import chiLuongTamUngNhieu from './actions/chi-luong-tam-ung-nhieu.js';
import soTaiKhoanDuyet from './actions/so-tai-khoan-duyet.js';
import soTaiKhoanHuy from './actions/so-tai-khoan-huy.js';
import soTaiKhoanList from './actions/so-tai-khoan-list.js';
import soTaiKhoanTuChoi from './actions/so-tai-khoan-tu-choi.js';
// [2026-12-16 03:19 PM khanhtd] PHASE-044 — G04 / G05: action đơn vị BHXH, nộp BH theo đơn vị, D02-LT (đóng góp)
// [2026-12-16 01:56 PM khanhtd] PHASE-044 — G02: action lệnh chi lương; bỏ chi lương trực tiếp (nhan-su.chi-luong.chi) (đóng góp)
import lenhChiGoiY from './actions/lenh-chi-goi-y.js';
import lenhChiLap from './actions/lenh-chi-lap.js';
import lenhChiSua from './actions/lenh-chi-sua.js';
import lenhChiList from './actions/lenh-chi-list.js';
import lenhChiXem from './actions/lenh-chi-xem.js';
import lenhChiGuiDuyet from './actions/lenh-chi-gui-duyet.js';
import lenhChiDuyet from './actions/lenh-chi-duyet.js';
import lenhChiTraLai from './actions/lenh-chi-tra-lai.js';
import lenhChiHuy from './actions/lenh-chi-huy.js';
// [2026-12-17 02:17 PM khanhtd] PHASE-044 — G13 / NT-NS-004: ngân hàng trả về lệnh chi, danh sách lương treo (đóng góp)
import lenhChiTraVe from './actions/lenh-chi-tra-ve.js';
import luongTreoList from './actions/luong-treo-list.js';
// [2026-12-17 02:42 PM khanhtd] PHASE-044 — G11 / NT-NS-005: đối chiếu C12-TS (đóng góp)
import c12Xem from './actions/c12-xem.js';
import c12Luu from './actions/c12-luu.js';
import c12ChapNhan from './actions/c12-chap-nhan.js';
// [2026-12-17 03:04 PM khanhtd] PHASE-044 — G12 / NT-NS-006: trợ cấp BHXH trả thay lương (đóng góp)
import traThayList from './actions/tra-thay-list.js';
import traThayLuu from './actions/tra-thay-luu.js';
import traThayHuy from './actions/tra-thay-huy.js';
import traThayDoiChieu from './actions/tra-thay-doi-chieu.js';
import lenhChiDaChuyen from './actions/lenh-chi-da-chuyen.js';
// [2026-12-24 10:30 AM khanhtd] PHASE-044 — B12 / NT-NS-018: chấm công POS (đóng góp)
import chamCongPosNhan from './actions/cham-cong-pos-nhan.js';
import chamCongPosList from './actions/cham-cong-pos-list.js';
import chamCongPosGhep from './actions/cham-cong-pos-ghep.js';
import donTuDuyet from './actions/don-tu-duyet.js';
import donTuHuy from './actions/don-tu-huy.js';
import donTuLap from './actions/don-tu-lap.js';
import donTuList from './actions/don-tu-list.js';
import donTuTuChoi from './actions/don-tu-tu-choi.js';
import nghiBuQuy from './actions/nghi-bu-quy.js';
import hopDongDuyet from './actions/hop-dong-duyet.js';
import hopDongHuy from './actions/hop-dong-huy.js';
import hopDongList from './actions/hop-dong-list.js';
import hopDongSave from './actions/hop-dong-save.js';
import nangSuatBoDuyet from './actions/nang-suat-bo-duyet.js';
import nangSuatDuyet from './actions/nang-suat-duyet.js';
import nangSuatGet from './actions/nang-suat-get.js';
import nangSuatHuy from './actions/nang-suat-huy.js';
import nangSuatLap from './actions/nang-suat-lap.js';
import nangSuatList from './actions/nang-suat-list.js';
import nangSuatSua from './actions/nang-suat-sua.js';
import nghiViecBanGiao from './actions/nghi-viec-ban-giao.js';
import nghiViecDong from './actions/nghi-viec-dong.js';
import nghiViecDuyet from './actions/nghi-viec-duyet.js';
import nghiViecGet from './actions/nghi-viec-get.js';
import nghiViecHuy from './actions/nghi-viec-huy.js';
import nghiViecLap from './actions/nghi-viec-lap.js';
import nghiViecList from './actions/nghi-viec-list.js';
import nghiViecQuyetToanBoGhiSo from './actions/nghi-viec-quyet-toan-bo-ghi-so.js';
import nghiViecQuyetToanDuyet from './actions/nghi-viec-quyet-toan-duyet.js';
import nghiViecQuyetToanGhiSo from './actions/nghi-viec-quyet-toan-ghi-so.js';
import nghiViecQuyetToanGuiDuyet from './actions/nghi-viec-quyet-toan-gui-duyet.js';
import nghiViecQuyetToanHuy from './actions/nghi-viec-quyet-toan-huy.js';
import nghiViecQuyetToanLap from './actions/nghi-viec-quyet-toan-lap.js';
import nghiViecQuyetToanTinh from './actions/nghi-viec-quyet-toan-tinh.js';
import nghiViecQuyetToanTraLai from './actions/nghi-viec-quyet-toan-tra-lai.js';
import nghiViecSua from './actions/nghi-viec-sua.js';
import nhanVienGet from './actions/nhan-vien-get.js';
import nhanVienList from './actions/nhan-vien-list.js';
import nhanVienNgung from './actions/nhan-vien-ngung.js';
import nhanVienSave from './actions/nhan-vien-save.js';
// [2026-12-16 10:27 PM khanhtd] PHASE-044 — nhập Excel: hồ sơ, người phụ thuộc, hợp đồng, ngày công (đóng góp)
import nhapHopDong from './actions/nhap-hop-dong.js';
import nhapNgayCong from './actions/nhap-ngay-cong.js';
import nhapNguoiPhuThuoc from './actions/nhap-nguoi-phu-thuoc.js';
import nhapC12 from './actions/nhap-c12.js';
// [2026-12-22 04:50 PM khanhtd] PHASE-044 — nhập Excel bảng lương (đóng góp)
import nhapBangLuong from './actions/nhap-bang-luong.js';
import nhapTraThay from './actions/nhap-tra-thay.js';
import nhapNhanVien from './actions/nhap-nhan-vien.js';
import phepNamChot from './actions/phep-nam-chot.js';
import phepNamGet from './actions/phep-nam-get.js';
import phepNamList from './actions/phep-nam-list.js';
import phepNamMoLai from './actions/phep-nam-mo-lai.js';
import phieuPhepDuyet from './actions/phieu-phep-duyet.js';
import phieuPhepHuy from './actions/phieu-phep-huy.js';
import phieuPhepLap from './actions/phieu-phep-lap.js';
import phieuPhepList from './actions/phieu-phep-list.js';
import quyetToanBoGhiSo from './actions/quyet-toan-bo-ghi-so.js';
import quyetToanGet from './actions/quyet-toan-get.js';
import quyetToanGhiSo from './actions/quyet-toan-ghi-so.js';
import quyetToanHuy from './actions/quyet-toan-huy.js';
import quyetToanLap from './actions/quyet-toan-lap.js';
import quyetToanList from './actions/quyet-toan-list.js';
import quyetToanTinh from './actions/quyet-toan-tinh.js';
import thueNamList from './actions/thue-nam-list.js';
import thueNamSave from './actions/thue-nam-save.js';
import thueTncnBangKe from './actions/thue-tncn-bang-ke.js';
// [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08 (S044-21): tờ khai 05/KK-TNCN (đóng góp)
import toKhaiTncnHuy from './actions/to-khai-tncn-huy.js';
import toKhaiTncnNop from './actions/to-khai-tncn-nop.js';
import toKhaiTncnXem from './actions/to-khai-tncn-xem.js';
// [2026-12-18 08:23 AM khanhtd] PHASE-044 — G10 / NT-NS-007: mở / đóng khai bổ sung, đối chiếu 3335 (đóng góp)
import toKhaiTncnMoBoSung from './actions/to-khai-tncn-mo-bo-sung.js';
import toKhaiTncnDongBoSung from './actions/to-khai-tncn-dong-bo-sung.js';
import toKhaiTncnDoiChieu from './actions/to-khai-tncn-doi-chieu.js';
// [2026-12-18 09:06 PM khanhtd] PHASE-044 — G18 / NT-NS-012: tờ khai quyết toán năm 05/QTT-TNCN (đóng góp)
import toKhaiQttXem from './actions/to-khai-qtt-xem.js';
import toKhaiQttNop from './actions/to-khai-qtt-nop.js';
import toKhaiQttPhuLuc from './actions/to-khai-qtt-phu-luc.js';
// [2026-12-18 08:45 AM khanhtd] PHASE-044 — G16 / NT-NS-008: chứng từ khấu trừ thuế TNCN (đóng góp)
import chungTuKtList from './actions/chung-tu-kt-list.js';
import chungTuKtLap from './actions/chung-tu-kt-lap.js';
import chungTuKtHuy from './actions/chung-tu-kt-huy.js';
// [2026-12-18 12:09 PM khanhtd] PHASE-044 — G21 / NT-NS-011: bảng chi cộng tác viên (đóng góp)
import chiCtvBoGhiSo from './actions/chi-ctv-bo-ghi-so.js';
import chiCtvDuyet from './actions/chi-ctv-duyet.js';
import chiCtvGet from './actions/chi-ctv-get.js';
import chiCtvGhiSo from './actions/chi-ctv-ghi-so.js';
import chiCtvGuiDuyet from './actions/chi-ctv-gui-duyet.js';
import chiCtvHuy from './actions/chi-ctv-huy.js';
import chiCtvLap from './actions/chi-ctv-lap.js';
import chiCtvList from './actions/chi-ctv-list.js';
import chiCtvTinh from './actions/chi-ctv-tinh.js';
import chiCtvTraLai from './actions/chi-ctv-tra-lai.js';
import thuongBoGhiSo from './actions/thuong-bo-ghi-so.js';
import thuongDuyet from './actions/thuong-duyet.js';
import thuongGet from './actions/thuong-get.js';
import thuongGhiSo from './actions/thuong-ghi-so.js';
import thuongGuiDuyet from './actions/thuong-gui-duyet.js';
import thuongHuy from './actions/thuong-huy.js';
import thuongLap from './actions/thuong-lap.js';
import thuongList from './actions/thuong-list.js';
import thuongTinh from './actions/thuong-tinh.js';
import thuongTraLai from './actions/thuong-tra-lai.js';
import trichTruocGoiY from './actions/trich-truoc-goi-y.js';
import trichTruocHuy from './actions/trich-truoc-huy.js';
import trichTruocLap from './actions/trich-truoc-lap.js';
import trichTruocList from './actions/trich-truoc-list.js';
// [2026-12-17 11:40 AM khanhtd] PHASE-044 — G14 / NT-NS-002: danh mục vùng lương, đợt trả lương, việc cần làm, thông báo hằng ngày (đóng góp)
import dotTraLuongList from './actions/dot-tra-luong-list.js';
import dotTraLuongSave from './actions/dot-tra-luong-save.js';
import viecCanLam from './actions/viec-can-lam.js';
import vungLuongList from './actions/vung-luong-list.js';
import vungLuongSave from './actions/vung-luong-save.js';
// [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: chức vụ, chức vụ / nơi làm việc / tài khoản của hồ sơ (đóng góp)
import chucVuDongBo from './actions/chuc-vu-dong-bo.js';
import chucVuList from './actions/chuc-vu-list.js';
import chucVuSave from './actions/chuc-vu-save.js';
import nhanVienQuyen from './actions/nhan-vien-quyen.js';
import nhanVienTaiKhoan from './actions/nhan-vien-tai-khoan.js';
import nhanVienKhoaTaiKhoan from './actions/nhan-vien-khoa-tai-khoan.js'; // [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017 (đóng góp)
import nhacHanDaily from './subscribers/nhac-han-daily.js';

export default defineModule({
  manifest,
  actions: [
    baoCaoChiPhiNhanSu,
    baoCaoNguoiPhuThuoc, baoCaoBangKe20,
    baoCaoBienDongLuong,
    baoCaoQuyLuong,
    baoCaoTrichBh,
    bangCongChot,
    bangCongGet,
    bangCongHuy,
    bangCongLap,
    bangCongList,
    bangCongMoLai,
    bangCongNgay,
    bangCongLayPos,
    nhanVienTaiKhoanWp,
    nhanVienTaiKhoanWpGet,
    taiKhoanWpYeuCau,
    taiKhoanWpKetQua,
    bangCongSua,
    bangLuongBoGhiSo,
    bangLuongDuyet,
    bangLuongGet,
    bangLuongGhiSo,
    bangLuongGuiDuyet,
    bangLuongHuy,
    bangLuongLap,
    bangLuongList,
    bangLuongTinh,
    bangLuongTraLai,
    caList,
    chamCongPosNhan, chamCongPosList, chamCongPosGhep,
    caSave,
    caiDatGet,
    chiLuongConPhaiChi,
    chiLuongDoiChieu,
    chiLuongHuy,
    chiLuongList,
    chiLuongNop,
    chiLuongTamUng,
    danhMucGet,
    chiLuongTamUngNhieu, soTaiKhoanDuyet, soTaiKhoanHuy, soTaiKhoanList, soTaiKhoanTuChoi,
    donViBhxhList, donViBhxhSave, nopBhPhaiNop, nopBhNop, nopBhList, nopBhXem, nopBhHuy, nopBhD02,
    lenhChiGoiY, lenhChiLap, lenhChiSua, lenhChiList, lenhChiXem, lenhChiGuiDuyet, lenhChiDuyet, lenhChiTraLai, lenhChiHuy, lenhChiDaChuyen, lenhChiTraVe, luongTreoList,
    c12Xem, c12Luu, c12ChapNhan, traThayList, traThayLuu, traThayHuy, traThayDoiChieu,
    donTuDuyet,
    donTuHuy,
    donTuLap,
    donTuList,
    donTuTuChoi,
    nghiBuQuy,
    hopDongDuyet,
    hopDongHuy,
    hopDongList,
    hopDongSave,
    nangSuatBoDuyet,
    nangSuatDuyet,
    nangSuatGet,
    nangSuatHuy,
    nangSuatLap,
    nangSuatList,
    nangSuatSua,
    nghiViecBanGiao,
    nghiViecDong,
    nghiViecDuyet,
    nghiViecGet,
    nghiViecHuy,
    nghiViecLap,
    nghiViecList,
    nghiViecQuyetToanBoGhiSo,
    nghiViecQuyetToanDuyet,
    nghiViecQuyetToanGhiSo,
    nghiViecQuyetToanGuiDuyet,
    nghiViecQuyetToanHuy,
    nghiViecQuyetToanLap,
    nghiViecQuyetToanTinh,
    nghiViecQuyetToanTraLai,
    nghiViecSua,
    nhanVienGet,
    nhanVienList,
    nhanVienNgung,
    nhanVienSave,
    nhapHopDong, nhapNgayCong, nhapNguoiPhuThuoc, nhapNhanVien, nhapC12, nhapTraThay, nhapBangLuong,
    phepNamChot,
    phepNamGet,
    phepNamList,
    phepNamMoLai,
    phieuPhepDuyet,
    phieuPhepHuy,
    phieuPhepLap,
    phieuPhepList,
    quyetToanBoGhiSo,
    quyetToanGet,
    quyetToanGhiSo,
    quyetToanHuy,
    quyetToanLap,
    quyetToanList,
    quyetToanTinh,
    thueNamList,
    thueNamSave,
    thueTncnBangKe,
    toKhaiTncnXem,
    toKhaiTncnNop,
    toKhaiTncnHuy,
    toKhaiTncnMoBoSung, toKhaiTncnDongBoSung, toKhaiTncnDoiChieu,
    toKhaiQttXem, toKhaiQttNop, toKhaiQttPhuLuc,
    chungTuKtList, chungTuKtLap, chungTuKtHuy,
    chiCtvBoGhiSo,
    chiCtvDuyet,
    chiCtvGet,
    chiCtvGhiSo,
    chiCtvGuiDuyet,
    chiCtvHuy,
    chiCtvLap,
    chiCtvList,
    chiCtvTinh,
    chiCtvTraLai,
    thuongBoGhiSo,
    thuongDuyet,
    thuongGet,
    thuongGhiSo,
    thuongGuiDuyet,
    thuongHuy,
    thuongLap,
    thuongList,
    thuongTinh,
    thuongTraLai,
    trichTruocGoiY,
    trichTruocHuy,
    trichTruocLap,
    trichTruocList,
    dotTraLuongList,
    dotTraLuongSave,
    viecCanLam,
    vungLuongList,
    vungLuongSave,
    chucVuDongBo,
    chucVuList,
    chucVuSave,
    nhanVienQuyen,
    nhanVienTaiKhoan,
    nhanVienKhoaTaiKhoan,
  ],
  subscribers: [nhacHanDaily],
});
