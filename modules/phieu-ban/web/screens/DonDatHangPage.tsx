/**
 * BH20 Đơn đặt hàng (phiếu NT-BH-023): ba thẻ
 *   ① Đơn đặt hàng — danh sách lọc theo trạng thái / nguồn / tìm; bấm đơn mở form (Gửi, Duyệt, Giao, Đóng, Huỷ, In báo giá, Lịch sử).
 *   ② Nạp đơn livestream — dán bảng từ Excel (Tên | SĐT | Mã hàng | SL | Đơn giá | Mã khách), xem trước, nạp; trùng SĐT + mã trong 24 giờ
 *      thì báo hoặc gộp / giữ riêng theo lựa chọn.
 *   ③ Cài đặt — kho KCB (hàng chờ bán) giữ hàng của từng cửa hàng: khoá bizcity.phieu_ban.hold_warehouses, ghi qua đường cấu hình
 *      chung PUT /api/v1/settings/values/:key (quyền settings:write); danh sách kho đọc GET /api/v1/warehouses (lọc loại KCB).
 *   NT-BH-032: nút "Copy từ hoá đơn" ở thẻ ① — nhập mã đơn máy bán / số phiếu BH10 đã duyệt / số đơn đặt hàng → đơn nháp mới (giá +
 *   khuyến mại tính lại). Kho KHG, mã phí ship, hình thức COD của giao hàng chọn ở BH17 Cài đặt bán hàng.
 */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-032: copy từ hoá đơn bán lẻ / đơn đặt hàng (đóng góp)
// [2026-11-17 Võ Hoàng] NGHIEM-THU — NT-BH-023: màn Đơn đặt hàng (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import {
  useT, BranchPicker, DataGrid, ErrorBox, Field, Loading, PageHeader, TheDanhSach, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useChonDong, useMutation, useNutBang, useQuery, useQueryClient,
  type GridColumn, type LuaChonThem,
} from '@ketoan/ui-kit';
import { HOLD_KEY, M, STATUS, WHOLESALE_KEY, groupPaste, parsePaste, today, vnd, type Order, type Status } from '../lib';
import { OrderEditor } from './OrderEditor';

const cols: GridColumn<Order>[] = [
  { key: 'orderNo', header: 'Số đơn', type: 'code', width: 130 },
  { key: 'orderDate', header: 'Ngày', type: 'date', width: 95 },
  { key: 'validUntil', header: 'Hiệu lực đến', type: 'date', width: 95 },
  { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 80 },
  { key: 'customer', header: 'Khách', width: 200, value: (o) => (o.partner ? `${o.partner.code} ${o.partner.name}` : `${o.customer?.name ?? ''} ${o.customer?.phone ?? ''}`) },
  { key: 'source', header: 'Nguồn', width: 90, value: (o) => (o.source === 'livestream' ? 'Livestream' : 'Lập tay') },
  // [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079: cột + ô lọc Loại bán; thẻ Cài đặt có Lý do xuất bán buôn (đóng góp)
  { key: 'saleType', header: 'Loại bán', width: 85, value: (o) => (o.saleType === 'wholesale' ? 'Bán buôn' : 'Bán lẻ') },
  { key: 'total', header: 'Tổng tiền', type: 'money', sum: true, width: 120 },
  { key: 'progress', header: 'Đã giao / đặt', width: 110, value: (o) => `${vnd(o.lines.reduce((s, l) => s + l.delivered, 0))} / ${vnd(o.lines.reduce((s, l) => s + l.qty, 0))}` },
  { key: 'held', header: 'Đang giữ', type: 'qty', width: 80, value: (o) => o.lines.reduce((s, l) => s + l.held, 0) },
  { key: 'status', header: 'Trạng thái', width: 100, value: (o) => STATUS[o.status].label, render: (o) => <span className={`badge badge-${STATUS[o.status].tone}`}>{STATUS[o.status].label}</span> },
];

function ListTab() {
  const { t } = useT();
  const api = useApi();
  const can = useCan();
  const [status, setStatus] = useState<'' | Status>('');
  const [source, setSource] = useState('');
  const [saleType, setSaleType] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<Order | 'new' | null>(null);
  const [copy, setCopy] = useState<{ from: 'pos' | 'sale' | 'order'; no: string; branchCode: string } | null>(null);
  const qc = useQueryClient();
  const doCopy = useMutation({
    mutationFn: () => api.post<Order>(`${M}/orders/copy`, { from: copy!.from, no: copy!.no.trim(), ...(copy!.branchCode ? { branchCode: copy!.branchCode } : {}) }),
    onSuccess: (o) => { setCopy(null); void qc.invalidateQueries({ queryKey: ['phieu-ban', 'orders'] }); setOpen(o); },
  });
  // [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: bố cục chung như MH11 (ThanhDanhSach qua ui-kit): Chi nhánh · Kỳ · Trạng thái · tìm bên trái; Nguồn / Loại bán vào ngăn Bộ lọc; Lập đơn vào nút Thêm (đóng góp)
  const [branchCodes, setBranchCodes] = useState('');
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 §3g — kỳ mặc định tháng hiện tại; Trạng thái + ô tìm vào ngăn Bộ lọc; Copy từ hoá đơn vào mũi tên Thêm; cột ô tích + thanh "Đã chọn N" (Mở đơn · Copy thành đơn mới khi chọn 1); bấm đúp dòng = mở (bỏ mở bằng một cú bấm) (đóng góp)
  const [from, setFrom] = useState(() => `${today().slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const nb = useNutBang();
  const bl = useBoLoc({ status, search, source, saleType }, (v) => { setStatus(v.status); setSearch(v.search.trim()); setSource(v.source); setSaleType(v.saleType); },
    { status: '' as '' | Status, search: '', source: '', saleType: '' });
  const ghi = can('phieu-ban:write');
  const lapDon: LuaChonThem = { key: 'new', label: 'Lập đơn', onClick: () => setOpen('new') };
  const copyHd: LuaChonThem = { key: 'copy', label: 'Copy từ hoá đơn (khách mua lại)', onClick: () => setCopy({ from: 'pos', no: '', branchCode: '' }) };
  const q = useQuery({ queryKey: ['phieu-ban', 'orders', status, source, saleType, search, branchCodes, from, to],
    queryFn: () => api.getPage<Order[]>(`${M}/orders`, { status, source, saleType, search, branchCodes, from, to, pageSize: 500 }) });
  const ds = q.data?.data ?? [];
  const ch = useChonDong(ds, (o) => o.id);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  return (
    <>
      <ThanhDanhSach huongDan="don-dat-hang" lamMoi={() => void q.refetch()} bang={nb}
        chiNhanh={{ value: branchCodes, onChange: setBranchCodes }}
        ky={{ from, to, onChange: (a, b) => { setFrom(a); setTo(b); } }}
        them={ghi ? { chinh: lapDon, luaChon: [copyHd] } : undefined}
        boLoc={bl.boLoc(<>
          <div className="field"><label>Trạng thái</label>
            <select className="select input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value as Status | '')}>
              <option value="">{t('ketoan:choice.all')}</option>
              {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
            </select></div>
          <div className="field"><label>{t('ketoan:action.search')}</label>
            <input className="input" placeholder="Số đơn, khách, SĐT, ghi chú" value={bl.nhap.search} onChange={(e) => bl.dat('search', e.target.value)} /></div>
          <div className="field"><label>{t('ketoan:field.source')}</label>
            <select className="select input" value={bl.nhap.source} onChange={(e) => bl.dat('source', e.target.value)}>
              <option value="">{t('ketoan:choice.all')}</option><option value="manual">Lập tay</option><option value="livestream">Livestream</option>
            </select></div>
          <div className="field"><label>Loại bán</label>
            <select className="select input" value={bl.nhap.saleType} title="Lọc theo Loại bán của đơn" onChange={(e) => bl.dat('saleType', e.target.value)}>
              <option value="">{t('ketoan:choice.all')}</option><option value="retail">Bán lẻ</option><option value="wholesale">Bán buôn</option>
            </select></div>
        </>)}
        chon={{ so: ch.so, boChon: ch.boChon, thaoTac: mot ? <>
          <button type="button" className="btn btn-sm" title="Mở đơn: Gửi, Duyệt, Giao, Đóng, Huỷ, In báo giá, Lịch sử" onClick={() => setOpen(mot)}>Mở đơn</button>
          {ghi && <button type="button" className="btn btn-sm" title="Khách mua lại: lập đơn nháp mới từ đơn đang chọn (giá + khuyến mại tính theo hôm nay)" onClick={() => setCopy({ from: 'order', no: mot.orderNo, branchCode: mot.branchCode })}>Copy thành đơn mới</button>}
        </> : <span className="muted">Chọn một đơn để mở / copy</span> }} />
      {copy && (
        <div className="card card-body row" style={{ gap: 8, marginBottom: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <Field label={t('ketoan:field.source')}>
            <select className="input" value={copy.from} onChange={(e) => setCopy({ ...copy, from: e.target.value as typeof copy.from })}>
              <option value="pos">Đơn máy bán (mã đơn)</option><option value="sale">Phiếu bán BH10 đã duyệt</option><option value="order">Đơn đặt hàng</option>
            </select>
          </Field>
          <Field label="Mã / số gốc"><input className="input" value={copy.no} placeholder="vd CN02BT10005" onChange={(e) => setCopy({ ...copy, no: e.target.value })} /></Field>
          <Field label="Cửa hàng" hint={copy.from === 'sale' ? 'Bắt buộc với phiếu BH10' : 'Khi mã có ở nhiều cửa hàng'}><BranchPicker value={copy.branchCode} onChange={(v) => setCopy({ ...copy, branchCode: v })} /></Field>
          <button className="btn btn-primary" disabled={!copy.no.trim() || doCopy.isPending} title="Đơn nháp mới cùng khách, hàng, số lượng; giá + khuyến mại tính theo hôm nay" onClick={() => doCopy.mutate()}>Lập đơn</button>
          <button className="btn" onClick={() => { setCopy(null); doCopy.reset(); }}>{t('ketoan:action.dismiss')}</button>
          {doCopy.error && <ErrorBox error={errorText(doCopy.error)} />}
        </div>
      )}
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={ds} columns={[ch.cot, ...cols]} rowKey={(o) => o.id} storageKey="phieu-ban.don-dat-hang" onRowDoubleClick={setOpen}
          emptyText="Chưa có đơn đặt hàng" maxHeight="64vh" exportName="don-dat-hang" exportTitle="Đơn đặt hàng" />
      )}
      {open && <OrderEditor order={open === 'new' ? null : open} onClose={() => setOpen(null)} />}
    </>
  );
}

type ImportResult = { created: number; merged: number; duplicates: number; results: { index: number; created: boolean; merged?: boolean; order?: Order; duplicates?: { orderNo: string }[] }[] };

function ImportTab() {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const [branch, setBranch] = useState('');
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'ask' | 'keep' | 'merge'>('ask');
  const rows = useMemo(() => parsePaste(text), [text]);
  const orders = useMemo(() => groupPaste(rows, branch, today()), [rows, branch]);
  const run = useMutation({
    mutationFn: () => api.post<ImportResult>(`${M}/orders/import`, { orders, onDuplicate: mode }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['phieu-ban', 'orders'] }),
  });
  const why = !can('phieu-ban:write') ? 'Cần quyền phieu-ban:write' : !branch ? 'Chọn cửa hàng trước' : !orders.length ? 'Dán bảng đơn trước' : '';
  return (
    <div style={{ display: 'grid', gap: 8, maxWidth: 980 }}>
      <div className="muted">Dán bảng từ Excel, mỗi dòng một mặt hàng: <b>Tên | SĐT | Mã hàng | SL | Đơn giá (trống = giá cửa hàng) | Mã khách (tuỳ chọn)</b>. Cùng SĐT gom thành một đơn.</div>
      <div className="row" style={{ gap: 8 }}>
        <Field label="Cửa hàng"><BranchPicker value={branch} onChange={setBranch} /></Field>
        <Field label="Gặp đơn trùng (SĐT + mã trong 24 giờ)">
          <select className="input" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
            <option value="ask">Chỉ báo, không lập</option><option value="merge">Gộp vào đơn cũ</option><option value="keep">Giữ riêng (lập đơn mới)</option>
          </select>
        </Field>
      </div>
      <textarea className="input" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Chị Lan\t0909123456\tSUA330\t2\t330000'} />
      <div>{rows.length} dòng hàng → {orders.length} đơn</div>
      <button className="btn btn-primary" style={{ width: 160 }} disabled={Boolean(why) || run.isPending} title={why || 'Nạp các đơn livestream (nháp)'} onClick={() => run.mutate()}>Nạp đơn</button>
      {run.error && <ErrorBox error={errorText(run.error)} />}
      {run.data && (
        <div className="card card-body">
          <b>Đã lập {run.data.created} · gộp {run.data.merged} · trùng chưa lập {run.data.duplicates}</b>
          {run.data.results.filter((r) => r.duplicates?.length).map((r) => (
            <div key={r.index}>Đơn {r.index + 1} ({orders[r.index]?.customer.name} {orders[r.index]?.customer.phone}) trùng {r.duplicates!.map((x) => x.orderNo).join(', ')} — chọn "Gộp" hoặc "Giữ riêng" rồi nạp lại dòng này, hoặc mở đơn cũ để sửa.</div>
          ))}
        </div>
      )}
    </div>
  );
}

type Wh = { code: string; name: string; branchCode: string; branchName: string; isActive: boolean; typeCode: string };

function SettingsTab() {
  const { t } = useT();
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const cur = useQuery({ queryKey: ['phieu-ban', 'order-settings'], queryFn: () => api.get<{ holdWarehouses: Record<string, string>; wholesale?: { key: string; reason: string | null } }>(`${M}/order-settings`) });
  const reasons = useQuery({ queryKey: ['reasons'], queryFn: () => api.get<{ code: string; name: string; kind: string; isActive?: boolean }[]>('/api/v1/posting/reasons'), staleTime: 60_000 });
  const [wReason, setWReason] = useState('');
  useEffect(() => { if (cur.data) setWReason(cur.data.wholesale?.reason ?? ''); }, [cur.data]);
  const saveReason = useMutation({
    mutationFn: () => api.put(`/api/v1/settings/values/${WHOLESALE_KEY}`, { key: WHOLESALE_KEY, value: wReason }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['phieu-ban', 'order-settings'] }),
  });
  const whs = useQuery({ queryKey: ['warehouses'], queryFn: () => api.get<Wh[]>('/api/v1/warehouses') });
  const [map, setMap] = useState<Record<string, string>>({});
  useEffect(() => { if (cur.data) setMap(cur.data.holdWarehouses); }, [cur.data]);
  const branches = useMemo(() => {
    const m = new Map<string, string>();
    for (const w of whs.data ?? []) m.set(w.branchCode, w.branchName);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [whs.data]);
  const save = useMutation({
    mutationFn: () => api.put(`/api/v1/settings/values/${HOLD_KEY}`, { key: HOLD_KEY, value: Object.entries(map).filter(([, w]) => w).map(([b, w]) => `${b}=${w}`) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['phieu-ban', 'order-settings'] }),
  });
  const writable = can('settings:write');
  if (cur.isLoading || whs.isLoading) return <Loading />;
  if (cur.error || whs.error) return <ErrorBox error={errorText(cur.error ?? whs.error)} />;
  return (
    <section className="card card-body" style={{ maxWidth: 760, display: 'grid', gap: 10 }}>
      <div><b>Kho giữ hàng cho đơn đặt hàng</b><div className="muted">
        Đơn Đã gửi được giữ hàng bằng phiếu chuyển kho từ kho bán sang kho loại KCB "Kho hàng chờ bán" của cửa hàng; giao hàng xuất từ kho này.
        Chưa có kho KCB thì khai ở Danh mục kho (DM18), và tick KCB vào nghiệp vụ "Xuất bán" của Loại kho.
        Giao hàng (NT-BH-032): kho KHG "Kho hàng gửi bán", mã dịch vụ phí ship, hình thức thanh toán COD theo hãng chọn ở Cài đặt bán hàng (BH17).
      </div></div>
      {/* // [2026-12-14 11:55 AM Võ Hoàng] PHASE-047 — S047-5: bảng thô → DataGrid của bộ chung (R-VF-2, SC-UI-4); giữ nguyên ô chọn kho từng cửa hàng (đóng góp) */}
      <DataGrid
        rows={branches}
        rowKey={([code]) => code}
        footerLabel={false}
        columns={[
          { key: 'branch', header: 'Cửa hàng', value: ([code, name]) => `${code} — ${name}`, noFilter: true },
          { key: 'kcb', header: 'Kho KCB giữ hàng', noFilter: true, noSort: true, value: ([code]) => map[code] ?? '', render: ([code]) => {
            const opts = (whs.data ?? []).filter((w) => w.branchCode === code && w.isActive && (w.typeCode === 'KCB' || w.code === map[code]));
            return (
              <select className="input" value={map[code] ?? ''} disabled={!writable} title={writable ? '' : 'Cần quyền settings:write'} onChange={(e) => setMap({ ...map, [code]: e.target.value })}>
                <option value="">{opts.length ? '— chưa chọn —' : '— cửa hàng chưa có kho loại KCB —'}</option>
                {opts.map((w) => <option key={w.code} value={w.code}>{w.code} — {w.name}{w.typeCode !== 'KCB' ? ` (loại ${w.typeCode})` : ''}</option>)}
              </select>
            );
          } },
        ] satisfies GridColumn<[string, string]>[]}
      />
      {save.error && <ErrorBox error={errorText(save.error)} />}
      {save.isSuccess && <span className="badge badge-ok">{t('ketoan:status.recorded')}</span>}
      <button className="btn btn-primary" style={{ width: 120 }} disabled={!writable || save.isPending} title={writable ? 'Ghi cấu hình (có lịch sử ai đổi, lúc nào)' : 'Cần quyền settings:write'} onClick={() => save.mutate()}>{t('ketoan:action.save')}</button>
      <div style={{ borderTop: '1px solid var(--border, #ddd)', paddingTop: 10 }}><b>Lý do xuất bán buôn</b><div className="muted">
        Phiếu bán Loại bán = Bán buôn (BH10, phiếu sinh từ đơn bán buôn) ghi sổ mang lý do này (ví dụ "Xuất bán buôn") — sổ chi tiết lọc theo lý do
        để xem riêng doanh thu bán buôn. Tài khoản doanh thu hiện vẫn theo Quy tắc hạch toán (ACC41); tách tài khoản doanh thu bán buôn riêng (51112)
        theo lý do chưa có ở phần ghi sổ. Để trống = lý do mặc định của phiếu bán.
      </div></div>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <select className="input" style={{ width: 360 }} value={wReason} disabled={!writable} title={writable ? 'Lý do xuất (loại Xuất) khai ở Cấu hình hạch toán' : 'Cần quyền settings:write'} onChange={(e) => setWReason(e.target.value)}>
          <option value="">— lý do mặc định của phiếu bán —</option>
          {(reasons.data ?? []).filter((r) => r.kind === 'out' || r.code === wReason).map((r) => <option key={r.code} value={r.code}>{r.code} — {r.name}</option>)}
          {wReason && !(reasons.data ?? []).some((r) => r.code === wReason) && <option value={wReason}>{wReason} (không có trong danh mục lý do)</option>}
        </select>
        <button className="btn btn-primary" disabled={!writable || saveReason.isPending} title={writable ? 'Ghi lý do xuất bán buôn (có lịch sử ai đổi, lúc nào)' : 'Cần quyền settings:write'} onClick={() => saveReason.mutate()}>Ghi lý do</button>
        {saveReason.isSuccess && <span className="badge badge-ok">{t('ketoan:status.recorded')}</span>}
      </div>
      {saveReason.error && <ErrorBox error={errorText(saveReason.error)} />}
    </section>
  );
}

// [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: ba thẻ → TheDanhSach trong thẻ card (như MH11); thẻ Nạp đơn / Cài đặt giữ nguyên nội dung (đóng góp)
type Tab = 'list' | 'import' | 'settings';
const TABS: readonly (readonly [Tab, string])[] = [['list', 'Đơn đặt hàng'], ['import', 'Nạp đơn livestream'], ['settings', 'Cài đặt']];

export function DonDatHangPage() {
  const [tab, setTab] = useState<Tab>('list');
  return (
    <div>
      <PageHeader helpKey="don-dat-hang" title="Đơn đặt hàng" code="BH20" subtitle="Báo giá có hạn → gửi (kiểm hạn mức, nợ quá hạn) → giữ hàng ở kho KCB → chuyến giao: Đang giao (kho KHG) → Đã giao (phiếu bán nháp BH10, phí ship, COD) | Hoàn." />
      <div className="card">
        <TheDanhSach ds={TABS} chon={tab} onChon={setTab} />
        {tab === 'list' ? <ListTab /> : <div className="card-body">{tab === 'import' ? <ImportTab /> : <SettingsTab />}</div>}
      </div>
    </div>
  );
}
