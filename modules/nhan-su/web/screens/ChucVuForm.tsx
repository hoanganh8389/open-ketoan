/**
 * NSU09 — khối Chức vụ (NT-NS-017): chức vụ là vai trò loại vị trí công việc ở màn phân quyền, đồng bộ về nhân sự; nhân sự khai thêm cấp cơ cấu
 * được chọn làm nơi làm việc (lấy đúng tên cấp đang có ở Cơ cấu tổ chức) và cách chọn (một / nhiều / cả cây con).
 * Đồng bộ đọc GET /api/v1/roles bằng phiên người dùng (cần users:write) rồi gửi về module. Sửa chức vụ cần nhan-su:setting-update.
 */
// [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: khối Chức vụ ở NSU09 — đồng bộ từ vai trò, cấp cơ cấu, cách chọn nơi làm việc (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, errorText, useApi, useCan, useKhoaQuyen, useQuery, useQueryClient, useT } from '@ketoan/ui-kit';
import { M, P, fieldErrors, focusFirst, type Position, type ScopeMode } from '../lib';
import { levelsOf, loadRoles, loadUnits } from '../tai-khoan';

const MODES: ScopeMode[] = ['one', 'many', 'subtree'];

function ChucVuForm({ pos, levels, onClose, onDone }: { pos: Position; levels: string[]; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const { t } = useT();
  const [v, setV] = useState({ scopeLevel: pos.scopeLevel, scopeMode: pos.scopeMode, isActive: pos.isActive, note: pos.note, posRole: pos.posRole ?? 'tmd_pos_user' }); // [2026-12-24 02:35 PM khanhtd] PHASE-044 — B12: vai trò POS (đóng góp)
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const opts = v.scopeLevel && !levels.includes(v.scopeLevel) ? [v.scopeLevel, ...levels] : levels;
  async function save() {
    setBusy(true); setError(null); setErrs({});
    try {
      await api.post<Position>(`${M}/chuc-vu`, { id: pos.id, rowVersion: pos.rowVersion, ...v });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onDone(t('nhan-su:cv.saved', { name: pos.name }));
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  return (
    <Modal title={t('nhan-su:cv.edit_title', { name: pos.name })} onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>{t('nhan-su:cv.save')}</button>
      <button type="button" className="btn" onClick={onClose}>{t('nhan-su:cv.close')}</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error} />
        <div className="muted">{t('nhan-su:cv.role_line', { key: pos.roleKey })}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="scopeLevel"><Field label={t('nhan-su:cv.level')} hint={t('nhan-su:cv.level_hint')}>
            <select className={`input${errs.scopeLevel ? ' o-loi' : ''}`} value={v.scopeLevel} onChange={(e) => setV((s) => ({ ...s, scopeLevel: e.target.value }))}>
              <option value="">{t('nhan-su:cv.level_any')}</option>
              {opts.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </Field></div>
          <div data-field="scopeMode"><Field label={t('nhan-su:cv.mode')} hint={t('nhan-su:cv.mode_hint')}>
            <select className="input" value={v.scopeMode} onChange={(e) => setV((s) => ({ ...s, scopeMode: e.target.value as ScopeMode }))}>
              {MODES.map((m) => <option key={m} value={m}>{t(`nhan-su:cv.mode_${m}`)}</option>)}
            </select>
          </Field></div>
          <div data-field="posRole"><Field label={t('nhan-su:tkwp.cv.role')} hint={t('nhan-su:tkwp.cv.role_hint')}>
            <input className={`input${errs.posRole ? ' o-loi' : ''}`} value={v.posRole} onChange={(e) => setV((s) => ({ ...s, posRole: e.target.value.trim() }))} />
          </Field>{errs.posRole && <div className="o-loi-chu" role="alert">{errs.posRole}</div>}</div>
          <div className="full"><Field label={t('nhan-su:cv.note')}>
            <input className="input" value={v.note} onChange={(e) => setV((s) => ({ ...s, note: e.target.value }))} />
          </Field></div>
        </div>
        <label><input type="checkbox" checked={v.isActive} onChange={(e) => setV((s) => ({ ...s, isActive: e.target.checked }))} /> {t('nhan-su:cv.active')}</label>
      </div>
    </Modal>
  );
}

/** Khối "Chức vụ" trên NSU09. */
export function ChucVuPanel() {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const { t } = useT();
  const q = useQuery({ queryKey: ['nhan-su', 'chuc-vu'], queryFn: () => api.get<{ items: Position[] }>(`${M}/chuc-vu`) });
  const units = useQuery({ queryKey: ['nhan-su', 'don-vi-co-cau'], retry: false, queryFn: () => loadUnits(api) });
  const [edit, setEdit] = useState<Position | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const writable = can(P.cdSua);
  const khoaSync = khoa(P.cdSua) ?? khoa('users:write'); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — trạng thái quyết định nút hiện, quyền chỉ khoá kèm lý do (đóng góp)
  async function dongBo() {
    setBusy(true); setError(null); setNotice(null);
    try {
      const roles = await loadRoles(api);
      const r = await api.post<{ created: number; updated: number; unchanged: number; roleGone: number }>(`${M}/chuc-vu/dong-bo`, { roles });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'chuc-vu'] });
      setNotice(t('nhan-su:cv.synced', { created: r.created, updated: r.updated, unchanged: r.unchanged, gone: r.roleGone }));
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <div className="card card-body" style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <h3 style={{ marginTop: 0 }}>{t('nhan-su:cv.title')}</h3>
        <div style={{ display: 'flex', gap: 6 }}>
          {/* [2026-12-23 09:00 PM Nguyễn Văn Thủy] LOI-HDSD-#36 — mở thẳng Quản lý người dùng (HT12) (đóng góp) */}
          <a className="btn btn-sm" href="/app/phan-quyen/vai-tro" target="_blank" rel="noreferrer">{t('nhan-su:cv.open_users')}</a>
          <button type="button" className="btn btn-sm btn-primary" disabled={(busy) || !!khoaSync} onClick={dongBo} title={khoaSync ?? (t('nhan-su:cv.sync_hint'))}>{t('nhan-su:cv.sync')}</button>
        </div>
      </div>
      <div className="muted" style={{ marginBottom: 8 }}>{t('nhan-su:cv.intro')}</div>
      <ErrorBox error={error ?? (q.error ? errorText(q.error) : null)} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <DataGrid<Position> gon rows={q.data?.items ?? []} rowKey={(p) => p.id} storageKey="nhan-su-chuc-vu" exportName="chuc-vu"
        emptyText={t('nhan-su:cv.empty')} onRowDoubleClick={writable ? (p) => setEdit(p) : undefined}
        columns={[
          { key: 'name', header: t('nhan-su:cv.c_name'), width: 220 },
          { key: 'roleKey', header: t('nhan-su:cv.c_role'), type: 'code', width: 160 },
          { key: 'scopeLevel', header: t('nhan-su:cv.c_level'), width: 130, value: (p) => p.scopeLevel || t('nhan-su:cv.level_any') },
          { key: 'scopeMode', header: t('nhan-su:cv.c_mode'), width: 190, value: (p) => t(`nhan-su:cv.mode_${p.scopeMode}`) },
          { key: 'posRole', header: t('nhan-su:tkwp.cv.role'), width: 140, type: 'code', value: (p) => p.posRole ?? '' },
          { key: 'employees', header: t('nhan-su:cv.c_count'), type: 'number', width: 90 },
          { key: 'state', header: t('nhan-su:cv.c_state'), width: 170, value: (p) => (!p.roleActive ? t('nhan-su:cv.st_role_gone') : p.isActive ? t('nhan-su:cv.st_active') : t('nhan-su:cv.st_inactive')) },
        ]} />
      {edit && <ChucVuForm pos={edit} levels={units.data ? levelsOf(units.data) : []} onClose={() => setEdit(null)} onDone={setNotice} />}
    </div>
  );
}
