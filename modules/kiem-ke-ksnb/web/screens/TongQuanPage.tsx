// [2026-12-22 10:15 AM kiennt] NT-KHO-020 — tên màn bằng tiếng Việt: KSNB01 Tổng quan kiểm soát nội bộ, KSNB05 Xử lý cảnh báo kiểm soát (đóng góp)
/**
 * KSNB01 Tổng quan kiểm soát nội bộ (NT-KHO-020): bốn chỉ số chính, tab So sánh cửa hàng (biểu đồ cột một chỉ số, cảnh báo cần ưu tiên, mặt hàng lệch
 * lớn nhất) và tab Tất cả chỉ số (10 chỉ số; KPI-04, KPI-07 chưa có nguồn → "—"). Lọc kỳ, cửa hàng, khu vực, nhóm hàng. Bấm cửa hàng → KSNB02, mặt hàng → KSNB03, chứng từ → KSNB04 (tối đa 3 lần bấm).
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — màn KSNB01 tổng quan và điều hướng KSNB02–04 (đóng góp)
// [2026-12-30 02:37 PM kiennt] NT-KHO-020 — tab Phiếu kiểm kê: xem lại mọi phiếu và số đếm của các cửa hàng (đóng góp)
// [2026-12-30 03:43 PM kiennt] NT-KHO-020 — bố cục theo bản thiết kế: bốn thẻ chỉ số, hai tab, biểu đồ cột chọn chỉ số, cảnh báo ưu tiên, lọc khu vực / nhóm hàng (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Loading, PageHeader, ThanhDanhSach, errorText, useApi, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { ALERT_KIND, LEVEL, M, P, kpiBad, kpiText, leftText, timeText, moneyText, monthStart, qtyText, today, type Alert, type DiffLine, type KpiDef, type KpiKey, type Kpis } from '../lib';
import { useBranchCodes } from '../useBranchCodes';
import { CanhBaoForm } from './CanhBaoForm';
import { CotCuaHang } from './CotCuaHang';
import { KpiGrid, type Nav } from './KpiGrid';
import { PhieuKiemView } from './PhieuKiemView';
import { ChungTuView, CuaHangView, GiaoDichView } from './KsnbViews';

type Store = { code: string; name: string; kpis: Kpis; openAlerts: number; openHigh: number; overdue: number };
type Muc = { code: string; name: string };
type Resp = { asOf: string; kpis: Kpis; defs: KpiDef[]; stores: Store[]; topDiff: DiffLine[]; alerts: Alert[]; openAlerts: number; areas: Muc[]; groups: Muc[] };
type Ky = { from: string; to: string; onChange: (from: string, to: string) => void };
/** Lựa chọn của màn tổng quan, giữ ở trang để bấm vào cửa hàng rồi quay lại không mất. */
type Loc = { branches: string; area: string; group: string; tab: 'so-sanh' | 'tat-ca'; kpi: KpiKey };
/** Số liệu tự lấy lại mỗi 15 phút khi màn đang mở. */
const LAM_MOI_PHUT = 15;

export function TongQuanPage() {
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [stack, setStack] = useState<Nav[]>([{ v: 'tong' }]);
  const [loc, setLoc] = useState<Loc>({ branches: '', area: '', group: '', tab: 'so-sanh', kpi: 'k3' });
  const nav = stack[stack.length - 1]!;
  const goc = stack[0]!.v;
  const ky = { from, to, onChange: (f: string, t: string) => { setFrom(f); setTo(t); } };
  const go = (n: Nav) => setStack((s) => [...s, n]);
  const crumb = (n: Nav) => (n.v === 'tong' ? 'Tổng quan' : n.v === 'phieu' ? 'Phiếu kiểm kê' : n.v === 'cua-hang' ? `Cửa hàng ${n.branch}` : n.v === 'giao-dich' ? `${n.sku} @ ${n.branch}` : `Chứng từ ${n.ref}`);
  return (
    <div>
      <PageHeader title="Tổng quan kiểm soát nội bộ" code="KSNB01" subtitle="Chỉ số kiểm soát nội bộ chuỗi cửa hàng: thất thoát, độ chính xác tồn kho, chênh lệch kiểm kê, cận hạn, cảnh báo." />
      <div className="tabs" role="tablist" style={{ margin: '0 0 8px' }}>
        <button type="button" role="tab" aria-selected={goc === 'tong'} className={`tab${goc === 'tong' ? ' active' : ''}`} onClick={() => setStack([{ v: 'tong' }])}>Tổng quan</button>
        <button type="button" role="tab" aria-selected={goc === 'phieu'} className={`tab${goc === 'phieu' ? ' active' : ''}`} onClick={() => setStack([{ v: 'phieu' }])}>Phiếu kiểm kê</button>
      </div>
      {nav.v !== 'phieu' && nav.v !== 'tong' && <div className="card">
        <ThanhDanhSach huongDan="kiem-ke-ksnb" ky={ky} thayDauTrang={false} />
      </div>}
      {stack.length > 1 && <div className="row" style={{ gap: 4, margin: '8px 0', flexWrap: 'wrap' }}>
        {stack.map((n, i) => (
          <span key={i}>{i > 0 && ' › '}{i < stack.length - 1 ? <button type="button" className="btn btn-xs" onClick={() => setStack((s) => s.slice(0, i + 1))}>{crumb(n)}</button> : <strong>{crumb(n)}</strong>}</span>
        ))}
      </div>}
      {nav.v === 'phieu' && <PhieuKiemView ky={ky} go={go} />}
      {nav.v === 'tong' && <TongQuan ky={ky} loc={loc} dat={(v) => setLoc((l) => ({ ...l, ...v }))} go={go} />}
      {nav.v === 'cua-hang' && <CuaHangView branch={nav.branch} from={from} to={to} go={go} />}
      {nav.v === 'giao-dich' && <GiaoDichView branch={nav.branch} sku={nav.sku} from={from} to={to} go={go} />}
      {nav.v === 'chung-tu' && <ChungTuView docRef={nav.ref} branch={nav.branch} go={go} />}
    </div>
  );
}

function TongQuan({ ky, loc, dat, go }: { ky: Ky; loc: Loc; dat: (v: Partial<Loc>) => void; go: (n: Nav) => void }) {
  const api = useApi();
  const [alert, setAlert] = useState<Alert | null>(null);
  const [het, setHet] = useState(false);
  const { ready, branchCodes } = useBranchCodes(P.ksnbXem, loc.branches);
  const q = useQuery({
    queryKey: ['ksnb', 'tong', ky.from, ky.to, branchCodes, loc.area, loc.group], enabled: ready, refetchInterval: LAM_MOI_PHUT * 60_000,
    queryFn: () => api.get<Resp>(`${M}/ksnb/tong-quan`, { from: ky.from, to: ky.to, branchCodes, area: loc.area || undefined, group: loc.group || undefined }),
  });
  const d = q.data;
  /** Lựa chọn đang giữ vẫn hiện dù kỳ mới không còn trong danh sách. */
  const chon = (ds: Muc[] | undefined, dang: string) => (dang && !(ds ?? []).some((x) => x.code === dang) ? [{ code: dang, name: dang }, ...(ds ?? [])] : ds ?? []);
  const thanh = (
    <div className="card" style={{ marginBottom: 8 }}>
      <ThanhDanhSach huongDan="kiem-ke-ksnb" thayDauTrang={false} lamMoi={() => void q.refetch()} ky={ky} chiNhanh={{ value: loc.branches, onChange: (branches) => dat({ branches }) }} />
      <div className="row" style={{ gap: 12, padding: '6px 10px', flexWrap: 'wrap', alignItems: 'center' }}>
        <label>Khu vực <select className="input" style={{ width: 'auto', maxWidth: 220 }} value={loc.area} onChange={(e) => dat({ area: e.target.value })} title="Đơn vị cấp trên trực tiếp của cửa hàng theo cơ cấu tổ chức (DM16)">
          <option value="">Tất cả</option>{chon(d?.areas, loc.area).map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
        </select></label>
        <label>Nhóm hàng <select className="input" style={{ width: 'auto', maxWidth: 220 }} value={loc.group} onChange={(e) => dat({ group: e.target.value })} title="Các nhóm hàng đã kiểm trong kỳ">
          <option value="">Tất cả</option>{chon(d?.groups, loc.group).map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
        </select></label>
        {d && <span className="muted" style={{ marginLeft: 'auto' }}>Cập nhật lúc {timeText(d.asOf)} · {LAM_MOI_PHUT} phút/lần</span>}
      </div>
    </div>
  );
  if (!d) return <>{thanh}{q.error ? <ErrorBox error={errorText(q.error)} /> : <Loading />}</>;
  const def = (k: KpiKey) => d.defs.find((x) => x.k === k)!;
  const kpi = def(loc.kpi);
  const cot = d.stores.filter((s) => s.kpis[loc.kpi] != null).map((s) => ({ code: s.code, name: s.name, value: s.kpis[loc.kpi]! }));
  const trong = d.stores.length - cot.length;
  const khongNhom = 'Không tách theo nhóm hàng';
  const the = [
    ...([['k2', 'Theo số dòng SKU đã kiểm'], ['k1', 'Theo giá trị hàng hoá đã kiểm']] as const).map(([k, hint]) => ({ key: k, label: def(k).name, value: kpiText(def(k), d.kpis[k]), hint, bad: kpiBad(def(k), d.kpis[k]) })),
    { key: 'alerts', label: 'Cảnh báo chưa xử lý', value: d.openAlerts.toLocaleString('vi-VN'), hint: loc.group ? khongNhom : 'Cần rà soát', bad: d.stores.some((s) => s.overdue > 0) },
    { key: 'k8', label: def('k8').name, value: kpiText(def('k8'), d.kpis.k8), hint: loc.group ? khongNhom : 'Nhiệm vụ chốt đúng hạn', bad: kpiBad(def('k8'), d.kpis.k8) },
  ];
  const storeCols: GridColumn<Store>[] = [
    { key: 'code', header: 'Mã', type: 'code', width: 80 },
    { key: 'name', header: 'Cửa hàng', width: 200 },
    ...d.defs.filter((x) => x.source).map((x): GridColumn<Store> => ({
      key: x.k, header: x.code, title: x.name, width: 90, value: (s) => s.kpis[x.k],
      render: (s) => <span className={kpiBad(x, s.kpis[x.k]) ? 'text-bad' : ''}>{kpiText(x, s.kpis[x.k])}{kpiBad(x, s.kpis[x.k]) ? ' ⚠' : ''}</span>,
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
  const ds = het ? d.alerts : d.alerts.slice(0, 5);
  return (
    <>
      {thanh}
      {q.error && <ErrorBox error={errorText(q.error)} />}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8, marginBottom: 8 }}>
        {the.map((x) => (
          <div key={x.key} className="card" style={{ margin: 0, padding: '12px 14px' }}>
            <div style={{ fontWeight: 600 }}>{x.label}</div>
            <div style={{ fontSize: 26, fontWeight: 700, lineHeight: '36px', color: x.bad ? 'var(--bad)' : 'var(--ink-900)' }}>{x.value}</div>
            <div className="muted" style={{ fontSize: 12 }}>{x.hint}{x.bad ? <span className="text-bad">{x.key === 'alerts' ? ' · ⚠ có cảnh báo quá hạn' : ' · ⚠ không đạt ngưỡng'}</span> : ''}</div>
          </div>
        ))}
      </div>
      <div className="tabs" role="tablist" style={{ margin: '0 0 8px' }}>
        <button type="button" role="tab" aria-selected={loc.tab === 'so-sanh'} className={`tab${loc.tab === 'so-sanh' ? ' active' : ''}`} onClick={() => dat({ tab: 'so-sanh' })}>So sánh cửa hàng</button>
        <button type="button" role="tab" aria-selected={loc.tab === 'tat-ca'} className={`tab${loc.tab === 'tat-ca' ? ' active' : ''}`} onClick={() => dat({ tab: 'tat-ca' })}>Tất cả chỉ số</button>
      </div>
      {loc.tab === 'tat-ca' ? (
        <>
          <KpiGrid defs={d.defs} kpis={d.kpis} />
          <div className="card">
            <DataGrid<Store> rows={d.stores} columns={storeCols} rowKey={(s) => s.code} storageKey="ksnb-cua-hang" exportName="ksnb-chi-so-cua-hang" onRowClick={(s) => go({ v: 'cua-hang', branch: s.code })} />
          </div>
        </>
      ) : (
        <>
          <div className="row" style={{ gap: 8, alignItems: 'stretch', flexWrap: 'wrap', marginBottom: 8 }}>
            <div className="card card-body" style={{ flex: '3 1 480px', minWidth: 0, margin: 0 }}>
              <div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <strong>{kpi.name} theo cửa hàng</strong>
                <label>Chỉ số <select className="input" style={{ width: 'auto', maxWidth: 280 }} value={loc.kpi} onChange={(e) => dat({ kpi: e.target.value as KpiKey })}>
                  {d.defs.filter((x) => x.source).map((x) => <option key={x.k} value={x.k}>{x.code} · {x.name}</option>)}
                </select></label>
              </div>
              <div className="text-bad" style={{ textAlign: 'right', fontSize: 12, margin: '6px 0 0' }}>┄ Ngưỡng cảnh báo {kpi.lowGood ? '≤' : '≥'} {kpiText(kpi, kpi.th)}</div>
              {cot.length ? <CotCuaHang def={kpi} rows={cot} onPick={(b) => go({ v: 'cua-hang', branch: b })} />
                : <p className="muted">{loc.group && d.kpis[loc.kpi] == null ? 'Chưa có số liệu, hoặc chỉ số này không tách được theo nhóm hàng.' : 'Chưa có số liệu trong kỳ.'}</p>}
              {cot.length > 0 && trong > 0 && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{trong} cửa hàng chưa có số liệu trong kỳ, không hiện trên biểu đồ.</div>}
            </div>
            <div className="card" style={{ flex: '2 1 340px', minWidth: 0, margin: 0 }}>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px' }}>
                <strong>Cảnh báo cần ưu tiên</strong>
                {d.alerts.length > 5 && <button type="button" className="btn btn-xs" onClick={() => setHet(!het)}>{het ? 'Thu gọn' : `Xem tất cả (${d.openAlerts})`}</button>}
              </div>
              <div style={{ maxHeight: 420, overflow: 'auto' }}>
                {ds.map((a) => (
                  <button key={a.code} type="button" onClick={() => setAlert(a)} title={`Mở cảnh báo ${a.code}`}
                    style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 92px 92px', gap: 8, alignItems: 'center', width: '100%', textAlign: 'left', padding: '8px 12px', border: 0, borderTop: '1px solid var(--line-soft)', background: 'none', cursor: 'pointer', font: 'inherit', color: 'var(--ink-900)' }}>
                    <span style={{ minWidth: 0 }}><strong>{a.branchCode}:</strong> {a.kind === 'thu-cong' ? a.object : ALERT_KIND[a.kind]}<span className="muted" style={{ display: 'block', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.kind === 'thu-cong' ? 'Tạo thủ công' : a.object}</span></span>
                    <span><span className={`badge ${a.level === 'cao' ? 'badge-bad' : a.level === 'trung-binh' ? 'badge-warn' : 'badge-info'}`}>{LEVEL[a.level]}</span></span>
                    <span className={a.overdue ? 'text-bad' : ''} style={{ textAlign: 'right' }}>{leftText(a.leftHours)}</span>
                  </button>
                ))}
                {!d.alerts.length && <p className="muted" style={{ padding: '0 12px' }}>Không có cảnh báo đang mở.</p>}
                {het && d.openAlerts > d.alerts.length && <p className="muted" style={{ padding: '0 12px' }}>Hiện {d.alerts.length} cảnh báo gấp nhất; xem đủ ở màn Xử lý cảnh báo kiểm soát (KSNB05).</p>}
              </div>
            </div>
          </div>
          <div className="card" style={{ margin: 0 }}>
            <div className="tieu-de-the" style={{ padding: 8 }}>Mặt hàng lệch lớn nhất — bấm để xem giao dịch gốc</div>
            <DataGrid<DiffLine> rows={d.topDiff} columns={diffCols} rowKey={(r) => `${r.taskCode}|${r.sku}`} storageKey="ksnb-top-lech" onRowClick={(r) => go({ v: 'giao-dich', branch: r.branchCode, sku: r.sku })}
              emptyText="Chưa có dòng lệch trong kỳ." footerLabel={false} note={d.topDiff.length ? `Tổng ${moneyText(d.topDiff.reduce((a, r) => a + r.diffValue, 0))}` : undefined} />
          </div>
        </>
      )}
      {alert && <CanhBaoForm code={alert.code} branchCode={alert.branchCode} onClose={() => { setAlert(null); void q.refetch(); }} onOpenRef={(r) => { setAlert(null); go({ v: 'chung-tu', ref: r, branch: alert.branchCode }); }} />}
    </>
  );
}
