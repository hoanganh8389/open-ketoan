/**
 * BH13 thẻ "Đơn mất mạng chờ duyệt" (phiếu NT-BH-077): đơn bán lúc mất mạng gửi bù bị lệch (bản khuyến mại cũ, tính lại khác, giá / tổng khác,
 * hết lượt, sai kênh, quá tồn). Đơn đã ghi sổ theo tiền đã thu; quản lý xem lý do và bấm Duyệt (quyền "Duyệt đơn mất mạng" — chủ đơn vị,
 * kế toán trưởng). Điều chỉnh nếu cần lập bằng chứng từ khác (phiếu trả / phiếu kế toán), không sửa đơn.
 */
// [2026-12-01 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-077: thẻ đơn mất mạng chờ duyệt ở BH13 (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useState } from 'react';
import { useT, DataGrid, ErrorBox, Field, Loading, Modal, ThanhDanhSach, errorText, useApi, useCan, useChonDong, useMutation, useNutBang, useQueryClient, type GridColumn } from '@ketoan/ui-kit';
import { Badge, M, kyThang, useLocThanh, usePage, useRange, vnd } from '../lib';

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
  QTY_DECIMAL: 'Số lượng lẻ không hợp lệ', // [2026-12-25 Võ Hoàng] NGHIEM-THU — NT-DM-033 R6 (đóng góp)
};

const cols: GridColumn<Row>[] = [
  { key: 'status', header: 'Trạng thái', width: 100, value: (r) => STATUS[r.status].label, render: (r) => <Badge map={STATUS} value={r.status} /> },
  { key: 'orderCode', header: 'Mã phiếu', type: 'code', width: 130 },
  { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 90 },
// [2026-12-07 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T4: Ngày bán kiểu date, Lúc bán / Lúc gửi bù kiểu datetime (đóng góp)
  { key: 'businessDate', header: 'Ngày bán', type: 'date', width: 95 },
  { key: 'offlineCreatedAt', header: 'Lúc bán (máy)', type: 'datetime', width: 130 },
  { key: 'receivedAt', header: 'Lúc gửi bù', type: 'datetime', width: 130 },
  { key: 'cashierName', header: 'Thu ngân', width: 130 },
  { key: 'clientTotal', header: 'Tiền đã thu', type: 'money', sum: true, width: 110 },
  { key: 'reasonNames', header: 'Lý do', width: 220, value: (r) => r.reasons.map((x) => REASON[x.reason] ?? x.reason).join(', ') },
  { key: 'reasonCodes', header: 'Mã lý do', width: 200, hidden: true, value: (r) => r.reasons.map((x) => x.reason).join(', ') },
  { key: 'decidedByName', header: 'Người duyệt', width: 130 },
  { key: 'note', header: 'Ghi chú duyệt', width: 200 },
];

/** Ô lọc của ngăn Bộ lọc và giá trị mặc định (Trạng thái mặc định Chờ duyệt). */
const LOC_MAC_DINH = { status: 'pending_approval' };

// [2026-12-15 10:23 AM Võ Hoàng] PHASE-047 — S047-38: khuôn MH11 (§3g) — ThanhDanhSach thay khung lọc trái: Kỳ (mặc định tháng hiện tại) / Chi nhánh trên thanh,
//   Trạng thái vào ngăn Bộ lọc; Duyệt vào thanh "Đã chọn N" (cột ô tích useChonDong); bấm dòng vẫn xem lý do bên dưới (đóng góp)
export function DonMatMangChoDuyet() {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const approver = can('pos:offline-approve');
  const r = useRange({ ...kyThang(), ...LOC_MAC_DINH });
  const [pick, setPick] = useState<Row | null>(null);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const q = usePage<Row[]>('offline-reviews', '/admin/offline-reviews', { ...r.applied, pageSize: 500 });
  const rows = q.data?.data ?? [];
  const t = useLocThanh(r, LOC_MAC_DINH);
  const nb = useNutBang();
  const ch = useChonDong(rows, (x) => x.orderId);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const status = (
    <label className="rp-field">
      <span>Trạng thái</span>
      <select className="input" value={t.bl.nhap.status} onChange={(e) => t.bl.dat('status', e.target.value)}>
        <option value="">Tất cả</option>
        {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
      </select>
    </label>
  );
  const done = (m: string) => { setOpen(false); setPick(null); ch.boChon(); setMsg(m); void qc.invalidateQueries({ queryKey: ['pos-admin', 'offline-reviews'] }); };
  return (
    <>
      <ThanhDanhSach huongDan="pos-don-ban" lamMoi={() => void q.refetch()} bang={nb} ky={t.ky} chiNhanh={t.chiNhanh} boLoc={t.bl.boLoc(status)}
        chon={{ so: ch.so, boChon: ch.boChon, thaoTac: (
          <>
            {approver && <button type="button" className="btn btn-sm btn-primary" disabled={mot?.status !== 'pending_approval'} onClick={() => { if (mot) { setPick(mot); setOpen(true); } }}>Duyệt</button>}
            {!approver && <span className="muted" title='Duyệt cần quyền "Duyệt đơn bán lúc mất mạng bị lệch" (chủ đơn vị, kế toán trưởng)'>Không có quyền duyệt</span>}
          </>
        ) }} />
      {msg && <div className="row" style={{ gap: 8, margin: '4px 0 8px', alignItems: 'center', flexWrap: 'wrap' }}><span className="muted">{msg}</span></div>}
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
        <>
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...cols]} rowKey={(x) => x.orderId} storageKey="pos.don-mat-mang" onRowClick={setPick}
            rowClassName={(x) => (x.orderId === pick?.orderId ? 'selected' : '')} emptyText="Không có đơn mất mạng cần duyệt" maxHeight="42vh"
            exportName="don-mat-mang-cho-duyet" exportTitle="Đơn bán lúc mất mạng chờ duyệt" />
          <div className="card" style={{ marginTop: 8, padding: 8, display: 'grid', gap: 6 }}>
            <b>Lý do · {pick ? `${pick.orderCode} · ${pick.branchCode} · đã thu ${vnd(pick.clientTotal)}` : 'bấm một đơn ở trên'}</b>
            {pick?.reasons.map((x) => <div key={x.reason}><span className="badge badge-warn">{REASON[x.reason] ?? x.reason}</span> {x.message}</div>)}
          </div>
        </>
      )}
      {pick && open && <ApproveDialog row={pick} api={api} onClose={() => setOpen(false)} onDone={done} />}
    </>
  );
}

function ApproveDialog({ row, api, onClose, onDone }: { row: Row; api: ReturnType<typeof useApi>; onClose: () => void; onDone: (m: string) => void }) {
  const { t } = useT();
  const [note, setNote] = useState('');
  const go = useMutation({
    mutationFn: () => api.post(`${M}/admin/offline-reviews/${row.orderId}/approve`, note.trim() ? { note: note.trim() } : {}),
    onSuccess: () => onDone(`Đã duyệt đơn ${row.orderCode}.`),
  });
  return (
    <Modal title={`Duyệt đơn mất mạng ${row.orderCode}`} onClose={onClose} footer={<div className="row" style={{ gap: 8 }}>
      <button type="button" className="btn btn-primary" disabled={go.isPending} onClick={() => go.mutate()}>{t('ketoan:action.approve')}</button>
      <button type="button" className="btn" onClick={onClose}>{t('ui.close')}</button></div>}>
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
