// [2026-11-13 05:30 PM kiennt] PHAN-QUYEN — bản thử: menu / nút theo màn hình phân hệ đã đăng ký và quyền của người dùng (đóng góp)
// [2026-12-22 07:30 PM Nguyễn Văn Thủy] KHUNG-ERP — nút của màn khai ở src/screens (route giao diện), không gọi API sổ màn nữa; tên nút tiếng Anh (đóng góp)
/**
 * ============================================================================================================================
 * NÚT THEO QUYỀN (SCREEN ACTIONS)
 * ----------------------------------------------------------------------------------------------------------------------------
 *   const can = useScreenActions('kho.chuyen-kho');   // { read, create, update, approveIssue, cancel… } theo quyền của người đăng nhập
 *   {can.update && <button>Sửa</button>}
 * Nút của màn và mã quyền gác nút khai ở src/screens/<nhóm menu>.ts (actions). Không viết cứng mã quyền trong trang.
 * Màn chưa khai → mọi nút true (như cũ; máy chủ vẫn chặn).
 * ============================================================================================================================
 */
import { useMemo } from 'react';
import { useAuth } from './auth';
import { screenById } from '../screens';
import { duocBam } from '../screens/types';

/** Nút người dùng được bấm ở màn `id`: { <tên nút>: boolean }. Nút chưa khai → true. */
export function useScreenActions(id: string): Record<string, boolean> {
  const { can } = useAuth();
  return useMemo(() => {
    const out: Record<string, boolean> = {};
    for (const [k, a] of Object.entries(screenById(id)?.actions ?? {})) out[k] = duocBam(a, can);
    return new Proxy(out, { get: (o, p: string) => (p in o ? o[p] : true) });
  }, [id, can]);
}
