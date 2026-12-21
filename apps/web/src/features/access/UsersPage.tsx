/**
 * Người dùng của đơn vị: thêm, đổi vai trò, khoá, đặt lại mật khẩu.
 * [2026-12-10 03:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b (Q046-14, DOT-2 §5d-2b): ngữ cảnh an toàn (https / localhost) đi action lõi — thêm người không đặt mật khẩu (lõi cấp mật khẩu tạm, hiện MỘT lần,
 *   người đó phải đổi khi đăng nhập lần đầu), khoá / mở khoá có lý do, đặt lại mật khẩu = mật khẩu tạm; việc rủi ro hỏi lại mật khẩu của quản trị.
 *   http qua LAN: khuôn cũ (quản trị đặt mật khẩu) — còn một bản phát hành.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useT } from '@bizcity/web-shell/i18n';
import { useNavigate } from 'react-router-dom';
import { ROLE_LABELS, type Role } from '@ketoan/contracts';
import { api, dungPhienLoi, errorText } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Field, Loading, Modal, useViewAgain } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
// [2026-12-15 11:02 AM Võ Hoàng] PHASE-047 — S047-40: khuôn MH11 (§3g) — ThanhDanhSach thay nút ở dòng tiêu đề: Thêm (Thêm người dùng) · Làm mới · Xuất · In · Cột · Hướng dẫn;
//   nút Phân quyền trên từng dòng thành việc trên dòng đã tích (Sửa · Phân quyền, chọn đúng một dòng) (đóng góp)
import { ThanhDanhSach, useChonDong, useNutBang } from '@/components/khung';

interface User { id: string; email: string; fullName: string; role: Role; isActive: boolean; lastLoginAt: string | null }
type Draft = Partial<User> & { isNew?: boolean; password?: string };
type UserOut = { user: { id: string }; temporaryPassword?: string };

export function UsersPage() {
  const [editing, setEditing] = useState<Draft | null>(null);
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['users'], queryFn: () => api.get<User[]>('/api/v1/users') });
  const { t } = useT();
  const nb = useNutBang();
  const rows = q.data ?? [];
  const ch = useChonDong(rows, (u) => u.id);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  return (
    <>
      <PageHeader title="Người dùng" code="HT01" subtitle="Tài khoản đăng nhập và vai trò của từng người" helpKey="nguoi-dung" />
      <div className="card">
        <ThanhDanhSach huongDan="nguoi-dung" bang={nb} lamMoi={() => void q.refetch()}
          them={{ chinh: { key: 'them', label: 'Thêm người dùng', onClick: () => setEditing({ isNew: true, role: 'accountant' }) }, luaChon: [] }}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? undefined : t('ketoan:hint.select_row')} onClick={() => mot && setEditing(mot)}>{t('modal.edit')}</button>
            {/* [2026-11-09 03:45 PM kiennt] PHASE-028 — giai đoạn 4.4: mở HT12 thẻ Người dùng với đúng người này (vai trò bổ sung, theo chi nhánh / kho, Xem như) */}
            <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? 'Gán vai trò bổ sung (cả đơn vị, chi nhánh, kho), xem quyền thực tế — mở HT12' : t('ketoan:hint.select_row')}
              onClick={() => mot && navigate(`/app/phan-quyen/vai-tro?tab=nguoi-dung&user=${mot.id}`)}>Phân quyền</button>
          </> }} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : (
          <DataGrid
            gon
            exportRef={nb.xuat}
            columnsRef={nb.cot}
            storageKey="ht01"
            rows={rows}
            rowKey={(u) => u.id}
            onRowClick={(u) => setEditing(u)}
            footerLabel={false}
            columns={[
              ch.cot,
              { key: 'fullName', header: 'Họ tên' },
              { key: 'email', header: 'Email' },
              { key: 'role', header: 'Vai trò', value: (u) => ROLE_LABELS[u.role] ?? u.role },
              { key: 'lastLoginAt', header: 'Đăng nhập gần nhất', value: (u) => dateTime(u.lastLoginAt), className: 'muted' },
              { key: 'isActive', header: 'Trạng thái', value: (u) => (u.isActive ? 'Hoạt động' : 'Đã khoá'), render: (u) => (u.isActive ? <span className="badge badge-ok">Hoạt động</span> : <span className="badge badge-gray">Đã khoá</span>) },
            ] satisfies Column<User>[]}
          />
        )}
      </div>
      {editing && <UserForm value={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function UserForm({ value, onClose }: { value: Draft; onClose: () => void }) {
  return dungPhienLoi() ? <UserFormLoi value={value} onClose={onClose} /> : <UserFormCu value={value} onClose={onClose} />;
}

/** [2026-12-10 03:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2b (Q046-14, DOT-2 §5d-2b): luồng lõi — mật khẩu tạm do lõi cấp, hiện một lần. */
function UserFormLoi({ value, onClose }: { value: Draft; onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState<Draft>(value);
  const set = (p: Draft) => setV((x) => ({ ...x, ...p }));
  const [confirmPassword, setConfirm] = useState('');
  const [reason, setReason] = useState('');
  const [tam, setTam] = useState<string | null>(null);
  const viewAgain = useViewAgain();
  const xong = (r?: { temporaryPassword?: string }) => { void qc.invalidateQueries({ queryKey: ['users'] }); if (r?.temporaryPassword) setTam(r.temporaryPassword); };
  const xacNhan = confirmPassword ? { confirmPassword } : {};
  const save = useMutation({
    mutationFn: () => value.isNew
      ? api.post<UserOut>('/api/v1/users', { email: v.email, fullName: v.fullName, role: v.role, ...xacNhan })
      : api.patch<UserOut>(`/api/v1/users/${value.id}`, { fullName: v.fullName, role: v.role }),
    onSuccess: (r) => { xong(r); if (!value.isNew) viewAgain[1](); },
  });
  const khoa = useMutation({
    mutationFn: () => api.post<UserOut>(`/api/v1/users/${value.id}/${value.isActive === false ? 'unlock' : 'lock'}`, { reason, ...(value.isActive === false ? {} : xacNhan) }),
    onSuccess: () => { xong(); onClose(); },
  });
  const datLai = useMutation({
    mutationFn: () => api.post<{ temporaryPassword?: string }>(`/api/v1/users/${value.id}/reset-password`, { mode: 'temporary', ...xacNhan }),
    onSuccess: (r) => xong(r),
  });
  const loi = save.error ?? khoa.error ?? datLai.error;
  if (tam) return (
    <Modal title="Mật khẩu tạm" onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>Đã chép, đóng</button>}>
      <div className="alert full">Mật khẩu tạm chỉ hiện <b>một lần</b>. Gửi cho người dùng qua kênh riêng; họ phải đổi mật khẩu khi đăng nhập lần đầu.</div>
      <Field label="Mật khẩu tạm" full>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="input" readOnly value={tam} onFocus={(e) => e.target.select()} />
          <button type="button" className="btn" onClick={() => void navigator.clipboard?.writeText(tam)}>Chép</button>
        </div>
      </Field>
    </Modal>
  );
  return (
    <Modal viewAgain={viewAgain} viewFirst={!value.isNew} title={value.isNew ? 'Thêm người dùng' : `Sửa ${value.email}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>Ghi</button></>}>
      <Field label="Email"><input className="input" type="email" value={v.email ?? ''} disabled={!value.isNew} title={value.isNew ? undefined : 'Email là tên đăng nhập, không đổi được — tạo người dùng mới nếu cần email khác'} onChange={(e) => set({ email: e.target.value.trim() })} /></Field>
      <Field label="Họ tên"><input className="input" value={v.fullName ?? ''} onChange={(e) => set({ fullName: e.target.value })} /></Field>
      <Field label="Vai trò">
        <select className="select input" value={v.role} onChange={(e) => set({ role: e.target.value as Role })}>
          {Object.entries(ROLE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </Field>
      <Field label="Mật khẩu của bạn" hint="Thêm người, khoá, đặt lại mật khẩu là việc rủi ro: nhập lại mật khẩu của chính bạn (không cần nếu vừa nhập trong 10 phút)">
        <input className="input" type="password" autoComplete="current-password" value={confirmPassword} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      {value.isNew
        ? <div className="full muted" style={{ fontSize: 12 }}>Không cần đặt mật khẩu: hệ thống cấp mật khẩu tạm, hiện một lần sau khi ghi.</div>
        : (
          <div className="full" style={{ borderTop: '1px solid var(--line)', paddingTop: 10, display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <Field label={value.isActive === false ? 'Lý do mở khoá' : 'Lý do khoá'}><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            <button type="button" className="btn" disabled={khoa.isPending || reason.trim().length < 3} title={reason.trim().length < 3 ? 'Nhập lý do (tối thiểu 3 ký tự) để khoá / mở khoá' : undefined} onClick={() => khoa.mutate()}>{value.isActive === false ? 'Mở khoá' : 'Khoá tài khoản'}</button>
            <button type="button" className="btn" disabled={datLai.isPending} onClick={() => { if (window.confirm(`Cấp mật khẩu tạm mới cho ${value.email}? Mật khẩu cũ hết dùng, mọi máy của người đó bị đăng xuất.`)) datLai.mutate(); }}>Đặt lại mật khẩu</button>
          </div>
        )}
      {loi && <div className="alert alert-bad full">{errorText(loi)}</div>}
    </Modal>
  );
}

/** Khuôn cũ (http qua LAN): quản trị đặt mật khẩu — còn một bản phát hành. */
function UserFormCu({ value, onClose }: { value: Draft; onClose: () => void }) {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const qc = useQueryClient();
  const [v, setV] = useState<Draft>(value);
  const set = (p: Draft) => setV((x) => ({ ...x, ...p }));
  const viewAgain = useViewAgain();
  const save = useMutation({
    mutationFn: () =>
      value.isNew
        ? api.post('/api/v1/users', { email: v.email, fullName: v.fullName, role: v.role, password: v.password })
        : api.patch(`/api/v1/users/${value.id}`, { fullName: v.fullName, role: v.role, isActive: v.isActive, password: v.password || undefined }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['users'] }); if (value.isNew) onClose(); else viewAgain[1](); },
  });
  return (
    <Modal viewAgain={viewAgain} viewFirst={!value.isNew} title={value.isNew ? 'Thêm người dùng' : `Sửa ${value.email}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>Ghi</button></>}>
      <Field label="Email"><input className="input" type="email" value={v.email ?? ''} disabled={!value.isNew} title={!value.isNew ? t("bang:khoa.code_locked") : undefined} onChange={(e) => set({ email: e.target.value.trim() })} /></Field>
      <Field label="Họ tên"><input className="input" value={v.fullName ?? ''} onChange={(e) => set({ fullName: e.target.value })} /></Field>
      <Field label="Vai trò">
        <select className="select input" value={v.role} onChange={(e) => set({ role: e.target.value as Role })}>
          {Object.entries(ROLE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </Field>
      <Field label={value.isNew ? 'Mật khẩu' : 'Đặt lại mật khẩu'} hint={value.isNew ? 'Tối thiểu 8 ký tự' : 'Tối thiểu 8 ký tự. Để trống nếu không đổi.'}>
        {/* Mật khẩu của NGƯỜI KHÁC: type="text" + che ký tự bằng CSS để Chrome không hỏi lưu vào tài khoản của quản trị viên */}
        <input className="input" type="text" name="user-pass" autoComplete="off" spellCheck={false} data-lpignore="true" data-1p-ignore value={v.password ?? ''} onChange={(e) => set({ password: e.target.value })} style={{ WebkitTextSecurity: 'disc' } as React.CSSProperties} />
      </Field>
      {!value.isNew && <Field label="Trạng thái"><label className="checkbox"><input type="checkbox" checked={v.isActive !== false} onChange={(e) => set({ isActive: e.target.checked })} /> Được đăng nhập</label></Field>}
      {save.error && <div className="alert alert-bad full">{errorText(save.error)}</div>}
    </Modal>
  );
}
