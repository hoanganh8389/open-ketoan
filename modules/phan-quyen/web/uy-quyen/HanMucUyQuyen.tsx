// [2026-12-27 01:28 PM Johnny Chu - Chu Hoàng Anh] BL-16 — lát 2: HT12: giao phân công có hạn mức duyệt và / hoặc giờ hết hiệu lực (uỷ quyền theo giờ); FR29, FR31
/**
 * Mục "Hạn mức duyệt và uỷ quyền có hạn" trong hộp Tài khoản (SuaTaiKhoan). Một dòng = người × vai trò × nơi (đơn vị / chi nhánh / kho) × hạn mức × giờ hết.
 * Gán qua POST /api/v1/users/:id/roles (core.roles.assign: amountMax, validUntil); thu hồi qua …/roles/:id/revoke. Hạn mức chỉ áp cho quyền duyệt
 * (vd duyệt xuất phiếu chuyển kho); hết giờ thì máy chủ từ chối, không cần ai thu hồi. Thiết kế: docs/dac-ta-nghiep-vu/van-hanh-chuoi/bl-16-thiet-ke.md.
 */
// [2026-12-29 10:31 PM Nguyễn Văn Thủy] O-NGAY — ô gốc ngày / giờ → NgayInput / NgayGioInput theo rào o-ngay-goc (đóng góp)
import { useState } from 'react';
import { ErrorBox, errorText, useApi, useQuery, useQueryClient, NgayGioInput } from '@ketoan/ui-kit';
import { needsPassword } from '../lib/matrix';
import { laRieng } from '../lib/luu-quyen';

export interface LanGan {
  id: string; role: string | null; tenantRoleId: string | null; scopeType: string; scopeId: string | null; active: boolean;
  validFrom: string; validTo: string | null; validUntil?: string | null; amountMax?: number | null;
}
interface Vai { id: string; code: string; label: string; isActive: boolean }
interface Noi { id: string; code: string; name: string; branchCode?: string }
type LoaiNoi = 'tenant' | 'branch' | 'warehouse';

const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;
const gio = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
/** Lần gán còn hiệu lực có hạn mức hoặc giờ hết — các lần gán thường hiện ở cây chi nhánh của hộp. */
export const coHan = (a: LanGan) => a.active && (a.amountMax != null || Boolean(a.validUntil));

export function HanMucUyQuyen({ userId }: { userId: string }) {
  const api = useApi();
  const qc = useQueryClient();
  const ds = useQuery({ queryKey: ['phan-quyen', 'lan-gan', userId], queryFn: () => api.get<{ assignments: LanGan[] }>(`/api/v1/users/${userId}/roles`) });
  const roles = useQuery({ queryKey: ['phan-quyen', 'roles'], queryFn: () => api.get<Vai[]>('/api/v1/roles') });
  const branches = useQuery({ queryKey: ['phan-quyen', 'branches'], queryFn: () => api.get<Noi[]>('/api/v1/branches') });
  const khos = useQuery({ queryKey: ['phan-quyen', 'warehouses'], queryFn: () => api.get<Noi[]>('/api/v1/warehouses') });
  const [vai, setVai] = useState('');
  const [loai, setLoai] = useState<LoaiNoi>('branch');
  const [noi, setNoi] = useState('');
  const [hanMuc, setHanMuc] = useState('');
  const [den, setDen] = useState('');
  const [mk, setMk] = useState('');
  const [hoiMk, setHoiMk] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [ban, setBan] = useState(false);

  const tenVai = (a: LanGan) => roles.data?.find((r) => r.code === a.role || String(r.id) === String(a.tenantRoleId))?.label ?? a.role ?? '';
  const tenNoi = (a: LanGan) => (a.scopeType === 'tenant' ? 'Toàn đơn vị'
    : (a.scopeType === 'warehouse' ? khos.data : branches.data)?.find((x) => String(x.id) === String(a.scopeId))?.code ?? a.scopeId ?? '');
  const chay = async (viec: (xn: { confirmPassword?: string }) => Promise<unknown>) => {
    setBan(true); setLoi(null);
    try {
      await viec(hoiMk && mk ? { confirmPassword: mk } : {});
      await qc.invalidateQueries({ queryKey: ['phan-quyen'] });
      return true;
    } catch (e) {
      const msg = errorText(e);
      if (needsPassword(msg) && !hoiMk) { setHoiMk(true); setLoi('Việc rủi ro cao: nhập mật khẩu của bạn rồi bấm lại.'); } else setLoi(msg);
      return false;
    } finally { setMk(''); setBan(false); }
  };
  const so = Number(hanMuc.replace(/[^0-9]/g, ''));
  const thieu = !vai ? 'Chọn vai trò' : loai !== 'tenant' && !noi ? 'Chọn nơi' : !so && !den ? 'Nhập hạn mức duyệt hoặc giờ hết hiệu lực' : den && new Date(den).getTime() <= Date.now() ? 'Giờ hết hiệu lực phải sau bây giờ' : '';
  const giao = () => chay((xn) => api.post(`/api/v1/users/${userId}/roles`, {
    role: vai, scope: loai === 'tenant' ? { type: 'tenant' } : { type: loai, id: noi }, reason: 'Hạn mức / uỷ quyền có hạn (HT12)',
    ...(so ? { amountMax: so } : {}), ...(den ? { validUntil: new Date(den).toISOString() } : {}), ...xn,
  })).then((x) => { if (x) { setHanMuc(''); setDen(''); } });
  const thuHoi = (a: LanGan) => chay((xn) => api.post(`/api/v1/users/${userId}/roles/${a.id}/revoke`, { reason: 'Thu hồi hạn mức / uỷ quyền có hạn (HT12)', ...xn }));

  const dong = (ds.data?.assignments ?? []).filter(coHan);
  const dsNoi = loai === 'warehouse' ? khos.data ?? [] : branches.data ?? [];
  return (
    <div className="pq-uy-quyen" style={{ gridColumn: '1 / -1', marginTop: 8, borderTop: '1px solid var(--line, #e2e8f0)', paddingTop: 8 }}>
      <b>Hạn mức duyệt và uỷ quyền có hạn</b>
      <div className="muted" style={{ fontSize: 12 }}>Hạn mức chỉ áp cho quyền duyệt (vd duyệt xuất phiếu chuyển kho). Hết giờ thì máy chủ tự từ chối. Vai trò và nơi trùng một dòng đang có thì giữ dòng cũ: thu hồi dòng cũ trước.</div>
      {dong.length ? (
        <ul style={{ listStyle: 'none', padding: 0, margin: '6px 0 0' }}>{dong.map((a) => (
          <li key={a.id} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '3px 0' }}>
            <b>{tenVai(a)}</b><span>{tenNoi(a)}</span>
            <span>Hạn mức duyệt: {a.amountMax != null ? vnd(a.amountMax) : 'Không giới hạn'}</span>
            <span>Hiệu lực đến: {a.validUntil ? gio(a.validUntil) : a.validTo ?? 'Không hạn'}</span>
            <button type="button" className="btn btn-xs" disabled={ban} onClick={() => void thuHoi(a)}>Thu hồi</button>
          </li>
        ))}</ul>
      ) : <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>Chưa có phân công nào có hạn mức hoặc giờ hết.</div>}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 6 }}>
        <label>Vai trò<br /><select className="input input-sm" value={vai} onChange={(e) => setVai(e.target.value)}>
          <option value="">Chọn…</option>
          {(roles.data ?? []).filter((r) => r.isActive && !laRieng(r.code)).map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
        </select></label>
        <label>Nơi<br /><select className="input input-sm" value={loai} onChange={(e) => { setLoai(e.target.value as LoaiNoi); setNoi(''); }}>
          <option value="tenant">Toàn đơn vị</option><option value="branch">Chi nhánh</option><option value="warehouse">Kho</option>
        </select>{' '}
        {loai !== 'tenant' && <select className="input input-sm" value={noi} onChange={(e) => setNoi(e.target.value)}>
          <option value="">Chọn…</option>
          {dsNoi.map((x) => <option key={x.id} value={String(x.id)}>{x.code} · {x.name}</option>)}
        </select>}</label>
        <label>Hạn mức duyệt (đ)<br /><input className="input input-sm" inputMode="numeric" placeholder="Không giới hạn" value={hanMuc} onChange={(e) => setHanMuc(e.target.value)} /></label>
        <label>Hiệu lực đến<br /><NgayGioInput className="input input-sm" value={den} onChange={(e) => setDen(e.target.value)} /></label>
        <button type="button" className="btn btn-sm" disabled={ban || Boolean(thieu)} title={thieu || 'Giao phân công có hạn mức / giờ hết'} onClick={() => void giao()}>Giao</button>
      </div>
      {hoiMk ? <label style={{ display: 'block', marginTop: 6 }}>Mật khẩu của bạn <input className="input input-sm" type="password" autoComplete="current-password" value={mk} onChange={(e) => setMk(e.target.value)} /></label> : null}
      {loi ? <ErrorBox error={loi} /> : null}
    </div>
  );
}
