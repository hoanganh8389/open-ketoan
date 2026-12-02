/**
 * BH13 thẻ "Đơn mất mạng chờ duyệt" (phiếu NT-BH-077): đơn bán lúc mất mạng gửi bù bị lệch (bản khuyến mại cũ, tính lại khác, giá / tổng khác,
 * hết lượt, sai kênh, quá tồn). Đơn đã ghi sổ theo tiền đã thu; quản lý xem lý do và bấm Duyệt (quyền "Duyệt đơn mất mạng" — chủ đơn vị,
 * kế toán trưởng). Điều chỉnh nếu cần lập bằng chứng từ khác (phiếu trả / phiếu kế toán), không sửa đơn.
 */
// [2026-12-01 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-077: thẻ đơn mất mạng chờ duyệt ở BH13 (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Field, Loading, Modal, errorText, useApi, useCan, useMutation, useQueryClient, type GridColumn } from '@bizcity/ui-kit';
import { Badge, M, RangeLayout, time, usePage, useRange, vnd } from '../lib';

type Status = 'pending_approval' | 'approved';
type Reason = { reason: string; message: string };
type Row = {
  orderId: string; orderCode: string; branchCode: string; businessDate: string; offlineCreatedAt: string | null; receivedAt: string | null;
  total: number; clientTotal: number; reasons: Reason[]; status: Status; cashierName: string; decidedByName: string; decidedAt: string | null; note: string;
};

const STATUS: Record<Status, { label: string; tone: string }> = {
  pending_approval: { label: 'Chờ duyệt', tone: 'warn' }, approved: { label: 'Đã duyệt', tone: 'ok' },
};
/** Tên dễ hiểu của lý do (mã UPPER_SNAKE giữ ở cột ẩn để lọc / xuất). */
const REASON: Record<string, string> = {
  PROMO_VERSION_STALE: 'Khuyến mại bản cũ', PROMO_MISMATCH: 'Khuyến mại khác khi tính lại', PROMO_REF_MISSING: 'Khuyến mại thiếu căn cứ',
  PROMO_QUOTA: 'Vượt lượt khuyến mại', PROMO_CHANNEL: 'Khuyến mại sai kênh', PRICE_MISMATCH: 'Giá khác bảng giá', TOTAL_MISMATCH: 'Tiền thu khác tổng tính', STOCK_SHORT: 'Bán quá tồn',
};

const cols: GridColumn<Row>[] = [
  { key: 'status', header: 'Trạng thái', width: 100, value: (r) => STATUS[r.status].label, render: (r) => <Badge map={STATUS} value={r.status} /> },
  { key: 'orderCode', header: 'Mã phiếu', type: 'code', width: 130 },
  { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 90 },
  { key: 'businessDate', header: 'Ngày bán', width: 95 },
  { key: 'offlineCreatedAt', header: 'Lúc bán (máy)', width: 110, value: (r) => r.offlineCreatedAt ?? '', render: (r) => (r.offlineCreatedAt ? time(r.offlineCreatedAt) : '') },
  { key: 'receivedAt', header: 'Lúc gửi bù', width: 110, value: (r) => r.receivedAt ?? '', render: (r) => (r.receivedAt ? time(r.receivedAt) : '') },
  { key: 'cashierName', header: 'Thu ngân', width: 130 },
  { key: 'clientTotal', header: 'Tiền đã thu', type: 'money', sum: true, width: 110 },
  { key: 'reasonNames', header: 'Lý do', width: 220, value: (r) => r.reasons.map((x) => REASON[x.reason] ?? x.reason).join(', ') },
  { key: 'reasonCodes', header: 'Mã lý do', width: 200, hidden: true, value: (r) => r.reasons.map((x) => x.reason).join(', ') },
  { key: 'decidedByName', header: 'Người duyệt', width: 130 },
  { key: 'note', header: 'Ghi chú duyệt', width: 200 },
];

export function DonMatMangChoDuyet() {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const approver = can('pos:offline-approve');
  const r = useRange({ status: 'pending_approval' });
  const [pick, setPick] = useState<Row | null>(null);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const q = usePage<Row[]>('offline-reviews', '/admin/offline-reviews', { ...r.applied, pageSize: 500 });
  const status = (
    <label className="rp-field">
      <span>Trạng thái</span>
      <select className="input" value={r.draft.status ?? ''} onChange={(e) => r.setDraft({ ...r.draft, status: e.target.value })}>
        <option value="">Tất cả</option>
        {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
      </select>
    </label>
  );
  const done = (m: string) => { setOpen(false); setPick(null); setMsg(m); void qc.invalidateQueries({ queryKey: ['pos-admin', 'offline-reviews'] }); };
  return (
    <RangeLayout r={r} id="pos-don-mat-mang" more={status}>
      <div className="row" style={{ gap: 8, margin: '4px 0 8px', alignItems: 'center', flexWrap: 'wrap' }}>
        {approver && <button type="button" className="btn btn-primary" disabled={pick?.status !== 'pending_approval'} onClick={() => setOpen(true)}>Duyệt</button>}
        {!approver && <span className="muted">Duyệt cần quyền "Duyệt đơn bán lúc mất mạng bị lệch" (chủ đơn vị, kế toán trưởng).</span>}
        {msg && <span className="muted">{msg}</span>}
      </div>
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
        <>
          <DataGrid rows={q.data?.data ?? []} columns={cols} rowKey={(x) => x.orderId} storageKey="pos.don-mat-mang" onRowClick={setPick}
            rowClassName={(x) => (x.orderId === pick?.orderId ? 'selected' : '')} emptyText="Không có đơn mất mạng cần duyệt" maxHeight="42vh"
            exportName="don-mat-mang-cho-duyet" exportTitle="Đơn bán lúc mất mạng chờ duyệt" />
          <div className="card" style={{ marginTop: 8, padding: 8, display: 'grid', gap: 6 }}>
            <b>Lý do · {pick ? `${pick.orderCode} · ${pick.branchCode} · đã thu ${vnd(pick.clientTotal)}` : 'bấm một đơn ở trên'}</b>
            {pick?.reasons.map((x) => <div key={x.reason}><span className="badge badge-warn">{REASON[x.reason] ?? x.reason}</span> {x.message}</div>)}
          </div>
        </>
      )}
      {pick && open && <ApproveDialog row={pick} api={api} onClose={() => setOpen(false)} onDone={done} />}
    </RangeLayout>
  );
}

function ApproveDialog({ row, api, onClose, onDone }: { row: Row; api: ReturnType<typeof useApi>; onClose: () => void; onDone: (m: string) => void }) {
  const [note, setNote] = useState('');
  const go = useMutation({
    mutationFn: () => api.post(`${M}/admin/offline-reviews/${row.orderId}/approve`, note.trim() ? { note: note.trim() } : {}),
    onSuccess: () => onDone(`Đã duyệt đơn ${row.orderCode}.`),
  });
  return (
    <Modal title={`Duyệt đơn mất mạng ${row.orderCode}`} onClose={onClose} footer={<div className="row" style={{ gap: 8 }}>
      <button type="button" className="btn btn-primary" disabled={go.isPending} onClick={() => go.mutate()}>Duyệt</button>
      <button type="button" className="btn" onClick={onClose}>Đóng</button></div>}>
      <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 8 }}>
        <div>Bán {row.businessDate} ở {row.branchCode}, thu ngân {row.cashierName || '—'}, đã thu {vnd(row.clientTotal)}. Đơn đã ghi sổ theo tiền đã thu — duyệt là xác nhận đã xem lý do.</div>
        <ul style={{ margin: 0, paddingLeft: 18 }}>{row.reasons.map((x) => <li key={x.reason}>{x.message}</li>)}</ul>
        <Field label="Ghi chú duyệt" hint="Cần điều chỉnh thì lập phiếu trả / phiếu kế toán riêng">
          <input className="input" style={{ width: 420 }} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {go.error && <ErrorBox error={errorText(go.error)} />}
      </div>
    </Modal>
  );
}
