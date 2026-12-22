/**
 * BH14 thẻ "Yêu cầu trả quá hạn" (phiếu NT-BH-030 Q2): yêu cầu máy bán gửi khi khách trả quá hạn; người có quyền "Duyệt trả quá hạn"
 * (pos:return-approve — mặc định kế toán trưởng, chủ đơn vị) duyệt / từ chối kèm lý do; người gửi không tự duyệt. Dưới: dòng xin trả + nhật ký.
 */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-030: màn duyệt yêu cầu trả quá hạn (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useState } from 'react';
import { useT, DataGrid, ErrorBox, Field, Loading, Modal, ThanhDanhSach, errorText, useApi, useCan, useChonDong, useMutation, useNutBang, useQueryClient, type GridColumn } from '@ketoan/ui-kit';
import { Badge, M, kyThang, useLocThanh, usePage, useRange } from '../lib';

type Status = 'pending' | 'approved' | 'rejected' | 'used';
type Line = { lineId: string; sku: string; name: string; unitName: string; qty: number; condition: 'good' | 'bad'; refund: number };
type LogRow = { action: string; actor: string; actorName: string; note: string; at: string };
type Row = {
  id: string; orderCode: string; orderBranchCode: string; orderDate: string; branchCode: string; status: Status; customer: { name: string; phone: string };
  lines: Line[]; refundTotal: number; reason: string; note: string; deadline: string; requestedByName: string; requestedBy: string; requestedAt: string;
  decidedByName: string; decidedAt: string | null; decisionNote: string; rejectReason: string; log: LogRow[];
  /** NT-BH-070 H2: cross_shop = yêu cầu trả / đổi khác shop (có thể kèm quá hạn); late = trả quá hạn. */
  kind?: 'cross_shop' | 'late'; late?: boolean;
};
// [2026-11-29 05:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-070 H2: cột Loại yêu cầu (trả quá hạn / trả, đổi khác shop) (đóng góp)
const kindText = (r: Row) => (r.kind === 'cross_shop' ? (r.late ? 'Khác shop + quá hạn' : 'Trả / đổi khác shop') : 'Trả quá hạn');

const STATUS: Record<Status, { label: string; tone: string }> = {
  pending: { label: 'Chờ duyệt', tone: 'warn' }, approved: { label: 'Đã duyệt', tone: 'ok' }, rejected: { label: 'Bị từ chối', tone: 'bad' }, used: { label: 'Đã lập phiếu trả', tone: 'gray' },
};
const LOG: Record<string, string> = { submit: 'Gửi yêu cầu', approve: 'Duyệt', reject: 'Từ chối', use: 'Lập phiếu trả' };

const cols: GridColumn<Row>[] = [
// [2026-12-07 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T4: Gửi lúc / Lúc kiểu datetime, Ngày bán / Hạn trả kiểu date (đóng góp)
  { key: 'requestedAt', header: 'Gửi lúc', type: 'datetime', width: 130 },
  { key: 'status', header: 'Trạng thái', width: 120, value: (r) => STATUS[r.status].label, render: (r) => <Badge map={STATUS} value={r.status} /> },
  { key: 'kind', header: 'Loại', width: 140, value: kindText },
  { key: 'branchCode', header: 'Cửa hàng nhận', type: 'code', width: 100 },
  { key: 'orderCode', header: 'Đơn gốc', type: 'code', width: 130 },
  { key: 'orderBranchCode', header: 'Cửa hàng bán', type: 'code', width: 100 },
  { key: 'orderDate', header: 'Ngày bán', type: 'date', width: 95 },
  { key: 'deadline', header: 'Hạn trả', type: 'date', width: 95 },
  { key: 'customer', header: 'Khách', width: 150, value: (r) => [r.customer?.name, r.customer?.phone].filter(Boolean).join(' · ') },
  { key: 'refundTotal', header: 'Tiền hoàn', type: 'money', sum: true, width: 110 },
  { key: 'reason', header: 'Lý do khách trả', width: 200 },
  { key: 'requestedByName', header: 'Người gửi', width: 130, value: (r) => r.requestedByName || r.requestedBy },
  { key: 'decidedByName', header: 'Người duyệt / từ chối', width: 150 },
  { key: 'decision', header: 'Ghi chú duyệt / lý do từ chối', width: 220, value: (r) => r.rejectReason || r.decisionNote },
];
const lineCols: GridColumn<Line>[] = [
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
  { key: 'name', header: 'Tên hàng', width: 240 },
  { key: 'qty', header: 'SL trả', type: 'qty', width: 70 },
  { key: 'unitName', header: 'ĐVT', width: 70 },
  { key: 'condition', header: 'Tình trạng', width: 110, value: (l) => (l.condition === 'bad' ? 'Lỗi – hết hạn' : 'Nguyên vẹn') },
  { key: 'refund', header: 'Tiền hoàn', type: 'money', sum: true, width: 110 },
];
const logCols: GridColumn<LogRow>[] = [
  { key: 'at', header: 'Lúc', type: 'datetime', width: 130 },
  { key: 'action', header: 'Việc', width: 120, value: (r) => LOG[r.action] ?? r.action },
  { key: 'actorName', header: 'Người làm', width: 150, value: (r) => r.actorName || r.actor },
  { key: 'note', header: 'Lý do / ghi chú', width: 260 },
];

/** Ô lọc của ngăn Bộ lọc và giá trị mặc định (Trạng thái mặc định Chờ duyệt). */
const LOC_MAC_DINH = { status: 'pending' };

// [2026-12-15 10:23 AM Võ Hoàng] PHASE-047 — S047-38: khuôn MH11 (§3g) — ThanhDanhSach thay khung lọc trái: Kỳ (mặc định tháng hiện tại) / Chi nhánh trên thanh,
//   Trạng thái vào ngăn Bộ lọc; Duyệt / Từ chối vào thanh "Đã chọn N" (cột ô tích useChonDong); bấm dòng vẫn xem chi tiết bên dưới (đóng góp)
export function YeuCauTraQuaHan() {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const approver = can('pos:return-approve');
  const r = useRange({ ...kyThang(), ...LOC_MAC_DINH });
  const [pick, setPick] = useState<Row | null>(null);
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null);
  const [msg, setMsg] = useState('');
  const q = usePage<Row[]>('return-approvals', '/admin/return-approvals', { ...r.applied, pageSize: 500 });
  const rows = q.data?.data ?? [];
  const t = useLocThanh(r, LOC_MAC_DINH);
  const nb = useNutBang();
  const ch = useChonDong(rows, (x) => x.id);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const moHop = (k: 'approve' | 'reject') => { if (mot) { setPick(mot); setDialog(k); } };
  const done = (m: string) => { setDialog(null); setPick(null); ch.boChon(); setMsg(m); void qc.invalidateQueries({ queryKey: ['pos-admin', 'return-approvals'] }); };
  const status = (
    <label className="rp-field">
      <span>Trạng thái</span>
      <select className="input" value={t.bl.nhap.status} onChange={(e) => t.bl.dat('status', e.target.value)}>
        <option value="">Tất cả</option>
        {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
      </select>
    </label>
  );
  return (
    <>
      <ThanhDanhSach huongDan="pos-tra-hang" lamMoi={() => void q.refetch()} bang={nb} ky={t.ky} chiNhanh={t.chiNhanh} boLoc={t.bl.boLoc(status)}
        chon={{ so: ch.so, boChon: ch.boChon, thaoTac: (
          <>
            {approver && <button type="button" className="btn btn-sm btn-primary" disabled={mot?.status !== 'pending'} title="Người gửi không tự duyệt" onClick={() => moHop('approve')}>Duyệt</button>}
            {approver && <button type="button" className="btn btn-sm" disabled={mot?.status !== 'pending'} onClick={() => moHop('reject')}>Từ chối</button>}
            {!approver && <span className="muted" title='Duyệt cần quyền "Duyệt trả quá hạn" (kế toán trưởng, chủ đơn vị)'>Không có quyền duyệt</span>}
          </>
        ) }} />
      {msg && <div className="row" style={{ gap: 8, margin: '4px 0 8px', alignItems: 'center', flexWrap: 'wrap' }}><span className="muted">{msg}</span></div>}
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
        <>
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...cols]} rowKey={(x) => x.id} storageKey="pos.tra-qua-han" onRowClick={setPick}
            rowClassName={(x) => (x.id === pick?.id ? 'selected' : '')} emptyText="Không có yêu cầu cần duyệt" maxHeight="42vh"
            exportName="yeu-cau-tra-qua-han" exportTitle="Yêu cầu trả hàng quá hạn" />
          <div className="card" style={{ marginTop: 8, padding: 8, display: 'grid', gap: 8 }}>
            <b>Chi tiết · {pick ? `${pick.orderCode} → ${pick.branchCode}${pick.note ? ` · ${pick.note}` : ''}` : 'bấm một yêu cầu ở trên'}</b>
            {pick && <DataGrid rows={pick.lines} columns={lineCols} rowKey={(l) => `${l.lineId}-${l.condition}`} storageKey="pos.tra-qua-han.dong" maxHeight="24vh" />}
            {pick && <DataGrid rows={pick.log} columns={logCols} rowKey={(l) => `${l.at}-${l.action}`} storageKey="pos.tra-qua-han.nhat-ky" maxHeight="18vh" />}
          </div>
        </>
      )}
      {pick && dialog && <DecideDialog row={pick} kind={dialog} onClose={() => setDialog(null)} onDone={done} api={api} />}
    </>
  );
}

function DecideDialog({ row, kind, onClose, onDone, api }: { row: Row; kind: 'approve' | 'reject'; onClose: () => void; onDone: (m: string) => void; api: ReturnType<typeof useApi> }) {
  const { t } = useT();
  const what = row.kind === 'cross_shop' ? 'trả / đổi khác shop' : 'trả quá hạn';
  const [text, setText] = useState('');
  const go = useMutation({
    mutationFn: () => api.post(`${M}/return-approvals/${row.id}/${kind}`, kind === 'approve' ? (text.trim() ? { note: text.trim() } : {}) : { reason: text.trim() }),
    onSuccess: () => onDone(kind === 'approve' ? `Đã duyệt ${what} đơn ${row.orderCode} — máy bán lập được phiếu trả.` : `Đã từ chối ${what} đơn ${row.orderCode}.`),
  });
  return (
    <Modal title={`${kind === 'approve' ? 'Duyệt' : 'Từ chối'} ${what} đơn ${row.orderCode}`} onClose={onClose} footer={<div className="row" style={{ gap: 8 }}>
      <button type="button" className="btn btn-primary" disabled={go.isPending || (kind === 'reject' && !text.trim())} onClick={() => go.mutate()}>{kind === 'approve' ? 'Duyệt' : 'Từ chối'}</button>
      <button type="button" className="btn" onClick={onClose}>{t('ui.close')}</button></div>}>
      <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 8 }}>
        <div>Bán {row.orderDate} ở {row.orderBranchCode}, hạn trả {row.deadline} · trả ở {row.branchCode} · {row.lines.length} dòng, hoàn {new Intl.NumberFormat('vi-VN').format(row.refundTotal)} đ · lý do: {row.reason} · người gửi {row.requestedByName || row.requestedBy}</div>
        <Field label={kind === 'approve' ? 'Ghi chú duyệt' : 'Lý do từ chối (*)'} hint={kind === 'reject' ? 'Thu ngân thấy lý do trên máy bán' : 'Máy bán lập phiếu trả đúng các dòng đã duyệt'}>
          <input className="input" style={{ width: 420 }} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        {go.error && <ErrorBox error={errorText(go.error)} />}
      </div>
    </Modal>
  );
}
