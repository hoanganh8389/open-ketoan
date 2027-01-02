// [2026-12-21 04:09 PM kiennt] NT-KHO-020 — thân hộp thoại (.modal-body) là lưới ô: bọc nội dung trong .full, cụm ô dùng .form-grid — hết vỡ bố cục (đóng góp)
// [2026-12-22 11:00 AM kiennt] NT-KHO-020 — lỗi ô dùng lớp o-loi-chu của khung (chữ đỏ) — trước đây field-error không có kiểu, hiện chữ đen (đóng góp)
/**
 * KK02 Tạo / sửa nhiệm vụ kiểm kê (NT-KHO-020): chi nhánh, phân kho, loại, ngày kiểm, hạn; SKU đề xuất theo rủi ro (GĐ-03) hoặc thêm tay;
 * người đếm (người đang có quyền đếm tại chi nhánh theo HT12). Lưu nháp hoặc Giao nhiệm vụ. Một SKU không nằm trong hai nhiệm vụ mở (MSG-KK-02).
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — form KK02 tạo / giao nhiệm vụ (đóng góp)
// [2026-12-23 08:32 AM kiennt] NT-KHO-020 — sửa ô nào thì chữ báo lỗi của ô đó mất ngay (đóng góp)
// [2026-12-23 09:38 AM kiennt] NT-KHO-020 — giao cho cửa hàng (đếm ở máy bán, mặc định) hoặc chọn người đếm cụ thể (đóng góp)
// [2027-01-02 09:25 AM kiennt] NT-KHO-020 — ô Người đếm theo quyền HT12; chưa chọn chi nhánh thì nhắc; người đã chọn mà mất quyền vẫn hiện để bỏ tích (đóng góp)
import { useEffect, useState } from 'react';
import { BranchPicker, DataGrid, ErrorBox, Field, Modal, NgayInput, errorText, useApi, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { KIND, M, addDays, fieldErrors, moneyText, today, type Counter, type FullTask, type Person, type TaskKind } from '../lib';

type Pick = { sku: string; name: string; unit: string; outerUnit: string; outerRatio: number; risk: 'A' | 'B' | 'C'; reason: string; value?: number; lastCounted?: string | null };
type Suggest = { items: (Pick & { due: boolean; value: number })[]; groups: { A: number; B: number; C: number }; busy: number; limit: number };
type Found = { exact: boolean; items: { sku: string; name: string; unit: string; outerUnit: string; outerRatio: number; busyIn: string | null }[] };

export function NhiemVuForm({ code, branchCode, onClose, onSaved }: { code: string | null; branchCode: string; onClose: () => void; onSaved: (code: string, msg: string, branch: string) => void }) {
  const api = useApi();
  const [branch, setBranch] = useState(branchCode);
  const [warehouse, setWarehouse] = useState('');
  const [kind, setKind] = useState<TaskKind>('luan-phien');
  const [countDate, setCountDate] = useState(today());
  const [dueDate, setDueDate] = useState(addDays(today(), 1));
  const [note, setNote] = useState('');
  const [counters, setCounters] = useState<Person[]>([]);
  const [toShop, setToShop] = useState(true);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [version, setVersion] = useState<number | undefined>(undefined);

  const cur = useQuery({ queryKey: ['kk', 'task', code], enabled: !!code, queryFn: () => api.get<FullTask>(`${M}/nhiem-vu/${encodeURIComponent(code!)}`, { branchCode: branchCode || undefined }) });
  useEffect(() => {
    const f = cur.data;
    if (!f) return;
    const t = f.task;
    setBranch(t.branchCode); setWarehouse(t.warehouseCode); setKind(t.kind); setCountDate(t.countDate); setDueDate(t.dueAt.slice(0, 10)); setNote(t.note);
    setCounters(t.counters); setToShop(!t.counters.length); setVersion(t.version);
    setPicks(f.lines.map((l) => ({ sku: l.sku, name: l.name, unit: l.baseUnit, outerUnit: l.outerUnit, outerRatio: l.outerRatio, risk: l.risk, reason: l.reason })));
  }, [cur.data]);
  const people = useQuery({ queryKey: ['kk', 'nguoi-dem', branch], enabled: !!branch, queryFn: () => api.get<{ items: Counter[] }>(`${M}/nguoi-dem`, { branchCode: branch }) });
  const msg = (f: string) => (errs[f] ? <div className="field-error o-loi-chu" role="alert">{errs[f]}</div> : null);

  const clearErr = (f: string) => setErrs(({ [f]: _bo, ...con }) => con);

  const suggest = async () => {
    if (!branch) { setErrs({ branchCode: 'Chọn chi nhánh trước khi đề xuất.' }); return; }
    setBusy(true); setError(null);
    try {
      const r = await api.get<Suggest>(`${M}/de-xuat`, { branchCode: branch, warehouseCode: warehouse, exceptCode: code ?? undefined });
      setPicks((p) => {
        const have = new Set(p.map((x) => x.sku));
        return [...p, ...r.items.filter((x) => !have.has(x.sku))];
      });
      if (r.items.length) clearErr('skus');
      setInfo(`Đề xuất ${r.items.length} SKU (nhóm A ${r.groups.A} · B ${r.groups.B} · C ${r.groups.C}; ${r.busy} SKU đang ở nhiệm vụ mở khác được bỏ qua; tối đa ${r.limit}).`);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const find = async () => {
    if (!branch || !search.trim()) return;
    setBusy(true); setError(null);
    try {
      const r = await api.get<Found>(`${M}/tra-sku`, { branchCode: branch, q: search.trim(), exceptCode: code ?? undefined });
      setFound(r);
      if (r.exact && r.items.length === 1) add(r.items[0]!);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const add = (x: Found['items'][number]) => {
    if (x.busyIn) { setErrs({ skus: `SKU ${x.sku} đang nằm trong nhiệm vụ ${x.busyIn}, không thể thêm.` }); return; }
    clearErr('skus');
    setPicks((p) => (p.some((y) => y.sku === x.sku) ? p : [...p, { sku: x.sku, name: x.name, unit: x.unit, outerUnit: x.outerUnit, outerRatio: x.outerRatio, risk: 'C', reason: 'Chọn tay' }]));
    setSearch(''); setFound(null);
  };
  const lostRight = people.data ? counters.filter((c) => !people.data!.items.some((p) => p.id === c.id)) : [];
  const toggle = (p: Person) => { clearErr('counters'); setCounters((cs) => (cs.some((c) => c.id === p.id) ? cs.filter((c) => c.id !== p.id) : [...cs, p])); };

  const save = async (assign: boolean) => {
    const e: Record<string, string> = {};
    if (!branch) e.branchCode = 'Chưa chọn chi nhánh.';
    if (assign && !picks.length) e.skus = 'Vui lòng chọn ít nhất một SKU.';
    if (assign && !toShop && !counters.length) e.counters = 'Vui lòng chọn ít nhất một người đếm.';
    if (dueDate < countDate) e.dueAt = 'Hạn hoàn thành phải từ ngày kiểm trở đi.';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true); setError(null);
    try {
      const r = await api.post<FullTask>(`${M}/nhiem-vu`, {
        ...(code ? { code, version } : {}), branchCode: branch, warehouseCode: warehouse.trim(), kind, countDate, dueAt: `${dueDate}T23:59:00+07:00`, note: note.trim(),
        counters: toShop ? [] : counters, toShop, skus: picks.map((p) => ({ sku: p.sku, risk: p.risk, reason: p.reason })), assign,
      });
      onSaved(r.task.code, assign ? `Đã giao nhiệm vụ ${r.task.code} cho ${toShop ? `cửa hàng ${branch}` : counters.map((c) => c.name).join(', ')}` : `Đã lưu nháp nhiệm vụ ${r.task.code}`, branch);
    } catch (err) { setError(errorText(err)); setErrs(fieldErrors(err)); } finally { setBusy(false); }
  };

  const columns: GridColumn<Pick>[] = [
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 120 },
    { key: 'name', header: 'Tên hàng', width: 260 },
    { key: 'unit', header: 'ĐVT', width: 60 },
    { key: 'outer', header: 'Quy cách', width: 110, value: (r) => (r.outerUnit ? `${r.outerUnit} = ${r.outerRatio} ${r.unit}` : '') },
    { key: 'risk', header: 'Nhóm', width: 60, title: 'Nhóm rủi ro A / B / C (GĐ-03)', render: (r) => <span className={`badge ${r.risk === 'A' ? 'badge-warn' : r.risk === 'B' ? 'badge-info' : 'badge-gray'}`}>{r.risk}</span>, value: (r) => r.risk },
    { key: 'reason', header: 'Lý do chọn', width: 200 },
    { key: 'value', header: 'Giá trị tồn', type: 'money', width: 110, value: (r) => r.value ?? null },
    { key: 'x', header: '', width: 60, noFilter: true, noSort: true, render: (r) => <button type="button" className="btn btn-xs" title="Bỏ SKU khỏi nhiệm vụ" onClick={() => setPicks((p) => p.filter((y) => y.sku !== r.sku))}>Bỏ</button> },
  ];

  return (
    <Modal wide title={code ? `Sửa nhiệm vụ ${code}` : 'Tạo nhiệm vụ kiểm kê'} onClose={onClose}
      footer={<>
        <button type="button" className="btn" onClick={onClose}>Đóng</button>
        <button type="button" className="btn" disabled={busy} onClick={() => void save(false)}>Lưu nháp</button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save(true)}>Giao nhiệm vụ</button>
      </>}>
      <div className="full">
      <ErrorBox error={error ?? (cur.error ? errorText(cur.error) : null)} />
      <div className="form-grid" style={{ maxWidth: 'none', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
        <Field label="Chi nhánh">
          {code ? <input className="input" value={branch} readOnly title="Không đổi chi nhánh của nhiệm vụ đã lập" /> : <BranchPicker value={branch} onChange={(v) => { setBranch(v); setCounters([]); if (v) clearErr('branchCode'); }} />}
          {msg('branchCode')}
        </Field>
        <Field label="Phân kho" hint="Để trống = mọi kho của chi nhánh"><input className="input" value={warehouse} onChange={(e) => setWarehouse(e.target.value)} placeholder="Mã phân kho" /></Field>
        <Field label="Loại kiểm kê">
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as TaskKind)}>
            {(Object.keys(KIND) as TaskKind[]).map((k) => <option key={k} value={k}>{KIND[k]}</option>)}
          </select>
        </Field>
        <Field label="Ngày kiểm"><NgayInput className="input" value={countDate} onValueChange={(v) => { setCountDate(v); clearErr('dueAt'); }} /></Field>
        <Field label="Hạn hoàn thành"><NgayInput className="input" value={dueDate} onValueChange={(v) => { setDueDate(v); clearErr('dueAt'); }} />{msg('dueAt')}</Field>
        <Field label="Ghi chú" full><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Khu vực, lưu ý cho người đếm" /></Field>
        <Field label="Giao cho" full hint={toShop ? 'Cả cửa hàng thấy nhiệm vụ trên máy bán và cùng đếm. Lần hai do người chưa đếm lần một làm.' : undefined}>
          <div className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
            <label className="checkbox"><input type="radio" name="kk-giao-cho" checked={toShop} onChange={() => { setToShop(true); clearErr('counters'); }} /> Cửa hàng</label>
            <label className="checkbox"><input type="radio" name="kk-giao-cho" checked={!toShop} onChange={() => setToShop(false)} /> Người đếm cụ thể</label>
          </div>
        </Field>
        {!toShop && <Field label="Người đếm" full hint="Người đang có quyền Kiểm kê — đếm tại chi nhánh. Chưa thấy tên: nhờ quản trị gán quyền ở HT12.">
          <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
            {(people.data?.items ?? []).map((p) => (
              <label key={p.id} className="checkbox"><input type="checkbox" checked={counters.some((c) => c.id === p.id)} onChange={() => toggle({ id: p.id, name: p.name })} /> {p.name} <span className="muted">({p.role})</span></label>
            ))}
            {lostRight.map((p) => (
              <label key={p.id} className="checkbox"><input type="checkbox" checked onChange={() => toggle(p)} /> {p.name} <span className="badge badge-warn">không còn quyền đếm</span></label>
            ))}
            {!branch && <span className="muted">Chọn chi nhánh trước.</span>}
            {people.isLoading && <span className="muted">Đang tải…</span>}
            {people.error && <span className="field-error o-loi-chu" role="alert">{errorText(people.error)}</span>}
            {people.data && !people.data.items.length && <span className="muted">Chưa ai có quyền đếm tại chi nhánh này. Gán ở HT12.</span>}
          </div>
          {msg('counters')}
        </Field>}
      </div>
      <div className="row" style={{ gap: 8, margin: '12px 0 6px', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-sm" disabled={busy || !branch} title={branch ? 'Đề xuất SKU theo nhóm rủi ro A/B/C, ưu tiên mã đến hạn chu kỳ' : 'Chọn chi nhánh trước'} onClick={() => void suggest()}>Đề xuất theo rủi ro</button>
        <input className="input" style={{ maxWidth: 260 }} value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void find(); } }}
          placeholder="Mã hàng / mã vạch / tên hàng" />
        <button type="button" className="btn btn-sm" disabled={busy || !branch || !search.trim()} title={!branch ? 'Chọn chi nhánh trước' : !search.trim() ? 'Gõ mã hoặc tên hàng' : 'Tìm mặt hàng'} onClick={() => void find()}>Tìm</button>
        {picks.length > 0 && <button type="button" className="btn btn-sm" title="Bỏ toàn bộ SKU đã chọn" onClick={() => setPicks([])}>Bỏ tất cả</button>}
        <span className="muted">{picks.length} SKU</span>
      </div>
      {msg('skus')}
      {info && <div className="alert alert-ok" role="status">{info}</div>}
      {found && !found.exact && (
        <div className="card card-body" style={{ marginBottom: 8 }}>
          {found.items.length ? found.items.map((x) => (
            <div key={x.sku} className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
              <span><span className="mono">{x.sku}</span> {x.name}{x.busyIn ? <span className="badge badge-warn" style={{ marginLeft: 6 }}>đang ở {x.busyIn}</span> : null}</span>
              <button type="button" className="btn btn-xs" disabled={!!x.busyIn} title={x.busyIn ? `SKU đang nằm trong nhiệm vụ ${x.busyIn}` : 'Thêm vào nhiệm vụ'} onClick={() => add(x)}>Thêm</button>
            </div>
          )) : <span className="muted">Không tìm thấy mặt hàng.</span>}
        </div>
      )}
      <DataGrid<Pick> rows={picks} columns={columns} rowKey={(r) => r.sku} maxHeight="45vh" storageKey="kk-nhiem-vu-sku" emptyText="Chưa có SKU — bấm Đề xuất theo rủi ro hoặc tìm mặt hàng."
        note={picks.some((p) => p.value != null) ? `Giá trị tồn đề xuất: ${moneyText(picks.reduce((a, p) => a + (p.value ?? 0), 0))}` : undefined} />
    </div>
    </Modal>
  );
}
