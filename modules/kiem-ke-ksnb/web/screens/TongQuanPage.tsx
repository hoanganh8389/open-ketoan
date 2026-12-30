// [2026-12-22 10:15 AM kiennt] NT-KHO-020 — tên màn bằng tiếng Việt: KSNB01 Tổng quan kiểm soát nội bộ, KSNB05 Xử lý cảnh báo kiểm soát (đóng góp)
/**
 * KSNB01 Tổng quan kiểm soát nội bộ (NT-KHO-020): 10 chỉ số kiểm soát theo kỳ (KPI-04, KPI-07 chưa có nguồn → "—"), tỷ lệ chênh lệch kiểm kê
 * theo cửa hàng, mặt hàng lệch lớn nhất, cảnh báo đang mở. Bấm cửa hàng → KSNB02, mặt hàng → KSNB03, chứng từ → KSNB04 (tối đa 3 lần bấm).
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — màn KSNB01 tổng quan và điều hướng KSNB02–04 (đóng góp)
// [2026-12-30 02:37 PM kiennt] NT-KHO-020 — tab Phiếu kiểm kê: xem lại mọi phiếu và số đếm của các cửa hàng (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Loading, PageHeader, ThanhDanhSach, errorText, useApi, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { LEVEL, M, P, kpiBad, kpiText, leftText, moneyText, monthStart, qtyText, today, type Alert, type DiffLine, type KpiDef, type Kpis } from '../lib';
import { useBranchCodes } from '../useBranchCodes';
import { CanhBaoForm } from './CanhBaoForm';
import { KpiGrid, type Nav } from './KpiGrid';
import { PhieuKiemView } from './PhieuKiemView';
import { ChungTuView, CuaHangView, GiaoDichView } from './KsnbViews';

type Store = { code: string; name: string; kpis: Kpis; openAlerts: number; openHigh: number; overdue: number };
type Resp = { kpis: Kpis; defs: KpiDef[]; stores: Store[]; topDiff: DiffLine[]; alerts: Alert[] };

export function TongQuanPage() {
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [stack, setStack] = useState<Nav[]>([{ v: 'tong' }]);
  const nav = stack[stack.length - 1]!;
  const goc = stack[0]!.v;
  const ky = { from, to, onChange: (f: string, t: string) => { setFrom(f); setTo(t); } };
  const go = (n: Nav) => setStack((s) => [...s, n]);
  const crumb = (n: Nav) => (n.v === 'tong' ? 'Tổng quan' : n.v === 'phieu' ? 'Phiếu kiểm kê' : n.v === 'cua-hang' ? `Cửa hàng ${n.branch}` : n.v === 'giao-dich' ? `${n.sku} @ ${n.branch}` : `Chứng từ ${n.ref}`);
  return (
    <div>
      <PageHeader title="Tổng quan kiểm soát nội bộ" code="KSNB01" subtitle="Chỉ số kiểm soát nội bộ chuỗi cửa hàng: thất thoát, độ chính xác tồn kho, chênh lệch kiểm kê, cận hạn, cảnh báo." />
      <div className="tabs" role="tablist" style={{ margin: '0 0 8px' }}>
        <button type="button" role="tab" aria-selected={goc === 'tong'} className={`tab${goc === 'tong' ? ' active' : ''}`} onClick={() => setStack([{ v: 'tong' }])}>Chỉ số</button>
        <button type="button" role="tab" aria-selected={goc === 'phieu'} className={`tab${goc === 'phieu' ? ' active' : ''}`} onClick={() => setStack([{ v: 'phieu' }])}>Phiếu kiểm kê</button>
      </div>
      {nav.v !== 'phieu' && <div className="card">
        <ThanhDanhSach huongDan="kiem-ke-ksnb" ky={ky} thayDauTrang={false} />
      </div>}
      {stack.length > 1 && <div className="row" style={{ gap: 4, margin: '8px 0', flexWrap: 'wrap' }}>
        {stack.map((n, i) => (
          <span key={i}>{i > 0 && ' › '}{i < stack.length - 1 ? <button type="button" className="btn btn-xs" onClick={() => setStack((s) => s.slice(0, i + 1))}>{crumb(n)}</button> : <strong>{crumb(n)}</strong>}</span>
        ))}
      </div>}
      {nav.v === 'phieu' && <PhieuKiemView ky={ky} go={go} />}
      {nav.v === 'tong' && <TongQuan from={from} to={to} go={go} />}
      {nav.v === 'cua-hang' && <CuaHangView branch={nav.branch} from={from} to={to} go={go} />}
      {nav.v === 'giao-dich' && <GiaoDichView branch={nav.branch} sku={nav.sku} from={from} to={to} go={go} />}
      {nav.v === 'chung-tu' && <ChungTuView docRef={nav.ref} branch={nav.branch} go={go} />}
    </div>
  );
}

function TongQuan({ from, to, go }: { from: string; to: string; go: (n: Nav) => void }) {
  const api = useApi();
  const [alert, setAlert] = useState<Alert | null>(null);
  const { ready, branchCodes } = useBranchCodes(P.ksnbXem, '');
  const q = useQuery({ queryKey: ['ksnb', 'tong', from, to, branchCodes], enabled: ready, queryFn: () => api.get<Resp>(`${M}/ksnb/tong-quan`, { from, to, branchCodes }) });
  if (!ready || q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error ? errorText(q.error) : 'Không tải được'} />;
  const d = q.data;
  const k3 = d.defs.find((x) => x.k === 'k3')!;
  const max = Math.max(k3.th ?? 1, ...d.stores.map((s) => s.kpis.k3 ?? 0)) * 1.15;
  const storeCols: GridColumn<Store>[] = [
    { key: 'code', header: 'Mã', type: 'code', width: 80 },
    { key: 'name', header: 'Cửa hàng', width: 200 },
    ...d.defs.filter((x) => x.source).map((x): GridColumn<Store> => ({
      key: x.k, header: x.code, title: x.name, width: 90, value: (s) => s.kpis[x.k],
      render: (s) => <span className={kpiBad(x, s.kpis[x.k]) ? 'text-danger' : ''}>{kpiText(x, s.kpis[x.k])}{kpiBad(x, s.kpis[x.k]) ? ' ⚠' : ''}</span>,
    })),
    { key: 'openAlerts', header: 'Cảnh báo mở', type: 'number', width: 95 },
    { key: 'overdue', header: 'Quá hạn', type: 'number', width: 75 },
  ];
  const diffCols: GridColumn<DiffLine>[] = [
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
    { key: 'name', header: 'Tên hàng', width: 220 },
    { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 80 },
    { key: 'taskCode', header: 'Nhiệm vụ', type: 'code', width: 160 },
    { key: 'diff', header: 'Chênh lệch', type: 'qty', width: 90, value: (r) => r.diff, render: (r) => qtyText(r.diff) },
    { key: 'diffValue', header: 'Giá trị lệch', type: 'money', width: 120 },
  ];
  const alertCols: GridColumn<Alert>[] = [
    { key: 'code', header: 'Mã', type: 'code', width: 110 },
    { key: 'level', header: 'Mức', width: 90, value: (a) => LEVEL[a.level] },
    { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 80 },
    { key: 'object', header: 'Đối tượng', width: 320 },
    { key: 'left', header: 'Hạn xử lý', width: 120, value: (a) => leftText(a.leftHours), render: (a) => <span className={a.overdue ? 'text-danger' : ''}>{leftText(a.leftHours)}</span> },
  ];
  return (
    <>
      <KpiGrid defs={d.defs} kpis={d.kpis} />
      <div className="card card-body" style={{ marginBottom: 8 }}>
        <div className="tieu-de-the">Tỷ lệ chênh lệch kiểm kê theo cửa hàng (KPI-03, ngưỡng {String(k3.th).replace('.', ',')}%) — bấm cột để xem cửa hàng</div>
        {d.stores.map((s) => {
          const v = s.kpis.k3;
          const bad = kpiBad(k3, v);
          return (
            <button key={s.code} type="button" onClick={() => go({ v: 'cua-hang', branch: s.code })} title={`${s.code} ${s.name}: ${kpiText(k3, v)}`}
              style={{ display: 'grid', gridTemplateColumns: '160px 1fr 110px', alignItems: 'center', gap: 8, width: '100%', background: 'none', border: 0, padding: '3px 0', cursor: 'pointer', textAlign: 'left' }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.code} {s.name}</span>
              <span style={{ position: 'relative', height: 14 }}>
                <span style={{ position: 'absolute', left: 0, top: 2, height: 10, width: `${((v ?? 0) / max) * 100}%`, background: bad ? '#c62828' : '#00796b', borderRadius: '0 4px 4px 0' }} />
                <span style={{ position: 'absolute', left: `${((k3.th ?? 0) / max) * 100}%`, top: -2, bottom: -2, borderLeft: '2px dashed #616161' }} />
              </span>
              <span>{kpiText(k3, v)}{bad ? ' · vượt' : ''}</span>
            </button>
          );
        })}
        {!d.stores.length && <span className="muted">Không có cửa hàng trong phạm vi.</span>}
      </div>
      <div className="card" style={{ marginBottom: 8 }}>
        <DataGrid<Store> rows={d.stores} columns={storeCols} rowKey={(s) => s.code} storageKey="ksnb-cua-hang" exportName="ksnb-chi-so-cua-hang" onRowClick={(s) => go({ v: 'cua-hang', branch: s.code })} />
      </div>
      <div className="row" style={{ gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div className="card" style={{ flex: '1 1 480px' }}>
          <div className="tieu-de-the" style={{ padding: 8 }}>Mặt hàng lệch lớn nhất — bấm để xem giao dịch gốc</div>
          <DataGrid<DiffLine> rows={d.topDiff} columns={diffCols} rowKey={(r) => `${r.taskCode}|${r.sku}`} storageKey="ksnb-top-lech" onRowClick={(r) => go({ v: 'giao-dich', branch: r.branchCode, sku: r.sku })}
            emptyText="Chưa có dòng lệch trong kỳ." footerLabel={false} note={d.topDiff.length ? `Tổng ${moneyText(d.topDiff.reduce((a, r) => a + r.diffValue, 0))}` : undefined} />
        </div>
        <div className="card" style={{ flex: '1 1 480px' }}>
          <div className="tieu-de-the" style={{ padding: 8 }}>Cảnh báo đang mở</div>
          <DataGrid<Alert> rows={d.alerts} columns={alertCols} rowKey={(a) => a.code} storageKey="ksnb-canh-bao-mo" onRowClick={(a) => setAlert(a)} emptyText="Không có cảnh báo đang mở." footerLabel={false} />
        </div>
      </div>
      {alert && <CanhBaoForm code={alert.code} branchCode={alert.branchCode} onClose={() => { setAlert(null); void q.refetch(); }} onOpenRef={(r) => { setAlert(null); go({ v: 'chung-tu', ref: r, branch: alert.branchCode }); }} />}
    </>
  );
}
