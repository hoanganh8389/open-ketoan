// [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — giao diện đọc Sổ chức năng (menu trái, tên màn, trang phân hệ, thẻ, Đang phát triển) (đóng góp)
/**
 * SỔ CHỨC NĂNG — modules/phan-quyen/so-chuc-nang/<phân hệ>.json, NƠI KHAI DUY NHẤT của chức năng × thao tác × khoá quyền.
 * Giao diện nhập thẳng các tệp lúc dựng (cùng nguồn với máy chủ, không chờ mạng): menu, tên màn, mã màn, quyền Xem đều lấy ở đây.
 * Người dùng thấy gì vẫn do QUYỀN của chính họ (/api/v1/auth/me). Hướng dẫn: docs/standard/phan-quyen/DANG-KY-CHUC-NANG.md.
 */
import { gopSo, type BoCuc, type SoChucNang, type TepSo } from './so-menu';

export { quyenXem, viTriCua } from './so-menu';
export type { BoCuc, LoaiCN, SoChucNang, SoPhanHe, ThaoTacSo, ViTri } from './so-menu';

// vite.config.ts (Node) không có import.meta.glob: ở đó sổ rỗng, menu xuất ra đọc thẳng tệp (xem vite.config.ts).
const TEP = typeof window !== 'undefined'
  ? import.meta.glob<TepSo>('../../../../modules/phan-quyen/so-chuc-nang/[!_]*.json', { eager: true, import: 'default' })
  : {};

/** Sổ đã nạp: phân hệ theo thứ tự menu, chức năng đang dùng. */
export const SO: BoCuc = gopSo(Object.values(TEP));

/** Giữ dạng hook cho các màn đang gọi; sổ có sẵn từ lúc dựng nên luôn trả ngay. */
export const useBoCuc = (): BoCuc => SO;

const theoDuong = new Map<string, SoChucNang>();
for (const c of SO.chucNang) for (const p of [c.duongDan, c.duongDanMenu]) if (p && !theoDuong.has(p)) theoDuong.set(p, c);
/** Chức năng của một đường dẫn (khớp đúng, kể cả tham số). */
export const chucNangCua = (path: string): SoChucNang | undefined => theoDuong.get(path);
