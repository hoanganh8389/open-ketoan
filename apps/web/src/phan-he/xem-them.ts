// [2026-12-29 12:07 PM Johnny Chu - Chu Hoàng Anh] L2-02 — màn module có thêm quyền mở (có một là đủ), cạnh quyền khai ở defineWebModule
/**
 * Mục menu và route của module chỉ khai được một quyền (WebMenuItem / WebRoute của lõi). Màn nào cần thêm quyền mở thì ghi ở đây theo đường dẫn;
 * máy chủ vẫn gác từng action — bảng này chỉ cho màn hiện ra với người đã có đường đọc riêng.
 *
 * - `/app/pos/chot-ngay` (BH31): chủ chốt (b) 29/12 — người có `pos:close-day` (Cửa hàng trưởng, STORE-DAY §7 dòng 14, không pos:report) xem được
 *   bảng chốt ngày của cửa hàng mình; màn đọc qua `/chot-ngay/cua-hang…` gác bằng `pos:close-day`.
 */
export const XEM_THEM: Readonly<Record<string, readonly string[]>> = {
  '/app/pos/chot-ngay': ['pos:close-day'],
};

/** Có quyền mở màn ở `path`: quyền khai (nếu có) hoặc một quyền xem thêm. */
export function moDuoc(can: (permission: string) => boolean, permission: string | undefined, path: string | undefined): boolean {
  if (!permission || can(permission)) return true;
  return !!path && (XEM_THEM[path] ?? []).some((p) => can(p));
}
