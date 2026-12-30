/**
 * BH15 Sổ ca bán (NT-BH-008 §5 dòng 6): ca của mọi cửa hàng — đầu ca, tiền mặt bán / hoàn, phải có, đếm được, chênh lệch; lọc "ca có
 * chênh lệch" để kế toán xử lý (NT-BH-007 Q1). Ca vượt ngưỡng Cài đặt bán hàng tô đỏ. Dưới: theo hình thức thanh toán của ca chọn.
 * Cột Phiếu kế toán (NT-BH-014): phiếu chênh lệch két lập lúc chốt ca — trạng thái lúc chốt; lỗi thì sửa / ghi sổ lại ở ACC14.
 */
// [2026-11-13 08:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-014: cột phiếu kế toán chênh lệch két ở Sổ ca (đóng góp)
import { useState } from 'react';
import { ChungTuKeToan, DataGrid, ErrorBox, KpiCards, Loading, PageHeader, ThanhDanhSach, errorText, useApi, useCan, useKhoaQuyen, useChonDong, useMutation, useNutBang, type GridColumn } from '@ketoan/ui-kit';
import { M, kyThang, time, useLocThanh, usePage, useRange, vnd } from '../lib';
import { DoDuDuLieu } from './DoDuDuLieu';
import { DoiChieuNop } from './DoiChieuNop'; // [2026-12-24 05:06 AM Nguyễn Văn Thủy] BL-07 — nộp tiền của ca chọn (đóng góp) // [2026-12-21 05:40 PM kiennt] BL-08 — dải vàng cửa hàng chưa gửi dữ liệu (đóng góp)

type Row = {
  id: string; branchCode: string; status: string; openedAt: string; closedAt: string | null; cashier: string; openingCash: number; orderCount: number;
  total: number; cashSales: number; cashRefunds: number; cashTransferNet: number; cashTransfers: { docNo: string; amount: number }[]; expectedCash: number; countedCash: number | null; difference: number | null; forced: boolean;
  note: string; alert: boolean; byPayment: { method: string; name: string; amount: number }[];
  journal: { docKey: string; docNo: string; status: string; amount: number; error?: string } | null;
};

const JOURNAL: Record<string, [string, string]> = {
  posted: ['Đã ghi sổ', 'badge-ok'], pending: ['Chờ duyệt', 'badge-warn'], error: ['Lỗi — xem ACC14', 'badge-bad'], unchanged: ['Đã ghi sổ', 'badge-ok'],
  not_created: ['Chưa lập — xem lý do', 'badge-bad'], 'cho-chot': ['Chờ chốt ngày', 'badge-info'], // KHUNG-ERP: phiếu ở hàng chờ ghi sổ
};

const cols: GridColumn<Row>[] = [
  { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 90 },
// [2026-12-07 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T4: Mở ca / Chốt ca kiểu datetime (đóng góp)
  { key: 'openedAt', header: 'Mở ca', type: 'datetime', width: 130 },
  { key: 'closedAt', header: 'Chốt ca', type: 'datetime', width: 130, value: (r) => r.closedAt ?? '', render: (r) => (r.closedAt ? time(r.closedAt) : <span className="badge badge-info">Đang mở</span>) },
  { key: 'cashier', header: 'Người mở', width: 120 },
  { key: 'orderCount', header: 'Số đơn', type: 'number', sum: true, width: 70 },
  { key: 'total', header: 'Doanh thu', type: 'money', sum: true, width: 110 },
  { key: 'openingCash', header: 'Đầu ca', type: 'money', width: 100 },
  { key: 'cashSales', header: 'Tiền mặt bán', type: 'money', sum: true, width: 110 },
  { key: 'cashRefunds', header: 'Tiền mặt hoàn', type: 'money', sum: true, width: 110 },
  // [2026-12-14 09:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: tiền mặt mang ra khỏi két bằng phiếu chuyển tiền trong ca (âm = ra) — đã tính vào Phải có (đóng góp)
  { key: 'cashTransferNet', header: 'Chuyển tiền', type: 'money', sum: true, width: 110,
    title: 'Phiếu chuyển tiền lập trong ca: tiền mặt mang ra khỏi két (âm, vd nộp ngân hàng) / rút về két (dương) — đã tính vào Phải có',
    render: (r) => (r.cashTransferNet ? <span title={r.cashTransfers.map((t) => `${t.docNo}: ${vnd(t.amount)}`).join('\n')}>{vnd(r.cashTransferNet)}</span> : '') },
  { key: 'expectedCash', header: 'Phải có', type: 'money', width: 110, title: 'Đầu ca + tiền mặt bán + thu nợ tiền mặt − tiền mặt hoàn + chuyển tiền' },
  // Bảng lưới ẩn số 0 — đếm được 0 vẫn phải hiện (khác ca đang mở chưa đếm).
  { key: 'countedCash', header: 'Đếm được', type: 'money', width: 110, render: (r) => (r.countedCash === null ? '' : vnd(r.countedCash)) },
  { key: 'difference', header: 'Chênh lệch', type: 'money', sum: true, width: 110, bold: (r) => r.alert,
    render: (r) => (r.difference === null ? '' : <span className={r.alert ? 'badge badge-bad' : r.difference !== 0 ? 'badge badge-warn' : ''}>{vnd(r.difference)}</span>) },
  { key: 'journal', header: 'Phiếu kế toán', width: 150, value: (r) => r.journal?.docNo ?? '',
    render: (r) => {
      if (!r.journal) return '';
      const [label, cls] = JOURNAL[r.journal.status] ?? [r.journal.status, 'badge-info'];
      const badge = <span className={`badge ${cls}`} title={r.journal.error ?? r.journal.docNo}>{label}</span>;
      return r.journal.status === 'not_created' ? badge : <a href={`/chung-tu?status=&search=${encodeURIComponent(r.journal.docNo)}`}>{badge}</a>;
    } },
  { key: 'forced', header: 'Chốt bất chấp', width: 100, value: (r) => (r.forced ? 'Có' : '') },
  { key: 'note', header: 'Ghi chú', width: 200 },
];

const payCols: GridColumn<{ method: string; name: string; amount: number }>[] = [
  { key: 'name', header: 'Hình thức', width: 200 },
  { key: 'amount', header: 'Số tiền', type: 'money', sum: true, width: 130 },
];

/** Ô lọc riêng của BH15 (ngăn Bộ lọc) và giá trị mặc định. */
const LOC_MAC_DINH = { diffOnly: 'false' };

export function SoCaPage() {
  // [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: kỳ mặc định tháng hiện tại (trước: hôm nay) (đóng góp)
  const r = useRange({ ...kyThang(), ...LOC_MAC_DINH });
  const [pick, setPick] = useState<Row | null>(null);
  const [keToan, setKeToan] = useState<string | null>(null);
  const q = usePage<Row[]>('shifts', '/admin/shifts', r.applied);
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const redo = useMutation({
    mutationFn: (id: string) => api.post(`${M}/admin/shifts/${encodeURIComponent(id)}/journal`, {}),
    onSuccess: () => { setPick(null); void q.refetch(); },
  });
  const canRedo = (x: Row | null) => !!x && x.status === 'closed' && (x.difference ?? 0) !== 0 && (!x.journal || x.journal.status === 'not_created') && can('documents:write');
  const rows = q.data?.data ?? [];
  // [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g): cột ô tích + thanh "Đã chọn N" — Phiếu kế toán (một ca), Lập lại phiếu kế toán (các ca lệch chưa có phiếu, gọi lần lượt) thay nút ở khung chi tiết (đóng góp)
  const ch = useChonDong(rows, (x) => x.id);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const lapLai = ch.daChon.filter(canRedo);
  const [dangLap, setDangLap] = useState(false);
  const lapLaiHet = async () => {
    setDangLap(true);
    try { for (const x of lapLai) await redo.mutateAsync(x.id); ch.boChon(); } catch { /* nuot-loi: lỗi đã hiện ở redo.error dưới bảng; ca chưa lập vẫn còn chọn để thử lại */ } finally { setDangLap(false); }
  };
  const diff = rows.reduce((s, x) => s + (x.difference ?? 0), 0);
  // [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: bố cục chung như MH11 (ThanhDanhSach qua ui-kit) — Kỳ / Chi nhánh trên thanh, "Chỉ ca có chênh lệch" ở ngăn Bộ lọc (đóng góp)
  const t = useLocThanh(r, LOC_MAC_DINH);
  const nb = useNutBang();
  return (
    <div>
      <PageHeader helpKey="pos-ca-ban" title="Sổ ca bán" code="BH15" subtitle="Ca bán của các cửa hàng: tiền két phải có, đếm được, chênh lệch. Ca lệch két tự lập phiếu kế toán thiếu / thừa (Cài đặt bán hàng BH17); phiếu chưa lập được thì chọn ca, bấm Lập lại phiếu." />
      <div className="card">
        <ThanhDanhSach huongDan="pos-ca-ban" lamMoi={() => void q.refetch()} bang={nb} ky={t.ky} chiNhanh={t.chiNhanh}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: (
            <>
              <button type="button" className="btn btn-sm" disabled={!mot?.journal || mot.journal.status === 'not_created'} title={mot ? 'Chứng từ · Bút toán · Nhật ký định khoản của phiếu chênh lệch ca (hoặc bấm đúp dòng)' : 'Chọn một ca'}
                onClick={() => mot?.journal && mot.journal.status !== 'not_created' && setKeToan(mot.journal.docKey)}>Phiếu kế toán</button>
              <button type="button" className="btn btn-sm" disabled={(!lapLai.length || dangLap || redo.isPending) || !!khoa('documents:write')}
                title={khoa('documents:write') ?? "Lập lại phiếu kế toán chênh lệch cho các ca đã chốt có lệch két mà chưa lập được phiếu"} onClick={() => void lapLaiHet()}>Lập lại phiếu kế toán ({lapLai.length})</button>
            </>
          ) }}
          boLoc={t.bl.boLoc(
          <label className="rp-field">
            <span>Chỉ ca có chênh lệch</span>
            <input type="checkbox" checked={t.bl.nhap.diffOnly === 'true'} onChange={(e) => t.bl.dat('diffOnly', e.target.checked ? 'true' : 'false')} />
          </label>,
        )} />
        {/* [2026-12-21 05:40 PM kiennt] BL-08 — độ đủ dữ liệu ngày cuối kỳ: cửa hàng nào chưa gửi ca đã chốt (đóng góp) */}
        <DoDuDuLieu date={r.applied.to} branches={r.applied.branches} />
        <KpiCards items={[
          { key: 'n', label: 'Số ca', value: rows.length },
          { key: 'open', label: 'Đang mở', value: rows.filter((x) => x.status === 'open').length, tone: 'info' },
          { key: 'd', label: 'Ca có chênh lệch', value: rows.filter((x) => (x.difference ?? 0) !== 0).length, tone: 'warn' },
          { key: 'sum', label: 'Tổng chênh lệch', value: diff, tone: diff < 0 ? 'bad' : 'ok' },
        ]} />
        {redo.error && <ErrorBox error={errorText(redo.error)} />}
        {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
          <>
            {/* [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: bấm đúp một ca mở phiếu kế toán chênh lệch ca — chứng từ kế toán như BH01 (Chứng từ · Bút toán · Nhật ký định khoản) (đóng góp) */}
            <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...cols]} rowKey={(x) => x.id} storageKey="pos.so-ca" onRowClick={setPick} onRowDoubleClick={(x) => x.journal && x.journal.status !== 'not_created' && setKeToan(x.journal.docKey)}
              rowClassName={(x) => (x.id === pick?.id ? 'selected' : '')} emptyText="Không có ca trong kỳ" maxHeight="46vh"
              exportName="so-ca-ban" exportTitle="Sổ ca bán" />
            <div className="card" style={{ marginTop: 8, padding: 8 }}>
              <b>Theo hình thức · {pick ? `${pick.branchCode} · mở ${time(pick.openedAt)}` : 'bấm một ca ở trên'}</b>
              {pick?.journal?.error && <div className="muted">Phiếu kế toán: {pick.journal.error}</div>}
              {pick && <DataGrid rows={pick.byPayment} columns={payCols} rowKey={(p) => p.method} storageKey="pos.so-ca.ht" maxHeight="24vh" />}
            </div>
            {pick?.status === 'closed' && <DoiChieuNop key={pick.id} shiftId={pick.id} />}
          </>
        )}
      </div>
      {keToan && <ChungTuKeToan docKey={keToan} title="Phiếu kế toán chênh lệch ca" onClose={() => setKeToan(null)} />}
    </div>
  );
}
