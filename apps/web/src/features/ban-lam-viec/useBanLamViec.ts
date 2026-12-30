// [2026-12-23 12:30 AM Nguyễn Văn Thủy] BL-25 — đọc bàn làm việc của lõi một chỗ: ghế theo chi nhánh đang làm, khối việc của bàn theo vai (đóng góp)
/**
 * BÀN LÀM VIỆC CỦA LÕI (opensilk_workspace@1) — dùng ở trang Bàn làm việc và bảng chức năng phân hệ.
 *   GET /api/v1/workspace[?seat=]          ghế của người dùng + bàn theo vai của ghế (khung khối, chưa có số)
 *   GET /api/v1/workspace/blocks/:khối     số việc của một khối, lõi kiểm lại quyền + lọc theo nơi của ghế
 * Ghế = vai × nơi. Đang làm ở một chi nhánh thì đọc bằng ghế của chi nhánh đó; không có thì ghế lõi nhớ.
 * Việc khai ở apps/api/src/modules/access/desks.ts (mỗi việc một mã quyền trong modules/phan-quyen/permissions).
 */
import { useMemo } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type MucViec = 'error' | 'warning' | 'info';
export interface Viec { key: string; label: string; count: number; level: MucViec; openAt: string; area: string; oldest?: string | null; amount?: number }
export interface Ghe { id: string; role: string; roleLabel: string; place: { type: string; id?: string }; placeCode: string | null; selectable: boolean; reason: string | null }
export interface KhoiBan { key: string; kind: string; titleKey: string; state: string; reason: string | null; required?: boolean; money?: boolean }
export type TrangThaiBan = 'ok' | 'no_seat' | 'missing' | 'ambiguous';
interface MoBan { seats: Ghe[]; current: string | null; issue: string | null; desk: { state: TrangThaiBan; reason: string | null; version?: number; blocks: KhoiBan[] }; hidden?: string[] }
interface DocKhoi { state: string; reason: string | null; rows: Omit<Viec, 'key'>[] }

export const LY_DO_BAN: Record<Exclude<TrangThaiBan, 'ok'>, string> = {
  no_seat: 'Bạn chưa được giao nơi làm việc: nhờ người quản trị gán vai theo chi nhánh ở Phân quyền (HT12).',
  missing: 'Vai của bạn chưa có bàn làm việc mẫu.',
  ambiguous: 'Vai của bạn khớp nhiều bàn mẫu: báo người quản trị.',
};
// [2026-12-30 05:37 AM Nguyễn Văn Thủy] VFER-D1 — no_seat có hai lý do của lõi: chưa được giao ghế nào (WS-NO-SEAT…) hay đã có ghế mà chưa chọn
//   (WS-SEAT-REQUIRED, mã của WORKSPACE_REASONS) — người đã được giao không bị báo "chưa được giao" (đóng góp)
export const lyDoBan = (state: Exclude<TrangThaiBan, 'ok'>, reason: string | null): string =>
  state === 'no_seat' && reason === 'WS-SEAT-REQUIRED' ? 'Bạn đang xem mọi vai trò: chọn một vai trò làm việc ở nút vai trò trên cùng để xem việc cần làm của vai đó.' : LY_DO_BAN[state];
const RANK: Record<MucViec, number> = { error: 0, warning: 1, info: 2 };

export function useBanLamViec(cn: string) {
  // [2026-12-23 09:30 PM Nguyễn Văn Thủy] BL-25 — đọc bàn đã áp mẫu của vai + khối tôi ẩn (GET /api/v1/ban-lam-viec, cùng khuôn GET /api/v1/workspace của lõi) (đóng góp)
  const ban = useQuery({ queryKey: ['workspace-open'], queryFn: () => api.get<MoBan>('/api/v1/ban-lam-viec'), staleTime: 60_000, retry: false });
  const ghe = (cn && ban.data?.seats.find((s) => s.selectable && s.placeCode === cn)?.id) || ban.data?.current || null;
  const khac = !!ghe && ghe !== ban.data?.current;
  const banGhe = useQuery({ queryKey: ['workspace-open', ghe], enabled: khac, queryFn: () => api.get<MoBan>('/api/v1/ban-lam-viec', { seat: ghe! }), staleTime: 60_000, retry: false });
  const moBan = khac ? banGhe.data : ban.data;
  const khoi = (moBan?.desk.blocks ?? []).filter((b) => b.kind === 'alerts' && b.state === 'ok');
  const doc = useQueries({ queries: khoi.map((b) => ({ queryKey: ['workspace-block', ghe, b.key], enabled: !!ghe, staleTime: 60_000, retry: false,
    queryFn: () => api.get<DocKhoi>(`/api/v1/workspace/blocks/${b.key}`, { seat: ghe! }) })) });
  const moc = doc.map((q) => q.dataUpdatedAt).join(',');
  const viec = useMemo((): Viec[] => doc
    .flatMap((q, i) => (q.data?.state === 'ok' ? q.data.rows.map((r, j) => ({ ...r, key: `${khoi[i]!.key}:${j}` })) : []))
    .sort((a, b) => RANK[a.level] - RANK[b.level] || b.count - a.count),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [moc]);
  const lamMoi = () => { void ban.refetch(); if (khac) void banGhe.refetch(); doc.forEach((q) => void q.refetch()); };
  return { loading: ban.isLoading, error: ban.error, state: moBan?.desk.state ?? null, reason: moBan?.desk.reason ?? null, ghe: moBan?.seats.find((s) => s.id === ghe) ?? null, viec, lamMoi,
    khoi: moBan?.desk.blocks ?? [], an: moBan?.hidden ?? [], phienBan: moBan?.desk.version ?? null };
}
