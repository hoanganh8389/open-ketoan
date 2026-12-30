/**
 * Form phiếu điều chỉnh phép NSU08 (PHASE-044 B7, §9 bản mô tả: "mọi điều chỉnh qua phiếu điều chỉnh phép có lý do và người duyệt"):
 * lập phiếu cộng / trừ ngày phép cho một nhân viên trong một năm (số dư đầu khi bắt đầu dùng phần mềm, sửa sai); xem phiếu, duyệt, huỷ.
 * Người lập không tự duyệt. Phiếu trừ / huỷ phiếu cộng không được làm số dư âm. Năm đã chốt phép thì điều chỉnh vào năm sau.
 */
// [2026-12-12 06:40 PM khanhtd] PHASE-044 — B7: form lập, duyệt, huỷ phiếu điều chỉnh phép (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useState } from 'react';
import { ErrorBox, Field, Modal, errorText, useApi, useCan, useKhoaQuyen, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { ENTRY_STATUS, M, P, fieldErrors, focusFirst, type DanhMuc, type Employee, type LeaveDetail, type LeaveEntry } from '../lib';

/** Giải thích dấu ? cạnh nhãn từng ô (mỗi ý một dòng). Chỉ ghi điều máy chủ / tài liệu NSU08 thật sự làm. */
const dong = (...s: string[]) => s.join('\n');
const GT = {
  branch: 'Lọc danh sách nhân viên ở ô dưới theo chi nhánh.',
  employeeId: dong(
    'Hồ sơ đang dùng của chi nhánh đã chọn; hồ sơ ngừng dùng không lập phiếu được.',
    'Chọn xong, dòng dưới form hiện số dư sổ phép của năm để đối chiếu.',
  ),
  year: dong(
    'Năm của sổ phép được cộng / trừ (YYYY).',
    'Năm đã chốt phép thì không lập phiếu cho năm đó — điều chỉnh vào năm sau.',
  ),
  days: dong(
    'Dương = cộng, âm = trừ bớt; khác 0, không quá 60 ngày, bước 0,5 ngày.',
    'Phiếu trừ không được làm số dư âm (tính cả đơn phép chưa chốt công); máy kiểm khi lập và khi duyệt.',
    'Phiếu chỉ vào sổ phép khi đã được duyệt.',
  ),
  reason: dong(
    'Bắt buộc, ít nhất 5 ký tự — ví dụ "Số dư đầu khi bắt đầu dùng phần mềm", "Sửa sai chấm công kỳ trước".',
    'Hiện trên phiếu cho người duyệt xem; người lập không tự duyệt phiếu của mình.',
  ),
  note: dong(
    'Bắt buộc khi huỷ phiếu. Phiếu chờ duyệt: người lập huỷ được; phiếu đã duyệt: cần quyền duyệt phép.',
    'Huỷ phiếu cộng đã duyệt mà làm số dư âm (nhân viên đã nghỉ phần phép đó) thì bị chặn.',
  ),
};

export function PhieuPhepForm({ entry, year, dm, onClose, onDone }: {
  entry: LeaveEntry | null; year: number; dm: DanhMuc | undefined; onClose: () => void; onDone: (msg: string) => void;
}) {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const [branch, setBranch] = useState(dm?.branches[0]?.code ?? '');
  const [v, setV] = useState({ employeeId: '', year: String(year), days: '', reason: '' });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const emps = useQuery({ queryKey: ['nhan-su', 'nhan-vien', 'chon', branch], enabled: !entry && !!branch,
    queryFn: () => api.get<{ items: Employee[] }>(`${M}/nhan-vien`, { branchCodes: branch }) });
  const empId = entry?.employeeId ?? v.employeeId;
  const y = entry?.year ?? Number(v.year);
  const bal = useQuery({ queryKey: ['nhan-su', 'phep-nam', 'nv', empId, y], enabled: !!empId && y >= 2000 && y <= 2100,
    queryFn: () => api.get<LeaveDetail>(`${M}/phep-nam/${empId}`, { year: y }) });
  const set = (k: keyof typeof v, val: string) => setV((s) => ({ ...s, [k]: val }));
  const days = Number(v.days);

  function precheck() {
    const e: Record<string, string> = {};
    if (!v.employeeId) e.employeeId = 'Chọn nhân viên';
    if (!/^\d{4}$/.test(v.year)) e.year = 'Năm dạng YYYY';
    if (!v.days || !Number.isFinite(days) || days === 0 || Math.abs(days) > 60 || !Number.isInteger(days * 2)) e.days = 'Số ngày khác 0, không quá 60, bước 0,5 (âm = trừ bớt)';
    else if (days < 0 && bal.data && bal.data.available + days < 0) e.days = `Trừ ${-days} ngày làm số dư âm (còn xin được ${bal.data.available})`;
    if (v.reason.trim().length < 5) e.reason = 'Ghi rõ lý do (ví dụ: số dư đầu khi bắt đầu dùng phần mềm)';
    return e;
  }
  async function create() {
    const pre = precheck();
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true);
    try {
      const r = await api.post<LeaveEntry>(`${M}/phieu-phep`, { employeeId: v.employeeId, year: Number(v.year), days, reason: v.reason.trim() });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onDone(`Đã lập phiếu điều chỉnh ${days > 0 ? '+' : ''}${days} ngày phép của ${r.employeeCode} — chờ người khác duyệt`);
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  async function decide(verb: 'duyet' | 'huy', done: string) {
    if (!entry) return;
    if (verb === 'huy' && note.trim().length < 3) { const e = { note: 'Nhập lý do huỷ' }; setErrs(e); focusFirst(e); return; }
    setBusy(true); setError(null); setErrs({});
    try {
      await api.post(`${M}/phieu-phep/${entry.id}/${verb}`, { version: entry.version, ...(verb === 'huy' ? { note: note.trim() } : {}) });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onDone(`${done} phiếu điều chỉnh phép của ${entry.employeeCode}`);
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  const box = (f: string) => errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>;
  const balLine = bal.data && <div className="muted">Sổ phép {bal.data.year}: còn lại {bal.data.remaining}, đơn chưa chốt công {bal.data.pending}, còn xin được {bal.data.available}.</div>;

  if (entry) {
    const pending = entry.status === 'submitted';
    const canCancel = pending || entry.status === 'approved'; const khoaHuy = khoa(pending ? P.pnLap : P.pnDuyet); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — trạng thái quyết định nút hiện, quyền chỉ khoá kèm lý do (đóng góp)
    return (
      <Modal title={`Phiếu điều chỉnh phép — ${entry.employeeCode} · ${ENTRY_STATUS[entry.status]}`} onClose={onClose} footer={<>
        {pending && <button type="button" className="btn btn-primary" disabled={(busy) || !!khoa(P.pnDuyet)} onClick={() => decide('duyet', 'Đã duyệt')} title={khoa(P.pnDuyet) ?? "Duyệt phiếu (người lập không tự duyệt)"}>Duyệt</button>}
        {canCancel && <button type="button" className="btn" disabled={(busy) || !!khoaHuy} onClick={() => decide('huy', 'Đã huỷ')} title={khoaHuy ?? "Huỷ phiếu (nhập lý do); phiếu đã duyệt cần quyền duyệt phép"}>Huỷ phiếu</button>}
        <button type="button" className="btn" onClick={onClose}>Thoát</button>
      </>}>
        <div className="full" style={{ display: 'grid', gap: 8 }}>
          <ErrorBox error={error} />
          <div>{entry.employeeCode} — {entry.employeeName} · chi nhánh {entry.branchCode} · năm {entry.year}</div>
          <div data-field="days"><b>{entry.days > 0 ? `+${entry.days}` : entry.days} ngày</b> — {entry.reason}{box('days')}</div>
          <div className="muted">Lập bởi {entry.createdBy}{entry.approvedBy ? ` · duyệt bởi ${entry.approvedBy}` : ''}{entry.cancelledNote ? ` · huỷ: ${entry.cancelledNote}` : ''}</div>
          {balLine}
          {canCancel && <div data-field="note"><Field label="Lý do huỷ" hint={GT.note}>
            <input className={`input${errs.note ? ' o-loi' : ''}`} value={note} onChange={(e) => setNote(e.target.value)} title="Bắt buộc khi huỷ phiếu" />
          </Field>{box('note')}</div>}
        </div>
      </Modal>
    );
  }
  return (
    <Modal title="Lập phiếu điều chỉnh phép" onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={create} title="Lập phiếu chờ người khác duyệt">Lập phiếu</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error} />
        <Field label="Chi nhánh" hint={GT.branch}><select className="input" value={branch} onChange={(e) => { setBranch(e.target.value); set('employeeId', ''); }} title="Lọc nhân viên theo chi nhánh">
          {(dm?.branches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
        </select></Field>
        <div data-field="employeeId"><Field label="Nhân viên (bắt buộc)" hint={GT.employeeId}>
          <select className={`input${errs.employeeId ? ' o-loi' : ''}`} value={v.employeeId} onChange={(e) => set('employeeId', e.target.value)} title="Nhân viên đang dùng của chi nhánh">
            <option value="">— chọn —</option>
            {(emps.data?.items ?? []).filter((x) => x.isActive).map((x) => <option key={x.id} value={x.id}>{x.code} — {x.fullName}</option>)}
          </select>
        </Field>{box('employeeId')}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="year"><Field label="Năm phép" hint={GT.year}>
            <input className={`input${errs.year ? ' o-loi' : ''}`} inputMode="numeric" value={v.year} onChange={(e) => set('year', e.target.value.replace(/\D/g, '').slice(0, 4))} title="Năm của sổ phép được điều chỉnh" />
          </Field>{box('year')}</div>
          <div data-field="days"><Field label="Số ngày (âm = trừ)" hint={GT.days}>
            <input className={`input${errs.days ? ' o-loi' : ''}`} inputMode="decimal" value={v.days} onChange={(e) => set('days', e.target.value.replace(/[^\d.-]/g, ''))} title="Bước 0,5 ngày; âm = trừ bớt" />
          </Field>{box('days')}</div>
        </div>
        <div data-field="reason"><Field label="Lý do (bắt buộc)" hint={GT.reason}>
          <input className={`input${errs.reason ? ' o-loi' : ''}`} value={v.reason} onChange={(e) => set('reason', e.target.value)} title="Ví dụ: số dư đầu khi bắt đầu dùng phần mềm; sửa sai chấm công kỳ trước" />
        </Field>{box('reason')}</div>
        {balLine}
        <div className="muted">Phiếu chờ người khác duyệt mới vào sổ. Năm đã chốt phép thì điều chỉnh vào năm sau.</div>
      </div>
    </Modal>
  );
}
