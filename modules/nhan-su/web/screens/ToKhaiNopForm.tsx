/**
 * NSU11 — Ghi nhận đã nộp tờ khai 05/KK-TNCN (PHASE-044 G08): lưu bản chụp số chỉ tiêu lúc nộp, lần đầu hoặc khai bổ sung lần thứ n.
 * Kiểm chặn sai thì máy từ chối; nộp 3335 còn thiếu chỉ cảnh báo. Sau khi ghi nhận, bảng lương / đợt thưởng trong quý không bỏ ghi sổ được.
 */
// [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08 (S044-21): form ghi nhận nộp tờ khai 05/KK-TNCN (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useState } from 'react';
import { ErrorBox, Field, Modal, errorText, useApi, useQueryClient } from '@ketoan/ui-kit';
import { M, fieldErrors, focusFirst, money, type Finding, type PitDeclaration } from '../lib';

// [2026-12-18 09:03 PM khanhtd] PHASE-044 — G18 / NT-NS-012: form dùng chung cho tờ khai quý 05/KK (kỳ YYYY-Qn) và năm 05/QTT (kỳ YYYY) (đóng góp)
type NopView = { period: string; to: string; figures: Record<string, number>; findings: Finding[]; next: { seq: number; kind: 'lan-dau' | 'bo-sung' }; changed: string[]; changedAllocation?: string[] };

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/** Chữ của dấu ? cạnh nhãn ô (rê chuột để xem). */
const H_NGAY_NOP = [
  'Ngày đã nộp tờ khai trên cổng thuế. Phải sau khi hết kỳ (quý: từ tháng đầu quý sau; năm: từ năm sau).',
  'Hạn nộp: 05/KK là ngày cuối tháng đầu quý sau (quý 1 → 30/04); 05/QTT là ngày cuối tháng thứ 3 sau năm (31/03).',
  'Ghi nhận xong, máy lưu bản chụp số chỉ tiêu lúc này; bảng lương / đợt thưởng có kỳ trong quý / năm không bỏ ghi sổ được nữa — sửa số thì khai bổ sung.',
].join('\n');
const H_GHI_CHU = 'Vd mã giao dịch trên cổng thuế; chỉ lưu để tra, không ảnh hưởng số tờ khai.';

export function ToKhaiNopForm({ view, onClose, onDone }: { view: NopView; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [submittedDate, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const lan = view.next.kind === 'lan-dau' ? 'lần đầu' : `bổ sung lần ${view.next.seq}`;
  const nam = /^\d{4}$/.test(view.period);
  const ky = nam ? `năm ${view.period}` : `quý ${view.period}`;
  const mau = nam ? '05/QTT-TNCN' : '05/KK-TNCN';
  const thue = nam ? view.figures.c33 ?? 0 : view.figures.c42 ?? 0;
  const blocks = view.findings.filter((f) => f.level === 'block');
  const warns = view.findings.filter((f) => f.level === 'warn');

  function precheck() {
    const e: Record<string, string> = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(submittedDate)) e.submittedDate = 'Chọn ngày nộp';
    else if (submittedDate.slice(0, 7) <= view.to) e.submittedDate = `Ngày nộp phải sau khi hết ${ky}`;
    if (blocks.length) e.period = blocks.map((b) => b.title).join('; ');
    if (view.next.kind === 'bo-sung' && !view.changed.length && !view.changedAllocation?.length) e.period = 'Số liệu không đổi so với lần nộp gần nhất — không có gì để khai bổ sung';
    return e;
  }
  async function save() {
    const pre = precheck();
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    if (!window.confirm(`Ghi nhận đã nộp tờ khai ${mau} ${ky} (${lan}), thuế đã khấu trừ ${money(thue)} đ? Từ đó bảng lương / đợt thưởng trong ${nam ? 'năm' : 'quý'} không bỏ ghi sổ được.`)) return;
    setBusy(true);
    try {
      const body = { submittedDate, ...(note.trim() ? { note: note.trim() } : {}) };
      const r = nam
        ? await api.post<PitDeclaration>(`${M}/thue-tncn/quyet-toan-qtt`, { year: Number(view.period), ...body })
        : await api.post<PitDeclaration>(`${M}/thue-tncn/to-khai`, { period: view.period, ...body });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onDone(`Đã ghi nhận nộp tờ khai ${mau} ${ky} (${r.seq ? `bổ sung lần ${r.seq}` : 'lần đầu'})`);
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  const box = (f: string) => errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>;
  return (
    <Modal title={`Ghi nhận đã nộp tờ khai ${mau} — ${ky}, ${lan}`} onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title={`Lưu bản chụp số chỉ tiêu và khoá bỏ ghi sổ bảng trong ${nam ? 'năm' : 'quý'}`}>Ghi nhận đã nộp</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }} data-field="period">
        <ErrorBox error={error} />
        {box('period')}
        {warns.map((w) => <div key={w.code} className="alert alert-warn" role="note">{w.title}</div>)}
        {view.next.kind === 'bo-sung' && view.changed.length > 0 && <div className="muted">Chỉ tiêu đổi so với lần nộp gần nhất: {view.changed.map((c) => `[${c.slice(1)}]`).join(', ')}.</div>}
        <div data-field="submittedDate"><Field label="Ngày nộp cho cơ quan thuế" hint={H_NGAY_NOP}>
          <input className={`input${errs.submittedDate ? ' o-loi' : ''}`} type="date" value={submittedDate} onChange={(e) => setDate(e.target.value)} title="Ngày đã nộp tờ khai trên cổng thuế" />
        </Field>{box('submittedDate')}</div>
        <div data-field="note"><Field label="Ghi chú" hint={H_GHI_CHU}><input className="input" value={note} onChange={(e) => setNote(e.target.value)} title="Vd mã giao dịch trên cổng thuế" /></Field></div>
        <div className="muted">Phần mềm chưa xuất tệp XML (chờ mẫu / XSD của cơ quan thuế): khai trên cổng thuế theo số ở màn này rồi ghi nhận tại đây.</div>
      </div>
    </Modal>
  );
}
