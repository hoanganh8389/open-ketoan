// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — kiểu dữ liệu màn của giao diện (route React khai quyền gác nút) (đóng góp)
/**
 * ============================================================================================================================
 * KIỂU DỮ LIỆU MÀN (SCREENS)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Màn, đường dẫn, menu là CODE GIAO DIỆN (apps/web/src/screens/<nhóm menu>.ts). Tệp quyền (modules/phan-quyen/permissions)
 * chỉ khai quyền; ở đây màn TRỎ tới mã quyền đã khai qua `actions`. Hàm thuần, không import gì của trình duyệt (vite.config dùng chung).
 * ============================================================================================================================
 */

export type ScreenKind = 'document' | 'report' | 'catalog' | 'utility' | 'setting' | 'chart';
/** active: trên menu · off-menu: mở bằng liên kết trong màn khác · exception: ngoại lệ · retired: ngừng (không dựng). */
export type ScreenStatus = 'active' | 'off-menu' | 'exception' | 'retired';
/** read: xem · write: lập / sửa / duyệt… · cancel: huỷ / xoá / từ chối · export: xuất, in, xem báo cáo. */
export type ActionKind = 'read' | 'write' | 'cancel' | 'export';

/** Nhóm menu trái (một tệp screens/<key>.ts). */
export interface Area {
  key: string; name: string; icon: string; order: number; description: string; color: string;
  /** Phân hệ máy chủ của nhóm (tắt phân hệ thì nhóm ẩn). */
  module?: string;
  homeLabel?: string;
  /** Đường dẫn hiện thành thẻ đầu trang phân hệ. */
  tabs?: string[];
  /** Lớp Phần riêng. */
  private?: boolean;
  hidden?: boolean;
  /** Việc chưa có màn (trang Đang phát triển). */
  upcoming?: { section: string; names: string[] }[];
}

/** Một chỗ hiện thêm của màn ở nhóm menu khác. */
export interface Placement { area: string; section: string; order: number; zone?: 'reports'; path?: string; name?: string; menuKey?: string }

/** Một nút của màn và mã quyền gác nút. */
/** Quyền gốc rủi ro thấp mà mã chi tiết được mượn (route-guards BORROW): lệnh dùng chung đòi quyền gốc này, ai có quyền gốc (không bị Cấm mã chi tiết) vẫn làm được. */
export type QuyenGocMuon = 'catalog:read' | 'catalog:write' | 'documents:read' | 'documents:write';
/** Một nút của màn và mã quyền gác nút. base: quyền gốc của lệnh dùng chung (chỉ loại mượn được) — nút mở khi có mã chi tiết HOẶC có quyền gốc, đúng như máy chủ. */
export interface ScreenAction { permission: string; label: string; kind: ActionKind; base?: QuyenGocMuon }
/** Người dùng bấm được nút: có mã chi tiết, hoặc có quyền gốc mượn được của lệnh (máy chủ vẫn chặn nếu bị Cấm). */
export const duocBam = (a: { permission: string; base?: string } | undefined, can: (p: string) => boolean): boolean => !a || can(a.permission) || (!!a.base && can(a.base));

export interface Screen {
  /** Bất biến: ghim, bản dịch bám theo. */
  id: string;
  /** Mã màn (Ctrl+K). */
  code: string;
  legacyCodes?: string[];
  name: string;
  menuName?: string;
  menuKey?: string;
  /** Khoá bản dịch tên (module SDK: `<module>:menu.<mục>`). */
  i18nKey?: string;
  kind: ScreenKind;
  area: string; section: string; order: number; zone?: 'reports';
  /** Phân hệ máy chủ sở hữu màn (tắt phân hệ thì màn ẩn). */
  module: string;
  path: string;
  /** Mục menu có tham số (khác path). */
  menuPath?: string;
  /** Mở được nhưng không liệt kê ở menu. */
  hidden?: boolean;
  // [2026-12-25 10:04 AM Võ Hoàng] NGHIEM-THU — NT-BH-147: màn đi theo công tắc tính năng (đóng góp)
  /** Khoá cài đặt bật / tắt (boolean) của tính năng: giá trị khác true ⇒ màn không có ở menu, ô tìm màn, Bàn làm việc (layout/useAppMenu.ts). */
  feature?: string;
  alsoIn?: Placement[];
  status: ScreenStatus;
  /** Cố ý không gác Xem: ai đăng nhập cũng thấy. */
  public?: boolean;
  /** Nút của màn → mã quyền (read = quyền để THẤY màn). */
  actions: Record<string, ScreenAction>;
}

export interface AreaFile { area: Area; screens: Screen[] }
