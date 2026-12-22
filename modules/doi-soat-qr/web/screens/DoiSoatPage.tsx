/**
 * QUY20 Đối soát bill QR — hai phần: bill còn chờ tiền về (chọn nhiều → Lập lần tiền về) và các lần đã lập (bỏ được).
 * Số tiền phiếu chuyển tiền = tổng bill đã chọn, không gõ tay (chữ chốt 27 §3).
 */
// [2026-12-20 09:41 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-23: màn đối soát
import { useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, PageHeader, ThanhDanhSach, errorText, useApi, useCan, useChonDong, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';

const M = '/api/v1/m/doi-soat-qr';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const tien = (n: number) => n.toLocaleString('vi-VN');

type Bill = { branchCode: string; docKey: string; docNo: string; docDate: string; partnerCode: string; partnerName: string; amount: number };
type Lan = { id: string; branchCode: string; moneyDate: string; toBankCode: string; note: string; total: number; billCount: number; status: 'active' | 'cancelled'; changedBills: number; createdBy: string };
type Bank = { code: string; bankName: string; accountNo: string; isActive: boolean };

export function DoiSoatPage() {
  const api = useApi();
  const can = useCan();
  const lap = can('doi-soat-qr:reconcile-create');
  const [branch, setBranch] = useState('');
  const [open, setOpen] = useState(false);
  const [bo, setBo] = useState<Lan | null>(null);
  const [reason, setReason] = useState('');
  const [moneyDate, setMoneyDate] = useState(today());
  const [bank, setBank] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const branchCode = branch.split(',').filter(Boolean)[0] ?? '';
  const bills = useQuery({ queryKey: ['dsqr', 'bill', branchCode], queryFn: () => api.get<{ items: Bill[] }>(`${M}/bill`, { branchCode: branchCode || undefined }) });
  const lans = useQuery({ queryKey: ['dsqr', 'lan', branchCode], queryFn: () => api.get<{ items: Lan[] }>(`${M}/lan`, { branchCode: branchCode || undefined }) });
  const banks = useQuery({ queryKey: ['bank-accounts'], queryFn: () => api.get<Bank[]>('/api/v1/bank-accounts'), enabled: open });
  const rows = bills.data?.items ?? [];
  const ch = useChonDong(rows, (r) => r.docKey);
  const chosen = ch.daChon;
  const total = chosen.reduce((s, b) => s + b.amount, 0);
  const oneBranch = new Set(chosen.map((b) => b.branchCode)).size === 1;
  const nb = useNutBang();
  const nb2 = useNutBang();

  const run = async (fn: () => Promise<string>) => {
    setBusy(true); setError(null);
    try { setNotice(await fn()); setOpen(false); setBo(null); ch.boChon(); await Promise.all([bills.refetch(), lans.refetch()]); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const save = () => run(async () => {
    const r = await api.post<{ id: string; total: number; billCount: number }>(`${M}/lan`, { branchCode: chosen[0]!.branchCode, moneyDate, toBankCode: bank, note, docKeys: chosen.map((b) => b.docKey) });
    return `Đã lập lần tiền về DSQR-${r.id}: ${r.billCount} bill, ${tien(r.total)} đ`;
  });
  const cancel = () => bo && run(async () => { await api.post(`${M}/lan/${bo.id}/bo`, { reason }); return `Đã bỏ lần tiền về DSQR-${bo.id}; bill trở lại danh sách chờ`; });

  const billCols: GridColumn<Bill>[] = [
    { key: 'docDate', header: 'Ngày', type: 'date', width: 95 },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 170 },
    { key: 'branchCode', header: 'Nơi giữ tiền', type: 'code', width: 110 },
    { key: 'partner', header: 'Cửa hàng / đối tượng', width: 220, value: (r) => `${r.partnerCode} ${r.partnerName}`.trim() },
    { key: 'amount', header: 'Số tiền', type: 'number', width: 120, sum: true },
  ];
  const lanCols: GridColumn<Lan>[] = [
    { key: 'id', header: 'Lần', type: 'code', width: 90, value: (r) => `DSQR-${r.id}` },
    { key: 'moneyDate', header: 'Ngày tiền về', type: 'date', width: 105 },
    { key: 'branchCode', header: 'Nơi giữ tiền', type: 'code', width: 110 },
    { key: 'toBankCode', header: 'Ngân hàng', type: 'code', width: 110 },
    { key: 'billCount', header: 'Số bill', type: 'number', width: 80 },
    { key: 'total', header: 'Số tiền', type: 'number', width: 120 },
    { key: 'status', header: 'Trạng thái', width: 200, value: (r) => (r.status === 'cancelled' ? 'Đã bỏ' : r.changedBills ? `Còn hiệu lực — ${r.changedBills} bill đã đổi` : 'Còn hiệu lực') },
    { key: 'createdBy', header: 'Người lập', width: 140 },
    { key: 'note', header: 'Ghi chú', width: 220 },
    { key: 'bo', header: '', width: 70, value: () => '', render: (r) => (lap && r.status === 'active' ? <button type="button" className="btn btn-sm" onClick={() => { setError(null); setReason(''); setBo(r); }}>Bỏ</button> : null) },
  ];

  return (
    <div>
      <PageHeader title="Đối soát bill QR" code="QUY20" subtitle="Chọn các bill của một lần ngân hàng báo có rồi lập lần tiền về; phần mềm lập phiếu chuyển tiền từ tiền đang chuyển vào ngân hàng." />
      <ErrorBox error={error ?? (bills.error ? errorText(bills.error) : lans.error ? errorText(lans.error) : null)} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach huongDan="doi-soat-qr" lamMoi={() => { void bills.refetch(); void lans.refetch(); }} bang={nb}
          chiNhanh={{ value: branch, onChange: setBranch }}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: lap ? (
            <button type="button" className="btn btn-sm" disabled={!oneBranch || total <= 0} title={!oneBranch ? 'Chỉ chọn bill của cùng một nơi giữ tiền' : total <= 0 ? 'Tổng phải lớn hơn 0' : ''}
              onClick={() => { setError(null); setNotice(null); setOpen(true); }}>Lập lần tiền về ({tien(total)} đ)</button>
          ) : null }} />
        <DataGrid<Bill> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...billCols]} rowKey={(r) => r.docKey} storageKey="dsqr-bill" exportName="bill-cho-tien-ve"
          emptyText="Không còn bill nào chờ tiền về." />
      </div>
      <div className="card">
        <h3>Các lần tiền về</h3>
        <DataGrid<Lan> gon exportRef={nb2.xuat} columnsRef={nb2.cot} rows={lans.data?.items ?? []} columns={lanCols} rowKey={(r) => r.id} storageKey="dsqr-lan" exportName="lan-tien-ve" emptyText="Chưa lập lần tiền về nào." />
      </div>
      {open && (
        <Modal title={`Lập lần tiền về — ${chosen.length} bill, ${tien(total)} đ`} onClose={() => setOpen(false)}>
          <Field label="Ngày tiền về"><input className="input" type="date" value={moneyDate} onChange={(e) => setMoneyDate(e.target.value)} /></Field>
          <Field label="Tài khoản ngân hàng nhận">
            <select className="input" value={bank} onChange={(e) => setBank(e.target.value)}>
              <option value="">— chọn —</option>
              {(banks.data ?? []).filter((b) => b.isActive).map((b) => <option key={b.code} value={b.code}>{b.code} · {b.bankName} {b.accountNo}</option>)}
            </select>
          </Field>
          <Field label="Ghi chú (số tham chiếu sao kê…)"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <ErrorBox error={error} />
          <button type="button" className="btn btn-primary" disabled={busy || !bank} onClick={() => void save()}>Lập phiếu</button>
        </Modal>
      )}
      {bo && (
        <Modal title={`Bỏ lần tiền về DSQR-${bo.id}`} onClose={() => setBo(null)}>
          <p>Phiếu chuyển tiền sẽ bị huỷ (bút toán đảo), {bo.billCount} bill trở lại danh sách chờ.</p>
          <Field label="Lý do"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <ErrorBox error={error} />
          <button type="button" className="btn btn-primary" disabled={busy || !reason.trim()} onClick={() => void cancel()}>Bỏ lần này</button>
        </Modal>
      )}
    </div>
  );
}
