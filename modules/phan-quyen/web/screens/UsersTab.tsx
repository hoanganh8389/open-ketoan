/**
 * Thẻ NGƯỜI DÙNG: chọn một người → "Xem như" (quyền hiệu lực và nguồn của nó), lịch sử gán vai trò, gán / thu hồi vai trò
 * hệ thống bổ sung hoặc vai trò của đơn vị. Quyền hiệu lực do máy chủ tính cùng công thức với đường yêu cầu.
 */
import { useState } from 'react';
import { DataGrid, Empty, ErrorBox, Field, Loading, errorText, useApi, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { FS, groupPermissions, ROLE_TEXT, type MatrixData } from '../lib/matrix';
import { WriteDialog } from './WriteDialog';
import { GioiHanChiNhanh } from './GioiHanChiNhanh'; // [2026-11-14 11:00 PM kiennt] NT-HT-003 — công tắc + bảng rà (đóng góp)
import { ViecKhongAiLam } from './ViecKhongAiLam'; // [2026-12-21 10:30 AM kiennt] BL-17 — việc đang mở không ai làm được (đóng góp)

interface UserRow { id: string; email: string; fullName: string; role: string; isActive: boolean }
interface Effective { userId: string; isActive: boolean; primaryRole: string; roles: string[]; baseRoles: string[]; allow: string[]; deny: string[]; permissions: string[] }
interface Assignment { id: string; role: string | null; tenantRoleId: string | null; scopeType: string; scopeId: string | null; validFrom: string; validTo: string | null; reason: string; grantedBy: string; revokedAt: string | null; revokeReason: string | null; active: boolean }
interface History { primaryRole: string; assignments: Assignment[] }
interface TenantRole { id: string; code: string; label: string; isActive: boolean }
// PHASE-028 W5 đợt 1: gán có phạm vi chi nhánh — chỉ có tác dụng ở cửa nạp chứng từ (route kiểm theo chi nhánh)
interface Branch { id: string; code: string; name: string; isActive: boolean }
// [2026-11-09 03:20 PM kiennt] PHASE-028 — S028-19: gán vai trò theo một kho (cửa nạp chứng từ có dòng hàng kiểm theo kho)
interface Warehouse { id: string; code: string; name: string; branchCode: string; isActive: boolean }
// [2026-11-17 04:40 PM khanhtd] NT-HT-003 — GĐ5: gán vai trò theo vùng (nút sơ đồ tổ chức, gồm cây con)
interface Vung { id: string; code: string; name: string; level: number; isActive: boolean; branches: number }

const SYSTEM_ROLES: { value: string; label: string }[] = [
  { value: 'owner', label: 'Chủ đơn vị' }, { value: 'chief_accountant', label: 'Kế toán trưởng' }, { value: 'accountant', label: 'Kế toán' },
  { value: 'viewer', label: 'Người xem' }, { value: 'developer', label: 'Nhà phát triển' }, { value: 'auditor', label: 'Kiểm soát' },
  { value: 'staff', label: 'Nhân viên (chỉ theo chi nhánh)' }, // [2026-11-17 02:25 PM khanhtd] NT-HT-003 — vai trò staff (Nhân viên, migration 0149)
];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function UsersTab({ initialUserId = null }: { initialUserId?: string | null } = {}) {
  const api = useApi();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [userId, setUserId] = useState<string | null>(initialUserId && /^\d+$/.test(initialUserId) ? initialUserId : null);
  const [assigning, setAssigning] = useState(false);
  const [revoking, setRevoking] = useState<Assignment | null>(null);
  const [mode, setMode] = useState<'system' | 'tenant'>('tenant');
  const [role, setRole] = useState('viewer');
  const [tenantRoleId, setTenantRoleId] = useState(''); // [2026-12-10 09:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c-web (DOT-2 §5d-2c): giữ MÃ vai của đơn vị (gán theo lõi trỏ vai bằng mã)
  const [validTo, setValidTo] = useState('');
  const [scopeType, setScopeType] = useState<'tenant' | 'branch' | 'warehouse' | 'org_unit'>('tenant');
  const [vungId, setVungId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');

  const users = useQuery({ queryKey: ['phan-quyen', 'users'], queryFn: () => api.get<UserRow[]>('/api/v1/users') });
  const roles = useQuery({ queryKey: ['phan-quyen', 'roles'], queryFn: () => api.get<TenantRole[]>('/api/v1/roles') });
  // Nhãn tiếng Việt của quyền cho phần "Xem như" (cùng khoá đệm với thẻ Ma trận / Vai trò).
  const matrix = useQuery({ queryKey: ['phan-quyen', 'matrix'], queryFn: () => api.get<MatrixData>('/api/v1/roles/matrix') });
  const labels = new Map((matrix.data?.permissions ?? []).map((p) => [p.key, p] as const));
  const branches = useQuery({ queryKey: ['phan-quyen', 'branches'], queryFn: () => api.get<Branch[]>('/api/v1/branches') });
  const warehouses = useQuery({ queryKey: ['phan-quyen', 'warehouses'], queryFn: () => api.get<Warehouse[]>('/api/v1/warehouses') });
  const vung = useQuery({ queryKey: ['phan-quyen', 'vung'], queryFn: () => api.get<Vung[]>('/api/v1/quyen-chi-nhanh/vung') });
  const vungName = (id: string | null): string => { const v = vung.data?.find((x) => String(x.id) === String(id)); return v ? `vùng ${v.code} · ${v.name} (${v.branches} cửa hàng)` : `vùng ${id}`; };
  const warehouseName = (id: string | null): string => { const w = warehouses.data?.find((x) => String(x.id) === String(id)); return w ? `kho ${w.code} · ${w.name}` : `kho ${id}`; };
  const branchName = (id: string | null): string => { const b = branches.data?.find((x) => String(x.id) === String(id)); return b ? `${b.code} · ${b.name}` : `chi nhánh ${id}`; };
  const effective = useQuery({ queryKey: ['phan-quyen', 'effective', userId], queryFn: () => api.get<Effective>(`/api/v1/users/${userId}/effective-permissions`), enabled: !!userId });
  const history = useQuery({ queryKey: ['phan-quyen', 'history', userId], queryFn: () => api.get<History>(`/api/v1/users/${userId}/roles`), enabled: !!userId });
  const refresh = () => qc.invalidateQueries({ queryKey: ['phan-quyen'] });

  // [2026-11-16 10:00 AM kiennt] NT-HT-003 — vai trò gán thêm toàn đơn vị hiện cạnh vai trò chính (vd "Người xem · + Chủ đơn vị") (đóng góp)
  const them = useQuery({ queryKey: ['phan-quyen', 'vai-tro-them'], queryFn: () => api.get<Record<string, { ma: string | null; ten: string }[]>>('/api/v1/quyen-chi-nhanh/vai-tro-them'), retry: false });
  // [2026-12-14 11:17 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: nhận Chủ đơn vị theo mã vai, không theo tên
  const tenThem = (id: string) => (them.data?.[id] ?? []).map((x) => ({ ten: x.ma ? ROLE_TEXT[x.ma] ?? x.ma : x.ten, laChu: x.ma === 'owner' }));
  const list = (users.data ?? []).filter((u) => !q.trim() || `${u.fullName} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase()));
  const picked = users.data?.find((u) => u.id === userId);
  const activeTenantRoles = (roles.data ?? []).filter((r) => r.isActive);
  const roleName = (a: Assignment): string => a.role ?? roles.data?.find((r) => r.id === a.tenantRoleId)?.label ?? `vai trò đơn vị ${a.tenantRoleId}`;

  const closeAssign = () => { setAssigning(false); setValidTo(''); setScopeType('tenant'); setBranchId(''); setWarehouseId(''); setVungId(''); };
  const assignValid = (mode === 'system' ? !!role : !!tenantRoleId) && (!validTo || DATE_RE.test(validTo)) && (scopeType === 'tenant' || (scopeType === 'branch' ? !!branchId : scopeType === 'org_unit' ? !!vungId : !!warehouseId));

  return (
    <>
    <GioiHanChiNhanh />
    <ViecKhongAiLam />
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 340px) 1fr', gap: 16, alignItems: 'start' }}>
      <div className="card card-body">
        <input className="input" style={{ width: '100%', fontSize: FS.body }} placeholder="Tìm người dùng" value={q} onChange={(e) => setQ(e.target.value)} />
        {users.isLoading ? <Loading /> : users.error ? <ErrorBox error={errorText(users.error)} /> : !list.length ? <Empty /> : (
          <ul style={{ listStyle: 'none', padding: 0, margin: '10px 0 0', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {list.map((u) => {
              const active = u.id === userId;
              return (
                <li key={u.id}>
                  <button type="button" onClick={() => setUserId(u.id)}
                    style={{ width: '100%', textAlign: 'left', padding: '8px 12px', borderRadius: 6, border: 'none', cursor: 'pointer', fontFamily: 'inherit', color: 'inherit',
                      background: active ? 'rgba(100,116,139,.22)' : 'transparent', opacity: u.isActive ? 1 : 0.6 }}>
                    <div style={{ fontSize: FS.body, fontWeight: 600 }}>{u.fullName}</div>
                    <div className="muted" style={{ fontSize: FS.small, marginTop: 2 }}>{u.email} · {ROLE_TEXT[u.role] ?? u.role}
                      {tenThem(u.id).map((t) => <strong key={t.ten} title="Vai trò gán thêm toàn đơn vị (HT12) — quyền cộng vào vai trò chính" style={{ color: t.laChu ? '#b26a00' : undefined }}> · + {t.ten}</strong>)}
                      {u.isActive ? '' : ' · đã khoá'}</div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div>
        {!userId ? <div className="card card-body" style={{ fontSize: FS.body }}><Empty text="Chọn một người dùng ở bên trái để xem quyền hiệu lực và gán vai trò." /></div> : (
          <>
            <div className="card card-body">
              <h3 style={{ marginTop: 0, fontSize: FS.group, fontWeight: 600 }}>Xem như: {picked?.fullName ?? userId}</h3>
              {effective.isLoading ? <Loading /> : effective.error ? <ErrorBox error={errorText(effective.error)} /> : effective.data ? <EffectiveView e={effective.data} labels={labels} /> : null}
            </div>
            <div className="card card-body">
              <div className="row" style={{ gap: 12, alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: FS.group, fontWeight: 600 }}>Lịch sử gán vai trò</h3>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setAssigning(true)}>Gán vai trò</button>
              </div>
              {history.isLoading ? <Loading /> : history.error ? <ErrorBox error={errorText(history.error)} /> : !history.data?.assignments.length ? <Empty text="Chưa gán vai trò bổ sung." /> : (
                <div className="table-wrap">
                  <div style={{ fontSize: FS.body }}>
                  {/* // [2026-12-14 07:25 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
                  <DataGrid rows={history.data.assignments} rowKey={(a) => String(a.id)} footerLabel={false} maxHeight="none" rowClassName={(a) => (a.active ? '' : 'muted')} columns={[
                    { key: 'role', header: 'Vai trò', value: (a) => roleName(a), render: (a) => <>{roleName(a)}{a.tenantRoleId ? <> <span className="badge badge-info">đơn vị</span></> : null}</> },
                    { key: 'scope', header: 'Phạm vi', value: (a) => (a.scopeType === 'branch' ? branchName(a.scopeId) : a.scopeType === 'warehouse' ? warehouseName(a.scopeId) : a.scopeType === 'org_unit' ? vungName(a.scopeId) : a.scopeType === 'tenant' ? 'Cả đơn vị' : a.scopeType) },
                    { key: 'validFrom', header: 'Từ' },
                    { key: 'validTo', header: 'Đến', value: (a) => a.validTo ?? '—' },
                    { key: 'reason', header: 'Lý do' },
                    { key: 'status', header: 'Trạng thái', value: (a) => (a.revokedAt ? 'Đã thu hồi' : a.active ? 'Đang hiệu lực' : 'Chưa / hết hiệu lực'), render: (a) => (a.revokedAt ? <span className="badge">Đã thu hồi{a.revokeReason ? `: ${a.revokeReason}` : ''}</span> : a.active ? <span className="badge badge-ok">Đang hiệu lực</span> : <span className="badge badge-warn">Chưa / hết hiệu lực</span>) },
                    { key: 'nut', header: '', noFilter: true, noSort: true, render: (a) => (!a.revokedAt ? <button type="button" className="btn btn-xs" onClick={() => setRevoking(a)}>Thu hồi</button> : null) },
                  ]} />
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {assigning && userId ? (
        <WriteDialog title={`Gán vai trò cho ${picked?.fullName ?? userId}`} confirmLabel="Gán vai trò" valid={assignValid} onClose={closeAssign}
          onSubmit={async (v) => {
            await api.post(`/api/v1/users/${userId}/roles`, {
              // [2026-12-10 09:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c-web (DOT-2 §5d-2c): khuôn lõi core.roles.assign — role = khoá vai, scope { type, id }
              role: mode === 'system' ? role : tenantRoleId,
              scope: scopeType === 'branch' ? { type: scopeType, id: branchId } : scopeType === 'warehouse' ? { type: scopeType, id: warehouseId } : scopeType === 'org_unit' ? { type: scopeType, id: vungId } : { type: 'tenant' },
              ...(validTo ? { validTo } : {}), ...v,
            });
            await refresh();
          }}>
          <Field label="Loại vai trò">
            <select className="select" value={mode} onChange={(e) => setMode(e.target.value as 'system' | 'tenant')}>
              <option value="tenant">Vai trò của đơn vị</option>
              <option value="system">Vai trò hệ thống bổ sung</option>
            </select>
          </Field>
          {mode === 'system' ? (
            <Field label="Vai trò"><select className="select" value={role} onChange={(e) => setRole(e.target.value)}>{SYSTEM_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></Field>
          ) : (
            <Field label="Vai trò của đơn vị" hint={activeTenantRoles.length ? undefined : 'Chưa có vai trò đang dùng — tạo ở thẻ Vai trò'}>
              <select className="select" value={tenantRoleId} onChange={(e) => setTenantRoleId(e.target.value)}>
                <option value="">— chọn —</option>
                {activeTenantRoles.map((r) => <option key={r.id} value={r.code}>{r.label} ({r.code})</option>)}
              </select>
            </Field>
          )}
          <Field label="Phạm vi" hint={scopeType === 'branch' ? 'Chỉ có tác dụng khi nộp chứng từ của chi nhánh này (cửa nạp); không thành quyền ở chỗ khác' : scopeType === 'warehouse' ? 'Chỉ có tác dụng khi nộp chứng từ có dòng hàng của kho này (bán, mua, trả, chuyển kho — kho xuất, điều chỉnh); phiếu không có hàng không được' : scopeType === 'org_unit' ? 'Vai trò có hiệu lực ở mọi cửa hàng thuộc nút này và các nút con (sơ đồ tổ chức DM16); cửa hàng chuyển vùng thì quyền đổi theo. Cần bật giới hạn theo chi nhánh' : undefined}>
            <select className="select" value={scopeType} onChange={(e) => setScopeType(e.target.value as 'tenant' | 'branch' | 'warehouse' | 'org_unit')}>
              <option value="tenant">Cả đơn vị</option>
              <option value="branch">Một chi nhánh</option>
              <option value="warehouse">Một kho</option>
              <option value="org_unit">Một vùng (nút sơ đồ tổ chức)</option>
            </select>
          </Field>
          {scopeType === 'warehouse' ? (
            <Field label="Kho">
              <select className="select" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                <option value="">— chọn —</option>
                {(warehouses.data ?? []).filter((w) => w.isActive).map((w) => <option key={w.id} value={String(w.id)}>{w.code} · {w.name} ({w.branchCode})</option>)}
              </select>
            </Field>
          ) : null}
          {scopeType === 'org_unit' ? (
            <Field label="Vùng">
              <select className="select" value={vungId} onChange={(e) => setVungId(e.target.value)}>
                <option value="">— chọn —</option>
                {(vung.data ?? []).filter((v) => v.isActive).map((v) => <option key={v.id} value={String(v.id)}>{'  '.repeat(Math.max(0, v.level - 1))}{v.code} · {v.name} ({v.branches} cửa hàng)</option>)}
              </select>
            </Field>
          ) : null}
          {scopeType === 'branch' ? (
            <Field label="Chi nhánh">
              <select className="select" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                <option value="">— chọn —</option>
                {(branches.data ?? []).filter((b) => b.isActive).map((b) => <option key={b.id} value={String(b.id)}>{b.code} · {b.name}</option>)}
              </select>
            </Field>
          ) : null}
          <Field label="Hết hiệu lực sau ngày" hint="Bỏ trống = không hạn. Dạng YYYY-MM-DD, gồm cả ngày này">
            <input className="input" placeholder="2026-12-31" value={validTo} onChange={(e) => setValidTo(e.target.value)} />
          </Field>
        </WriteDialog>
      ) : null}

      {revoking && userId ? (
        <WriteDialog title={`Thu hồi vai trò ${roleName(revoking)}`} confirmLabel="Thu hồi" onClose={() => setRevoking(null)}
          onSubmit={async (v) => {
            await api.post(`/api/v1/users/${userId}/roles/${revoking.id}/revoke`, { reason: v.reason });
            await refresh();
          }}>
          <p>Người dùng mất quyền của vai trò này ngay, không phải đăng nhập lại. Dòng gán giữ trong lịch sử.</p>
        </WriteDialog>
      ) : null}
    </div>
    </>
  );
}

function EffectiveView({ e, labels }: { e: Effective; labels: ReadonlyMap<string, { label: string; module: string; risk: 'low' | 'high' }> }) {
  const groups = groupPermissions(e.permissions.map((key) => {
    const p = labels.get(key);
    return { key, label: p?.label ?? key, module: p?.module ?? 'core', risk: p?.risk ?? ('low' as const), resource: null, operation: null };
  }));
  return (
    <div style={{ fontSize: FS.body }}>
      <p>Vai trò chính: <strong>{ROLE_TEXT[e.primaryRole] ?? e.primaryRole}</strong>{e.roles.length > 1 ? <> · bổ sung: {e.roles.filter((r) => r !== e.primaryRole).map((r) => ROLE_TEXT[r] ?? r).join(', ')}</> : null}{e.baseRoles.length ? <> · nền của vai trò đơn vị: {e.baseRoles.map((r) => ROLE_TEXT[r] ?? r).join(', ')}</> : null}</p>
      {e.allow.length ? <p>Luật Cho riêng: {e.allow.map((p) => <code key={p} style={{ marginRight: 6 }}>{p}</code>)}</p> : null}
      {e.deny.length ? <p>Luật Cấm: {e.deny.map((p) => <code key={p} style={{ marginRight: 6, color: '#991b1b' }}>{p}</code>)}{e.roles.includes('owner') ? ' (không áp cho chủ đơn vị)' : ''}</p> : null}
      <p><strong>{e.permissions.length}</strong> quyền hiệu lực{e.isActive ? '' : ' (tài khoản đã khoá)'}:</p>
      <details>
        <summary>Xem danh sách quyền</summary>
        {groups.map((g) => (
          <div key={g.module} style={{ marginTop: 8 }}>
            <div style={{ fontWeight: 600 }}>{g.label}</div>
            <div className="muted" style={{ fontSize: FS.small, lineHeight: 1.6 }}>{g.items.map((p) => <span key={p.key} title={p.key} style={{ marginRight: 12 }}>{p.label}</span>)}</div>
          </div>
        ))}
      </details>
    </div>
  );
}
