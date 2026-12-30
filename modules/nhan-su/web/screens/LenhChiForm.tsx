/**
 * Lập / sửa lệnh chi lương (NSU05, PHASE-044 G02; mockup "Lập lệnh chi lương" của tài liệu nghiệp vụ lương bản 15/12/2026).
 * Bảng kê dựng từ số còn phải chi của bảng đã ghi sổ (GET /bang-luong/:id/lenh-chi-goi-y): người không chi chuyển khoản được (thiếu số tài khoản,
 * vừa đổi số tài khoản) bị bỏ chọn sẵn và hiện ở khung cảnh báo, kèm nút chuyển sang tiền mặt (ngoại lệ, bắt buộc lý do).
 * Lưu nháp / Gửi duyệt; máy chủ kiểm lại mọi dòng (một dòng sai thì không lưu gì) và gắn lỗi theo dòng `lines[k].*`.
 */
// [2026-12-16 01:56 PM khanhtd] PHASE-044 — G02 (S044-15): form lập / sửa lệnh chi lương theo mockup (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
// [2026-12-21 09:21 AM khanhtd] PHASE-044 — dòng cần chú ý dùng lớp chung của khung: ct-loi (sai, lệch) / ct-cho (sắp hạn, chờ); lớp cũ không có kiểu nên không hiện màu (đóng góp)
// [2026-12-21 08:29 PM khanhtd] PHASE-044 — G13 / NT-NS-004: lệnh chi lại chỉ gồm người của lệnh bị trả về (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, errorText, useApi, useQuery, useQueryClient, useT } from '@ketoan/ui-kit';
import { M, fieldErrors, focusFirst, money, type Order, type OrderSuggest, type PayMethod } from '../lib';

type Row = OrderSuggest['lines'][number];
type Pick = { on: boolean; amount: string; method: PayMethod; cashNote: string };

const today = () => new Date().toISOString().slice(0, 10);

/** Chữ hiện khi rê chuột vào dấu ? cạnh nhãn ô (mỗi ý một dòng). */
const GIAI_THICH = {
  payDate: [
    'Ngày dự kiến chuyển tiền; cũng là ngày của các phiếu chi lương khi bấm "Ghi đã chuyển" ở NSU16.',
    'Đổi ngày thì bảng kê kiểm lại số tài khoản: người đổi số tài khoản muộn hơn số ngày làm việc ở NSU09 (mặc định 1 ngày) trước ngày này không chi chuyển khoản được.',
    'Lúc ghi đã chuyển, máy kiểm lại theo đúng ngày này.',
  ],
  reasonCode: [
    'Mã lý do (loại journal) dùng cho các dòng chuyển khoản: phải trả người lao động / tiền gửi; lý do khai ở Lý do – tài khoản (ACC18), module không tự đặt tài khoản.',
    'Để trống = lý do "Chi lương, tạm ứng lương" ở NSU09; chưa khai lý do đó mà để trống thì máy chặn.',
    'Lý do chỉ dùng khi ghi sổ (bấm "Ghi đã chuyển"); lập, duyệt lệnh chưa ghi gì vào sổ.',
  ],
  cashReasonCode: [
    'Bắt buộc khi bảng kê có ít nhất một dòng chi tiền mặt; dùng cho các dòng tiền mặt: phải trả người lao động / tiền mặt.',
    'Mã lý do khai ở Lý do – tài khoản (ACC18); không có mặc định ở NSU09.',
    'Mỗi dòng tiền mặt còn phải ghi lý do riêng ở cột "Lý do tiền mặt" của bảng kê.',
  ],
  bank: [
    'Ngân hàng và mẫu file chuyển khoản chưa thiết lập (làm sau, Q3) — ô này chỉ xem.',
    'Hiện nay chuyển khoản làm tay ở ngân hàng theo bảng kê (nút Xuất của bảng).',
  ],
  note: ['Ghi chú lưu trên lệnh chi; không ảnh hưởng số tiền hay định khoản.'],
};
const hint = (k: keyof typeof GIAI_THICH) => GIAI_THICH[k].join('\n');

export function LenhChiForm({ runId, order, retryOf, onClose, onDone }: { runId: string; order?: Order; retryOf?: Order; onClose: () => void; onDone: (msg: string, o: Order) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const { t } = useT();
  // Lệnh bị trả về mà lệnh này chi lại: truyền vào khi lập, đọc theo số lệnh khi sửa.
  const from = useQuery({ queryKey: ['nhan-su', 'lenh-chi', 'xem', order?.retryOf], enabled: !!order?.retryOf, queryFn: () => api.get<Order>(`${M}/lenh-chi/${order!.retryOf}`) });
  const retry = retryOf ?? from.data;
  const waiting = !!order?.retryOf && !retry;
  const [payDate, setPayDate] = useState(order?.payDate ?? today());
  const [reasonCode, setReasonCode] = useState(order?.reasonCode ?? '');
  const [cashReasonCode, setCashReasonCode] = useState(order?.cashReasonCode ?? '');
  const [note, setNote] = useState(order?.note ?? '');
  const [picks, setPicks] = useState<Record<string, Pick>>({});
  const [sent, setSent] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const sug = useQuery({
    queryKey: ['nhan-su', 'lenh-chi-goi-y', runId, payDate],
    enabled: /^\d{4}-\d{2}-\d{2}$/.test(payDate),
    queryFn: () => api.get<OrderSuggest>(`${M}/bang-luong/${runId}/lenh-chi-goi-y`, { payDate }),
  });
  const rows = useMemo(() => (waiting ? [] : sug.data?.lines ?? []).filter((r) => !retry || retry.lines?.some((l) => l.employeeId === r.employeeId)).filter((r) => r.due > 0 || order?.lines?.some((l) => l.employeeId === r.employeeId)), [sug.data, order, retry, waiting]);

  // Lần đầu có gợi ý: lệnh đang sửa lấy theo bảng kê cũ; lệnh mới chọn sẵn người chi chuyển khoản được, đúng số còn phải chi.
  useEffect(() => {
    if (!sug.data || waiting || Object.keys(picks).length) return;
    const init: Record<string, Pick> = {};
    for (const r of rows) {
      const old = order?.lines?.find((l) => l.employeeId === r.employeeId);
      init[r.employeeId] = old
        ? { on: true, amount: String(old.amount), method: old.method, cashNote: old.cashNote ?? '' }
        : { on: !order && !r.bankCheck, amount: String(r.due), method: 'bank', cashNote: '' };
    }
    setPicks(init);
  }, [sug.data, waiting, rows, order, picks]);

  const set = (id: string, p: Partial<Pick>) => setPicks((all) => ({ ...all, [id]: { ...all[id]!, ...p } }));
  const chosen = rows.filter((r) => picks[r.employeeId]?.on);
  const blocked = rows.filter((r) => r.bankCheck && picks[r.employeeId]?.method === 'bank');
  /** Số nhập (chỉ chữ số và dấu chấm) đổi sang xu bằng tách chuỗi, không làm tròn số thực. */
  const cents = (v: string) => { const [i = '', f = ''] = v.split('.'); return Number(i || 0) * 100 + Number((f + '00').slice(0, 2)); };
  const total = chosen.reduce((a, r) => a + cents(picks[r.employeeId]!.amount || ''), 0) / 100;
  const hasCash = chosen.some((r) => picks[r.employeeId]!.method === 'cash');

  function precheck() {
    const e: Record<string, string> = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payDate)) e.payDate = 'Chọn ngày chi';
    if (!chosen.length) e.lines = 'Chọn ít nhất một người';
    if (hasCash && !cashReasonCode.trim()) e.cashReasonCode = 'Có dòng tiền mặt — chọn lý do chi tiền mặt';
    chosen.forEach((r, k) => {
      const p = picks[r.employeeId]!;
      const n = Number(p.amount);
      if (!(n > 0)) e[`lines[${k}].amount`] = 'Số chi phải lớn hơn 0';
      else if (n > r.due) e[`lines[${k}].amount`] = `Vượt số còn phải chi ${money(r.due)}`;
      if (p.method === 'cash' && !p.cashNote.trim()) e[`lines[${k}].cashNote`] = 'Chi tiền mặt là ngoại lệ — ghi lý do';
      if (p.method === 'bank' && r.bankCheck) e[`lines[${k}].method`] = r.bankCheck.title;
    });
    return e;
  }

  async function save(submit: boolean) {
    const pre = precheck();
    setSent(chosen.map((r) => r.employeeId));
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { setError('Còn dòng chưa đúng — xem cột Kiểm tra'); focusFirst(pre); return; }
    setBusy(true);
    const body = {
      payDate, note: note.trim() || undefined, reasonCode: reasonCode.trim() || undefined, cashReasonCode: hasCash ? cashReasonCode.trim() : undefined,
      lines: chosen.map((r) => { const p = picks[r.employeeId]!; return { employeeId: r.employeeId, amount: Number(p.amount), method: p.method, ...(p.method === 'cash' ? { cashNote: p.cashNote.trim() } : {}) }; }),
    };
    try {
      let o = order
        ? await api.put<Order>(`${M}/lenh-chi/${order.id}`, { ...body, version: order.version })
        : await api.post<Order>(`${M}/bang-luong/${runId}/lenh-chi`, { ...body, ...(retryOf ? { retryOf: retryOf.id } : {}) });
      if (submit) o = await api.post<Order>(`${M}/lenh-chi/${o.id}/gui-duyet`, { version: o.version });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onDone(submit ? `Đã gửi duyệt lệnh chi ${o.docNo} — ${money(o.total)}` : `Đã lưu nháp lệnh chi ${o.docNo}`, o);
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }

  /** Lỗi theo dòng: lines[k].* ứng với người thứ k của lần gửi. */
  const rowErr = (id: string) => {
    const k = sent.indexOf(id);
    return k < 0 ? undefined : errs[`lines[${k}].method`] ?? errs[`lines[${k}].amount`] ?? errs[`lines[${k}].cashNote`] ?? errs[`lines[${k}].employeeId`];
  };
  const box = (f: string) => errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>;
  const s = sug.data;
  const title = order ? `Sửa lệnh chi ${order.docNo}` : `Lập lệnh chi lương${s ? ` kỳ ${s.period} — ${s.branchCode}` : ''}`;
  return (
    <Modal title={title} onClose={onClose} wide footer={<>
      <span style={{ marginRight: 'auto' }}><b>Tổng lệnh chi: {money(total)} đ</b> <span className="muted">· {chosen.length} người{blocked.length ? ` · ${blocked.length} dòng bị chặn` : ''}</span></span>
      <button type="button" className="btn" disabled title="File theo mẫu ngân hàng làm sau khi chọn ngân hàng (Q3, G23)">Xuất file ngân hàng (sau Q3)</button>
      <button type="button" className="btn" disabled={busy || !s} onClick={() => void save(false)} title="Lưu lệnh nháp, chưa gửi duyệt">Lưu nháp</button>
      <button type="button" className="btn btn-primary" disabled={busy || !s} onClick={() => void save(true)} title="Lưu và gửi kế toán trưởng duyệt cấp 1">Gửi duyệt lệnh chi</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error ?? (sug.error ? errorText(sug.error) : null)} />
        {order?.returnedReason && <div className="alert alert-warn" role="note">Lệnh bị trả lại: {order.returnedReason}</div>}
        {/* [2026-12-30 08:35 AM Nguyễn Văn Thủy] VFER-D1 — bỏ dải nhắc thuần (gây nhiễu), chỉ giữ báo lỗi / khoá / việc làm ngay (đóng góp) */}
        {!order && s?.openOrder && <div className="alert alert-warn" role="note">Bảng này đang có lệnh chi {s.openOrder.docNo} ({s.openOrder.stateLabel.toLowerCase()}) — mở lệnh đó ở màn Duyệt lệnh chi lương để sửa / huỷ.</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
          <div data-field="payDate"><Field label="Ngày chi *" hint={hint('payDate')}>
            <input className={`input${errs.payDate ? ' o-loi' : ''}`} type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} title="Ngày chi dự kiến; kiểm số tài khoản vừa đổi theo ngày này" />
          </Field>{box('payDate')}</div>
          <div data-field="reasonCode"><Field label="Lý do chi chuyển khoản (trống = mặc định NSU09)" hint={hint('reasonCode')}>
            <input className={`input${errs.reasonCode ? ' o-loi' : ''}`} value={reasonCode} onChange={(e) => setReasonCode(e.target.value)} title="Mã lý do loại journal: Nợ phải trả người lao động / Có tiền gửi" />
          </Field>{box('reasonCode')}</div>
          {hasCash && <div data-field="cashReasonCode"><Field label="Lý do chi tiền mặt *" hint={hint('cashReasonCode')}>
            <input className={`input${errs.cashReasonCode ? ' o-loi' : ''}`} value={cashReasonCode} onChange={(e) => setCashReasonCode(e.target.value)} title="Mã lý do loại journal: Nợ phải trả người lao động / Có tiền mặt" />
          </Field>{box('cashReasonCode')}</div>}
          <Field label="Ngân hàng / mẫu file" hint={hint('bank')}><input className="input" disabled value="Chưa thiết lập — làm sau (Q3)" title="Chuyển khoản làm tay theo bảng kê cho tới khi chọn ngân hàng" /></Field>
        </div>
        {blocked.length > 0 && <div className="alert alert-warn" role="alert">
          <b>{blocked.length} dòng bị loại khỏi lệnh chi — cần xử lý trước ngày chi</b>
          {blocked.map((r) => <div key={r.employeeId} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
            <span>{r.employeeCode} {r.employeeName}: {r.bankCheck!.title}. Số còn phải chi vẫn giữ trên 334.</span>
            <button type="button" className="btn btn-sm" title="Chi người này bằng tiền mặt (ngoại lệ, ghi lý do)" onClick={() => set(r.employeeId, { on: true, method: 'cash' })}>Chuyển sang chi tiền mặt</button>
          </div>)}
        </div>}
        <div data-field="lines">
          <DataGrid<Row> rows={rows} rowKey={(r) => r.employeeId} storageKey="nhan-su-lenh-chi-lap" exportName="bang-ke-lenh-chi" gon
            emptyText={sug.isLoading ? 'Đang tải…' : 'Không còn ai phải chi.'}
            rowClassName={(r) => (rowErr(r.employeeId) ? 'ct-loi' : '')}
            columns={[
              { key: 'on', header: 'Chọn', type: 'check', noFilter: true, noSort: true, width: 50, value: (r) => !!picks[r.employeeId]?.on,
                render: (r) => <input type="checkbox" checked={!!picks[r.employeeId]?.on} disabled={!!r.bankCheck && picks[r.employeeId]?.method === 'bank'}
                  title={r.bankCheck && picks[r.employeeId]?.method === 'bank' ? r.bankCheck.title : 'Đưa người này vào lệnh chi'} onChange={(e) => set(r.employeeId, { on: e.target.checked })} /> },
              { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 90 },
              { key: 'employeeName', header: 'Họ tên', width: 160 },
              { key: 'bank', header: 'STK nhận · ngân hàng', width: 170, value: (r) => [r.bankAccount ? `…${r.bankAccount.slice(-4)}` : '', r.bankName].filter(Boolean).join(' · ') },
              { key: 'net', header: 'Thực lĩnh', type: 'money', sum: true },
              // [2026-12-17 03:05 PM khanhtd] PHASE-044 — G12 / NT-NS-006: cột trợ cấp BHXH trả thay khi bảng có (đóng góp)
              ...(rows.some((r) => r.benefit) ? [{ key: 'benefit', header: 'BHXH trả thay', title: 'Trợ cấp ốm đau / thai sản BHXH trả thay lương', type: 'money' as const, sum: true, value: (r: Row) => r.benefit ?? 0 }] : []),
              { key: 'advance', header: 'Đã tạm ứng', type: 'money', sum: true },
              { key: 'paid', header: 'Đã chi', type: 'money', sum: true },
              { key: 'due', header: 'Còn phải chi', type: 'money', sum: true },
              { key: 'amount', header: 'Số chi lần này', type: 'money', noFilter: true, width: 140, value: (r) => (picks[r.employeeId]?.on ? Number(picks[r.employeeId]!.amount || 0) : 0),
                render: (r) => picks[r.employeeId]?.on ? <input className="input" inputMode="numeric" value={picks[r.employeeId]!.amount} title="Số chi lần này, không vượt số còn phải chi"
                  onChange={(e) => set(r.employeeId, { amount: e.target.value.replace(/[^\d.]/g, '') })} /> : <span className="muted">—</span> },
              { key: 'method', header: 'Cách chi', noFilter: true, width: 130, value: (r) => picks[r.employeeId]?.method ?? 'bank',
                render: (r) => <select className="input" value={picks[r.employeeId]?.method ?? 'bank'} title="Chuyển khoản là mặc định; tiền mặt là ngoại lệ có lý do"
                  onChange={(e) => set(r.employeeId, { method: e.target.value as PayMethod })}><option value="bank">Chuyển khoản</option><option value="cash">Tiền mặt</option></select> },
              { key: 'cashNote', header: 'Lý do tiền mặt', noFilter: true, width: 170, value: (r) => picks[r.employeeId]?.cashNote ?? '',
                render: (r) => picks[r.employeeId]?.method === 'cash' ? <input className="input" value={picks[r.employeeId]!.cashNote} title="Vì sao chi tiền mặt"
                  onChange={(e) => set(r.employeeId, { cashNote: e.target.value })} /> : null },
              { key: 'check', header: 'Kiểm tra', noFilter: true, noSort: true, width: 200,
                value: (r) => rowErr(r.employeeId) ?? (r.bankCheck && picks[r.employeeId]?.method === 'bank' ? r.bankCheck.title : 'Hợp lệ'),
                render: (r) => { const e = rowErr(r.employeeId) ?? (r.bankCheck && picks[r.employeeId]?.method === 'bank' ? r.bankCheck.title : null);
                  return e ? <span className="o-loi-chu">⚠ {e}</span> : <span style={{ color: 'var(--ok, #1E7B46)' }}>✓ Hợp lệ</span>; } },
            ]} />
          {box('lines')}
        </div>
        <Field label="Ghi chú" hint={hint('note')}><input className="input" value={note} onChange={(e) => setNote(e.target.value)} title="Ghi chú lệnh chi" /></Field>
        <div className="muted">Người lập không duyệt lệnh của mình. Kế toán trưởng duyệt cấp 1, chủ đơn vị duyệt cấp 2; ghi sổ khi bấm "Ghi đã chuyển". Chưa chọn ngân hàng: chuyển khoản làm tay theo bảng kê (nút Xuất ở bảng).</div>
      </div>
    </Modal>
  );
}
