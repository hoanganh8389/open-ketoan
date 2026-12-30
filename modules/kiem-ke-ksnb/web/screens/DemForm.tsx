// [2026-12-21 04:09 PM kiennt] NT-KHO-020 — thân hộp thoại (.modal-body) là lưới ô: bọc nội dung trong .full, cụm ô dùng .form-grid — hết vỡ bố cục (đóng góp)
/**
 * KK04 Quét và đếm / KK05 Đếm lần hai (NT-KHO-020) — giao diện điện thoại, kiểm kê mù (BR-01): không có tồn sổ, giá trị, số lần một.
 * Quét mã vạch bằng camera (BarcodeDetector nếu trình duyệt có) hoặc gõ mã; đếm thùng + lẻ quy ra ĐVT nhỏ nhất; quét lại mã đã đếm thì chọn
 * Cộng thêm / Đếm lại; "Không tìm thấy hàng" = đếm 0. Đếm lần hai bắt buộc ít nhất 1 ảnh vị trí hàng (KK-05).
 * Mất mạng (GĐ-10): lần đếm lưu trên máy (localStorage), có mạng thì gửi lại; mỗi lần đếm có mã máy, máy chủ ghi một lần dù gửi lặp.
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — màn KK04 / KK05 đếm trên điện thoại (đóng góp)
// [2026-12-22 11:00 AM kiennt] NT-KHO-020 — quét xong con trỏ nhảy vào ô số lượng, Enter là Lưu, lưu / Thôi xong quay về ô quét (đóng góp)
// [2026-12-22 02:10 PM kiennt] NT-KHO-020 — máy tính: hai cột (trái ô quét + thẻ nhập số, phải bảng mặt hàng); điện thoại giữ một cột (đóng góp)
// [2026-12-22 03:36 PM kiennt] NT-KHO-020 — hỏi xác nhận trước khi nộp; ô hàng ngoài danh sách theo lưới; nút Lưu không nhảy khi gõ số (đóng góp)
// [2026-12-23 09:26 AM kiennt] NT-KHO-020 — nộp xong báo kết quả ở danh sách; hiện lý do bị trả lại và hàng ngoài danh sách đã ghi; gửi tên thiết bị khi nộp (đóng góp)
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { DataGrid, ErrorBox, Field, Loading, Modal, errorText, useApi, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { M, compressPhoto, qtyText, dropSent, mergeQueue, readQueue, returnText, timeText, uid, useWide, writeQueue, type Person, type QueuedCount, type Returned } from '../lib';

type DemLine = { sku: string; name: string; baseUnit: string; outerUnit: string; outerRatio: number; group: string; counted: number | null; notFound: boolean; photos: number };
type DemOutside = { code: string; name: string; qty: number | null; note: string; photos: number; by: string; at: string };
type DemTask = { code: string; branchName: string; warehouseCode: string; mode: 1 | 2; status: string; note: string; lines: DemLine[]; outside: DemOutside[]; returned: Returned[] };
type GhiResp = { results: { clientId: string; sku: string; ok: boolean; duplicate?: boolean; error?: string; counted?: number | null }[] };
type BarcodeDetectorLike = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
/** Ô số lượng: nhãn trên, ô nhập dưới, đầy bề ngang. */
const O_SO = { flex: 1, display: 'grid', gap: 4 } as const;
const device = () => (/(iPhone|iPad|Android)/i.exec(navigator.userAgent)?.[1] ?? 'Trình duyệt');

export function DemForm({ code, branchCode, me, onBack }: { code: string; branchCode: string; me: Person; onBack: (done?: string) => void }) {
  const api = useApi();
  const q = useQuery({ queryKey: ['kk', 'dem', code], queryFn: () => api.get<DemTask>(`${M}/dem/${encodeURIComponent(code)}`, { branchCode }) });
  const [local, setLocal] = useState<Record<string, number>>({});
  const [queue, setQueue] = useState<QueuedCount[]>(() => readQueue(me.id, code));
  const [cur, setCur] = useState<DemLine | null>(null);
  const [how, setHow] = useState<'dem' | 'cong' | 'lai'>('dem');
  const [outer, setOuter] = useState('');
  const [loose, setLoose] = useState('');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [scan, setScan] = useState('');
  const [filter, setFilter] = useState<'chua' | 'da' | 'all'>('chua');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState(false);
  const [outside, setOutside] = useState(false);
  const [askSubmit, setAskSubmit] = useState(false);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const t = q.data;
  const mode = t?.mode ?? 1;
  const counted = (l: DemLine) => (l.sku in local ? local[l.sku]! : l.counted);
  const lines = t?.lines ?? [];
  const done = lines.filter((l) => counted(l) != null).length;

  const wide = useWide();
  const scanRef = useRef<HTMLInputElement>(null);
  const backToScan = () => setTimeout(() => scanRef.current?.focus(), 0);
  const onQtyKey = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') { e.preventDefault(); void save(false); } };
  const apiRef = useRef(api);
  apiRef.current = api;
  const { refetch } = q;
  // [2026-12-30 09:35 AM kiennt] NT-KHO-020 — gửi lần lượt, chỉ bỏ lần đếm đã gửi: số ghi thêm trong lúc đang gửi không mất (đóng góp)
  const held = useRef<QueuedCount[]>(queue);
  const sending = useRef<Promise<void> | null>(null);
  /** Ghi hàng đợi: trang giữ một bản, máy giữ một bản. false = máy không lưu được. */
  const keep = useCallback((next: QueuedCount[]) => { held.current = next; setQueue(next); return writeQueue(me.id, code, next); }, [code, me.id]);
  const flush = useCallback(async () => {
    while (sending.current) await sending.current;
    const next = () => mergeQueue(readQueue(me.id, code), held.current).slice(0, 200); // máy chủ nhận tối đa 200 lần đếm mỗi lượt
    if (!next().length || !navigator.onLine) return;
    const run = (async () => {
      try {
        const errors: string[] = [];
        for (let items = next(); items.length; items = next()) {
          const r = await apiRef.current.post<GhiResp>(`${M}/dem/${encodeURIComponent(code)}/ghi`, { items });
          errors.push(...r.results.filter((x) => !x.ok).map((b) => `${b.sku}: ${b.error}`));
          keep(dropSent(mergeQueue(readQueue(me.id, code), held.current), items));
        }
        if (errors.length) setMsg({ ok: false, text: errors.join(' · ') });
        setLocal((x) => Object.fromEntries(Object.entries(x).filter(([sku]) => held.current.some((l) => l.sku === sku))));
        await refetch();
      } catch (e) {
        // Lỗi mạng: giữ hàng đợi để gửi lại. Lỗi nghiệp vụ (403 / 409): báo, giữ hàng đợi cho người dùng xem.
        const stored = writeQueue(me.id, code, held.current);
        setMsg({ ok: false, text: !stored ? 'Chưa gửi được và máy đầy bộ nhớ: số đếm mới chỉ giữ ở trang này. Đừng đóng trang cho đến khi gửi xong.'
          : navigator.onLine ? `${errorText(e)} Số đếm vẫn lưu trên máy, chưa gửi.` : 'Đã lưu trên máy. Hệ thống sẽ gửi lại khi có mạng.' });
      }
    })();
    sending.current = run;
    try { await run; } finally { sending.current = null; }
  }, [code, keep, me.id, refetch]);
  useEffect(() => {
    const on = () => { setOnline(true); void flush(); };
    const off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    void flush();
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, [flush]);

  const pick = (l: DemLine) => {
    setCur(l); setOuter(''); setLoose(''); setNote(''); setPhotos([]); setMsg(null);
    setHow(counted(l) != null ? 'cong' : 'dem');
  };
  const lookup = async (raw: string) => {
    const c = raw.trim();
    if (!c) return;
    setScan('');
    const hit = lines.find((l) => l.sku.toLowerCase() === c.toLowerCase());
    if (hit) { pick(hit); return; }
    if (!navigator.onLine) { setMsg({ ok: false, text: `Không có mã ${c} trong danh sách đã tải. Khi mất mạng chỉ tra được theo mã hàng.` }); return; }
    try {
      const r = await api.get<{ found: boolean; inTask: boolean; sku?: string; name?: string }>(`${M}/dem/${encodeURIComponent(code)}/tra-ma`, { q: c, branchCode });
      const l = r.inTask ? lines.find((x) => x.sku === r.sku) : undefined;
      if (l) pick(l);
      else setMsg({ ok: false, text: r.found ? `${r.sku} ${r.name ?? ''} không thuộc nhiệm vụ này — ghi vào Hàng ngoài danh sách nếu có trên kệ.` : `Không tìm thấy mã ${c}.` });
    } catch (e) { setMsg({ ok: false, text: errorText(e) }); }
  };

  const save = async (notFound = false) => {
    if (!cur) return;
    const o = Number(outer || 0), lo = Number(loose || 0);
    if (!notFound && (!(o >= 0) || !(lo >= 0) || (!outer && !loose))) { setMsg({ ok: false, text: 'Nhập số đếm (≥ 0).' }); return; }
    if (mode === 2 && cur.photos + photos.length < 1) { setMsg({ ok: false, text: 'Vui lòng chụp ảnh vị trí hàng trên kệ trước khi lưu.' }); return; }
    const item: QueuedCount = { clientId: uid(), sku: cur.sku, how: notFound ? 'khong-thay' : how, outer: o, loose: lo, photos, note: note.trim(), at: new Date().toISOString(), device: device() };
    const before = counted(cur) ?? 0;
    const qty = notFound ? 0 : (item.how === 'cong' ? before : 0) + o * (cur.outerRatio || 1) + lo;
    const stored = keep([...mergeQueue(readQueue(me.id, code), held.current), item]);
    setLocal((x) => ({ ...x, [cur.sku]: qty }));
    if (!navigator.onLine && !stored) setMsg({ ok: false, text: `Máy đầy bộ nhớ: số đếm ${cur.sku} mới chỉ giữ ở trang này. Đừng đóng trang cho đến khi có mạng và gửi xong.` });
    else setMsg({ ok: true, text: navigator.onLine ? `Đã lưu ${cur.sku}: ${qtyText(qty)} ${cur.baseUnit}` : 'Đã lưu trên máy. Hệ thống sẽ gửi lại khi có mạng.' });
    setCur(null);
    backToScan();
    setBusy(true);
    try { await flush(); } finally { setBusy(false); }
  };
  /** Kiểm trước khi hỏi xác nhận nộp: còn lần đếm chưa gửi / còn mặt hàng chưa đếm thì báo ngay. */
  const askNop = () => {
    if (queue.length) { setMsg({ ok: false, text: `Còn ${queue.length} lần đếm chưa gửi — cần có mạng để gửi trước khi nộp.` }); return; }
    if (done < lines.length) { setFilter('chua'); setMsg({ ok: false, text: `Còn ${lines.length - done} mặt hàng chưa đếm. Đếm${mode === 1 ? ' hoặc đánh dấu "Không tìm thấy hàng"' : ''} trước khi nộp.` }); return; }
    setMsg(null); setAskSubmit(true);
  };
  const submit = async () => {
    setAskSubmit(false);
    if (queue.length) { setMsg({ ok: false, text: `Còn ${queue.length} lần đếm chưa gửi — cần có mạng để gửi trước khi nộp.` }); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await api.post<{ status: string; over: number }>(`${M}/dem/${encodeURIComponent(code)}/nop`, { device: device() });
      onBack(r.status === 'cho-dem-2' ? `Đã nộp ${code}. ${r.over} dòng vượt ngưỡng sẽ được người khác đếm lần hai.` : `Đã nộp ${code}, chờ cửa hàng trưởng chốt.`);
    } catch (e) { setMsg({ ok: false, text: errorText(e) }); } finally { setBusy(false); }
  };
  const addPhoto = async (files: FileList | null) => {
    if (!files) return;
    const list = await Promise.all([...files].slice(0, 3 - photos.length).map(compressPhoto));
    setPhotos((p) => [...p, ...list].slice(0, 3));
  };

  if (q.isLoading) return <Loading />;
  if (q.error || !t) return <div style={{ maxWidth: 560, margin: '0 auto' }}><ErrorBox error={q.error ? errorText(q.error) : 'Không mở được nhiệm vụ'} /><button type="button" className="btn" onClick={() => onBack()}>Quay lại</button></div>;
  const shown = lines.filter((l) => (filter === 'all' ? true : filter === 'chua' ? counted(l) == null : counted(l) != null));

  const modeText = mode === 2 ? 'ĐẾM LẦN HAI — chụp ảnh vị trí hàng' : 'Đếm lần một';
  const progress = <>Đã đếm {done}/{lines.length} SKU{queue.length ? ` · ${queue.length} lần đếm chờ gửi` : ''}</>;
  const netBadge = <span className={`badge ${online ? 'badge-ok' : 'badge-warn'}`}>{online ? 'Có mạng' : 'Mất mạng'}</span>;
  const msgBox = msg && <div className={`alert ${msg.ok ? 'alert-ok' : 'alert-warn'}`} role="status">{msg.text}</div>;
  const biTraLai = new Set(t.returned.map((x) => x.sku));
  const returnBox = t.returned.length > 0 && <div className="alert alert-warn" role="note" style={{ marginTop: 6 }}>{returnText(t.returned)}</div>;
  const outsideList = t.outside.length > 0 && (
    <div className="card card-body" style={{ marginTop: 10 }}>
      <strong>Hàng ngoài danh sách đã ghi ({t.outside.length})</strong>
      {t.outside.map((x, i) => (
        <div key={i} style={{ marginTop: 6 }}>
          {x.code && <span className="mono">{x.code} </span>}{x.name} · số lượng <strong>{x.qty == null ? 'chưa ghi' : qtyText(x.qty)}</strong>{x.photos ? ` · ${x.photos} ảnh` : ''}
          <div className="muted">{x.by} · {timeText(x.at)}{x.note ? ` · ${x.note}` : ''}</div>
        </div>
      ))}
    </div>
  );
  const scanBox = (
    <div className="card card-body" style={{ marginBottom: 8 }}>
      <div className="row" style={{ gap: 6 }}>
        <input ref={scanRef} className="input" style={{ flex: 1 }} inputMode="text" autoFocus value={scan} onChange={(e) => setScan(e.target.value)} placeholder="Quét hoặc gõ mã vạch / mã hàng"
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void lookup(scan); } }} />
        <button type="button" className="btn" onClick={() => void lookup(scan)}>Tìm</button>
        <button type="button" className="btn" title="Quét mã bằng camera" onClick={() => setCamera(true)}>Camera</button>
      </div>
    </div>
  );
  const curCard = cur && (
    <div key={cur.sku} className="card card-body" style={{ marginBottom: 8, borderLeft: '4px solid #00796b' }}>
      <div><strong className="mono">{cur.sku}</strong> {cur.name}</div>
      <div className="muted">ĐVT {cur.baseUnit}{cur.outerUnit ? ` · 1 ${cur.outerUnit} = ${cur.outerRatio} ${cur.baseUnit}` : ''}{counted(cur) != null ? ` · đã đếm ${qtyText(counted(cur))}` : ''}</div>
      {counted(cur) != null && (
        <div className="row" style={{ gap: 12, margin: '6px 0' }}>
          <label className="checkbox"><input type="radio" checked={how === 'cong'} onChange={() => setHow('cong')} /> Cộng thêm</label>
          <label className="checkbox"><input type="radio" checked={how === 'lai'} onChange={() => setHow('lai')} /> Đếm lại (thay số cũ)</label>
        </div>
      )}
      <div className="row" style={{ gap: 8, margin: '6px 0' }}>
        {cur.outerUnit && <label style={O_SO}>Số {cur.outerUnit}<input className="input num" inputMode="decimal" autoFocus enterKeyHint="done" value={outer} onChange={(e) => setOuter(e.target.value)} onKeyDown={onQtyKey} /></label>}
        <label style={O_SO}>{cur.outerUnit ? `Lẻ (${cur.baseUnit})` : `Số lượng (${cur.baseUnit})`}<input className="input num" inputMode="decimal" autoFocus={!cur.outerUnit} enterKeyHint="done" value={loose} onChange={(e) => setLoose(e.target.value)} onKeyDown={onQtyKey} /></label>
      </div>
      {/* luôn giữ chỗ dòng quy đổi: gõ số không đẩy nút Lưu xuống */}
      <div className="muted">= {qtyText((how === 'cong' ? counted(cur) ?? 0 : 0) + Number(outer || 0) * (cur.outerRatio || 1) + Number(loose || 0))} {cur.baseUnit}</div>
      <input className="input" style={{ margin: '6px 0', width: '100%' }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ghi chú (vị trí, tình trạng…)" />
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <label className="btn btn-sm">{mode === 2 ? 'Chụp ảnh (bắt buộc)' : wide ? 'Thêm ảnh' : 'Chụp ảnh'}<input type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => void addPhoto(e.target.files)} /></label>
        {photos.map((p, i) => <img key={i} src={p} alt={`Ảnh ${i + 1}`} style={{ height: 48, borderRadius: 4 }} />)}
        {mode === 2 && cur.photos > 0 && <span className="muted">đã có {cur.photos} ảnh</span>}
      </div>
      <div className="row" style={{ gap: 6, marginTop: 8 }}>
        <button type="button" className="btn btn-primary" style={{ flex: 1 }} disabled={busy} onClick={() => void save(false)}>Lưu</button>
        {mode === 1 && <button type="button" className="btn" disabled={busy} title="Không thấy hàng ở vị trí — ghi số đếm 0" onClick={() => void save(true)}>Không tìm thấy hàng</button>}
        <button type="button" className="btn" onClick={() => { setCur(null); backToScan(); }}>Thôi</button>
      </div>
    </div>
  );
  const tabs = (
    <div className="tabs" role="tablist" style={{ margin: '6px 0' }}>
      <button type="button" role="tab" className={`tab${filter === 'chua' ? ' active' : ''}`} onClick={() => setFilter('chua')}>Chưa đếm ({lines.length - done})</button>
      <button type="button" role="tab" className={`tab${filter === 'da' ? ' active' : ''}`} onClick={() => setFilter('da')}>Đã đếm ({done})</button>
      <button type="button" role="tab" className={`tab${filter === 'all' ? ' active' : ''}`} onClick={() => setFilter('all')}>Tất cả</button>
    </div>
  );
  const outsideBtn = mode === 1 && <button type="button" className="btn" onClick={() => setOutside(true)}>Hàng ngoài danh sách</button>;
  const submitBtn = (
    <button type="button" className="btn btn-primary" style={wide ? undefined : { flex: 1, justifyContent: 'center' }} disabled={busy || !online} title={online ? `Nộp kết quả ${mode === 2 ? 'đếm lần hai' : 'đếm'}` : 'Cần có mạng để nộp kết quả'} onClick={askNop}>Nộp kết quả</button>
  );
  const dialogs = (
    <>
      {askSubmit && (
        <Modal title="Nộp kết quả đếm" onClose={() => setAskSubmit(false)}
          footer={<><button type="button" className="btn" onClick={() => setAskSubmit(false)}>Thôi</button><button type="button" className="btn btn-primary" disabled={busy} onClick={() => void submit()}>Nộp kết quả</button></>}>
          <div className="full"><p style={{ margin: 0 }}>Đã đếm <strong>{done}/{lines.length} mặt hàng</strong> của nhiệm vụ {t.code}. Sau khi nộp, người đếm không sửa được số đếm. Tiếp tục?</p></div>
        </Modal>
      )}
      {camera && <CameraScan onClose={() => setCamera(false)} onCode={(c) => { setCamera(false); void lookup(c); }} />}
      {outside && <OutsideItem code={code} onClose={() => setOutside(false)} onDone={(m) => { setOutside(false); setMsg({ ok: true, text: m }); void refetch(); }} />}
    </>
  );

  if (wide) {
    const columns: GridColumn<DemLine>[] = [
      { key: 'sku', header: 'Mã hàng', width: 110, render: (l) => <span className="mono">{l.sku}</span> },
      { key: 'name', header: 'Tên hàng', width: 230 },
      { key: 'group', header: 'Nhóm hàng', width: 130, hidden: true },
      { key: 'baseUnit', header: 'ĐVT', width: 60 },
      { key: 'outer', header: 'Quy cách', width: 120, value: (l) => (l.outerUnit ? `1 ${l.outerUnit} = ${l.outerRatio} ${l.baseUnit}` : '') },
      { key: 'counted', header: 'Đã đếm', width: 80, type: 'qty', bold: true, value: (l) => counted(l) },
      { key: 'state', header: 'Ghi nhận', width: 140, value: (l) => (l.notFound && !(l.sku in local) ? 'Không tìm thấy hàng' : l.sku in local ? 'Chờ gửi' : counted(l) == null ? (biTraLai.has(l.sku) ? 'Đếm lại' : 'Chưa đếm') : 'Đã đếm'),
        render: (l) => (l.notFound && !(l.sku in local) ? <span className="badge badge-warn">Không tìm thấy hàng</span>
          : counted(l) == null ? (biTraLai.has(l.sku) ? <span className="text-bad">Đếm lại</span> : <span className="muted">Chưa đếm</span>) : <span className="badge badge-ok">Đã đếm</span>) },
      ...(mode === 2 ? [{ key: 'photos', header: 'Ảnh', width: 70, type: 'number' as const, value: (l: DemLine) => l.photos || null }] : []),
    ];
    return (
      <>
        <div className="card card-body" style={{ marginBottom: 10 }}>
          <div className="row" style={{ gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={() => onBack()}>‹ Nhiệm vụ của tôi</button>
            <strong className="mono" style={{ fontSize: 16 }}>{t.code}</strong>
            <span className="muted">{t.branchName}{t.warehouseCode ? ` · kho ${t.warehouseCode}` : ''} · {modeText}</span>
            <span>{progress}</span>
            {netBadge}
            <span style={{ flex: 1 }} />
            {outsideBtn}
            {submitBtn}
          </div>
          {t.note && <div className="muted" style={{ marginTop: 4 }}>{t.note}</div>}
          {returnBox}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(340px, 400px) 1fr', gap: 12, alignItems: 'start' }}>
          <div style={{ position: 'sticky', top: 8 }}>
            {msgBox}
            {scanBox}
            {curCard ?? <div className="card card-body muted">Quét / gõ mã ở ô trên hoặc nhấp một dòng ở bảng bên phải để nhập số đếm.</div>}
          </div>
          <div>
            <div className="card">
            <div style={{ padding: '0 10px' }}>{tabs}</div>
            <DataGrid<DemLine> gon rows={shown} columns={columns} rowKey={(l) => l.sku} storageKey={`kk-dem-${mode}`} footerLabel={false}
              onRowClick={(l) => pick(l)}
              emptyText={filter === 'chua' ? 'Đã đếm hết các mặt hàng — bấm Nộp kết quả.' : 'Không có dòng nào.'} maxHeight="calc(100vh - 260px)" />
            </div>
            {outsideList}
          </div>
        </div>
        {dialogs}
      </>
    );
  }

  return (
    <div style={{ maxWidth: 560, margin: '0 auto' }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', margin: '6px 0' }}>
        <button type="button" className="btn btn-sm" onClick={() => onBack()}>‹ Nhiệm vụ</button>
        <strong className="mono">{t.code}</strong>
        {netBadge}
      </div>
      <div className="muted">{t.branchName}{t.warehouseCode ? ` · kho ${t.warehouseCode}` : ''} · {modeText}</div>
      <div style={{ margin: '6px 0' }}>{progress}</div>
      {returnBox}
      {msgBox}
      {scanBox}
      {curCard}
      {tabs}
      {shown.map((l) => (
        <button key={l.sku} type="button" className="card card-body" style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: 6, padding: 10 }} onClick={() => pick(l)}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span><span className="mono">{l.sku}</span> {l.name}</span>
            <strong>{counted(l) == null ? '' : `${qtyText(counted(l))} ${l.baseUnit}`}</strong>
          </div>
          {l.notFound && !(l.sku in local) && <span className="badge badge-warn">Không tìm thấy hàng</span>}
          {counted(l) == null && biTraLai.has(l.sku) && <span className="badge badge-warn">Đếm lại</span>}
        </button>
      ))}
      {outsideList}
      <div className="row" style={{ gap: 8, margin: '12px 0 24px' }}>
        {outsideBtn}
        {submitBtn}
      </div>
      {dialogs}
    </div>
  );
}

/** Quét mã vạch bằng camera: BarcodeDetector của trình duyệt (Chrome Android…); không có thì báo gõ mã. */
function CameraScan({ onClose, onCode }: { onClose: () => void; onCode: (c: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const cb = useRef(onCode);
  cb.current = onCode;
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const Ctor = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => BarcodeDetectorLike }).BarcodeDetector;
    if (!Ctor) { setError('Trình duyệt này chưa quét được mã bằng camera — gõ mã vào ô tìm hoặc dùng máy quét.'); return; }
    let stop = false;
    let stream: MediaStream | null = null;
    let frame = 0;
    const det = new Ctor({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'] });
    const loop = async () => {
      if (stop || !video.current) return;
      try {
        const r = await det.detect(video.current);
        if (r[0]?.rawValue) { cb.current(r[0].rawValue); return; }
      } catch { /* nuot-loi: khung hình chưa sẵn — thử khung sau */ }
      frame = requestAnimationFrame(() => void loop());
    };
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then((s) => {
      stream = s;
      if (video.current) { video.current.srcObject = s; void video.current.play(); frame = requestAnimationFrame(() => void loop()); }
    }).catch(() => setError('Không mở được camera — cho phép trình duyệt dùng camera hoặc gõ mã.'));
    return () => { stop = true; cancelAnimationFrame(frame); stream?.getTracks().forEach((x) => x.stop()); };
  }, []);
  return (
    <Modal title="Quét mã vạch" onClose={onClose} footer={<button type="button" className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full">
      <ErrorBox error={error} />
      {!error && <video ref={video} playsInline muted style={{ width: '100%', borderRadius: 6, background: '#000' }} />}
    </div>
    </Modal>
  );
}

/** Hàng có trên kệ nhưng không thuộc nhiệm vụ — ghi lại để cửa hàng trưởng xem (cần có mạng). */
function OutsideItem({ code, onClose, onDone }: { code: string; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const [barcode, setBarcode] = useState('');
  const [name, setName] = useState('');
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true); setError(null);
    try {
      await api.post(`${M}/dem/${encodeURIComponent(code)}/ngoai`, { clientId: uid(), barcode, name, qty: qty === '' ? null : Number(qty), note, photos, device: device() });
      onDone(`Đã ghi hàng ngoài danh sách ${barcode || name}.`);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title="Hàng ngoài danh sách" onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Thôi</button><button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>Lưu</button></>}>
      <div className="full">
      <ErrorBox error={error} />
      <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', maxWidth: 'none' }}>
        <Field label="Mã vạch"><input className="input" autoFocus value={barcode} onChange={(e) => setBarcode(e.target.value)} /></Field>
        <Field label="Số lượng"><input className="input num" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        <Field label="Mô tả hàng" full><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Ghi chú" full><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
      <label className="btn btn-sm" style={{ marginTop: 10 }}>Chụp ảnh<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => void (async () => { const f = e.target.files?.[0]; if (f) setPhotos([await compressPhoto(f)]); })()} /></label>
      {photos[0] && <img src={photos[0]} alt="Ảnh hàng" style={{ height: 60, marginLeft: 8 }} />}
    </div>
    </Modal>
  );
}
