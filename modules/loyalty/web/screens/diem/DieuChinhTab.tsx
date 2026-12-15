// [2026-11-25 09:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-039: thẻ Điều chỉnh (L4) — danh sách yêu cầu, lập, duyệt / từ chối (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Loading, ThanhDanhSach, errorText, useApi, useCan, useChonDong, useNutBang, useQuery, useQueryClient, type GridColumn } from '@ketoan/ui-kit';
import { DieuChinhForm } from './DieuChinhForm';
import { DuyetModal } from './DuyetModal';
import { M, PERM, STATUS_LABEL, type Adjustment } from './model';

const cols: GridColumn<Adjustment>[] = [
  { key: 'code', header: 'Số', type: 'code', width: 110 },
  { key: 'createdAt', header: 'Lúc lập', width: 140, value: (a) => new Date(a.createdAt).toLocaleString('vi-VN') },
  { key: 'customerCode', header: 'Mã khách', type: 'code', width: 120 },
  { key: 'points', header: <span title="Dương = cộng, âm = trừ">Điểm</span>, type: 'number', sum: true, width: 90 },
  { key: 'reason', header: 'Lý do', width: 220 },
  { key: 'status', header: 'Trạng thái', width: 100, value: (a) => STATUS_LABEL[a.status] ?? a.status },
  { key: 'createdByName', header: 'Người lập', width: 130 },
  { key: 'approvedByName', header: 'Người duyệt / từ chối', width: 150 },
  { key: 'rejectReason', header: 'Lý do từ chối', width: 160 },
];

export function DieuChinhTab() {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const [dialog, setDialog] = useState<'' | 'lap' | 'duyet' | 'duyet-chon'>('');
  const [msg, setMsg] = useState('');
  const q = useQuery({ queryKey: ['loyalty', 'adjustments'], queryFn: () => api.get<{ items: Adjustment[] }>(`${M}/adjustments`) });
  const items = q.data?.items ?? [];
  const pending = items.filter((a) => a.status === 'pending');
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 §3g — cột ô tích + thanh "Đã chọn N": Duyệt / từ chối các yêu cầu chờ duyệt đã chọn; còn yêu cầu chờ thì nhãn cảnh báo động bên trái; bỏ đoạn giải thích giữa thanh và bảng (vào chữ bảng trống) (đóng góp)
  const ch = useChonDong(items, (a) => a.id);
  const chonCho = ch.daChon.filter((a) => a.status === 'pending');
  const done = (m: string) => { setDialog(''); ch.boChon(); setMsg(m); void qc.invalidateQueries({ queryKey: ['loyalty'] }); };
  // [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: bố cục chung như MH11 (ThanhDanhSach qua ui-kit): Lập điều chỉnh → nút Thêm, Duyệt / từ chối → nút riêng, ⟳ Nạp → Làm mới; thẻ card do BuocThanhVien bọc (đóng góp)
  const nb = useNutBang();
  const lapDc = { key: 'lap', label: 'Lập điều chỉnh', onClick: () => setDialog('lap') };
  return (
    <>
      {/* [2026-11-27 Võ Hoàng] NGHIEM-THU — NT-BH-051: thanh nút catalog-toolbar trong card như màn Core (đóng góp) */}
      <ThanhDanhSach huongDan="loyalty-diem" lamMoi={() => void q.refetch()} bang={nb}
        them={can(PERM.dcLap) ? { chinh: lapDc, luaChon: [] } : undefined}
        trai={can(PERM.dcDuyet) && pending.length > 0 ? <button type="button" className="btn btn-sm" style={{ color: 'var(--warn, #b45309)' }} title="Yêu cầu đang chờ duyệt — bấm để duyệt / từ chối" onClick={() => setDialog('duyet')}>Chờ duyệt ({pending.length})</button> : undefined}
        chon={{ so: ch.so, boChon: ch.boChon, thaoTac: can(PERM.dcDuyet) ? (
          <button type="button" className="btn btn-sm" disabled={!chonCho.length} title={chonCho.length ? 'Duyệt / từ chối các yêu cầu chờ duyệt đã chọn' : 'Trong các dòng đã chọn không có yêu cầu chờ duyệt'} onClick={() => setDialog('duyet-chon')}>Duyệt / từ chối ({chonCho.length})</button>
        ) : null }} />
      {msg && <div className="card-body" style={{ paddingBottom: 0 }}><div className="alert alert-ok" role="status">{msg}</div></div>}
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={items} columns={[ch.cot, ...cols]} rowKey={(a) => a.id} storageKey="loyalty.dieu-chinh" exportName="dieu-chinh-diem"
          emptyText="Chưa có yêu cầu điều chỉnh — điều chỉnh tay cộng / trừ điểm của khách, bắt buộc lý do; người khác có quyền duyệt mới ghi vào sổ điểm. Không trừ quá số điểm khách đang có." />
      )}
      {dialog === 'lap' && <DieuChinhForm onClose={() => setDialog('')} onDone={done} />}
      {dialog === 'duyet' && <DuyetModal kind="adjustment" items={pending} onClose={() => setDialog('')} onDone={done} />}
      {dialog === 'duyet-chon' && <DuyetModal kind="adjustment" items={chonCho} onClose={() => setDialog('')} onDone={done} />}
    </>
  );
}
