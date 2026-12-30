// [2026-12-24 05:06 AM Nguyễn Văn Thủy] BL-07 — khối Nộp tiền của ca chọn ở BH15: phiếu nộp của ca, thực nhận, tiền treo, hồ sơ ngoại lệ, phiếu cũ chưa nối (đóng góp)
/**
 * BL-07 (FR41, FR42). Ca đã chốt: phiếu nộp mang đúng mã ca tự nối; phiếu cũ không mã ca nằm ở "Chưa nối", ghi thực nhận thì nối vào ca.
 * Số thực nhận ghi một lần; lệch thì có hồ sơ EXC-…; hoàn sau chốt ca nêu riêng, không sửa số của ca.
 */
import { useState } from 'react';
import { DataGrid, ErrorBox, errorText, useApi, useCan, useMutation, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { M, vnd } from '../lib';

type Dep = { docKey: string; docNo: string; docDate: string; amount: number; received: number | null; short: number; exceptionNo: string | null; linkedBy: 'shiftCode' | 'manual' };
type DC = {
  deposits: Dep[]; unlinked: { docKey: string; docNo: string; docDate: string; amount: number }[];
  deposited: number; received: number; waiting: number; hanging: number; refundsAfterClose: { code: string; amount: number; businessDate: string }[];
};

export function DoiChieuNop({ shiftId }: { shiftId: string }) {
  const api = useApi();
  const can = useCan();
  const q = useQuery({ queryKey: ['pos-admin', 'doi-chieu', shiftId], queryFn: () => api.get<DC>(`${M}/admin/shifts/${encodeURIComponent(shiftId)}/doi-chieu`) });
  const [nhap, setNhap] = useState<Record<string, string>>({});
  const ghi = useMutation({
    mutationFn: (x: { docKey: string; amount: number }) => api.post(`${M}/admin/shifts/${encodeURIComponent(shiftId)}/thuc-nhan`, x),
    onSuccess: () => void q.refetch(),
  });
  const coQuyen = can('pos:shift-deposit-confirm');
  const o = (k: string, d: number) => (
    coQuyen ? (
      <span style={{ display: 'inline-flex', gap: 4 }}>
        <input className="input input-sm" style={{ width: 110, textAlign: 'right' }} inputMode="numeric" aria-label="Số thực nhận"
          value={nhap[k] ?? String(d)} onChange={(e) => setNhap({ ...nhap, [k]: e.target.value.replace(/[^\d]/g, '') })} />
        <button type="button" className="btn btn-sm" disabled={ghi.isPending} title="Ghi một lần, không sửa đè; lệch thì lập hồ sơ ngoại lệ"
          onClick={() => ghi.mutate({ docKey: k, amount: Number(nhap[k] ?? d) })}>Ghi</button>
      </span>
    ) : <span className="muted">Chờ nhận</span>
  );
  const cols: GridColumn<Dep>[] = [
    { key: 'docNo', header: 'Phiếu nộp', width: 130, value: (x) => x.docNo, render: (x) => <span title={x.linkedBy === 'manual' ? 'Phiếu cũ, nối tay' : 'Nối theo mã ca'}>{x.docNo}</span> },
    { key: 'amount', header: 'Số nộp', type: 'money', width: 110 },
    { key: 'received', header: 'Thực nhận', type: 'money', width: 200, render: (x) => (x.received === null ? o(x.docKey, x.amount) : vnd(x.received)) },
    { key: 'short', header: 'Treo', type: 'money', width: 90, render: (x) => (x.short ? <span className="text-bad">{vnd(x.short)}</span> : '') },
    { key: 'exceptionNo', header: 'Hồ sơ', width: 90, value: (x) => x.exceptionNo ?? '' },
  ];
  const d = q.data;
  return (
    <div className="card" style={{ marginTop: 8, padding: 8 }} data-testid="doi-chieu-nop">
      <b>Nộp tiền của ca</b>
      {q.error ? <ErrorBox error={errorText(q.error)} /> : d && (
        <>
          <div className="muted" style={{ margin: '4px 0' }}>
            Đã nộp {vnd(d.deposited)} · thực nhận {vnd(d.received)} · chờ nhận {vnd(d.waiting)} · <span className={d.hanging ? 'text-bad' : ''}>đang treo {vnd(d.hanging)}</span>
          </div>
          <DataGrid rows={d.deposits} columns={cols} rowKey={(x) => x.docKey} storageKey="pos.so-ca.nop" maxHeight="20vh" emptyText="Chưa có phiếu nộp mang mã ca này" />
          {d.unlinked.length > 0 && (
            <div style={{ marginTop: 6 }}>
              <span className="muted">Phiếu cũ chưa nối ca:</span>
              {d.unlinked.map((u) => <div key={u.docKey}>{u.docNo} · {vnd(u.amount)} {o(u.docKey, u.amount)}</div>)}
            </div>
          )}
          {d.refundsAfterClose.length > 0 && (
            <div className="muted" style={{ marginTop: 6 }}>Hoàn sau chốt ca (không sửa ca): {d.refundsAfterClose.map((r) => `${r.code} ${vnd(r.amount)}`).join(' · ')}</div>
          )}
        </>
      )}
      {ghi.error && <ErrorBox error={errorText(ghi.error)} />}
    </div>
  );
}
