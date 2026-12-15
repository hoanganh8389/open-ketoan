// [2026-12-09 08:54 PM Johnny Chu - Chu Hoàng Anh] BAN-SOI-OKT — bước 3: bộ chuyển cho thanh Bàn soi của lõi (@bizcity/web-shell/inspector-bar)
/**
 * Thanh Bàn soi đọc qua một hàm `call(actionId, input)`. apps/web không dùng action-client của web-shell nên đi qua `api`
 * sẵn có: cùng token phiên, cùng khay Mã tra cứu như mọi lời gọi khác. Chỉ bốn action ĐỌC; lõi không mount `core.inspect.sample`
 * trên đường của app (docs/core/07-ban-soi.md bước 2).
 */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

const T = '/api/v1/system/inspect/traces';
const enc = encodeURIComponent;

export const banSoiCall = (id: string, input: Record<string, unknown>): Promise<unknown> => {
  switch (id) {
    // getQuiet: thiếu quyền (403) thì thanh tự ẩn, không bật khay Mã tra cứu
    case 'core.inspect.traces': return api.getQuiet(T, { limit: Number(input.limit ?? 20) });
    case 'core.inspect.trace': return api.get(`${T}/${enc(String(input.traceId))}`);
    case 'core.inspect.links': return api.get(`${T}/${enc(String(input.traceId))}/links`);
    case 'core.inspect.caches': return api.get('/api/v1/system/inspect/caches');
    default: return Promise.reject({ code: 'NOT_FOUND', message: `Bàn soi không gọi ${id}` });
  }
};

/** Bàn soi đang bật trên máy chủ (`enabled:true`)? Chỉ hỏi khi người dùng có quyền xem (`coQuyen`). */
export function useBanSoiBat(coQuyen: boolean): boolean {
  const q = useQuery({
    queryKey: ['ban-soi', 'bat'],
    queryFn: () => api.getQuiet<{ enabled?: boolean }>(T, { limit: 1 }),
    enabled: coQuyen,
    staleTime: 60_000,
    retry: false,
  });
  const r = q.data as { enabled?: boolean; data?: { enabled?: boolean } } | undefined;
  return coQuyen && (r?.data?.enabled ?? r?.enabled) === true;
}
