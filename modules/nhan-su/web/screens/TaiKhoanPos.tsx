/**
 * Khối "Tài khoản POS (WordPress)" của hồ sơ NSU02 (PHASE-044 B12 §9.4b). Chỉ hiện khi đơn vị chọn tạo tài khoản nhân viên ở WordPress (NSU09).
 * Người có quyền phân quyền: tạo / cập nhật vai, cửa hàng trên POS; đặt lại mật khẩu tạm; khoá. Cầu nối làm ở WordPress trong khoảng một phút.
 * Mật khẩu tạm hiện một lần ở hộp thoại của form hồ sơ (cùng hộp với tài khoản ERP).
 */
// [2026-12-24 02:20 PM khanhtd] PHASE-044 — B12 §9.4b: khối tài khoản POS ở hồ sơ (đóng góp)
import { errorText, useApi, useCan, useQuery, useQueryClient, useT } from '@ketoan/ui-kit';
import { M, type Employee } from '../lib';

export type WpStatus = {
  source: 'local' | 'wordpress'; state: 'none' | 'queued' | 'ready' | 'failed' | 'locked'; error: string | null; wpSub: string | null;
  request: null | { id: string; kind: 'sync' | 'reset' | 'lock'; status: string; branchCodes: string[]; posRole: string | null; existed: boolean; errorCode: string | null; createdAt: string; doneAt: string | null };
};
/** Mã lỗi cầu nối có câu riêng (`tkwp.err.<mã>`); mã khác hiện kèm câu chung. */
const WP_ERRORS = new Set(['WP_EMAIL_TAKEN', 'WP_CREATE_FAILED', 'WP_NO_SITE', 'WP_ROLE_UNKNOWN', 'WP_USER_GONE', 'WP_NO_PASSWORD', 'WP_SUB_TAKEN', 'WP_SUB_MISMATCH']);
export type WpAskResult = { employee: Employee; temporaryPassword: string | null };

/** Trạng thái tài khoản POS của hồ sơ; tự làm mới mỗi 15 giây khi đang chờ cầu nối. */
export function useWpStatus(employeeId: string | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['nhan-su', 'tai-khoan-wp', employeeId ?? ''], enabled: !!employeeId, retry: false,
    queryFn: () => api.get<WpStatus>(`${M}/nhan-vien/${employeeId}/tai-khoan-wp`),
    refetchInterval: (q) => ((q.state.data as WpStatus | undefined)?.state === 'queued' ? 15_000 : false),
  });
}

export function TaiKhoanPos({ employee, busy, onBusy, onDone, onError }: {
  employee: Employee; busy: boolean; onBusy: (b: boolean) => void;
  onDone: (r: WpAskResult, msg: string) => void; onError: (m: string) => void;
}) {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const { t } = useT();
  const st = useWpStatus(employee.id);
  if (!st.data || st.data.source !== 'wordpress') return null;
  const s = st.data;
  const canGrant = can('users:write');
  const has = !!s.wpSub;
  // Hồ sơ đã khoá mà được dùng lại (không còn chờ khoá / đã khoá ở ERP): cho cập nhật để mở khoá trên POS
  const reusable = s.state !== 'locked' || (employee.isActive && employee.accountState !== 'revoke' && employee.accountState !== 'locked');
  async function ask(kind: 'tao' | 'dat-lai' | 'khoa') {
    if (kind !== 'tao' && !window.confirm(t(kind === 'khoa' ? 'nhan-su:tkwp.ask_lock' : 'nhan-su:tkwp.ask_reset', { code: employee.code }))) return;
    onBusy(true);
    try {
      const r = await api.post<WpAskResult>(`${M}/nhan-vien/${employee.id}/tai-khoan-wp`, { id: employee.id, version: employee.version, kind });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onDone(r, t(`nhan-su:tkwp.sent_${kind === 'dat-lai' ? 'reset' : kind === 'khoa' ? 'lock' : 'sync'}`, { code: employee.code }));
    } catch (e) { onError(errorText(e)); } finally { onBusy(false); }
  }
  const req = s.request;
  return (
    <div className="card card-body full" data-field="tai-khoan-wp">
      <b>{t('nhan-su:tkwp.title')}</b>
      <div className={`alert${s.state === 'failed' ? ' alert-error' : s.state === 'queued' ? ' alert-warn' : ''}`} role="status" style={{ marginTop: 6 }}>
        {t(`nhan-su:tkwp.state.${s.state}`)}
        {s.wpSub ? ` · ${s.wpSub}` : ''}
        {s.state === 'failed' && s.error ? ` — ${WP_ERRORS.has(s.error) ? t(`nhan-su:tkwp.err.${s.error}`) : t('nhan-su:tkwp.err.other', { code: s.error })}` : ''}
        {req?.existed && s.state === 'ready' ? ` ${t('nhan-su:tkwp.existed')}` : ''}
        {req && req.branchCodes.length > 0 && s.state !== 'locked' ? ` · ${t('nhan-su:tkwp.stores', { codes: req.branchCodes.join(', '), role: req.posRole ?? '' })}` : ''}
      </div>
      {canGrant ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
          {reusable && <button type="button" className="btn" disabled={busy} onClick={() => void ask('tao')} title={t('nhan-su:tkwp.sync_hint')}>
            {t(has ? 'nhan-su:tkwp.sync' : 'nhan-su:tkwp.create')}</button>}
          {has && s.state !== 'locked' && <button type="button" className="btn" disabled={busy} onClick={() => void ask('dat-lai')}>{t('nhan-su:tkwp.reset')}</button>}
          {has && s.state !== 'locked' && <button type="button" className="btn" disabled={busy} onClick={() => void ask('khoa')}>{t('nhan-su:tkwp.lock')}</button>}
          {!reusable && <span className="muted">{t('nhan-su:tkwp.locked_hint')}</span>}
        </div>
      ) : <div className="muted">{t('nhan-su:tkwp.no_right')}</div>}
    </div>
  );
}
