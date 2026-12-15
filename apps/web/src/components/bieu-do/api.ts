// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — phần dùng chung của báo cáo biểu đồ (/api/v1/bieu-do/*): kỳ, bộ lọc cây cơ cấu, hook gọi khối — mọi phân hệ dùng lại (đóng góp)
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type KyMa = 'hom-nay' | '7-ngay' | '28-ngay' | 'quy' | 'nam' | 'khoang';
export const KY: { ma: KyMa; nhan: string }[] = [
  { ma: 'hom-nay', nhan: 'Hôm nay' }, { ma: '7-ngay', nhan: '7 ngày' }, { ma: '28-ngay', nhan: '28 ngày' }, { ma: 'quy', nhan: 'Quý này' }, { ma: 'nam', nhan: 'Năm nay' },
  { ma: 'khoang', nhan: 'Khoảng ngày' }, // [2026-12-15 11:40 AM Nguyễn Văn Thủy] BIEU-DO — người xem chọn từ ngày – đến ngày
];

// ── Bộ lọc ────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type DonVi = { ma: string; ten: string; cap: string; tren: string; duong: string; dong: boolean };
export type BoLoc = { cap: string[]; donVi: DonVi[]; nhan: { ma: string; ten: string; soMa: number }[]; nhom: { ma: string; ten: string; tren: string }[] };

export function useBoLoc() {
  return useQuery({ queryKey: ['bieu-do', 'bo-loc'], queryFn: () => api.get<BoLoc>('/api/v1/bieu-do/bo-loc'), staleTime: 5 * 60_000 });
}

// ── Gọi khối ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Ky = { ma: KyMa; nhan: string; tu: string; den: string; soNgay: number; truocTu: string; truocDen: string };
export type TangGiam = number | null;
export type Loc = { ky: KyMa; tu?: string; den?: string; donVi?: string; nhan?: string; nhom?: string };
export type KetQuaKhoi<T> = { ky: Ky; phamVi: { soDonVi: number | null }; khoi: T };

/** Gọi một nhóm khối của một màn biểu đồ (`man` = 'ban-hang', sau này 'mua-hang'…); đổi tuỳ chọn một thẻ chỉ gọi lại khối của thẻ đó. */
export function useKhoi<T>(man: string, loc: Loc, khoi: string[], them: Record<string, string> = {}) {
  const q = { ky: loc.ky, ...(loc.ky === 'khoang' ? { tu: loc.tu, den: loc.den } : {}), donVi: loc.donVi, nhan: loc.nhan, nhom: loc.nhom, khoi: khoi.join(','), ...them };
  const du = loc.ky !== 'khoang' || Boolean(loc.tu && loc.den && loc.tu <= loc.den);
  return useQuery({
    queryKey: ['bieu-do', man, q],
    queryFn: ({ signal }) => api.get<KetQuaKhoi<T>>(`/api/v1/bieu-do/${man}`, q, signal),
    placeholderData: keepPreviousData, staleTime: 60_000, enabled: du,
  });
}
