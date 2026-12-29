/**
 * NSU06 — thẻ "Chấm công từ POS" (PHASE-044 B12, NT-NS-018): lượt chấm vào / ra cầu nối POS gửi sang, tự làm mới mỗi 30 giây.
 * Chỉ để xem, đối chiếu: không sửa bảng công. Lượt của tài khoản WordPress chưa gắn hồ sơ → "Chưa ghép"; người có quyền sửa hồ sơ ghép tay một lần.
 */
// [2026-12-24 10:30 AM khanhtd] PHASE-044 — B12 / NT-NS-018: thẻ chấm công POS trên NSU06, ghép hồ sơ (đóng góp)
import { useState } from 'react';
import {
  DataGrid, Field, Modal, NgayInput, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useChonDong, useNutBang, useQuery, useQueryClient, useT, type GridColumn,
} from '@ketoan/ui-kit';
import { M, P, type Employee } from '../lib';

export type PosPunch = {
  id: string; site: string; recordId: string; wpSub: string; email: string; name: string; branchCode: string; workDate: string;
  shiftCode: string; shiftName: string; checkInAt: string | null; checkOutAt: string | null; leaveType: '' | 'co_phep' | 'khong_phep'; status: string;
  lateMinutes: number; earlyMinutes: number; overtimeMinutes: number; workedMinutes: number; workValue: number; deleted: boolean;
  employeeId: string | null; employeeCode: string | null; employeeName: string | null; receivedAt: string | null;
  /** Tổng giờ làm thêm cả tháng của người chấm và cờ vượt mốc cảnh báo (NSU09). */
  monthOtHours?: number; otOver?: boolean;
};
type PunchList = { items: PosPunch[]; count: number; unmatched: number; otWarnHours?: number; at: string };

const thisMonth = () => {
  const d = new Date();
  const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, '0')}` };
};

/** Mã trạng thái của plugin chấm công POS có nhãn dịch; mã lạ hiện nguyên mã. */
const POS_STATUS = new Set(['dung_gio', 'di_muon', 've_som', 'muon_som', 'dang_lam', 'chua_vao', 'thieu', 'chua_cham', 'lich']);

export function ChamCongPosCard({ onNotice }: { onNotice: (m: string) => void }) {
  const api = useApi();
  const can = useCan();
  const { t } = useT();
  const [branches, setBranches] = useState('');
  const [range, setRange] = useState(thisMonth);
  const [unmatched, setUnmatched] = useState(false);
  const [auto, setAuto] = useState(true);
  const [link, setLink] = useState<PosPunch | null>(null);
  const list = useQuery({
    queryKey: ['nhan-su', 'cham-cong-pos', branches, range.from, range.to, unmatched],
    queryFn: () => api.get<PunchList>(`${M}/cham-cong-pos`, { from: range.from, to: range.to, branchCodes: branches || undefined, unmatched: unmatched ? 'true' : undefined }),
    refetchInterval: auto ? 30_000 : false,
  });
  const rows = list.data?.items ?? [];
  const nb = useNutBang();
  const ch = useChonDong(rows, (p) => p.id);
  const sel = ch.so === 1 ? ch.daChon[0]! : null;
  const bl = useBoLoc({ ...range, unmatched }, (v) => { setRange({ from: v.from, to: v.to }); setUnmatched(v.unmatched); ch.boChon(); }, { ...thisMonth(), unmatched: false });
  const columns: GridColumn<PosPunch>[] = [
    ch.cot,
    { key: 'workDate', header: t('nhan-su:ccpos.col_date'), type: 'date', width: 100 },
    { key: 'branchCode', header: t('nhan-su:ccpos.col_branch'), type: 'code', width: 80 },
    { key: 'person', header: t('nhan-su:ccpos.col_person'), width: 170, value: (p) => p.name || p.wpSub },
    { key: 'employee', header: t('nhan-su:ccpos.col_employee'), width: 170, value: (p) => (p.employeeCode ? `${p.employeeCode} · ${p.employeeName ?? ''}` : t('nhan-su:ccpos.not_matched')) },
    { key: 'shift', header: t('nhan-su:ccpos.col_shift'), width: 110, value: (p) => p.shiftName || p.shiftCode },
    { key: 'checkInAt', header: t('nhan-su:ccpos.col_in'), type: 'datetime', width: 140, value: (p) => p.checkInAt ?? '' },
    { key: 'checkOutAt', header: t('nhan-su:ccpos.col_out'), type: 'datetime', width: 140, value: (p) => p.checkOutAt ?? '' },
    { key: 'lateMinutes', header: t('nhan-su:ccpos.col_late'), type: 'number', width: 80 },
    { key: 'earlyMinutes', header: t('nhan-su:ccpos.col_early'), type: 'number', width: 80 },
    { key: 'workValue', header: t('nhan-su:ccpos.col_work'), type: 'number', width: 70 },
    // [2026-12-29 02:10 PM khanhtd] PHASE-044 — giờ làm thêm cả tháng, đỏ khi vượt mốc cảnh báo (đóng góp)
    {
      key: 'monthOtHours', header: t('nhan-su:ccpos.col_month_ot'), type: 'number', width: 90, value: (p) => p.monthOtHours ?? 0,
      render: (p) => <span className={p.otOver ? 'text-danger' : undefined} style={p.otOver ? { color: 'var(--danger, #b91c1c)', fontWeight: 600 } : undefined}
        title={p.otOver ? t('nhan-su:otw.pos', { ot: p.monthOtHours ?? 0, month: p.workDate.slice(0, 7), h: list.data?.otWarnHours ?? '' }) : undefined}>{p.monthOtHours ?? 0}</span>,
    },
    {
      key: 'status', header: t('nhan-su:ccpos.col_status'), width: 130,
      value: (p) => (p.deleted ? t('nhan-su:ccpos.deleted') : p.leaveType ? t(`nhan-su:ccpos.leave_${p.leaveType}`) : POS_STATUS.has(p.status) ? t(`nhan-su:ccpos.st_${p.status}`) : p.status),
    },
  ];
  const canLink = can(P.nvSua);
  return (
    <div className="card" style={{ marginTop: 12 }}>
      <div className="card-body" style={{ paddingBottom: 0 }}>
        <b>{t('nhan-su:ccpos.title')}</b>
        <div className="muted">{t('nhan-su:ccpos.hint')}</div>
        {!!list.data?.unmatched && <div className="alert alert-warn" role="status">{t('nhan-su:ccpos.unmatched_note', { n: list.data.unmatched })}</div>}
        {rows.some((p) => p.otOver && !p.deleted) && <div className="alert alert-bad" role="status">{t('nhan-su:otw.pos_banner', { h: list.data?.otWarnHours ?? '' })}</div>}
        {list.error && <div className="alert alert-bad" role="alert">{errorText(list.error)}</div>}
      </div>
      <ThanhDanhSach thayDauTrang={false} lamMoi={() => void list.refetch()} bang={nb}
        chiNhanh={{ value: branches, onChange: setBranches }}
        boLoc={bl.boLoc(<>
          <label>{t('nhan-su:ccpos.from')} <NgayInput value={bl.nhap.from} onChange={(e) => bl.dat('from', e.target.value)} /></label>
          <label>{t('nhan-su:ccpos.to')} <NgayInput value={bl.nhap.to} onChange={(e) => bl.dat('to', e.target.value)} /></label>
          <label><input type="checkbox" checked={bl.nhap.unmatched} onChange={(e) => bl.dat('unmatched', e.target.checked)} /> {t('nhan-su:ccpos.only_unmatched')}</label>
        </>)}
        chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
          {canLink && <button type="button" className="btn btn-sm" disabled={!sel || !!sel.employeeId} title={!sel || sel.employeeId ? t('nhan-su:ccpos.link_need_one') : undefined}
            onClick={() => sel && setLink(sel)}>{t('nhan-su:ccpos.link')}</button>}
        </> }} />
      <div className="card-body" style={{ paddingTop: 0 }}>
        <label className="muted"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> {t('nhan-su:ccpos.auto')}</label>
        {list.data?.at && <span className="muted"> · {t('nhan-su:ccpos.updated_at', { time: list.data.at.slice(11, 19) })}</span>}
      </div>
      <DataGrid<PosPunch> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={columns} rowKey={(p) => p.id} rowClassName={(p) => (p.otOver && !p.deleted ? 'ct-loi' : '')} storageKey="nhan-su-cham-cong-pos" exportName="cham-cong-pos"
        emptyText={t('nhan-su:ccpos.empty')} />
      {link && <GhepForm punch={link} onClose={() => setLink(null)} onDone={(m) => { setLink(null); ch.boChon(); onNotice(m); void list.refetch(); }} />}
    </div>
  );
}

function GhepForm({ punch, onClose, onDone }: { punch: PosPunch; onClose: () => void; onDone: (m: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const { t } = useT();
  const [employeeId, setEmployeeId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emps = useQuery({ queryKey: ['nhan-su', 'nhan-vien', punch.branchCode], queryFn: () => api.get<{ items: Employee[] }>(`${M}/nhan-vien`, { branchCodes: punch.branchCode }) });
  const choices = (emps.data?.items ?? []).filter((e) => e.isActive);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<{ employeeCode: string; linked: number }>(`${M}/cham-cong-pos/ghep`, { wpSub: punch.wpSub, employeeId });
      void qc.invalidateQueries({ queryKey: ['nhan-su', 'nhan-vien'] });
      onDone(t('nhan-su:ccpos.linked', { sub: punch.wpSub, code: r.employeeCode, n: r.linked }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={t('nhan-su:ccpos.link_title', { sub: punch.wpSub })} onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy || !employeeId} onClick={save}>{t('nhan-su:ccpos.link_save')}</button>
      <button type="button" className="btn" onClick={onClose}>{t('nhan-su:ccpos.close')}</button>
    </>}>
      <div className="muted">{t('nhan-su:ccpos.link_who', { name: punch.name, email: punch.email })}</div>
      {error && <div className="alert alert-bad" role="alert">{error}</div>}
      <Field label={t('nhan-su:ccpos.link_pick')}>
        <select className="input" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
          <option value="">{t('nhan-su:ccpos.link_choose')}</option>
          {choices.map((e) => <option key={e.id} value={e.id}>{e.code} · {e.fullName}</option>)}
        </select>
      </Field>
    </Modal>
  );
}
