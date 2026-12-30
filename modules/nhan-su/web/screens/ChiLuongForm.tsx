/**
 * Form lập phiếu NSU05 (PHASE-044 B5): tạm ứng lương, nộp BH / KPCĐ / thuế TNCN. Chi lương đi lệnh chi duyệt hai cấp (G02, LenhChiForm).
 * Mỗi phiếu gửi sổ một chứng từ manual_journal theo lý do loại journal (Nợ 334 / 338x / 3335 — Có tiền); lý do trống = lý do mặc định ở NSU09.
 * Màn báo trước điều biết chắc (số tiền, ngày, vượt số còn phải nộp); số còn phải chi / nộp và sổ do máy chủ kiểm lại.
 */
// [2026-12-11 05:00 PM khanhtd] PHASE-044 — B5: form phiếu tạm ứng, chi lương, nộp cơ quan (đóng góp)
// [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03 / G07: cách chi (chuyển khoản / tiền mặt); tạm ứng nhiều người một lần, lỗi hiện theo dòng (đóng góp)
// [2026-12-16 02:00 PM khanhtd] PHASE-044 — G02: bỏ chế độ chi lương trực tiếp; lương chỉ chi qua lệnh chi (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, errorText, useApi, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { M, PAY_KIND, fieldErrors, focusFirst, money, type Due, type Employee, type RemitKind } from '../lib';

export type ChiMode = { kind: 'advance'; branchCode: string; period: string } | { kind: 'remit'; due: Due; remit: RemitKind };

const today = () => new Date().toISOString().slice(0, 10);

/** Chữ hiện khi rê chuột vào dấu ? cạnh nhãn ô (mỗi ý một dòng). */
const GIAI_THICH = {
  period: [
    'Kỳ lương (tháng) sẽ trừ khoản tạm ứng này: bảng lương tháng đó tự trừ, còn phải chi = thực lĩnh − tạm ứng.',
    'Chỉ chọn được kỳ mà bảng lương của chi nhánh còn nháp hoặc chưa lập; bảng đã gửi duyệt / ghi sổ thì máy chặn — chọn kỳ sau hoặc trả bảng về nháp.',
    'Kỳ đó phải có bảng công (NSU06): mức tạm ứng tối đa = công hưởng lương đã làm tới ngày chi × lương ngày, tính cả các lần tạm ứng trước trong kỳ.',
  ],
  method: [
    'Chuyển khoản (mặc định): chỉ chi vào số tài khoản đã duyệt trên hồ sơ nhân viên.',
    'Người chưa có số tài khoản, hoặc số vừa đổi trong số ngày chặn ở NSU09 (mặc định 3 ngày), bị chặn — chờ tới ngày lời nhắc ghi hoặc chọn tiền mặt.',
    'Tiền mặt là ngoại lệ, không kiểm số tài khoản. Lý do chi phải đúng loại tiền: chi tiền mặt thì chọn lý do tiền mặt ở ô Lý do chi.',
  ],
  amount: [
    'Số tiền nộp lần này cho cơ quan nhận (đồng). Mặc định là số còn phải nộp của bảng; nộp từng phần được, nộp vượt thì bị chặn.',
    'Cơ quan nhận lấy từ cài đặt NSU09 (Cơ quan BHXH / Công đoàn / Cơ quan thuế); mã phải có sẵn ở danh mục đối tượng.',
    'Chi nhánh đã thuộc một đơn vị BHXH thì BHXH, BHYT, BHTN không nộp ở đây mà nộp gộp ở NSU17.',
  ],
  payDate: [
    'Ngày của chứng từ ghi sổ: phiếu ghi sổ ngay khi bấm Lập phiếu, theo ngày này.',
    'Tạm ứng: còn dùng để tính công đã làm tới ngày này, tìm hợp đồng đang hiệu lực và kiểm số tài khoản vừa đổi.',
  ],
  reasonCode: [
    'Mã lý do (loại journal) quyết định cặp tài khoản Nợ / Có của phiếu; lý do khai ở Lý do – tài khoản (ACC18), module không tự đặt tài khoản.',
    'Để trống = lý do mặc định ở NSU09: tạm ứng dùng lý do "Chi lương, tạm ứng lương"; nộp dùng lý do nộp của đúng khoản (BHXH, BHYT, BHTN, KPCĐ, đoàn phí, thuế TNCN); đoàn phí chưa khai lý do riêng thì dùng lý do nộp KPCĐ.',
    'Chi tiền mặt và chuyển khoản là hai lý do khác nhau — nhập lý do khác khi lý do mặc định không đúng loại tiền.',
    'Chưa khai lý do mặc định mà để trống thì máy chặn; lý do sai thì sổ không nhận phiếu.',
  ],
  note: ['Ghi chú lưu trên phiếu, không ảnh hưởng số tiền hay định khoản.'],
};
const hint = (k: keyof typeof GIAI_THICH) => GIAI_THICH[k].join('\n');

export function ChiLuongForm({ mode, onClose, onDone }: { mode: ChiMode; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const remitRow = mode.kind === 'remit' ? mode.due.remit.find((r) => r.kind === mode.remit) : undefined;
  const [payDate, setPayDate] = useState(today());
  const [reasonCode, setReasonCode] = useState('');
  const [amount, setAmount] = useState(remitRow ? String(remitRow.due) : '');
  const [period, setPeriod] = useState(mode.kind === 'advance' ? mode.period : '');
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [sent, setSent] = useState<string[]>([]);
  const [method, setMethod] = useState<'bank' | 'cash'>('bank');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const emps = useQuery({
    queryKey: ['nhan-su', 'nhan-vien', 'chon', mode.kind === 'advance' ? mode.branchCode : ''],
    enabled: mode.kind === 'advance',
    queryFn: () => api.get<{ items: Employee[] }>(`${M}/nhan-vien`, { branchCodes: mode.kind === 'advance' ? mode.branchCode : undefined }),
  });

  const advanceItems = () => Object.entries(amounts).filter(([, v]) => Number(v) > 0).map(([employeeId, v]) => ({ employeeId, amount: Number(v) }));
  function precheck() {
    const e: Record<string, string> = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payDate)) e.payDate = 'Chọn ngày chi';
    if (mode.kind === 'advance') {
      if (!advanceItems().length) e.items = 'Nhập số tạm ứng cho ít nhất một người';
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) e.period = 'Chọn kỳ lương';
    }
    if (mode.kind === 'remit') {
      if (!(Number(amount) > 0)) e.amount = 'Số tiền phải lớn hơn 0';
      else if (remitRow && Number(amount) > remitRow.due) e.amount = `Vượt số còn phải nộp ${money(remitRow.due)}`;
    }
    return e;
  }
  async function submit() {
    const pre = precheck();
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true);
    const base = { payDate, method, ...(reasonCode.trim() ? { reasonCode: reasonCode.trim() } : {}), ...(note.trim() ? { note: note.trim() } : {}) };
    try {
      if (mode.kind === 'advance') {
        const items = advanceItems();
        setSent(items.map((x) => x.employeeId));
        const r = await api.post<{ count: number; total: number }>(`${M}/tam-ung-nhieu`, { ...base, branchCode: mode.branchCode, period, items });
        onDone(`Đã chi tạm ứng ${r.count} người, ${money(r.total)} kỳ ${period}`);
      } else {
        await api.post(`${M}/bang-luong/${mode.due.runId}/nop`, { ...base, kind: mode.remit, amount: Number(amount) });
        onDone(`${PAY_KIND[mode.remit]} ${money(Number(amount))} kỳ ${mode.due.period}`);
      }
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }

  const title = mode.kind === 'advance' ? 'Tạm ứng lương' : `${PAY_KIND[mode.remit]} kỳ ${mode.due.period} — ${mode.due.branchCode}`;
  /** Lỗi máy chủ theo dòng tạm ứng: items[k].* ứng với người thứ k của lần gửi. */
  const rowErr = (id: string) => { const k = sent.indexOf(id); return k < 0 ? undefined : errs[`items[${k}].employeeId`] ?? errs[`items[${k}].amount`]; };
  const box = (f: string) => errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>;
  return (
    <Modal title={title} onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={submit} title="Lập phiếu và ghi sổ ngay">Lập phiếu</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error} />
        {mode.kind === 'advance' && <div className="alert alert-warn" role="note">Tạm ứng ghi Nợ 334 của từng nhân viên. Chỉ lập được khi bảng lương kỳ đó còn nháp (hoặc chưa lập); không vượt công đã làm tới ngày chi × lương ngày (bảng công kỳ đó); người có hồ sơ nghỉ việc đã duyệt không tạm ứng. Một dòng sai thì không lập phiếu nào.</div>}
        {mode.kind === 'advance' && <>
          <div data-field="items">
            <DataGrid<Employee> rows={(emps.data?.items ?? []).filter((x) => x.isActive)} rowKey={(x) => x.id} storageKey="nhan-su-tam-ung-nhieu" exportName="tam-ung"
              columns={[
                { key: 'code', header: 'Mã NV', type: 'code' },
                { key: 'fullName', header: 'Họ tên' },
                { key: 'amount', header: 'Số tạm ứng', type: 'money', noFilter: true, value: (x) => Number(amounts[x.id] ?? 0),
                  render: (x) => <input className={`input${rowErr(x.id) ? ' o-loi' : ''}`} inputMode="numeric" value={amounts[x.id] ?? ''} title="Số tạm ứng (đồng); trống = không tạm ứng"
                    onChange={(e) => setAmounts((a) => ({ ...a, [x.id]: e.target.value.replace(/[^\d.]/g, '') }))} /> },
                { key: 'err', header: 'Lỗi', noFilter: true, noSort: true, value: (x) => rowErr(x.id) ?? '', render: (x) => rowErr(x.id) && <span className="o-loi-chu">{rowErr(x.id)}</span> },
              ]} />
            {box('items')}
          </div>
          <div data-field="period"><Field label="Kỳ lương trừ tạm ứng" hint={hint('period')}>
            <input className={`input${errs.period ? ' o-loi' : ''}`} type="month" value={period} onChange={(e) => setPeriod(e.target.value)} title="Kỳ lương sẽ trừ khoản tạm ứng này" />
          </Field>{box('period')}</div>
        </>}
        {mode.kind !== 'remit' && <div data-field="method"><Field label="Cách chi" hint={hint('method')}>
          <select className="input" value={method} onChange={(e) => setMethod(e.target.value as 'bank' | 'cash')} title="Chuyển khoản cần số tài khoản đã duyệt trên hồ sơ; tiền mặt là ngoại lệ">
            <option value="bank">Chuyển khoản</option>
            <option value="cash">Tiền mặt (ngoại lệ)</option>
          </select>
        </Field>{box('method')}</div>}
        {mode.kind === 'remit' && <div data-field="amount"><Field label={`Số nộp (còn phải nộp ${money(remitRow?.due ?? 0)})`} hint={hint('amount')}>
          <input className={`input${errs.amount ? ' o-loi' : ''}`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} title="Số tiền (đồng)" />
        </Field>{box('amount')}</div>}
        <div data-field="payDate"><Field label="Ngày chi" hint={hint('payDate')}>
          <input className={`input${errs.payDate ? ' o-loi' : ''}`} type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} title="Ngày chứng từ chi" />
        </Field>{box('payDate')}</div>
        <div data-field="reasonCode"><Field label="Lý do chi (trống = mặc định ở NSU09)" hint={hint('reasonCode')}>
          <input className={`input${errs.reasonCode ? ' o-loi' : ''}`} value={reasonCode} onChange={(e) => setReasonCode(e.target.value)} title="Mã lý do loại journal: chọn lý do tiền mặt hoặc chuyển khoản" />
        </Field>{box('reasonCode')}</div>
        <Field label="Ghi chú" hint={hint('note')}><input className="input" value={note} onChange={(e) => setNote(e.target.value)} title="Ghi chú phiếu" /></Field>
      </div>
    </Modal>
  );
}
