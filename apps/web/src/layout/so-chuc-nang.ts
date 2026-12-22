// [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — giao diện đọc bố cục từ Sổ chức năng (menu trái, trang phân hệ, thẻ, Đang phát triển) (đóng góp)
/**
 * BỐ CỤC TỪ SỔ CHỨC NĂNG — `GET /api/v1/so-chuc-nang/bo-cuc`, đọc một lần sau đăng nhập.
 * Sổ ở apps/api/src/modules/access/so-chuc-nang/<phân hệ>.json: khai một chức năng ở đó là menu trái, trang phân hệ, HT12 cùng có.
 * Màn có hiện với người dùng hay không vẫn do quyền (menu của phân hệ đã lọc theo quyền ở /auth/me).
 */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type LoaiCN = 'chung-tu' | 'bao-cao' | 'danh-muc' | 'tien-ich' | 'thiet-lap' | 'bieu-do';
export interface ViTri { phanHe: string; nhom: string; thuTu: number; khu?: 'bao-cao'; duongDan?: string }
export interface SoPhanHe {
  key: string; ten: string; icon: string; thuTu: number; moTa: string; mau: string;
  module?: string; homeLabel?: string; the?: string[]; rieng?: boolean; an?: boolean;
  sapCo?: { nhom: string; ten: string[] }[];
}
export interface SoChucNang extends Omit<ViTri, 'duongDan'> {
  id: string; ma: string; ten: string; loai: LoaiCN; duongDan: string; duongDanMenu?: string; anMenu?: boolean; hienO?: ViTri[];
  /** Thao tác → khoá quyền thật (đã tính kéo theo) + nhãn nếu màn có đăng ký. */
  thaoTac: Record<string, { quyen: string; nhan: string | null }>;
}
export interface BoCuc { phanHe: SoPhanHe[]; chucNang: SoChucNang[] }

export const SO_KEY = ['so-chuc-nang', 'bo-cuc'] as const;

/** Bố cục của sổ; undefined khi chưa tải xong. */
export function useBoCuc(): BoCuc | undefined {
  return useQuery({ queryKey: SO_KEY, queryFn: () => api.get<BoCuc>('/api/v1/so-chuc-nang/bo-cuc'), staleTime: Infinity, retry: 5, refetchInterval: (q) => (q.state.error ? 10_000 : false) }).data;
}

/** Mọi chỗ hiện của một chức năng (chỗ chính trước), kèm đường dẫn mục menu. */
export const viTriCua = (c: SoChucNang): (ViTri & { duongDan: string })[] => [
  { phanHe: c.phanHe, nhom: c.nhom, thuTu: c.thuTu, khu: c.khu, duongDan: c.duongDanMenu ?? c.duongDan },
  ...(c.hienO ?? []).map((h) => ({ ...h, duongDan: h.duongDan ?? c.duongDan })),
];
