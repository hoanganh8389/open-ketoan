/**
 * Thẻ VAI TRÒ: danh sách vai trò của đơn vị (số luật, số người giữ), tạo mới, đổi tên, vô hiệu / bật lại.
 * Mã, loại, vai trò nền không đổi được sau khi tạo (đổi nền = tạo vai trò mới) — lần gán cũ vẫn trỏ đúng nghĩa cũ.
 */
import { useState, type ReactNode } from 'react';
import { DataGrid, Empty, ErrorBox, Field, Loading, errorText, useApi, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { WriteDialog } from './WriteDialog';
import { RoleEditor } from './RoleEditor';
import { columnSummary, fromCoreRole, ROLE_TEXT, roleLabel, rolePath, TENANT_KEY_RE, toTenantKey, type CoreRoleDetail, type MatrixData, type MatrixRole } from '../lib/matrix';
import { planTemplate, templateOf, type TemplateItem } from '../lib/template';

/** Thư viện vai trò mẫu (Kho thư viện, `kind: permission-template`). */
const TEMPLATE_LIBRARY = 'authz.tgs-nhom';

interface RoleRow { id: string; code: string; label: string; kind: 'job' | 'privilege' | 'restriction'; baseRole: string | null; isActive: boolean; version: number; rules: number; holders: number }

const KIND_TEXT: Record<RoleRow['kind'], string> = { job: 'Công việc', privilege: 'Đặc quyền', restriction: 'Hạn chế (chỉ Cấm)' };
const BASE_ROLES: { value: string; label: string }[] = [
  { value: 'chief_accountant', label: 'Kế toán trưởng' }, { value: 'accountant', label: 'Kế toán' }, { value: 'viewer', label: 'Người xem' },
  { value: 'developer', label: 'Nhà phát triển' }, { value: 'auditor', label: 'Kiểm soát' }, { value: 'staff', label: 'Nhân viên (chỉ theo chi nhánh)' }, // [2026-11-17 02:25 PM khanhtd] NT-HT-003 — vai trò staff (Nhân viên, migration 0149)
];
// [2026-12-10 09:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c-web (DOT-2 §5d-2c): vai tạo mới theo lõi có mã r-<slug> (người nhập phần sau, màn tự thêm tiền tố)

/** Một dòng của bảng vai trò: tiêu đề nhóm, vai trò của đơn vị, hoặc vai trò mặc định (chỉ xem). */
type Row = { kind: 'group'; key: string; label: ReactNode } | { kind: 'tenant'; role: RoleRow } | { kind: 'system'; role: MatrixRole };

type Dialog = { kind: 'create' } | { kind: 'rename'; role: RoleRow } | { kind: 'toggle'; role: RoleRow } | { kind: 'template' };

export function RolesTab() {
  const api = useApi();
  const qc = useQueryClient();
  const roles = useQuery({ queryKey: ['phan-quyen', 'roles'], queryFn: () => api.get<RoleRow[]>('/api/v1/roles') });
  const matrix = useQuery({ queryKey: ['phan-quyen', 'matrix'], queryFn: () => api.get<MatrixData>('/api/v1/roles/matrix') });
  const permCount = (id: string): number | null => (matrix.data ? columnSummary(matrix.data, id).allow : null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  /** Đang sửa quyền của vai trò (id dạng tenant:<id>) — màn "Sửa vai trò" thay cho danh sách. */
  const [editing, setEditing] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['phan-quyen'] });

  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<RoleRow['kind']>('job');
  const [baseRole, setBaseRole] = useState('viewer');
  const [newLabel, setNewLabel] = useState('');

  const close = () => { setDialog(null); setCode(''); setLabel(''); setKind('job'); setBaseRole('viewer'); setNewLabel(''); };

  const tenantRoles = roles.data ?? [];
  const rows: Row[] = [
    { kind: 'group', key: 'tenant', label: 'Vai trò của đơn vị' },
    ...(tenantRoles.length ? tenantRoles.map((role): Row => ({ kind: 'tenant', role })) : [{ kind: 'group', key: 'tenant-empty', label: <span className="muted" style={{ fontWeight: 400 }}>Chưa có — bấm Tạo vai trò hoặc Dùng mẫu.</span> } as Row]),
    { kind: 'group', key: 'system', label: <>Vai trò mặc định <span className="muted" style={{ fontWeight: 400 }}>— có sẵn, chỉ xem; dùng làm vai trò nền</span></> },
    ...(matrix.data?.roles ?? []).filter((r) => r.system).map((role): Row => ({ kind: 'system', role })),
  ];
  /** Mã vai trò ở bảng quyền: vai trò của đơn vị dạng tenant:<id>, vai trò mặc định giữ id gốc. */
  const idOf = (x: Exclude<Row, { kind: 'group' }>) => (x.kind === 'tenant' ? `tenant:${x.role.id}` : x.role.id);

  if (editing) return <RoleEditor roleId={editing} onClose={() => setEditing(null)} />;
  return (
    <div>
      <div className="card card-body row" style={{ gap: 12, alignItems: 'center' }}>
        <button type="button" className="btn btn-primary" onClick={() => setDialog({ kind: 'create' })}>Tạo vai trò</button>
        <button type="button" className="btn" onClick={() => setDialog({ kind: 'template' })} title="Dựng vai trò từ thư viện vai trò mẫu (28 nhóm TGS): xem trước quyền rồi mới tạo">Dùng mẫu</button>
        <span className="muted">Vai trò của đơn vị = vai trò nền + luật Cho / Cấm riêng. Cấp quyền của module cho một nhóm người: Cho quyền đó ở đây rồi gán vai trò.</span>
      </div>
      {roles.isLoading ? <Loading /> : roles.error ? <ErrorBox error={errorText(roles.error)} /> : (
        <div>
          {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung, hai nhóm vai trò thành hai bảng (DataGrid của ui-kit chưa có dòng nhóm) (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          {/* // [2026-12-14 10:05 PM Võ Hoàng] PHASE-047 — S047-28: ui-kit có dòng nhóm (rowKind / groupLabel) → gộp lại một bảng hai nhóm như bảng thô ban đầu; lọc / sắp xếp thì dòng nhóm ẩn (đóng góp) */}
          <DataGrid<Row> rows={rows} rowKey={(x) => (x.kind === 'group' ? `g:${x.key}` : `${x.kind}:${x.role.id}`)} footerLabel={false} maxHeight="none"
            rowKind={(x) => (x.kind === 'group' ? 'group' : 'data')} groupLabel={(x) => (x.kind === 'group' ? x.label : null)}
            rowClassName={(x) => (x.kind === 'tenant' && !x.role.isActive ? 'muted' : '')} columns={[
            { key: 'label', header: 'Vai trò', width: 220, value: (x) => (x.kind === 'tenant' ? x.role.label : x.kind === 'system' ? roleLabel(x.role) : ''), render: (x) => (x.kind === 'group' ? null : <>
              <a href="#" style={{ fontWeight: 600 }} onClick={(e) => { e.preventDefault(); setEditing(idOf(x)); }} title={x.kind === 'tenant' ? 'Sửa quyền theo bảng chức năng × thao tác' : undefined}>{x.kind === 'tenant' ? x.role.label : roleLabel(x.role)}</a>
              <div className="muted" style={{ fontSize: 12 }}><code>{x.role.code}</code></div>
            </>) },
            { key: 'kind', header: 'Loại', value: (x) => (x.kind === 'tenant' ? KIND_TEXT[x.role.kind] : x.kind === 'system' ? 'Mặc định' : '') },
            { key: 'baseRole', header: 'Vai trò nền', value: (x) => (x.kind === 'tenant' && x.role.baseRole ? ROLE_TEXT[x.role.baseRole] ?? x.role.baseRole : x.kind === 'group' ? '' : '—') },
            { key: 'perms', header: 'Số quyền', title: 'Số quyền vai trò đang có (sau Cho / Cấm)', value: (x) => (x.kind === 'group' ? '' : permCount(idOf(x)) ?? ''), render: (x) => (x.kind === 'group' ? null : <>{permCount(idOf(x)) ?? '…'}{x.kind === 'tenant' && x.role.rules ? <span className="muted"> · {x.role.rules} luật riêng</span> : null}</>) },
            { key: 'holders', header: 'Người giữ', value: (x) => (x.kind === 'tenant' ? x.role.holders : ''), render: (x) => (x.kind === 'tenant' ? x.role.holders : x.kind === 'system' ? <span className="muted">—</span> : null) },
            { key: 'isActive', header: 'Trạng thái', value: (x) => (x.kind === 'group' ? '' : x.role.isActive || x.kind === 'system' ? 'Đang dùng' : 'Vô hiệu'), render: (x) => (x.kind === 'group' ? null : x.kind === 'system' || x.role.isActive ? <span className="badge badge-ok">Đang dùng</span> : <span className="badge">Vô hiệu</span>) },
            { key: 'act', header: '', noSort: true, noFilter: true, render: (x) => (x.kind === 'tenant' ? <span style={{ whiteSpace: 'nowrap' }}>
              <button type="button" className="btn btn-xs btn-primary" onClick={() => setEditing(idOf(x))}>Sửa quyền</button>{' '}
              <button type="button" className="btn btn-xs" onClick={() => { setNewLabel(x.role.label); setDialog({ kind: 'rename', role: x.role }); }}>Đổi tên</button>{' '}
              <button type="button" className="btn btn-xs" onClick={() => setDialog({ kind: 'toggle', role: x.role })}>{x.role.isActive ? 'Vô hiệu' : 'Bật lại'}</button>
            </span> : x.kind === 'system' ? <button type="button" className="btn btn-xs" onClick={() => setEditing(idOf(x))}>Xem quyền</button> : null) },
          ]} />
        </div>
      )}

      {dialog?.kind === 'create' ? (
        <WriteDialog title="Tạo vai trò của đơn vị" confirmLabel="Tạo vai trò" valid={TENANT_KEY_RE.test(toTenantKey(code)) && label.trim().length > 0} onClose={close}
          onSubmit={async (v) => {
            await api.post('/api/v1/roles', { code: toTenantKey(code), label: label.trim(), kind, ...(kind === 'restriction' ? {} : { baseRole }), reason: v.reason });
            await refresh();
          }}>
          <Field label="Mã" hint={`Chữ thường, số, gạch nối; mã lưu là ${toTenantKey(code || 'ten-vai')}; không đổi được sau khi tạo`}>
            <input className="input" value={code} onChange={(e) => setCode(e.target.value)} />
          </Field>
          <Field label="Tên hiển thị"><input className="input" value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
          <Field label="Loại">
            <select className="select" value={kind} onChange={(e) => setKind(e.target.value as RoleRow['kind'])}>
              {(Object.keys(KIND_TEXT) as RoleRow['kind'][]).map((k) => <option key={k} value={k}>{KIND_TEXT[k]}</option>)}
            </select>
          </Field>
          {kind !== 'restriction' ? (
            <Field label="Vai trò nền" hint="Quyền của vai trò nền được kế thừa một cấp; không đổi được sau khi tạo">
              <select className="select" value={baseRole} onChange={(e) => setBaseRole(e.target.value)}>
                {BASE_ROLES.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
              </select>
            </Field>
          ) : null}
        </WriteDialog>
      ) : null}

      {dialog?.kind === 'template' ? <TemplateDialog roles={roles.data ?? []} onClose={close} onDone={refresh} /> : null}

      {dialog?.kind === 'rename' ? (
        <WriteDialog title={`Đổi tên vai trò ${dialog.role.code}`} confirmLabel="Lưu" valid={newLabel.trim().length > 0 && newLabel.trim() !== dialog.role.label} onClose={close}
          onSubmit={async (v) => {
            await api.patch(rolePath(dialog.role.code), { label: newLabel.trim(), version: dialog.role.version, reason: v.reason });
            await refresh();
          }}>
          <Field label="Tên hiển thị"><input className="input" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} /></Field>
        </WriteDialog>
      ) : null}

      {dialog?.kind === 'toggle' ? (
        <WriteDialog title={`${dialog.role.isActive ? 'Vô hiệu' : 'Bật lại'} vai trò ${dialog.role.code}`} confirmLabel={dialog.role.isActive ? 'Vô hiệu' : 'Bật lại'} onClose={close}
          onSubmit={async (v) => {
            await api.patch(`/api/v1/roles/${dialog.role.id}`, { isActive: !dialog.role.isActive, version: dialog.role.version, reason: v.reason });
            await refresh();
          }}>
          <p>{dialog.role.isActive
            ? `Vô hiệu: ${dialog.role.holders} người đang giữ vai trò sẽ mất quyền của vai trò này ngay; lần gán vẫn còn trong lịch sử.`
            : 'Bật lại: người đang giữ vai trò nhận lại quyền của vai trò này.'}</p>
        </WriteDialog>
      ) : null}
    </div>
  );
}

/**
 * Dùng mẫu: chọn một nhóm của thư viện → xem trước quyền sẽ Cho (và quyền mẫu nêu mà sổ quyền chưa có, bất thường của bảng gốc) →
 * tạo vai trò Công việc trên nền của mẫu rồi thêm từng luật Cho qua API sẵn có (chống leo thang, nhập lại mật khẩu do máy chủ kiểm).
 * Chạy lại sau lần dở dang: vai trò cùng mã đã có thì dùng lại, chỉ thêm luật còn thiếu.
 */
function TemplateDialog({ roles, onClose, onDone }: { roles: RoleRow[]; onClose: () => void; onDone: () => Promise<unknown> }) {
  const api = useApi();
  const items = useQuery({
    queryKey: ['phan-quyen', 'templates', TEMPLATE_LIBRARY],
    queryFn: () => api.get<{ rows: { item: Record<string, unknown> }[] }>(`/api/v1/libraries/${TEMPLATE_LIBRARY}/items?limit=200`),
  });
  const matrix = useQuery({ queryKey: ['phan-quyen', 'matrix'], queryFn: () => api.get<MatrixData>('/api/v1/roles/matrix') });
  const [code, setCode] = useState('');
  const templates = (items.data?.rows ?? []).map(templateOf).filter((t): t is TemplateItem => !!t);
  const picked = templates.find((t) => t.code === code);
  const known = new Map((matrix.data?.permissions ?? []).map((p) => [p.key, p.risk] as const));
  const label = (k: string) => matrix.data?.permissions.find((p) => p.key === k)?.label ?? k;
  const existing = picked ? roles.find((r) => r.code === picked.code || r.code === toTenantKey(picked.code)) : undefined;
  const plan = picked ? planTemplate(picked, known) : null;

  if (items.isLoading || matrix.isLoading) return <WriteDialog title="Dùng mẫu" confirmLabel="Tạo vai trò" valid={false} onClose={onClose} onSubmit={async () => undefined}><Loading /></WriteDialog>;
  return (
    <WriteDialog title="Dùng mẫu vai trò" confirmLabel={existing ? 'Thêm luật còn thiếu' : 'Tạo vai trò từ mẫu'} valid={!!picked} needPassword={!!plan?.high} onClose={onClose}
      onSubmit={async (v) => {
        if (!picked) return;
        // [2026-12-10 09:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2c-web (DOT-2 §5d-2c): vai mới tạo theo lõi kèm luật trong một lần; vai đã có thì thêm luật còn thiếu bằng một lần PATCH
        const note = `Từ mẫu ${TEMPLATE_LIBRARY}/${picked.code}`;
        if (!existing) {
          const rules = planTemplate(picked, known).add.map((permission) => ({ permission, effect: 'allow' as const, note }));
          await api.post('/api/v1/roles', { code: toTenantKey(picked.code), label: picked.name, kind: 'job', baseRole: picked.baseRole, rules, reason: v.reason });
        } else {
          const detail = fromCoreRole(await api.get<CoreRoleDetail>(rolePath(existing.code)));
          const todo = planTemplate(picked, known, detail.rules.filter((r) => r.effect === 'allow').map((r) => r.permission)).add;
          if (todo.length) await api.patch(rolePath(existing.code), { addRules: todo.map((permission) => ({ permission, effect: 'allow', note })), reason: v.reason });
        }
        await onDone();
      }}>
      {items.error ? <ErrorBox error={errorText(items.error)} /> : null}
      <Field label="Mẫu" full hint="Thư viện vai trò mẫu (Kho thư viện HT14). Vai trò tạo ra là vai trò Công việc của đơn vị — sửa luật tiếp ở thẻ Ma trận quyền">
        <select className="select" value={code} onChange={(e) => setCode(e.target.value)}>
          <option value="">— chọn —</option>
          {templates.map((t) => <option key={t.code} value={t.code}>{t.name} ({t.code})</option>)}
        </select>
      </Field>
      {picked && plan ? (
        <div>
          <p>Vai trò <code>{picked.code}</code>, nền <strong>{picked.baseRole}</strong>{existing ? ' — đã có, chỉ thêm luật còn thiếu' : ''}.</p>
          <p>Sẽ Cho {plan.add.length} quyền{plan.high ? ' (có quyền rủi ro cao — cần nhập lại mật khẩu)' : ''}:</p>
          {plan.add.length ? <ul>{plan.add.map((k) => <li key={k}>{label(k)} <code>{k}</code>{known.get(k) === 'high' ? <> <span className="badge badge-warn">Cao</span></> : null}</li>)}</ul> : <p className="muted">Không thêm quyền nào ngoài vai trò nền.</p>}
          {plan.unknown.length ? <p className="muted">Mẫu nêu nhưng sổ quyền chưa có (bỏ qua): {plan.unknown.join(', ')}</p> : null}
          {picked.anomalies.length ? (
            <details><summary>{picked.anomalies.length} bất thường của bảng gốc — xem trước khi dùng</summary><ul>{picked.anomalies.slice(0, 30).map((a) => <li key={a}>{a}</li>)}</ul></details>
          ) : null}
        </div>
      ) : null}
    </WriteDialog>
  );
}
