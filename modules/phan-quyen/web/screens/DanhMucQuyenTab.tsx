// [2026-12-22 11:55 PM Nguyễn Văn Thủy] KHUNG-ERP — thẻ tra cứu khai báo quyền của hệ thống (đóng góp)
// [2026-12-22 08:00 PM Nguyễn Văn Thủy] KHUNG-ERP — đổi thành Danh mục quyền: module → nhóm → quyền, vòng đời của nhóm (GET /api/v1/permissions) (đóng góp)
/**
 * ============================================================================================================================
 * DANH MỤC QUYỀN (HT12) — chỉ đọc. Khai ở modules/phan-quyen/permissions/<module>.json (mã tiếng Anh, nhãn tiếng Việt).
 * Mỗi dòng một quyền: module, nhóm, hành động, mã, nhãn, rủi ro, vai trò có sẵn, quyền lõi kéo theo; nhóm có vòng đời thì hiện chuỗi trạng thái.
 * ============================================================================================================================
 */
import { useMemo, useState } from 'react';
import { DataGrid, ErrorBox, Loading, errorText, useApi, useQuery } from '@ketoan/ui-kit';
import { boDau } from '../lib/bang-quyen';
import { NutLamMoi } from './NutChung';

interface Workflow { type: string; label?: string; states: Record<string, { group: string; label?: string }>; transitions: Record<string, { title?: string; from?: string[]; to?: string; permission?: unknown; requires?: string[]; ledger?: boolean }> }
interface Permission { key: string; action: string; label: string; risk: string; roles?: string[]; impliedBy?: string; requires?: string }
interface Group { key: string; label: string; scope: string; owner: { business: string; technical: string }; permissions: Permission[]; workflow?: Workflow }
interface File { module: string; label: string; groups: Group[] }
interface Row extends Permission { module: string; moduleLabel: string; group: Group }

const RUI_RO: Record<string, string> = { low: 'Thấp', medium: 'Vừa', high: 'Cao' };
/** Chuỗi trạng thái + mỗi bước một dòng "Gửi duyệt: Nháp → Chờ duyệt (mã quyền)". */
const moTaVongDoi = (w: Workflow) => {
  const ten = (k: string) => w.states[k]?.label ?? k;
  return [`${w.label ?? w.type} (${w.type})`, ...Object.entries(w.transitions).map(([k, t]) =>
    `${t.title ?? k}: ${(t.from ?? Object.keys(w.states)).map(ten).join(' / ')} → ${t.to ? ten(t.to) : 'giữ nguyên'}${t.requires?.includes('reason') ? ', bắt lý do' : ''}${t.ledger ? ', chạm sổ' : ''}${t.permission ? ` (${typeof t.permission === 'string' ? t.permission : Object.values(t.permission as object).join(', ')})` : ''}`)].join('\n');
};

export function DanhMucQuyenTab() {
  const api = useApi();
  const q = useQuery({ queryKey: ['phan-quyen', 'permissions'], queryFn: () => api.get<File[]>('/api/v1/permissions') });
  const [mod, setMod] = useState('');
  const [tim, setTim] = useState('');
  const rows = useMemo((): Row[] => (q.data ?? []).flatMap((f) => f.groups.flatMap((g) => g.permissions.map((p) => ({ ...p, module: f.module, moduleLabel: f.label, group: g })))), [q.data]);
  const dong = useMemo(() => {
    const t = boDau(tim.trim());
    return rows.filter((r) => (!mod || r.module === mod) && (!t || boDau(`${r.key} ${r.label} ${r.group.label} ${r.group.key}`).includes(t)));
  }, [rows, mod, tim]);

  return (
    <div className="card card-body">
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 10 }}>
        <h3 style={{ margin: 0, flex: 1 }}>Danh mục quyền {q.data && <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>{rows.length} quyền · {q.data.length} module</span>}</h3>
        <input className="input" style={{ maxWidth: 260 }} placeholder="Tìm mã quyền, tên, nhóm…" value={tim} onChange={(e) => setTim(e.target.value)} />
        <select className="select" style={{ width: 'auto' }} value={mod} onChange={(e) => setMod(e.target.value)}>
          <option value="">Mọi module</option>
          {q.data?.map((f) => <option key={f.module} value={f.module}>{f.label}</option>)}
        </select>
        <NutLamMoi onClick={() => void q.refetch()} />
      </div>
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
        <DataGrid rows={dong} rowKey={(r) => r.key} maxHeight="none" gon={false} storageKey="ht12-danh-muc-quyen-v2" columns={[
          { key: 'mod', header: 'Module', width: 120, value: (r) => r.moduleLabel },
          { key: 'grp', header: 'Nhóm', width: 200, value: (r) => r.group.label, render: (r) => <span title={r.group.key}>{r.group.label}</span> },
          { key: 'label', header: 'Quyền', value: (r) => r.label },
          { key: 'key', header: 'Mã quyền', width: 260, value: (r) => r.key, render: (r) => <code>{r.key}</code> },
          { key: 'risk', header: 'Rủi ro', width: 70, value: (r) => RUI_RO[r.risk] ?? r.risk,
            render: (r) => <span className={`badge ${r.risk === 'high' ? 'badge-warn' : 'badge-gray'}`}>{RUI_RO[r.risk] ?? r.risk}</span> },
          // [2026-12-23 12:30 AM Nguyễn Văn Thủy] HT12 — cột vai trò có sẵn ẩn mặc định (rối mắt), bật lại ở nút Cột (đóng góp)
          { key: 'roles', header: 'Vai trò có sẵn', width: 180, hidden: true, value: (r) => (r.roles ?? ['owner']).join(', ') },
          { key: 'wf', header: 'Vòng đời', width: 220, value: (r) => (r.group.workflow ? Object.values(r.group.workflow.states).map((s) => s.label ?? '').join(' → ') : ''),
            render: (r) => (r.group.workflow ? <span title={moTaVongDoi(r.group.workflow)}>{Object.values(r.group.workflow.states).map((s) => s.label).join(' → ')}</span> : <span className="muted">—</span>) },
        ]} />
      )}
    </div>
  );
}
