// [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — dựng menu từ Sổ chức năng (hàm thuần: giao diện và vite.config dùng chung) (đóng góp)
/**
 * Sổ chức năng → menu: một nhóm cho mỗi phân hệ máy chủ (`module` của chức năng, để ẩn theo phân hệ đang bật),
 * mỗi đường dẫn một mục (tên, mã, quyền Xem lấy ở sổ). Bố trí trên menu trái (phân hệ của sổ, nhóm, thứ tự) do menu-gon.ts đọc sổ.
 * Không import gì của trình duyệt: vite.config.ts gọi hàm này để xuất /erp-menu.json.
 */
import type { MenuItem } from '@ketoan/contracts';

export type LoaiCN = 'chung-tu' | 'bao-cao' | 'danh-muc' | 'tien-ich' | 'thiet-lap' | 'bieu-do';
export interface ViTri { phanHe: string; nhom: string; thuTu: number; khu?: 'bao-cao'; duongDan?: string; ten?: string; khoaMenu?: string }
export interface SoPhanHe {
  key: string; ten: string; icon: string; thuTu: number; moTa: string; mau: string;
  module?: string; homeLabel?: string; the?: string[]; rieng?: boolean; an?: boolean;
  sapCo?: { nhom: string; ten: string[] }[];
}
export interface ThaoTacSo { quyen: string; nhan: string; loai: 'xem' | 'ghi' | 'huy' | 'xuat' }
export interface SoChucNang extends Omit<ViTri, 'duongDan' | 'ten'> {
  id: string; ma: string; ten: string; tenMenu?: string; khoaMenu?: string; loai: LoaiCN; module: string;
  duongDan: string; duongDanMenu?: string; anMenu?: boolean; hienO?: ViTri[];
  thaoTac: Record<string, ThaoTacSo>;
  trangThai: string;
  /** Khoá bản dịch tên (module SDK: `<module>:menu.<mục>`); không có thì dịch theo khoaMenu. */
  khoaDich?: string;
  /** Cố ý không khai thao tác xem: ai đăng nhập cũng thấy (vd Thông tin đơn vị). */
  moiNguoiXem?: boolean;
}
export interface TepSo { phanHe: SoPhanHe; chucNang: SoChucNang[] }
export interface BoCuc { phanHe: SoPhanHe[]; chucNang: SoChucNang[] }

/** Gộp các tệp sổ: phân hệ theo thứ tự menu, bỏ chức năng đã ngừng. */
export const gopSo = (tep: TepSo[]): BoCuc => {
  const ds = [...tep].sort((a, b) => a.phanHe.thuTu - b.phanHe.thuTu);
  return { phanHe: ds.map((t) => t.phanHe), chucNang: ds.flatMap((t) => t.chucNang).filter((c) => c.trangThai !== 'ngung') };
};

/** Quyền cần để THẤY chức năng: thao tác Xem; danh mục chưa khai Xem → catalog:read; không khai gì → ai đăng nhập cũng thấy. */
export const quyenXem = (c: SoChucNang): string | undefined => c.thaoTac.xem?.quyen ?? (c.loai === 'danh-muc' ? 'catalog:read' : undefined);

/** Mọi chỗ hiện của một chức năng (chỗ chính trước), kèm đường dẫn và tên mục menu. */
export const viTriCua = (c: SoChucNang): (ViTri & { duongDan: string; ten: string })[] => [
  { phanHe: c.phanHe, nhom: c.nhom, thuTu: c.thuTu, khu: c.khu, duongDan: c.duongDanMenu ?? c.duongDan, ten: c.tenMenu ?? c.ten },
  ...(c.hienO ?? []).map((h) => ({ ...h, duongDan: h.duongDan ?? c.duongDan, ten: h.ten ?? c.ten })),
];

/** Khoá nhóm menu của một phân hệ máy chủ (bản dịch tên nhóm: `<module>:menu.group`, phân hệ lõi `man:mod_<module>`). */
export const khoaNhom = (module: string) => `mod-${module}`;

/** Menu (nhóm = phân hệ máy chủ) từ sổ, bỏ chức năng `khong-tren-menu` (mở bằng liên kết trong màn khác); `tenNhom` đặt tên nhóm. */
export function dungMenu(so: BoCuc, tenNhom: (module: string) => string = (m) => m): MenuItem[] {
  const nhom = new Map<string, MenuItem[]>();
  const daCo = new Set<string>();
  for (const c of so.chucNang.filter((x) => x.trangThai !== 'khong-tren-menu')) {
    const khoa = c.khoaMenu ?? c.id;
    const q = quyenXem(c);
    // Đường dẫn chính cũng là một mục (mở được, có quyền) dù menu hiện bản có tham số (duongDanMenu).
    viTriCua(c).concat({ ...c, duongDan: c.duongDan, ten: c.ten }).forEach((v, i) => {
      if (daCo.has(v.duongDan)) return;
      daCo.add(v.duongDan);
      const muc: MenuItem & { labelKey?: string } = { key: v.khoaMenu ?? (i ? `${khoa}@${v.duongDan}` : khoa), label: v.ten, path: v.duongDan, code: c.ma, ...(q && { permission: q }), ...(c.khoaDich && v.ten === c.ten && { labelKey: c.khoaDich }) };
      if (!nhom.has(c.module)) nhom.set(c.module, []);
      nhom.get(c.module)!.push(muc);
    });
  }
  return [...nhom].map(([mod, children]) => ({ key: khoaNhom(mod), label: tenNhom(mod), children }));
}
