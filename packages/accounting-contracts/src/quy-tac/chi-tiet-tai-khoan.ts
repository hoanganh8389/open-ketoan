// [2026-12-03 05:00 PM Nguyễn Văn Thủy] HD — QUY TẮC "THEO DÕI CHI TIẾT THEO" CỦA TÀI KHOẢN — một nguồn dùng chung cho mọi màn nhập
// (phiếu thu / chi, chứng từ nghiệp vụ khác, bù trừ công nợ…) và máy chủ ghi sổ. Tích một chiều ở tài khoản = dòng hạch toán vào tài khoản đó
// có cột chiều này; mức ràng buộc từng chiều (khai ở Danh mục › Hệ thống tài khoản):
//   bat_buoc  — phải chọn (mặc định — giữ đúng hành vi cũ khi chưa khai mức);
//   mot_trong — "ít nhất một trong nhóm": mọi chiều đặt mức này chỉ cần chọn MỘT;
//   tuy_chon  — hiện cột để chọn, không chặn khi để trống.
// Đối tượng (khách hàng / NCC / nhân viên công nợ) không thuộc bộ này: tài khoản theo dõi đối tượng luôn bắt buộc đối tượng (sổ công nợ) (đóng góp)

/** Các chiều phân tích trên dòng hạch toán. key = tên trường trên dòng chứng từ; flag = cờ trên tài khoản (camelCase); col = cột CSDL; kind = loại danh mục. */
export const CHIEU_CHI_TIET = [
  { key: 'costItem', flag: 'trackCostItem', col: 'track_cost_item', kind: 'cost_item', nhan: 'Khoản mục chi phí', ngan: 'khoản mục' },
  { key: 'department', flag: 'trackDepartment', col: 'track_department', kind: 'department', nhan: 'Bộ phận', ngan: 'bộ phận' },
  { key: 'contract', flag: 'trackContract', col: 'track_contract', kind: 'contract', nhan: 'Hợp đồng', ngan: 'hợp đồng' },
  { key: 'employee', flag: 'trackEmployee', col: 'track_employee', kind: 'employee', nhan: 'Nhân viên', ngan: 'nhân viên' },
  { key: 'case', flag: 'trackCase', col: 'track_case', kind: 'case', nhan: 'Vụ việc', ngan: 'vụ việc' },
  { key: 'project', flag: 'trackProject', col: 'track_project', kind: 'project', nhan: 'Dự án', ngan: 'dự án' },
  { key: 'capitalSource', flag: 'trackCapitalSource', col: 'track_capital_source', kind: 'capital_source', nhan: 'Nguồn vốn', ngan: 'nguồn vốn' },
  { key: 'cashItem', flag: 'trackCashItem', col: 'track_cash_item', kind: 'cash_item', nhan: 'Mục thu/chi', ngan: 'mục thu/chi' },
] as const;

export type ChieuChiTiet = (typeof CHIEU_CHI_TIET)[number]['key'];
export const MUC_RANG_BUOC = ['bat_buoc', 'mot_trong', 'tuy_chon'] as const;
export type MucRangBuoc = (typeof MUC_RANG_BUOC)[number];
/** Mức từng chiều đã tích (chiều không có trong bảng = bắt buộc). */
export type QuyTacChiTiet = Partial<Record<ChieuChiTiet, MucRangBuoc>>;

export const NHAN_MUC_RANG_BUOC: Record<MucRangBuoc, string> = { bat_buoc: 'Bắt buộc', mot_trong: 'Ít nhất một trong nhóm', tuy_chon: 'Không bắt buộc' };
export const GIAI_THICH_MUC_RANG_BUOC: Record<MucRangBuoc, string> = {
  bat_buoc: 'Phải chọn khi hạch toán vào tài khoản này',
  mot_trong: 'Các mục đặt mức này chỉ cần chọn ít nhất một (vd bộ phận HOẶC hợp đồng)',
  tuy_chon: 'Hiện ô để chọn khi cần, để trống vẫn ghi được',
};

/** Tài khoản tối thiểu để tính quy tắc: các cờ theo dõi (camelCase hoặc cột CSDL) + bảng mức. */
export type TaiKhoanChiTiet = { code?: string; detailRule?: QuyTacChiTiet | null; detail_rule?: QuyTacChiTiet | null } & Record<string, unknown>;

const coTheoDoi = (tk: TaiKhoanChiTiet, c: (typeof CHIEU_CHI_TIET)[number]) => Boolean(tk[c.flag] ?? tk[c.col]);
const bang = (tk: TaiKhoanChiTiet): QuyTacChiTiet => (tk.detailRule ?? tk.detail_rule ?? {}) as QuyTacChiTiet;

/** Mức của một chiều trên tài khoản; null = tài khoản không theo dõi chiều này. */
export function mucChieu(tk: TaiKhoanChiTiet | undefined | null, key: ChieuChiTiet): MucRangBuoc | null {
  if (!tk) return null;
  const c = CHIEU_CHI_TIET.find((x) => x.key === key)!;
  if (!coTheoDoi(tk, c)) return null;
  const m = bang(tk)[key];
  return m && (MUC_RANG_BUOC as readonly string[]).includes(m) ? m : 'bat_buoc';
}

/** Các chiều tài khoản theo dõi, chia theo mức — màn nhập dùng để hiện cột (mọi mức) và đánh dấu bắt buộc. */
export function chieuCuaTaiKhoan(tk: TaiKhoanChiTiet | undefined | null): { batBuoc: ChieuChiTiet[]; motTrong: ChieuChiTiet[]; tuyChon: ChieuChiTiet[]; tatCa: ChieuChiTiet[] } {
  const r = { batBuoc: [] as ChieuChiTiet[], motTrong: [] as ChieuChiTiet[], tuyChon: [] as ChieuChiTiet[], tatCa: [] as ChieuChiTiet[] };
  for (const c of CHIEU_CHI_TIET) {
    const m = mucChieu(tk, c.key);
    if (!m) continue;
    r.tatCa.push(c.key);
    (m === 'bat_buoc' ? r.batBuoc : m === 'mot_trong' ? r.motTrong : r.tuyChon).push(c.key);
  }
  // Nhóm "ít nhất một" chỉ có một chiều thì chính là bắt buộc.
  if (r.motTrong.length === 1) { r.batBuoc.push(r.motTrong[0]!); r.motTrong = []; }
  return r;
}

export interface ThieuChiTiet {
  taiKhoan: string;
  /** Chiều bắt buộc còn trống. */
  thieu: ChieuChiTiet[];
  /** Nhóm "ít nhất một" mà chưa chọn chiều nào (rỗng = đạt). */
  thieuMotTrong: ChieuChiTiet[];
}

/**
 * Kiểm một dòng hạch toán với các tài khoản của dòng (Nợ, Có…).
 * @param coGiaTri chiều đã có giá trị trên dòng chưa.
 * @param dangDung chiều này đơn vị đã khai danh mục chưa (chưa khai thì chưa dùng chiều đó, không chặn). Bỏ qua = coi như đang dùng.
 * @returns mỗi tài khoản còn thiếu một mục (rỗng = đạt).
 */
export function kiemChiTietDong(taiKhoan: (TaiKhoanChiTiet | undefined | null)[], coGiaTri: (k: ChieuChiTiet) => boolean, dangDung: (k: ChieuChiTiet) => boolean = () => true): ThieuChiTiet[] {
  const ra: ThieuChiTiet[] = [];
  const daXet = new Set<string>();
  for (const tk of taiKhoan) {
    if (!tk) continue;
    const ma = String(tk.code ?? '');
    if (ma && daXet.has(ma)) continue;
    daXet.add(ma);
    const c = chieuCuaTaiKhoan(tk);
    const thieu = c.batBuoc.filter((k) => dangDung(k) && !coGiaTri(k));
    const nhom = c.motTrong.filter((k) => dangDung(k));
    const thieuMotTrong = nhom.length > 1 && !nhom.some((k) => coGiaTri(k)) ? nhom : nhom.length === 1 && !coGiaTri(nhom[0]!) ? nhom : [];
    if (thieu.length || thieuMotTrong.length) ra.push({ taiKhoan: ma, thieu, thieuMotTrong });
  }
  return ra;
}

const ngan = (k: ChieuChiTiet) => CHIEU_CHI_TIET.find((c) => c.key === k)!.ngan;

/** Câu báo lỗi tiếng Việt cho từng tài khoản thiếu (dùng chung máy chủ và màn hình). */
export function cauBaoThieu(t: ThieuChiTiet): string[] {
  const ra: string[] = [];
  for (const k of t.thieu) ra.push(`tài khoản ${t.taiKhoan} bắt buộc phải chọn ${ngan(k)}`);
  if (t.thieuMotTrong.length > 1) ra.push(`tài khoản ${t.taiKhoan} phải chọn ít nhất một trong: ${t.thieuMotTrong.map(ngan).join(', ')}`);
  else if (t.thieuMotTrong.length === 1) ra.push(`tài khoản ${t.taiKhoan} bắt buộc phải chọn ${ngan(t.thieuMotTrong[0]!)}`);
  return ra;
}

/** Làm sạch bảng mức gửi lên (bỏ khoá lạ, bỏ mức mặc định bat_buoc cho gọn). */
export function chuanQuyTacChiTiet(x: unknown): QuyTacChiTiet {
  const ra: QuyTacChiTiet = {};
  if (!x || typeof x !== 'object') return ra;
  for (const c of CHIEU_CHI_TIET) {
    const m = (x as Record<string, unknown>)[c.key];
    if (m === 'mot_trong' || m === 'tuy_chon') ra[c.key] = m;
  }
  return ra;
}
