/**
 * KSNB02 Chi tiết cửa hàng · KSNB03 Giao dịch gốc theo mặt hàng · KSNB04 Chứng từ và nhật ký (NT-KHO-020). Chỉ xem.
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — màn KSNB02, KSNB03, KSNB04 (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Loading, errorText, useApi, useQuery, type GridColumn } from '@ketoan/ui-kit';
import {
  ALERT, KIND, LEVEL, M, TASK, dateText, leftText, moneyText, qtyText, timeText, type Alert, type DiffLine, type FullTask, type KpiDef, type Kpis, type Line, type Log, type TaskItem,
} from '../lib';
import { CanhBaoForm } from './CanhBaoForm';
import { KpiGrid, type Nav } from './KpiGrid';

type Go = (n: Nav) => void;
const alertCols: GridColumn<Alert>[] = [
  { key: 'code', header: 'Mã', type: 'code', width: 110 },
  { key: 'raisedAt', header: 'Phát sinh', type: 'datetime', width: 130 },
  { key: 'level', header: 'Mức', width: 90, value: (a) => LEVEL[a.level] },
  { key: 'object', header: 'Đối tượng', width: 300 },
  { key: 'status', header: 'Trạng thái', width: 120, value: (a) => ALERT[a.status] },
  { key: 'left', header: 'Hạn xử lý', width: 120, value: (a) => leftText(a.leftHours) },
];

export function CuaHangView({ branch, from, to, go }: { branch: string; from: string; to: string; go: Go }) {
  const api = useApi();
  const [alert, setAlert] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['ksnb', 'cua-hang', branch, from, to],
    queryFn: () => api.get<{ branch: { code: string; name: string }; kpis: Kpis; defs: KpiDef[]; tasks: TaskItem[]; diffs: DiffLine[]; alerts: Alert[]; lots: { warehouseCode: string; sku: string; lotNo: string; expDate: string; qty: number }[] }>(
      `${M}/ksnb/cua-hang/${encodeURIComponent(branch)}`, { branchCode: branch, from, to }),
  });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error ? errorText(q.error) : 'Không tải được'} />;
  const d = q.data;
  return (
    <>
      <h3 style={{ margin: '4px 0' }}>{d.branch.code} — {d.branch.name}</h3>
      <KpiGrid defs={d.defs} kpis={d.kpis} />
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        {['Nhập hàng', 'Điều chỉnh tồn', 'Thu ngân'].map((x) => <div key={x} className="card card-body muted" style={{ flex: '1 1 160px' }} title="Chưa có nguồn dữ liệu cho module">{x}: Giai đoạn sau</div>)}
      </div>
      <div className="card" style={{ marginBottom: 8 }}>
        <div className="tieu-de-the" style={{ padding: 8 }}>Dòng chênh lệch kiểm kê — bấm để xem giao dịch gốc</div>
        <DataGrid<DiffLine> rows={d.diffs} rowKey={(r) => `${r.taskCode}|${r.sku}`} storageKey="ksnb-ch-lech" exportName={`ksnb-lech-${branch}`} onRowClick={(r) => go({ v: 'giao-dich', branch, sku: r.sku })}
          emptyText="Không có dòng chênh lệch trong kỳ." columns={[
            { key: 'countDate', header: 'Ngày kiểm', type: 'date', width: 95 }, { key: 'taskCode', header: 'Nhiệm vụ', type: 'code', width: 160 },
            { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 }, { key: 'name', header: 'Tên hàng', width: 220 },
            { key: 'book', header: 'Tồn sổ', type: 'qty', width: 80 }, { key: 'result', header: 'Thực tế', type: 'qty', width: 80 },
            { key: 'diff', header: 'Chênh lệch', type: 'qty', width: 90, render: (r) => qtyText(r.diff) }, { key: 'diffValue', header: 'Giá trị lệch', type: 'money', width: 120, sum: true },
          ]} />
      </div>
      <div className="card" style={{ marginBottom: 8 }}>
        <div className="tieu-de-the" style={{ padding: 8 }}>Nhiệm vụ kiểm kê trong kỳ — bấm để xem chứng từ và nhật ký</div>
        <DataGrid<TaskItem> rows={d.tasks} rowKey={(r) => r.code} storageKey="ksnb-ch-nhiem-vu" onRowClick={(r) => go({ v: 'chung-tu', ref: `KK:${r.code}`, branch })} emptyText="Không có nhiệm vụ trong kỳ."
          columns={[
            { key: 'code', header: 'Mã nhiệm vụ', type: 'code', width: 170 }, { key: 'countDate', header: 'Ngày kiểm', type: 'date', width: 95 },
            { key: 'kind', header: 'Loại', width: 95, value: (r) => KIND[r.kind] }, { key: 'status', header: 'Trạng thái', width: 130, value: (r) => TASK[r.status] },
            { key: 'progress', header: 'Đã đếm', width: 85, value: (r) => `${r.counted}/${r.total}` }, { key: 'diff', header: 'Dòng lệch', type: 'number', width: 80 },
            { key: 'diffValue', header: 'Giá trị lệch', type: 'money', width: 120, sum: true }, { key: 'proposal', header: 'Biên bản KHO02', type: 'code', width: 120, value: (r) => r.proposal?.docNo ?? '' },
          ]} />
      </div>
      <div className="row" style={{ gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div className="card" style={{ flex: '1 1 480px' }}>
          <div className="tieu-de-the" style={{ padding: 8 }}>Cảnh báo của cửa hàng</div>
          <DataGrid<Alert> rows={d.alerts} columns={alertCols} rowKey={(a) => a.code} storageKey="ksnb-ch-canh-bao" onRowClick={(a) => setAlert(a.code)} emptyText="Không có cảnh báo." footerLabel={false} />
        </div>
        <div className="card" style={{ flex: '1 1 400px' }}>
          <div className="tieu-de-the" style={{ padding: 8 }}>Lô còn ≤ 7 ngày hết hạn</div>
          <DataGrid rows={d.lots} rowKey={(r, i) => `${r.sku}|${r.lotNo}|${i}`} storageKey="ksnb-ch-can-han" emptyText="Không có lô cận hạn." onRowClick={(r) => go({ v: 'giao-dich', branch, sku: r.sku })}
            columns={[{ key: 'sku', header: 'Mã hàng', type: 'code', width: 110 }, { key: 'lotNo', header: 'Số lô', type: 'code', width: 110 }, { key: 'expDate', header: 'Hạn dùng', type: 'date', width: 95 },
              { key: 'qty', header: 'Tồn', type: 'qty', width: 80 }, { key: 'warehouseCode', header: 'Kho', type: 'code', width: 80 }]} />
        </div>
      </div>
      {alert && <CanhBaoForm code={alert} branchCode={branch} onClose={() => { setAlert(null); void q.refetch(); }} onOpenRef={(r) => { setAlert(null); go({ v: 'chung-tu', ref: r, branch }); }} />}
    </>
  );
}

type Move = { docKey: string; docNo: string; docType: string; docDate: string; kind: string; warehouseCode: string; qty: number; partner: string; balance: number };
export function GiaoDichView({ branch, sku, from, to, go }: { branch: string; sku: string; from: string; to: string; go: Go }) {
  const api = useApi();
  const q = useQuery({
    queryKey: ['ksnb', 'giao-dich', branch, sku, from, to],
    queryFn: () => api.get<{ branch: { code: string; name: string }; name: string; unit: string; opening: number; closing: number; moves: Move[]; counts: DiffLine[]; alerts: Alert[] }>(`${M}/ksnb/giao-dich`, { branchCode: branch, sku, from, to }),
  });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error ? errorText(q.error) : 'Không tải được'} />;
  const d = q.data;
  return (
    <>
      <h3 style={{ margin: '4px 0' }}>{sku} — {d.name} <span className="muted">({d.unit}) · {d.branch.code} {d.branch.name}</span></h3>
      <div className="muted" style={{ marginBottom: 6 }}>Tồn đầu kỳ {qtyText(d.opening)} · tồn cuối kỳ {qtyText(d.closing)} · từ {dateText(from)} đến {dateText(to)}</div>
      <div className="card" style={{ marginBottom: 8 }}>
        <div className="tieu-de-the" style={{ padding: 8 }}>Thẻ kho — bấm số chứng từ để xem chứng từ</div>
        <DataGrid<Move> rows={d.moves} rowKey={(r, i) => `${r.docKey}|${i}`} storageKey="ksnb-the-kho" exportName={`the-kho-${branch}-${sku}`} onRowClick={(r) => go({ v: 'chung-tu', ref: r.docKey, branch })}
          emptyText="Không có phát sinh trong kỳ." columns={[
            { key: 'docDate', header: 'Ngày', type: 'date', width: 95 }, { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 150 },
            { key: 'docType', header: 'Loại', width: 130 }, { key: 'kind', header: 'Dòng kho', width: 120 }, { key: 'warehouseCode', header: 'Kho', type: 'code', width: 80 },
            { key: 'in', header: 'Nhập', type: 'qty', width: 80, value: (r) => (r.qty > 0 ? r.qty : null), sum: true },
            { key: 'out', header: 'Xuất', type: 'qty', width: 80, value: (r) => (r.qty < 0 ? -r.qty : null), sum: true },
            { key: 'balance', header: 'Tồn', type: 'qty', width: 80 }, { key: 'partner', header: 'Đối tượng', width: 200 },
          ]} />
      </div>
      <div className="row" style={{ gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div className="card" style={{ flex: '1 1 480px' }}>
          <div className="tieu-de-the" style={{ padding: 8 }}>Các lần kiểm kê có lệch</div>
          <DataGrid<DiffLine> rows={d.counts} rowKey={(r) => r.taskCode} storageKey="ksnb-gd-kiem" onRowClick={(r) => go({ v: 'chung-tu', ref: `KK:${r.taskCode}`, branch })} emptyText="Không có lần kiểm lệch trong kỳ." footerLabel={false}
            columns={[{ key: 'countDate', header: 'Ngày', type: 'date', width: 95 }, { key: 'taskCode', header: 'Nhiệm vụ', type: 'code', width: 160 }, { key: 'book', header: 'Sổ', type: 'qty', width: 70 },
              { key: 'result', header: 'Thực tế', type: 'qty', width: 75 }, { key: 'diffValue', header: 'Giá trị lệch', type: 'money', width: 110 }]} />
        </div>
        <div className="card" style={{ flex: '1 1 400px' }}>
          <div className="tieu-de-the" style={{ padding: 8 }}>Cảnh báo của mặt hàng</div>
          <DataGrid<Alert> rows={d.alerts} columns={alertCols} rowKey={(a) => a.code} storageKey="ksnb-gd-canh-bao" emptyText="Không có cảnh báo." footerLabel={false} />
        </div>
      </div>
    </>
  );
}

type SoKho = { type: 'so-kho'; ref: string; header: { docNo: string; docType: string; docDate: string; receivedAt: string | null; branchCode: string; warehouseCode: string; partner: string }; lines: { sku: string; name: string; unit: string; kind: string; qty: number; warehouseCode: string }[] };
type TaskDoc = FullTask & { type: 'nhiem-vu' | 'bien-ban'; ref: string };
export function ChungTuView({ docRef, branch, go }: { docRef: string; branch: string; go: Go }) {
  const api = useApi();
  const q = useQuery({ queryKey: ['ksnb', 'chung-tu', docRef], queryFn: () => api.get<SoKho | TaskDoc>(`${M}/ksnb/chung-tu/${encodeURIComponent(docRef)}`, { branchCode: branch }) });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error ? errorText(q.error) : 'Không tải được'} />;
  const d = q.data;
  if (d.type === 'so-kho') {
    return (
      <>
        <h3 style={{ margin: '4px 0' }}>Chứng từ {d.header.docNo} <span className="muted">· {d.header.docType} · {dateText(d.header.docDate)} · {d.header.branchCode}{d.header.partner ? ` · ${d.header.partner}` : ''}</span></h3>
        {d.header.receivedAt && <div className="muted">Kế toán nhận lúc {timeText(d.header.receivedAt)}</div>}
        <div className="card"><DataGrid rows={d.lines} rowKey={(_r, i) => String(i)} storageKey="ksnb-ct-dong" onRowClick={(r) => go({ v: 'giao-dich', branch: d.header.branchCode, sku: r.sku })}
          columns={[{ key: 'sku', header: 'Mã hàng', type: 'code', width: 110 }, { key: 'name', header: 'Tên hàng', width: 260 }, { key: 'unit', header: 'ĐVT', width: 60 },
            { key: 'kind', header: 'Dòng kho', width: 120 }, { key: 'qty', header: 'Số lượng', type: 'qty', width: 90 }, { key: 'warehouseCode', header: 'Kho', type: 'code', width: 80 }]} /></div>
      </>
    );
  }
  const t = d.task;
  const lines = d.type === 'bien-ban' ? d.lines.filter((l) => l.result != null && l.diff !== 0) : d.lines;
  return (
    <>
      <h3 style={{ margin: '4px 0' }}>{d.type === 'bien-ban' ? 'Biên bản chênh lệch' : 'Nhiệm vụ kiểm kê'} {t.code} <span className="muted">· {TASK[t.status]} · {d.branchName} · {dateText(t.countDate)}{t.proposal ? ` · biên bản KHO02 ${t.proposal.docNo}` : ''}</span></h3>
      <div className="card" style={{ marginBottom: 8 }}>
        <DataGrid<Line> rows={lines} rowKey={(l) => l.sku} storageKey="ksnb-ct-kk" exportName={`${d.type}-${t.code}`} onRowClick={(l) => go({ v: 'giao-dich', branch: t.branchCode, sku: l.sku })}
          columns={[
            { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 }, { key: 'name', header: 'Tên hàng', width: 220 }, { key: 'book', header: 'Tồn sổ', type: 'qty', width: 80 },
            { key: 'c1', header: 'Lần 1', type: 'qty', width: 75 }, { key: 'c2', header: 'Lần 2', type: 'qty', width: 75 }, { key: 'result', header: 'Kết quả', type: 'qty', width: 80 },
            { key: 'diffValue', header: 'Giá trị lệch', type: 'money', width: 110, sum: true },
            { key: 'cause', header: 'Nguyên nhân', width: 200, value: (l) => d.report[l.sku]?.cause ?? '' }, { key: 'handle', header: 'Hướng xử lý', width: 160, value: (l) => d.report[l.sku]?.handle ?? '' },
            { key: 'expl', header: 'Giải trình', width: 220, value: (l) => d.report[l.sku]?.expl ?? '' },
          ]} note={`Thừa ${moneyText(d.summary.plusValue)} · thiếu ${moneyText(d.summary.minusValue)}`} />
      </div>
      <div className="card">
        <div className="tieu-de-the" style={{ padding: 8 }}>Nhật ký thao tác</div>
        <DataGrid<Log> rows={d.logs} rowKey={(_l, i) => String(i)} storageKey="ksnb-ct-nhat-ky" exportName={`nhat-ky-${t.code}`}
          columns={[{ key: 'at', header: 'Lúc', type: 'datetime', width: 130 }, { key: 'who', header: 'Người', width: 150 }, { key: 'action', header: 'Việc', width: 200 },
            { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 }, { key: 'value', header: 'Giá trị trước → sau', width: 260 }, { key: 'device', header: 'Thiết bị', width: 110 }]} />
      </div>
    </>
  );
}
