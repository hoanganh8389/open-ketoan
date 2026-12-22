// @bizcity-layer P permissions
// [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — đọc Sổ chức năng (JSON), không phụ thuộc gì: man-hinh.ts nạp quyền từ đây, so-chuc-nang.ts làm API (đóng góp)
/**
 * SỔ CHỨC NĂNG = NƠI KHAI DUY NHẤT của chức năng × thao tác × khoá quyền (modules/phan-quyen/so-chuc-nang/<phân hệ>.json).
 * Hướng dẫn đăng ký: docs/standard/phan-quyen/DANG-KY-CHUC-NANG.md. Cổng gác: node scripts/cong-quyen.mjs.
 */
import { readdirSync, readFileSync } from 'node:fs';

export type LoaiCN = 'chung-tu' | 'bao-cao' | 'danh-muc' | 'tien-ich' | 'thiet-lap' | 'bieu-do';
/** Loại thao tác — quyết định quyền Core kéo theo và quyền gốc được mượn trong lệnh gác. */
export type LoaiTT = 'xem' | 'ghi' | 'huy' | 'xuat';
/** Lệnh API do thao tác gác: "METHOD /đường/dẫn" hoặc đủ dạng khi chỉ gác vài loại phiếu / chỉ lúc sửa. */
export type LenhSo = string | { method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; url: string; docType?: string[]; capNhat?: boolean };
export interface ThaoTacSo {
  quyen: string; nhan: string; loai: LoaiTT;
  /** NƠI KHAI KHOÁ (chỉ ở thao tác đầu tiên dùng khoá): tên quyền, rủi ro, vai trò mặc định — scripts/sinh-quyen.mjs chép sang manifest. */
  moTa?: string; ruiRo?: 'low' | 'medium' | 'high'; vaiTro?: string[];
  lenh?: LenhSo[];
  /** Quyền gốc rủi ro cao mà lệnh của lõi vẫn đòi (HT12 nhắc "cần kèm"). */
  goc?: string;
  /** false: thao tác này không kéo theo quyền Core dù chức năng có keoTheo. */
  keoTheo?: boolean;
}
/** Một chỗ hiện của chức năng trên menu: phân hệ → nhóm, thứ tự; khu "bao-cao" = mục báo cáo của phân hệ; duongDan = mục menu có tham số riêng. */
export interface ViTri { phanHe: string; nhom: string; thuTu: number; khu?: 'bao-cao'; duongDan?: string; ten?: string; khoaMenu?: string }
/** Khuôn workflow của lõi (parseWorkflow): type, states { group, label }, transitions { title, from, to, permission, levels, sod, requires, ledger… }. */
export interface VongDoiSo { type: string; label?: string; ghiChu?: string[]; states: Record<string, { group: string; label?: string }>; transitions: Record<string, Record<string, unknown>> }
export interface ChucNang {
  id: string; ma: string; maCu: string[]; ten: string; phanHe: string; nhom: string; thuTu: number; khu?: 'bao-cao'; duongDanMenu?: string;
  /** Mở được nhưng không liệt kê ở menu (màn lập phiếu mở từ danh sách). */
  anMenu?: boolean;
  loai: LoaiCN; module: string; duongDan: string;
  thaoTac: Record<string, ThaoTacSo>;
  /** true: quyền Core của loại thao tác kéo theo (xem ← documents:read…) — chỉ cho chức năng cũ đang chạy, để không ai mất quyền. */
  keoTheo?: boolean;
  hienO?: ViTri[]; phamVi: 'chi-nhanh' | 'toan-don-vi'; phuTrach: { nghiepVu: string; kyThuat: string };
  trangThai: string; taiLieu: string;
  /** Vòng đời chứng từ (workflow của lõi, bizcity_document@1 §5) khai ngay tại đây; mỗi bước gác bằng khoá của một thao tác. */
  vongDoi?: VongDoiSo;
  /** Khoá bản dịch tên (module SDK: `<module>:menu.<mục>`). */
  khoaDich?: string;
  /** Cố ý không khai thao tác xem: ai đăng nhập cũng thấy. */
  moiNguoiXem?: boolean;
  /** Ký duyệt đăng ký (bật ở _cau-hinh.json "kyDuyet"): người duyệt, ngày. */
  duyet?: { nguoi: string; ngay: string };
}
/**
 * Luật việc cần làm. Đếm từ sổ chứng từ chung (chungTu × trangThai), hoặc hỏi module qua `nguon` — đường GET của module, gọi bằng phiên của
 * người dùng (quyền + phạm vi chi nhánh do module tự thi hành), trả { so, cuNhat?, muc? }.
 */
export interface LuatViec { key: string; ten: string; chungTu: string[]; trangThai: string[]; nguon?: string; can: string; muc: 'loi' | 'canh-bao' | 'thong-tin'; moTai: string }
/** Phân hệ = một nhóm trên menu trái. the = các mục hiện thành thẻ đầu trang; rieng = lớp Phần riêng; an = không hiện ở menu trái. */
export interface PhanHe {
  key: string; ten: string; icon: string; thuTu: number; moTa: string; mau: string; module?: string; homeLabel?: string; the?: string[]; rieng?: boolean; an?: boolean;
  /** Việc chưa có màn, theo nhóm (trang Đang phát triển). */
  sapCo?: { nhom: string; ten: string[] }[];
}
export interface TepSo { phanHe: PhanHe; viec: LuatViec[]; chucNang: ChucNang[] }

// Sổ ở modules/phan-quyen/so-chuc-nang — cùng độ sâu từ src/ và dist/ (ảnh chạy có chép modules/); web cũng nhập thẳng lúc build.
const THU_MUC = new URL('../../../../../modules/phan-quyen/so-chuc-nang/', import.meta.url);
let so: TepSo[] | null = null;
/** Đọc sổ (một lần mỗi tiến trình). */
export function docSo(): TepSo[] {
  so ??= readdirSync(THU_MUC).filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .map((f) => JSON.parse(readFileSync(new URL(f, THU_MUC), 'utf8')) as TepSo)
    .sort((a, b) => a.phanHe.thuTu - b.phanHe.thuTu);
  return so;
}
export const tatCaChucNang = (): ChucNang[] => docSo().flatMap((t) => t.chucNang);
