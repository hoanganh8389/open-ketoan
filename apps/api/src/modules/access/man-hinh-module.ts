// @bizcity-layer P permissions
// [2026-11-23 09:01 AM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10f (R-SIG-1, R-SIG-7): chữ ký kiến trúc — chủ dự án duyệt tệp framework do người đóng góp tạo
// [2026-11-17 05:30 PM khanhtd] NT-HT-003 — GĐ4 (§14, H13): Core tự đăng ký màn × thao tác của module mới (manifest extensions.screens[]) vào sổ màn — module không import apps/*
// [2026-12-21 09:45 PM Nguyễn Văn Thủy] HT12-CHUAN — K2: một định dạng khai báo chức năng cho mọi phân hệ (cả phan-he/ cũ): kind, parent, inherit; màn trùng khoá → dừng khởi động (đóng góp)
// [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — bỏ extensions.screens[]: chức năng của mọi phân hệ / module khai ở Sổ chức năng; ở đây chỉ còn cảnh báo action ghi chưa thuộc thao tác nào (đóng góp)
/**
 * Chức năng × thao tác × khoá quyền của MỌI phân hệ / module khai ở Sổ chức năng (modules/phan-quyen/so-chuc-nang/*.json) — man-hinh.ts nạp từ đó.
 * Lúc nạp module, Core trả cảnh báo cho action GHI không thuộc thao tác nào trong sổ (nút có trên màn mà HT12 không phân quyền được).
 */
import { tatCaChucNang } from './so-doc.js';

interface ActionLike { id: string; permission: string; effect: string }

/** Cảnh báo action ghi của module `key` mà quyền không gắn vào thao tác nào của sổ. */
export function kiemActionModule(key: string, actions: readonly ActionLike[]): string[] {
  const perms = new Set(tatCaChucNang().flatMap((c) => Object.values(c.thaoTac).map((t) => t.quyen)));
  return actions
    .filter((a) => a.effect === 'write' && a.permission !== 'public' && !perms.has(a.permission))
    .map((a) => `Module ${key}: action ghi ${a.id} (quyền ${a.permission}) không thuộc thao tác nào trong Sổ chức năng — HT12 không phân quyền được nút này`);
}
