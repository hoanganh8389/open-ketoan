// [2026-12-29 08:25 PM Nguyễn Văn Thủy] POS-VAO-BAN-HANG — một chỗ lấy màn của module để nhúng thành thẻ của màn lõi (BH29 Bán lẻ tại quầy,
//   BH10 / BH11 nguồn Máy POS): khung không import mã module, chỉ tra sổ đăng ký SDK_WEB; module tắt hoặc thiếu quyền thì không có thẻ (đóng góp)
import type { ComponentType } from 'react';
import { useAuth } from '@/lib/auth';
import { useEnabledModules } from '../layout/useAppMenu';
import { SDK_WEB } from './sdk-modules';

/** Màn nhúng nhận `nhung`: bỏ tiêu đề riêng, dùng tiêu đề + mã màn của màn chứa nó. */
export type MoDuleNhung = ComponentType<{ nhung?: boolean }>;

export function useTheModule(moduleKey: string, path: string): { C: MoDuleNhung | null; co: boolean } {
  const { can } = useAuth();
  const enabled = useEnabledModules();
  const route = SDK_WEB.find((m) => m.meta.key === moduleKey)?.routes.find((r) => r.path === path) as { component: MoDuleNhung; permission?: string } | undefined;
  const co = Boolean(route && (!enabled || enabled.has(moduleKey)) && (!route.permission || can(route.permission)));
  return { C: route?.component ?? null, co };
}
