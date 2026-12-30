// [2026-12-22 02:30 PM Nguyễn Văn Thủy] HT12-CHUAN — làm gọn như mẫu tham khảo: tiêu đề + nút, bỏ chữ giải thích, bỏ cột Loại / Vai trò nền (đóng góp)
// [2026-12-22 05:30 PM Nguyễn Văn Thủy] HT12-CHUAN — bỏ nút Đổi tên (sửa tên ngay ở trang Sửa); Nhân bản / Dùng mẫu mở trang Thêm điền sẵn quyền, không hộp hỏi (đóng góp)
/**
 * Thẻ PHÂN QUYỀN: danh sách nhóm quyền của đơn vị + nhóm mặc định. Thêm / Nhân bản / Dùng mẫu cùng mở trang Thêm (Mã, Tên, bảng chức năng);
 * nhóm Quyền riêng của từng tài khoản (r-rieng-*) không hiện ở đây — sửa ở thẻ Danh sách tài khoản.
 */
import { useState, type ReactNode } from 'react';
import { DataGrid, ErrorBox, Loading, errorText, useApi, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { WriteDialog } from './WriteDialog';
import { MOI, RoleEditor, XemQuyen, type TickSan } from './RoleEditor';
import { NutCaiDat, NutLamMoi, OChucNang, cotChucNang } from './NutChung';
import { NutBangKeQuyen } from './BangKeQuyen';
import { CaiDatPhanQuyen } from './CaiDatPhanQuyen';
import { SoSanhTab } from './SoSanhTab'; // [2026-12-22 03:45 PM Nguyễn Văn Thủy] HT12-CHUAN — tiện ích So sánh quyền (đóng góp)
// [2026-12-22 11:55 PM Nguyễn Văn Thủy] HT12-CHUAN — làm đơn giản: bỏ hẳn Nhập / Xuất JSON (đóng góp)
import { columnSummary, laVaiTroNen, roleLabel, toTenantKey, type MatrixData, type MatrixRole } from '../lib/matrix';
import { laRieng } from '../lib/luu-quyen';
import { docLichSu, gio, KHOA_LICH_SU, lanDoi, tenNguoi } from '../lib/nhat-ky';

interface RoleRow { id: string; code: string; label: string; kind: 'job' | 'privilege' | 'restriction'; baseRole: string | null; isActive: boolean; version: number; rules: number; holders: number; createdAt?: string }

/** Một dòng của bảng: tiêu đề nhóm, nhóm của đơn vị, hoặc nhóm mặc định (chỉ xem). */
type Row = { kind: 'group'; key: string; label: ReactNode } | { kind: 'tenant'; role: RoleRow } | { kind: 'system'; role: MatrixRole };

export function RolesTab() {
  const api = useApi();
  const qc = useQueryClient();
  const roles = useQuery({ queryKey: ['phan-quyen', 'roles'], queryFn: () => api.get<RoleRow[]>('/api/v1/roles') });
  const matrix = useQuery({ queryKey: ['phan-quyen', 'matrix'], queryFn: () => api.get<MatrixData>('/api/v1/roles/matrix') });
  const users = useQuery({ queryKey: ['phan-quyen', 'users'], queryFn: () => api.get<{ id: string; fullName: string }[]>('/api/v1/users') });
  const lichSu = useQuery({ queryKey: KHOA_LICH_SU, queryFn: () => docLichSu(api), retry: false });
  const doi = lanDoi(lichSu.data ?? []);
  const nguoi = (a: Parameters<typeof tenNguoi>[0]) => tenNguoi(a, users.data);
  const permCount = (id: string): number | null => (matrix.data ? columnSummary(matrix.data, id).allow : null);
  /** Trang đang mở thay cho danh sách: Sửa / Xem một nhóm, hoặc Thêm (có thể điền sẵn khi Nhân bản / Dùng mẫu). */
  const [editing, setEditing] = useState<{ id: string; san?: TickSan } | null>(null);
  const [maTran, setMaTran] = useState(false);
  /** Nhóm mặc định: Xem mở hộp xem nhanh (dùng chung với hộp tài khoản). */
  const [xem, setXem] = useState<{ id: string; ten: string } | null>(null);
  const [tat, setTat] = useState<RoleRow | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['phan-quyen'] });
  /** Hộp Cài đặt (bánh răng): quyền nhạy cảm + bắt nhập mật khẩu. */
  const [caiDat, setCaiDat] = useState(false);
  /** Quyền đang có (sau vai trò nền / Cấm) của một nhóm — làm sẵn cho trang Thêm. */
  const coCua = (id: string) => matrix.data?.cells[id]?.allow ?? [];
  const nhanBan = (id: string, code: string, label: string) =>
    setEditing({ id: MOI, san: { ma: toTenantKey(`${code.replace(/_/g, '-')}-ban-sao`), ten: `${label} (bản sao)`, co: coCua(id) } });
  // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — ba nhóm: Chủ đơn vị (toàn quyền) · Vai trò nền (hệ thống khai sẵn theo vị trí, chỉ xem) · Vai trò biến thể (đơn vị tự tạo, sửa tự do);
  //   vai trò mặc định chung (kế toán trưởng / kế toán / người xem…) không hiện nữa (đóng góp)
  const tenantRoles = (roles.data ?? []).filter((r) => !laRieng(r.code));
  const nen = tenantRoles.filter((r) => laVaiTroNen(r.code));
  const bienThe = tenantRoles.filter((r) => !laVaiTroNen(r.code));
  const nhat = (k: string, chu: string): Row => ({ kind: 'group', key: k, label: <span className="muted" style={{ fontWeight: 400 }}>{chu}</span> });
  const rows: Row[] = [
    { kind: 'group', key: 'owner', label: 'Chủ đơn vị' },
    ...(matrix.data?.roles ?? []).filter((r) => r.system && r.code === 'owner').map((role): Row => ({ kind: 'system', role })),
    { kind: 'group', key: 'nen', label: <>Vai trò nền <span className="muted" style={{ fontWeight: 400 }}>· hệ thống khai sẵn theo vị trí công việc, chỉ xem — muốn khác thì Nhân bản thành biến thể</span></> },
    ...(nen.length ? nen.map((role): Row => ({ kind: 'tenant', role })) : [nhat('nen-empty', 'Chưa có — bấm Cập nhật vai trò nền.')]),
    { kind: 'group', key: 'bien-the', label: <>Vai trò biến thể <span className="muted" style={{ fontWeight: 400 }}>· đơn vị tự tạo, tích quyền tự do</span></> },
    ...(bienThe.length ? bienThe.map((role): Row => ({ kind: 'tenant', role })) : [nhat('bien-the-empty', 'Chưa có — bấm + Thêm hoặc Nhân bản một vai trò nền.')]),
  ];
  const [dongBo, setDongBo] = useState<string | null>(null);
  const capNhatNen = async () => {
    if (!window.confirm('Cập nhật vai trò nền theo chuẩn của hệ thống?\n• Tạo vị trí còn thiếu\n• Tên và quyền của từng vai trò nền về đúng chuẩn\nVai trò biến thể và người đang được gán giữ nguyên.')) return;
    try {
      const k = await api.post<{ tao: number; doiTen: number; them: number; go: number; vaiTro: number }>('/api/v1/roles/vai-tro-nen/dong-bo', {});
      setDongBo(`Đã cập nhật ${k.vaiTro} vai trò nền: tạo mới ${k.tao}, đổi tên ${k.doiTen}, thêm ${k.them} quyền, gỡ ${k.go} quyền.`);
      await refresh();
    } catch (e) { setDongBo(`Không cập nhật được: ${errorText(e)}`); }
  };
  /** Mã nhóm ở bảng quyền: nhóm của đơn vị dạng tenant:<id>, nhóm mặc định giữ id gốc. */
  const idOf = (x: Exclude<Row, { kind: 'group' }>) => (x.kind === 'tenant' ? `tenant:${x.role.id}` : x.role.id);
  const tenOf = (x: Exclude<Row, { kind: 'group' }>) => (x.kind === 'tenant' ? x.role.label : roleLabel(x.role));

  if (editing) return <RoleEditor key={editing.id + (editing.san?.ma ?? '')} roleId={editing.id} san={editing.san} onClose={() => setEditing(null)} />;
  if (maTran) return <SoSanhTab onClose={() => setMaTran(false)} />;
  return (
    <div>
      {/* Nhóm mặc định: nền chìm, chữ nhạt — nhìn là biết không sửa được. */}
      <style>{'tr.pq-chi-xem td { background: #f3f4f6 !important; color: #6b7280; } tr.pq-chi-xem td a { color: #4b5563; }'}</style>
      <div className="card card-body row" style={{ gap: 8, alignItems: 'center' }}>
        <h3 style={{ margin: 0, flex: 1 }}>Danh sách vai trò</h3>
        <button type="button" className="btn btn-sm" onClick={() => void capNhatNen()}>Cập nhật vai trò nền</button>
        <button type="button" className="btn btn-sm" onClick={() => setMaTran(true)}>So sánh quyền</button>
        {/* [2026-12-29 08:30 PM Nguyễn Văn Thủy] BANG-KE-QUYEN — xuất / nhập bảng kê quyền vị trí (đóng góp) */}
        <NutBangKeQuyen matrix={matrix.data} />
        <NutCaiDat onClick={() => setCaiDat(true)} />
        <NutLamMoi onClick={() => void refresh()} />
        {/* [2026-12-23 04:15 PM Nguyễn Văn Thủy] HT12-CHUAN — bỏ Dùng mẫu có sẵn (đã có vai trò mặc định để Nhân bản) (đóng góp) */}
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setEditing({ id: MOI })}>+ Thêm</button>
      </div>
      {dongBo ? <div className="card card-body" style={{ background: '#f0f9ff', margin: '8px 0' }}>{dongBo}</div> : null}
      {roles.isLoading ? <Loading /> : roles.error ? <ErrorBox error={errorText(roles.error)} /> : (
        <DataGrid<Row> rows={rows} rowKey={(x) => (x.kind === 'group' ? `g:${x.key}` : `${x.kind}:${x.role.id}`)} footerLabel={false} maxHeight="none" gon={false} storageKey="ht12-phan-quyen"
          rowKind={(x) => (x.kind === 'group' ? 'group' : 'data')} groupLabel={(x) => (x.kind === 'group' ? x.label : null)}
          rowClassName={(x) => (x.kind === 'system' ? 'pq-chi-xem' : x.kind === 'tenant' && !x.role.isActive ? 'muted' : '')} columns={[
          { key: 'label', header: 'Tên', width: 220, value: (x) => (x.kind === 'group' ? '' : tenOf(x)), render: (x) => (x.kind === 'group' ? null : <>
            <a href="#" style={{ fontWeight: 600 }} onClick={(e) => { e.preventDefault(); if (x.kind === 'tenant') setEditing({ id: idOf(x) }); else setXem({ id: idOf(x), ten: tenOf(x) }); }}>{tenOf(x)}</a>
            <div className="muted" style={{ fontSize: 12 }}><code>{x.role.code}</code></div>
          </>) },
          { key: 'perms', header: 'Số quyền', value: (x) => (x.kind === 'group' ? '' : permCount(idOf(x)) ?? ''), render: (x) => (x.kind === 'group' ? null : permCount(idOf(x)) ?? '…') },
          { key: 'holders', header: 'Người giữ', value: (x) => (x.kind === 'tenant' ? x.role.holders : ''), render: (x) => (x.kind === 'tenant' ? x.role.holders : x.kind === 'system' ? <span className="muted">—</span> : null) },
          { key: 'isActive', header: 'Trạng thái', value: (x) => (x.kind === 'group' ? '' : x.kind === 'system' || x.role.isActive ? 'Đang dùng' : 'Vô hiệu'), render: (x) => (x.kind === 'group' ? null : x.kind === 'system' || x.role.isActive ? <span className="badge badge-ok">Đang dùng</span> : <span className="badge">Vô hiệu</span>) },
          { key: 'taoLuc', header: 'Ngày tạo', hidden: true, value: (x) => (x.kind === 'tenant' ? x.role.createdAt ?? '' : ''), render: (x) => (x.kind === 'tenant' ? gio(x.role.createdAt) : null) },
          { key: 'taoBoi', header: 'Người tạo', hidden: true, value: (x) => (x.kind === 'tenant' ? nguoi(doi.taoNhom.get(x.role.code)?.ai) : '') },
          { key: 'suaLuc', header: 'Ngày sửa', hidden: true, value: (x) => (x.kind === 'tenant' ? doi.suaNhom.get(x.role.code)?.luc ?? '' : ''), render: (x) => (x.kind === 'tenant' ? gio(doi.suaNhom.get(x.role.code)?.luc) : null) },
          { key: 'suaBoi', header: 'Người sửa', hidden: true, value: (x) => (x.kind === 'tenant' ? nguoi(doi.suaNhom.get(x.role.code)?.ai) : '') },
          cotChucNang<Row>((x) => (x.kind === 'group' ? null : <OChucNang ds={[
            x.kind === 'tenant' && !laVaiTroNen(x.role.code) ? { icon: 'sua', nhan: 'Sửa', onClick: () => setEditing({ id: idOf(x) }) } : x.kind === 'tenant' ? { icon: 'xem', nhan: 'Xem quyền', onClick: () => setEditing({ id: idOf(x) }) } : { icon: 'xem', nhan: 'Xem quyền', onClick: () => setXem({ id: idOf(x), ten: tenOf(x) }) },
            { icon: 'chep', nhan: 'Nhân bản', onClick: () => nhanBan(idOf(x), x.role.code, tenOf(x)), an: x.role.code === 'owner' },
            { icon: 'tat', nhan: x.kind === 'tenant' && x.role.isActive ? 'Vô hiệu' : 'Bật lại', onClick: () => x.kind === 'tenant' && setTat(x.role), an: x.kind !== 'tenant' },
          ]} />)),
        ]} />
      )}

      {caiDat ? <CaiDatPhanQuyen onClose={() => setCaiDat(false)} /> : null}

      {xem ? <XemQuyen tieuDe={`Quyền của vai trò ${xem.ten}`} co={new Set(coCua(xem.id))} nguon={() => xem.ten} onClose={() => setXem(null)} /> : null}

      {tat ? (
        <WriteDialog title={`${tat.isActive ? 'Vô hiệu' : 'Bật lại'} vai trò ${tat.label}`} confirmLabel={tat.isActive ? 'Vô hiệu' : 'Bật lại'} onClose={() => setTat(null)}
          onSubmit={async (v) => {
            await api.patch(`/api/v1/roles/${tat.id}`, { isActive: !tat.isActive, version: tat.version, reason: v.reason });
            await refresh();
          }}>
          <p>{tat.isActive ? `${tat.holders} người đang giữ vai trò này sẽ mất các quyền của vai trò.` : 'Người đang giữ vai trò nhận lại quyền của nhóm.'}</p>
        </WriteDialog>
      ) : null}
    </div>
  );
}
