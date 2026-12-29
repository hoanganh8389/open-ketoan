// [2026-12-24 04:12 PM kiennt] BL-05 — luật thuần hồ sơ ngoại lệ (M05): vòng đời, điều kiện đóng, tách người, lần kiểm hết hiệu lực (đóng góp)
/**
 * Hồ sơ ngoại lệ — hàm thuần, không đọc CSDL, không gọi API. Thiết kế: docs/dac-ta-nghiep-vu/van-hanh-chuoi/bl-05-thiet-ke.md.
 * Lịch sử chỉ thêm là nguồn duy nhất: trạng thái luôn tính lại từ lịch sử, mỗi bước chỉ trả về MỘT sự kiện mới để nơi gọi ghi.
 * Số còn lệch do nơi gọi đọc lại từ chứng từ gốc mỗi lần (NguonSo); không đọc được thì truyền null, không truyền 0 (R01).
 * Quyền của vai (ai được giao, kiểm, đóng) gác ở action; ở đây chỉ xét ghế được giao và luật tách người (R04).
 */
import { Errors } from '@bizcity/module-sdk';

/** Ghế = vai trò ở một phạm vi, vd { vaiTro: 'cua_hang_truong', phamVi: 'branch:7' }. */
export interface Ghe { vaiTro: string; phamVi: string }
/** Người thao tác và các ghế đang giữ lúc thao tác. */
export interface Nguoi { id: string; ghe: readonly Ghe[] }
/** Số còn lệch đọc từ chứng từ gốc; `phienBan` đổi khi chứng từ gốc đổi. */
export interface NguonSo { phienBan: string; conLai: number | null; donVi: string }

export type Lenh =
  | { buoc: 'giao'; ghe: Ghe; han: string }
  /** `nguoiCuRoiGhe`: nơi gọi đã kiểm người nhận trước không còn giữ ghế. */
  | { buoc: 'nhan'; nguoiCuRoiGhe?: boolean }
  | { buoc: 'giai_trinh'; noiDung: string; bangChung: readonly string[] }
  | { buoc: 'kiem' }
  | { buoc: 'dong' }
  | { buoc: 'mo_lai'; lyDo: string }
  | { buoc: 'binh_luan'; noiDung: string };

type Chung = { ai: string; luc: string };
export type SuKien = Chung & (
  | { buoc: 'giao'; ghe: Ghe; han: string }
  | { buoc: 'nhan' }
  | { buoc: 'giai_trinh'; noiDung: string; bangChung: readonly string[] }
  | { buoc: 'kiem'; dat: boolean; conLai: number; phienBan: string }
  | { buoc: 'dong' }
  | { buoc: 'mo_lai'; lyDo: string }
  | { buoc: 'binh_luan'; noiDung: string }
);

export const TEN_TRANG_THAI = {
  chua_giao: 'Chưa giao', da_giao: 'Đã giao', dang_xu_ly: 'Đang xử lý', da_giai_trinh: 'Đã giải trình',
  cho_kiem_lai: 'Chờ kiểm lại', da_kiem: 'Đã kiểm, chờ đóng', da_dong: 'Đã đóng', mo_lai: 'Mở lại',
} as const;
export type TrangThai = keyof typeof TEN_TRANG_THAI;

export interface TinhTrang {
  trangThai: TrangThai;
  /** Lần xử lý: 1 lúc đầu, thêm 1 mỗi lần mở lại. */
  vong: number;
  ghe: Ghe | null;
  han: string | null;
  nguoiNhan: string | null;
  /** Số giải trình và bằng chứng của vòng này. */
  soGiaiTrinh: number;
  soBangChung: number;
  /** Lần kiểm gần nhất của vòng này, chưa bị giải trình mới thay; `hetHieuLuc` khi chứng từ gốc đã đổi. */
  kiem: { ai: string; luc: string; dat: boolean; hetHieuLuc: boolean } | null;
  /** Mọi người từng giải trình, kể cả vòng trước (R04). */
  nguoiGiaiTrinh: string[];
}

const docDuoc = (n: NguonSo | null): n is NguonSo & { conLai: number } => n !== null && n.conLai !== null && Number.isFinite(n.conLai);
const cungGhe = (a: Ghe, b: Ghe) => a.vaiTro === b.vaiTro && a.phamVi === b.phamVi;

/** Trạng thái tính lại từ lịch sử. Đã kiểm đạt mà chứng từ gốc đổi phiên bản thì quay về Chờ kiểm lại. */
export function tinhTrang(lichSu: readonly SuKien[], nguon: NguonSo | null): TinhTrang {
  const t: TinhTrang = { trangThai: 'chua_giao', vong: 1, ghe: null, han: null, nguoiNhan: null, soGiaiTrinh: 0, soBangChung: 0, kiem: null, nguoiGiaiTrinh: [] };
  let phienBanKiem: string | null = null;
  for (const s of lichSu) {
    switch (s.buoc) {
      case 'giao': t.trangThai = 'da_giao'; t.ghe = s.ghe; t.han = s.han; t.nguoiNhan = null; break;
      case 'nhan': t.trangThai = 'dang_xu_ly'; t.nguoiNhan = s.ai; break;
      case 'giai_trinh':
        t.trangThai = 'da_giai_trinh'; t.soGiaiTrinh += 1; t.soBangChung += s.bangChung.length; t.kiem = null;
        if (!t.nguoiGiaiTrinh.includes(s.ai)) t.nguoiGiaiTrinh.push(s.ai);
        break;
      case 'kiem':
        t.trangThai = s.dat ? 'da_kiem' : 'cho_kiem_lai'; t.kiem = { ai: s.ai, luc: s.luc, dat: s.dat, hetHieuLuc: false }; phienBanKiem = s.phienBan;
        break;
      case 'dong': t.trangThai = 'da_dong'; break;
      case 'mo_lai': t.trangThai = 'mo_lai'; t.vong += 1; t.nguoiNhan = null; t.soGiaiTrinh = 0; t.soBangChung = 0; t.kiem = null; break;
      case 'binh_luan': break; // không đổi trạng thái, không tính là giải trình
    }
  }
  if (t.trangThai === 'da_kiem' && t.kiem && docDuoc(nguon) && nguon.phienBan !== phienBanKiem) {
    t.trangThai = 'cho_kiem_lai';
    t.kiem = { ...t.kiem, hetHieuLuc: true };
  }
  return t;
}

/** Mọi điều còn thiếu để đóng (R03), nêu đủ một lần; rỗng = đủ điều kiện. */
export function dieuConThieu(lichSu: readonly SuKien[], nguon: NguonSo | null): string[] {
  const t = tinhTrang(lichSu, nguon), v: string[] = [];
  if (!t.ghe) v.push('chưa giao người xử lý');
  if (!t.nguoiNhan) v.push('chưa có người nhận việc');
  if (!t.soGiaiTrinh) v.push('chưa có giải trình');
  if (!t.soBangChung) v.push('chưa có bằng chứng');
  if (!docDuoc(nguon)) v.push('chưa có nguồn để biết còn lệch bao nhiêu');
  else if (nguon.conLai !== 0) v.push(`còn ${nguon.conLai.toLocaleString('vi-VN')} ${nguon.donVi} chưa xử lý`);
  if (!t.kiem) v.push('chưa có người kiểm tra lại');
  else if (t.kiem.hetHieuLuc) v.push('lần kiểm tra lại đã hết hiệu lực vì chứng từ gốc đổi');
  else if (!t.kiem.dat) v.push('lần kiểm tra lại gần nhất chưa đạt');
  return v;
}

/** Trạng thái cho phép của từng bước; bình luận lúc nào cũng được, đóng có danh sách điều còn thiếu riêng. */
const TU: Record<Exclude<Lenh['buoc'], 'binh_luan' | 'dong'>, readonly TrangThai[]> = {
  giao: ['chua_giao', 'da_giao', 'mo_lai'],
  nhan: ['da_giao', 'mo_lai'],
  giai_trinh: ['dang_xu_ly', 'da_giai_trinh', 'cho_kiem_lai'],
  kiem: ['da_giai_trinh', 'cho_kiem_lai'],
  mo_lai: ['da_dong'],
};
const TEN_BUOC: Record<Lenh['buoc'], string> = {
  giao: 'giao việc', nhan: 'nhận việc', giai_trinh: 'giải trình', kiem: 'kiểm tra lại', dong: 'đóng', mo_lai: 'mở lại', binh_luan: 'bình luận',
};

/**
 * Kiểm một bước và trả về sự kiện cần thêm vào lịch sử; không hợp lệ thì ném lỗi có lý do, không đổi gì.
 * Nơi gọi khoá hồ sơ trước khi đọc lịch sử, để hai người bấm cùng lúc thì người sau thấy lịch sử mới.
 */
export function lamBuoc(lichSu: readonly SuKien[], lenh: Lenh, nguoi: Nguoi, luc: string, nguon: NguonSo | null): SuKien {
  const t = tinhTrang(lichSu, nguon);
  const chung = { ai: nguoi.id, luc };
  const giuGhe = t.ghe !== null && nguoi.ghe.some((g) => cungGhe(g, t.ghe!));
  const nhanLai = lenh.buoc === 'nhan' && lenh.nguoiCuRoiGhe === true && (t.trangThai === 'dang_xu_ly' || t.trangThai === 'cho_kiem_lai');
  if (lenh.buoc !== 'binh_luan' && lenh.buoc !== 'dong' && !nhanLai && !TU[lenh.buoc].includes(t.trangThai)) {
    if (lenh.buoc === 'nhan' && t.nguoiNhan && t.trangThai !== 'da_dong') throw Errors.conflict('Việc này đã có người nhận');
    throw Errors.conflict(`Hồ sơ đang ở trạng thái "${TEN_TRANG_THAI[t.trangThai]}", không ${TEN_BUOC[lenh.buoc]} được`);
  }
  switch (lenh.buoc) {
    case 'giao': {
      if (!lenh.ghe.vaiTro.trim() || !lenh.ghe.phamVi.trim()) throw Errors.validation('Chọn ghế nhận việc: vai trò và phạm vi');
      if (!(Date.parse(lenh.han) > Date.parse(luc))) throw Errors.validation('Hạn phải là thời điểm sau lúc giao');
      return { ...chung, buoc: 'giao', ghe: { ...lenh.ghe }, han: lenh.han };
    }
    case 'nhan':
      if (!giuGhe) throw Errors.forbidden('Bạn không giữ ghế được giao việc này');
      return { ...chung, buoc: 'nhan' };
    case 'giai_trinh': {
      if (!giuGhe) throw Errors.forbidden('Bạn không giữ ghế được giao việc này');
      if (nguoi.id !== t.nguoiNhan) throw Errors.forbidden('Chỉ người đã nhận việc mới giải trình');
      const noiDung = lenh.noiDung.trim(), bangChung = [...new Set(lenh.bangChung.map((x) => x.trim()).filter(Boolean))];
      if (!noiDung) throw Errors.validation('Cần ghi nội dung giải trình');
      if (!bangChung.length) throw Errors.validation('Cần ít nhất một bằng chứng');
      return { ...chung, buoc: 'giai_trinh', noiDung, bangChung };
    }
    case 'kiem':
      if (t.nguoiGiaiTrinh.includes(nguoi.id)) throw Errors.forbidden('Người giải trình không được tự kiểm tra lại');
      if (!docDuoc(nguon)) throw Errors.conflict('Chưa có nguồn số từ chứng từ gốc nên chưa kiểm tra lại được');
      return { ...chung, buoc: 'kiem', dat: nguon.conLai === 0, conLai: nguon.conLai, phienBan: nguon.phienBan };
    case 'dong': {
      if (t.trangThai === 'da_dong') throw Errors.conflict('Hồ sơ đang ở trạng thái "Đã đóng", không đóng lần nữa');
      const thieu = dieuConThieu(lichSu, nguon);
      if (thieu.length) throw Errors.conflict(`Chưa đóng được: ${thieu.join('; ')}`, { thieu });
      // Đề xuất theo prototype, chờ chốt (bl-05-thiet-ke.md §5): bỏ dòng này nếu cho người kiểm lại tự đóng.
      if (t.kiem?.ai === nguoi.id) throw Errors.forbidden('Người kiểm tra lại không được tự đóng hồ sơ');
      return { ...chung, buoc: 'dong' };
    }
    case 'mo_lai': {
      if (t.nguoiGiaiTrinh.includes(nguoi.id)) throw Errors.forbidden('Người giải trình không được tự mở lại hồ sơ');
      const lyDo = lenh.lyDo.trim();
      if (!lyDo) throw Errors.validation('Cần ghi lý do mở lại');
      return { ...chung, buoc: 'mo_lai', lyDo };
    }
    case 'binh_luan': {
      const noiDung = lenh.noiDung.trim();
      if (!noiDung) throw Errors.validation('Bình luận chưa có nội dung');
      return { ...chung, buoc: 'binh_luan', noiDung };
    }
  }
}

/** Ba câu hỏi khác nhau (FR35). Chưa có quyết định thì không suy người chịu trách nhiệm từ người giữ hàng hay người thực hiện. */
export function baVai(d: { dangGiuHang: string | null; thucHien: string | null; quyetDinh: { so: string; nguoi: string } | null }) {
  return {
    dangGiuHang: d.dangGiuHang ?? 'Chưa rõ',
    thucHien: d.thucHien ?? 'Chưa rõ',
    chiuTrachNhiem: d.quyetDinh ? `${d.quyetDinh.nguoi} (${d.quyetDinh.so})` : 'Chưa kết luận',
  };
}
