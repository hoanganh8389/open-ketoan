/**
 * Khối "Chức vụ và tài khoản đăng nhập" của form hồ sơ NSU02 (NT-NS-017).
 * Chọn chức vụ → nơi làm việc chỉ hiện đơn vị đúng cấp của chức vụ (theo Cơ cấu tổ chức), có ô tìm; email đăng nhập là nháp tới khi người có quyền
 * phân quyền lưu hồ sơ (khi đó máy tạo tài khoản ở Quản lý người dùng HT12 và gán vai của chức vụ tại nơi làm việc).
 */
// [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: chọn chức vụ, nơi làm việc theo cấp, email đăng nhập ở hồ sơ (đóng góp)
// [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: nghỉ việc / ngừng dùng → khối chỉ đọc, nút Thu hồi quyền và khoá tài khoản (đóng góp)
import { useMemo, useState } from 'react';
import { ChonCuaHang, Field, useT } from '@ketoan/ui-kit';
import type { AccountState, Employee, Position } from '../lib';
import { unitsFor, type Unit } from '../tai-khoan';

export type QuyenValue = { positionId: string; scopeCodes: string[]; loginEmail: string };

export function quyenBanDau(e: Employee | null): QuyenValue {
  return { positionId: e?.positionId ?? '', scopeCodes: e?.scopeCodes ?? [], loginEmail: e?.loginEmail ?? '' };
}

const vnDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const vnTime = (iso: string) => { const d = new Date(iso); const p = (n: number) => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`; };

export function NhanVienQuyen({ value, onChange, employee, positions, units, editable: canEdit, canGrant, confirmPassword, onConfirmPassword, errs, onLock, busy, wpMode = false }: {
  value: QuyenValue; onChange: (v: QuyenValue) => void; employee: Employee | null; positions: Position[]; units: Unit[] | undefined;
  editable: boolean; canGrant: boolean; confirmPassword: string; onConfirmPassword: (s: string) => void; errs: Record<string, string>;
  /** Thu hồi mọi vai + khoá người dùng (hồ sơ chờ khoá). */ onLock?: () => void; busy?: boolean;
  /** Đơn vị tạo tài khoản ở WordPress (POS): ẩn trạng thái / mật khẩu của tài khoản riêng open-ketoan — khối Tài khoản POS thay chỗ. */ wpMode?: boolean;
}) {
  const { t } = useT();
  const [q, setQ] = useState('');
  const pos = positions.find((p) => p.id === value.positionId) ?? null;
  const usable = positions.filter((p) => (p.isActive && p.roleActive) || p.id === employee?.positionId);
  const list = useMemo(() => (units ? unitsFor(pos, units, employee?.scopeCodes ?? []) : []), [pos, units, employee?.scopeCodes]);
  const key = q.trim().toLowerCase();
  const shown = list.filter((u) => !key || `${u.code} ${u.name} ${u.path}`.toLowerCase().includes(key) || value.scopeCodes.includes(u.code));
  const state: AccountState = employee?.accountState ?? 'none';
  const leaving = state === 'revoke' || state === 'locked';
  const editable = canEdit && !leaving;
  const set = (p: Partial<QuyenValue>) => onChange({ ...value, ...p });
  const msg = (f: string) => (errs[f] ? <div className="o-loi-chu" role="alert">{errs[f]}</div> : null);
  const bad = (f: string) => (errs[f] ? ' o-loi' : '');
  const groups = new Map<string, typeof shown>();
  for (const u of shown) (groups.get(u.path) ?? groups.set(u.path, []).get(u.path)!).push(u);

  return (
    <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
      <b>{t('nhan-su:nvq.title')}</b>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
        <div data-field="positionId"><Field label={t('nhan-su:nvq.position')} hint={t('nhan-su:nvq.position_hint')}>
          <select className={`input${bad('positionId')}`} value={value.positionId} disabled={!editable}
            onChange={(e) => set({ positionId: e.target.value, scopeCodes: e.target.value === value.positionId ? value.scopeCodes : [] })}>
            <option value="">{t('nhan-su:nvq.position_none')}</option>
            {usable.map((p) => <option key={p.id} value={p.id}>{p.name}{p.scopeLevel ? ` · ${p.scopeLevel}` : ''}</option>)}
          </select>
        </Field>{msg('positionId')}{positions.length === 0 && <div className="muted">{t('nhan-su:nvq.position_empty')}</div>}</div>

        <div data-field="scopeCodes" style={{ gridColumn: 'span 2', minWidth: 0 }}>
          <Field label={pos ? t('nhan-su:nvq.scope_of', { level: pos.scopeLevel || t('nhan-su:cv.level_any'), mode: t(`nhan-su:cv.mode_${pos.scopeMode}`) }) : t('nhan-su:nvq.scope')} hint={t('nhan-su:nvq.scope_hint')}>
            {!pos ? <div className="muted">{t('nhan-su:nvq.scope_pick_position')}</div>
              : !units ? <div className="muted">{t('nhan-su:nvq.loading')}</div>
              : pos.scopeMode === 'many'
                ? <ChonCuaHang name="nvq-scope" search maxHeight={160} showError={false} disabled={!editable}
                    branches={list.map((u) => ({ code: u.code, name: u.path ? `${u.name} — ${u.path}` : u.name }))}
                    value={{ all: false, codes: value.scopeCodes }}
                    onChange={(v) => set({ scopeCodes: v.all ? list.map((u) => u.code) : v.codes })} />
                : <div style={{ display: 'flex', gap: 8, minWidth: 0 }}>
                    <input className="input" style={{ maxWidth: 200 }} placeholder={t('nhan-su:nvq.search')} value={q} disabled={!editable} onChange={(e) => setQ(e.target.value)} />
                    <select className={`input${bad('scopeCodes')}`} style={{ flex: 1, minWidth: 0 }} value={value.scopeCodes[0] ?? ''} disabled={!editable}
                      onChange={(e) => set({ scopeCodes: e.target.value ? [e.target.value] : [] })}>
                      <option value="">{t('nhan-su:nvq.scope_choose', { n: shown.length })}</option>
                      {[...groups.entries()].map(([path, us]) => (
                        <optgroup key={path || '_'} label={path || t('nhan-su:nvq.root')}>
                          {us.map((u) => <option key={u.code} value={u.code}>{u.code} — {u.name}{u.isActive ? '' : ` (${t('nhan-su:nvq.inactive')})`}</option>)}
                        </optgroup>
                      ))}
                    </select>
                  </div>}
          </Field>{msg('scopeCodes')}
        </div>

        <div data-field="loginEmail"><Field label={t('nhan-su:nvq.email')} hint={t('nhan-su:nvq.email_hint')}>
          <input className={`input${bad('loginEmail')}`} type="email" value={value.loginEmail} disabled={!editable || !!employee?.userId} onChange={(e) => set({ loginEmail: e.target.value.trim() })} />
        </Field>{msg('loginEmail')}</div>
        {/* [2026-12-24 05:30 PM khanhtd] PHASE-044 — B12 §9.4b: chế độ WordPress không có tài khoản mật khẩu riêng, ẩn trạng thái Chờ cấp (đóng góp) */}
        {!wpMode && <div><Field label={t('nhan-su:nvq.state')}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className={`badge ${state === 'active' ? 'badge-ok' : state === 'pending' || state === 'revoke' ? 'badge-warn' : ''}`}>{t(`nhan-su:nvq.st_${state}`)}</span>
            {/* [2026-12-23 09:00 PM Nguyễn Văn Thủy] LOI-HDSD-#36 — mở thẳng Quản lý người dùng (HT12) (đóng góp) */}
            <a href="/app/phan-quyen/vai-tro" target="_blank" rel="noreferrer">{t('nhan-su:nvq.open_users')}</a>
          </div>
        </Field></div>}
        {leaving
          ? <div style={{ gridColumn: 'span 2', display: 'grid', gap: 6 }} role="status">
              <div className={state === 'revoke' ? 'alert alert-warn' : 'muted'}>
                {state === 'revoke'
                  ? t('nhan-su:nvq.leave_note', { from: employee?.accountRevokeFrom ? vnDate(employee.accountRevokeFrom) : '—' })
                  : t('nhan-su:nvq.locked_note', { at: employee?.accountLockedAt ? vnTime(employee.accountLockedAt) : '—' })}
              </div>
              {state === 'revoke' && (canGrant
                ? <div style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap' }}>
                    {(!wpMode || !!employee?.userId) && <Field label={t('nhan-su:nvq.confirm')} hint={t('nhan-su:nvq.confirm_hint')}>
                      <input className="input" type="password" autoComplete="current-password" value={confirmPassword} onChange={(e) => onConfirmPassword(e.target.value)} />
                    </Field>}
                    <button type="button" className="btn btn-danger" disabled={busy || !onLock} onClick={onLock}>{t('nhan-su:nvq.lock')}</button>
                  </div>
                : <div className="muted">{t('nhan-su:nvq.lock_no_grant')}</div>)}
            </div>
          : wpMode ? null
          : canGrant
          ? <div><Field label={t('nhan-su:nvq.confirm')} hint={t('nhan-su:nvq.confirm_hint')}>
              <input className="input" type="password" autoComplete="current-password" value={confirmPassword} onChange={(e) => onConfirmPassword(e.target.value)} />
            </Field></div>
          : <div className="muted" style={{ alignSelf: 'end' }}>{t('nhan-su:nvq.no_grant')}</div>}
      </div>
    </div>
  );
}
