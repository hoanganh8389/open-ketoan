/** Nhân sự (PHASE-044) — phần máy chủ. Mọi action khai ở đây VÀ trong bizcity.module.json (`actions`). */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): đăng ký action B1 (đóng góp)
// [2026-12-09 11:15 AM khanhtd] PHASE-044 — B2 (S044-4): đăng ký action bảng lương (đóng góp)
// [2026-12-12 11:05 AM khanhtd] PHASE-044 — B6 (S044-8): đăng ký action ca, bảng công, đơn từ (đóng góp)
import { defineModule } from '@bizcity/module-sdk';
import manifest from '../bizcity.module.json' with { type: 'json' };
import bangCongChot from './actions/bang-cong-chot.js';
import bangCongGet from './actions/bang-cong-get.js';
import bangCongHuy from './actions/bang-cong-huy.js';
import bangCongLap from './actions/bang-cong-lap.js';
import bangCongList from './actions/bang-cong-list.js';
import bangCongMoLai from './actions/bang-cong-mo-lai.js';
import bangCongNgay from './actions/bang-cong-ngay.js';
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
import chiLuongChi from './actions/chi-luong-chi.js';
import chiLuongConPhaiChi from './actions/chi-luong-con-phai-chi.js';
import chiLuongDoiChieu from './actions/chi-luong-doi-chieu.js';
import chiLuongHuy from './actions/chi-luong-huy.js';
import chiLuongList from './actions/chi-luong-list.js';
import chiLuongNop from './actions/chi-luong-nop.js';
import chiLuongTamUng from './actions/chi-luong-tam-ung.js';
import danhMucGet from './actions/danh-muc-get.js';
import donTuDuyet from './actions/don-tu-duyet.js';
import donTuHuy from './actions/don-tu-huy.js';
import donTuLap from './actions/don-tu-lap.js';
import donTuList from './actions/don-tu-list.js';
import donTuTuChoi from './actions/don-tu-tu-choi.js';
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

export default defineModule({
  manifest,
  actions: [
    bangCongChot,
    bangCongGet,
    bangCongHuy,
    bangCongLap,
    bangCongList,
    bangCongMoLai,
    bangCongNgay,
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
    caSave,
    caiDatGet,
    chiLuongChi,
    chiLuongConPhaiChi,
    chiLuongDoiChieu,
    chiLuongHuy,
    chiLuongList,
    chiLuongNop,
    chiLuongTamUng,
    danhMucGet,
    donTuDuyet,
    donTuHuy,
    donTuLap,
    donTuList,
    donTuTuChoi,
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
  ],
  subscribers: [],
});
