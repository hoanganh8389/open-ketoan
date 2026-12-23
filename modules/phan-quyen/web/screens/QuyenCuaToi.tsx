/** Quyền của tôi: người đang đăng nhập xem mình được làm gì — dùng lại hộp xem quyền XemQuyen của HT12, chỉ đọc. */
// [2026-12-22 09:30 PM Nguyễn Văn Thủy] HT12-CHUAN — mục "Quyền của tôi" ở menu tài khoản (đóng góp)
import { ErrorBox, Loading, errorText, useApi, useQuery } from '@ketoan/ui-kit';
import { XemQuyen } from './RoleEditor';

interface Me { fullName: string; permissions: string[] }
interface QuyenChiNhanh { theoChiNhanh?: Record<string, string[]> }

export function QuyenCuaToi() {
  const api = useApi();
  const me = useQuery({ queryKey: ['phan-quyen', 'cua-toi', 'me'], queryFn: () => api.get<Me>('/api/v1/auth/me') });
  const cn = useQuery({ queryKey: ['phan-quyen', 'cua-toi', 'chi-nhanh'], queryFn: () => api.get<QuyenChiNhanh>('/api/v1/quyen-chi-nhanh'), retry: false });
  if (me.isLoading || cn.isLoading) return <Loading />;
  if (me.error || !me.data) return <ErrorBox error={errorText(me.error)} />;
  const toan = new Set(me.data.permissions);
  const co = new Set(toan);
  for (const ds of Object.values(cn.data?.theoChiNhanh ?? {})) for (const k of ds) co.add(k);
  const dong = () => (window.history.length > 1 ? window.history.back() : window.location.assign('/'));
  return <XemQuyen tieuDe={`Quyền của tôi · ${co.size} quyền`} co={co} nguon={(k) => (toan.has(k) ? 'toàn đơn vị' : 'một số chi nhánh')} onClose={dong} />;
}
