/**
 * NSU17 — Nộp BH theo đơn vị BHXH (PHASE-044 G05): một phiếu gộp BHXH + BHYT + BHTN còn phải nộp của mọi bảng lương đã ghi sổ thuộc chi nhánh
 * của đơn vị × kỳ. Số nộp = đúng số còn phải nộp (không sửa tay); ghi sổ mỗi chi nhánh một chứng từ, đối tượng = cơ quan nhận của đơn vị.
 * Chi nhánh chưa ghi sổ bảng lương kỳ này không nằm trong phiếu — nộp tiếp phiếu khác khi bảng đã ghi sổ.
 */
// [2026-12-16 03:28 PM khanhtd] PHASE-044 — G05 (S044-18): form nộp BH gộp theo đơn vị (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-17 02:45 PM khanhtd] PHASE-044 — G11 / NT-NS-005: C12-TS còn lệch chưa chấp nhận → báo trước, không gửi (NS_C12_MISMATCH) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, errorText, useApi, useQueryClient } from '@ketoan/ui-kit';
import { DEADLINE, M, fieldErrors, focusFirst, money, type InsRemit, type UnitDue } from '../lib';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/** Chữ hiện khi rê chuột vào dấu ? cạnh nhãn ô (mỗi ý một dòng). */
const GIAI_THICH = {
  payDate: [
    'Ngày chuyển tiền cho cơ quan BHXH; là ngày của các chứng từ ghi sổ (mỗi chi nhánh trong phiếu một chứng từ).',
    'Phiếu ghi sổ ngay khi bấm Nộp. Số nộp không sửa tay: đúng bằng BHXH + BHYT + BHTN còn phải nộp của các bảng lương đã ghi sổ.',
    'Mỗi quỹ ghi theo lý do nộp ở NSU09 (Nộp BHXH / BHYT / BHTN); chưa khai lý do thì máy chặn.',
  ],
  note: ['Ghi chú lưu trên phiếu nộp và từng dòng nộp của phiếu; không ảnh hưởng số tiền hay định khoản.'],
};
const hint = (k: keyof typeof GIAI_THICH) => GIAI_THICH[k].join('\n');

export function NopBhForm({ due, onClose, onDone }: { due: UnitDue; onClose: () => void; onDone: (msg: string, remitId: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [payDate, setPayDate] = useState(today());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const parts = due.branches.filter((b) => b.posted && b.due > 0);

  function precheck() {
    const e: Record<string, string> = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payDate)) e.payDate = 'Chọn ngày nộp';
    if (!(due.due > 0)) e.unitId = 'Đơn vị không còn số BH phải nộp kỳ này';
    else if (due.c12?.status === 'mismatch') e.unitId = 'Số trên C12-TS lệch số trích trên bảng lương — bấm Đối chiếu C12 để kiểm lại, hoặc nhờ kế toán trưởng ghi lý do chấp nhận lệch';
    return e;
  }
  async function save() {
    const pre = precheck();
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    if (!window.confirm(`Nộp ${money(due.due)} đ cho ${due.unit.partnerCode} (đơn vị ${due.unit.code}, kỳ ${due.period})? Phần mềm ghi sổ ${parts.length} chứng từ, mỗi chi nhánh một.`)) return;
    setBusy(true);
    try {
      const r = await api.post<InsRemit>(`${M}/nop-bh`, { unitId: due.unit.id, period: due.period, payDate, ...(note.trim() ? { note: note.trim() } : {}) });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onDone(`Đã lập phiếu nộp BH ${r.docNo} — ${money(r.amount)} đ`, r.id);
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  const box = (f: string) => errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>;
  return (
    <Modal title={`Nộp BH — đơn vị ${due.unit.code}, kỳ ${due.period}`} onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy || !(due.due > 0)} onClick={save} title="Lập phiếu nộp gộp và ghi sổ">Nộp {money(due.due)} đ</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }} data-field="unitId">
        <ErrorBox error={error} />
        {box('unitId')}
        <div>
          Cơ quan nhận <b>{due.unit.partnerCode}</b> · hạn nộp <span className="badge" style={DEADLINE[due.state].style}>{due.deadline} · {DEADLINE[due.state].label}</span>
        </div>
        {due.notPosted.length > 0 && <div className="alert alert-warn" role="note">Chi nhánh {due.notPosted.join(', ')} chưa ghi sổ bảng lương kỳ {due.period} — không nằm trong phiếu này.</div>}
        <DataGrid gon rows={parts.flatMap((b) => b.funds.filter((f) => f.due > 0).map((f) => ({ id: `${b.branchCode}-${f.kind}`, branchCode: b.branchCode, label: f.label, due: f.due })))}
          rowKey={(r) => r.id} storageKey="nhan-su-nop-bh-form" exportName={`nop-bh-${due.unit.code}-${due.period}`}
          columns={[
            { key: 'branchCode', header: 'CN', type: 'code', width: 80 },
            { key: 'label', header: 'Quỹ', width: 120 },
            { key: 'due', header: 'Số nộp', type: 'money', sum: true, bold: true, width: 150 },
          ]} />
        <div>
          <div data-field="payDate"><Field label="Ngày nộp" hint={hint('payDate')}>
            <input className={`input${errs.payDate ? ' o-loi' : ''}`} type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} title="Ngày chứng từ nộp" />
          </Field>{box('payDate')}</div>
        </div>
        <div data-field="note"><Field label="Ghi chú" hint={hint('note')}><input className="input" value={note} onChange={(e) => setNote(e.target.value)} title="Ghi chú phiếu nộp" /></Field></div>
        <div className="muted">Lý do nộp từng quỹ (cặp Nợ 338x / Có tiền) lấy ở cài đặt NSU09 (Nộp BHXH / BHYT / BHTN). Huỷ phiếu ở thẻ Phiếu nộp — huỷ cả phiếu, không huỷ lẻ từng dòng.</div>
      </div>
    </Modal>
  );
}
