// [2026-12-30 09:35 AM kiennt] NT-KHO-020 — danh sách của người có vai trò ở nhiều chi nhánh: gửi đủ các nơi có quyền (đóng góp)
import { useApi, useQuery } from '@ketoan/ui-kit';

export type MyBranches = { branches: string[] | null; theoChiNhanh: Record<string, string[]> };
/**
 * Tham số `branchCodes` của lệnh danh sách. Người làm mọi chi nhánh, hoặc đã chọn chi nhánh: gửi như đã chọn. Người gán theo chi nhánh mà không
 * chọn: gửi các nơi có quyền `permission` — nếu để trống, máy chủ chỉ giữ quyền chung của mọi nơi, người kiêm hai vai trò sẽ bị từ chối.
 */
export function branchCodesFor(me: MyBranches | undefined, permission: string, picked: string): string | undefined {
  if (picked) return picked;
  if (!me?.branches) return undefined;
  return me.branches.filter((b) => me.theoChiNhanh[b]?.includes(permission)).join(',') || undefined;
}
export function useBranchCodes(permission: string, picked: string): { ready: boolean; branchCodes: string | undefined } {
  const api = useApi();
  const q = useQuery({ queryKey: ['kk', 'chi-nhanh-cua-toi'], queryFn: () => api.get<MyBranches>('/api/v1/quyen-chi-nhanh'), staleTime: 60_000, retry: false });
  return { ready: !q.isLoading, branchCodes: branchCodesFor(q.data, permission, picked) };
}
