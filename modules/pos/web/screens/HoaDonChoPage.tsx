/**
 * BH27 Hoá đơn chờ phát hành (phiếu NT-BH-110) — công tắc BH17 "Hoá đơn POS chờ kế toán phát hành". Máy bán không phát hành tại quầy; kế toán
 * xem đơn trong ngày, sửa tự do (dòng / hàng / quà / bill Z / giá / số lượng / người mua — sổ sửa theo, chênh lệch thu thêm / chi trả lại) rồi
 * chọn nhiều đơn bấm Phát hành → website phát hành bằng plugin hoá đơn Viettel và báo kết quả về. Còn đơn chờ của ngày trước → cảnh báo đỏ.
 */
// [2026-12-11 05:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: màn hoá đơn chờ phát hành (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useMemo, useState } from 'react';
// [2026-12-20 10:25 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt C: bảng dòng hoá đơn chờ dùng BangDong của @ketoan/ui-kit (§3i), chữ qua t() (đóng góp)
import { BangDong, DataGrid, ErrorBox, Field, ItemPicker, Loading, Modal, PageHeader, ThanhDanhSach, errorText, useApi, useChonDong, useMutation, useNutBang, useQuery, useQueryClient, useT, type GridColumn } from '@ketoan/ui-kit';
import { Badge, M, kyThang, useLocThanh, usePage, useRange, vnToday, vnd } from '../lib';

type Status = 'waiting' | 'issuing' | 'issued' | 'error';
// [2026-12-11 03:27 PM Võ Hoàng] NGHIEM-THU — NT-BH-118: người mua nháp từ máy bán (tên công ty, SĐT), cảnh báo ô thiếu trước khi phát hành (đóng góp)
type Buyer = { name?: string; companyName?: string; taxCode?: string; address?: string; email?: string; phone?: string; noInvoice?: boolean };
type Row = {
  orderId: string; code: string; branchCode: string; businessDate: string; status: Status; kind: 'sale' | 'exchange'; total: number; paidTotal: number;
  editCount: number; invoiceNo: string | null; lookupCode: string | null; error: string | null; createdAt: string | null; issuedAt: string | null;
  customer: { name?: string; phone?: string } | null; buyer: Buyer | null; buyerProblem?: { field: string; message: string } | null; editable?: boolean; orderStatus?: string;
};
type Line = { lineKey: string; sku: string; name: string; unitName: string; unitQty: number; unitPrice: number; amount: number; isGift: boolean };
type Edit = { at: string; byName: string; reason: string; before: { total: number }; after: { total: number }; settle?: { kind: 'collect' | 'refund'; methodCode: string; amount: number; docNo: string };
  /** [2026-12-17 11:30 AM Võ Hoàng] NT-BH-132: chứng từ điều chỉnh của lần sửa (số mới) và chứng từ trước bị đảo (đóng góp) */
  adjust?: { docNo: string; prevDocNo: string } };
type Detail = Row & { lines: Line[]; edits: Edit[]; blocked: string | null };

const STATUS: Record<Status, { label: string; tone: string }> = {
  waiting: { label: 'Chờ phát hành', tone: 'warn' }, issuing: { label: 'Đang phát hành', tone: 'info' }, issued: { label: 'Đã phát hành', tone: 'ok' }, error: { label: 'Lỗi', tone: 'bad' },
};
const FILTER: [string, string][] = [['open', 'Chờ + Lỗi'], ['waiting', 'Chờ phát hành'], ['issuing', 'Đang phát hành'], ['issued', 'Đã phát hành'], ['error', 'Lỗi'], ['any', 'Tất cả']];
/** Ô lọc của ngăn Bộ lọc và giá trị mặc định (Trạng thái mặc định Chờ + Lỗi). */
const LOC_MAC_DINH = { status: 'open', q: '' };
const METHODS: [string, string][] = [['TM', 'Tiền mặt'], ['CK', 'Chuyển khoản'], ['POS', 'Quẹt thẻ']];

export function HoaDonChoPage() {
  const api = useApi();
  const qc = useQueryClient();
  // [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: kỳ mặc định tháng hiện tại (trước: hôm nay); Trạng thái vào ngăn Bộ lọc; ô tích riêng thành cột ô tích chung (useChonDong) (đóng góp)
  const r = useRange({ ...kyThang(), ...LOC_MAC_DINH });
  const [cur, setCur] = useState<Row | null>(null);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState('');
  const q = usePage<Row[]>('einvoice-holds', '/einvoice-holds', { ...r.applied });
  const rows = q.data?.data ?? [];
  const late = Number((q.data?.meta as { late?: number } | undefined)?.late ?? 0);
  // [2026-12-14 09:25 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: ngày + cửa hàng còn đơn chưa phát hành; bấm ngày → lọc đúng ngày, Chờ + Lỗi (đóng góp)
  const lateDays = ((q.data?.meta as { lateDays?: LateDay[] } | undefined)?.lateDays ?? []);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['pos-admin', 'einvoice-holds'] }); void qc.invalidateQueries({ queryKey: ['pos-einvoice-hold'] }); };
  const issue = useMutation({
    mutationFn: (ids: string[]) => api.post<{ orderId: string; code: string; ok: boolean; message?: string }[]>(`${M}/einvoice-holds/issue`, { orderIds: ids }),
    onSuccess: (res) => {
      const bad = res.filter((x) => !x.ok);
      setMsg(`Đã gửi phát hành ${res.length - bad.length} đơn${bad.length ? ` · không gửi được: ${bad.map((x) => `${x.code} (${x.message})`).join('; ')}` : ''}.`);
      ch.boChon();
      refresh();
    },
  });
  const issuable = (x: Row) => (x.status === 'waiting' || x.status === 'error') && x.orderStatus === 'completed';
  const ch = useChonDong(rows, (x) => x.orderId);
  const phatHanh = ch.daChon.filter(issuable);
  const cols: GridColumn<Row>[] = useMemo(() => [
    { key: 'status', header: 'Trạng thái', width: 120, value: (x) => STATUS[x.status].label, render: (x) => <Badge map={STATUS} value={x.status} /> },
    { key: 'code', header: 'Mã phiếu', type: 'code', width: 130 },
    { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 90 },
    { key: 'businessDate', header: 'Ngày bán', type: 'date', width: 95 },
    { key: 'createdAt', header: 'Lúc bán', type: 'datetime', width: 130 },
    { key: 'customer', header: 'Khách', width: 170, value: (x) => x.buyer?.companyName || x.buyer?.name || x.customer?.name || 'Khách lẻ' },
    { key: 'buyerTax', header: 'MST', type: 'code', width: 120, value: (x) => x.buyer?.taxCode ?? '' },
    { key: 'buyerProblem', header: 'Người mua (nháp)', width: 220, value: (x) => x.buyerProblem?.message ?? (x.buyer ? 'Đủ để phát hành' : ''),
      render: (x) => (x.buyerProblem ? <span className="text-danger" title="Sửa người mua ở hộp Sửa rồi phát hành">⚠ {x.buyerProblem.message}</span> : <span>{x.buyer ? 'Đủ để phát hành' : ''}</span>) },
    { key: 'total', header: 'Tổng tiền', type: 'money', sum: true, width: 115 },
    { key: 'editCount', header: 'Lần sửa', type: 'number', width: 75 },
    { key: 'invoiceNo', header: 'Số hoá đơn', type: 'code', width: 140 },
    { key: 'error', header: 'Lỗi phát hành', width: 220 },
    { key: 'kindLabel', header: 'Loại', width: 90, value: (x) => (x.kind === 'exchange' ? 'Đổi hàng' : 'Bán') },
  ], []);
  // [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: bố cục chung như MH11 (ThanhDanhSach qua ui-kit) — Kỳ / Chi nhánh / Trạng thái trên thanh (lọc ngay), ô Tìm ở ngăn Bộ lọc (đóng góp)
  const t = useLocThanh(r, LOC_MAC_DINH);
  const nb = useNutBang();
  const filters = (
    <>
      <label className="rp-field" title="Chờ + Lỗi = đơn còn phải phát hành">
        <span>Trạng thái</span>
        <select className="input" value={t.bl.nhap.status} onChange={(e) => t.bl.dat('status', e.target.value)}>
          {FILTER.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label className="rp-field"><span>Tìm</span><input className="input" placeholder="Mã phiếu, tên / SĐT khách" value={t.bl.nhap.q} onChange={(e) => t.bl.dat('q', e.target.value)} /></label>
    </>
  );
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const xemSua = (x: Row) => { setCur(x); setEditing(true); };
  const moTre = (from: string, to: string) => { r.go({ from, to, status: 'open' }); ch.boChon(); setCur(null); };
  return (
    <>
      <PageHeader helpKey="pos-hoa-don-cho" title="Hoá đơn chờ phát hành" code="BH27"
        subtitle="Đơn máy bán chờ kế toán phát hành hoá đơn (công tắc ở BH17). Xem, sửa nếu sai (sổ sửa theo), chọn đơn rồi bấm Phát hành — website phát hành và báo số hoá đơn về." />
      <div className="card">
        {/* [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g): Phát hành / Xem – sửa vào thanh "Đã chọn N"; cảnh báo đơn ngày trước thành nút cảnh báo ở `trai` (bấm = xem mọi đơn còn chờ, danh sách ngày ở chú thích) (đóng góp) */}
        <ThanhDanhSach huongDan="pos-hoa-don-cho" lamMoi={refresh} bang={nb} ky={t.ky} chiNhanh={t.chiNhanh} boLoc={t.bl.boLoc(filters)}
          trai={late > 0 ? <NutTre late={late} days={lateDays} onPick={moTre} /> : undefined}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: (
            <>
              <button type="button" className="btn btn-sm" disabled={!phatHanh.length || issue.isPending} onClick={() => issue.mutate(phatHanh.map((x) => x.orderId))}
                title="Gửi các đơn đã chọn còn Chờ phát hành / Lỗi (đơn đã thu tiền) sang website phát hành hoá đơn">Phát hành ({phatHanh.length})</button>
              <button type="button" className="btn btn-sm" disabled={!mot} onClick={() => mot && xemSua(mot)} title="Xem / sửa đơn đã chọn (hoặc bấm đúp dòng)">Xem / sửa</button>
            </>
          ) }} />
        {(msg || issue.error) && (
          <div className="row" style={{ gap: 8, margin: '4px 0 8px', alignItems: 'center', flexWrap: 'wrap' }}>
            {msg && <span className="muted">{msg}</span>}
            {issue.error && <ErrorBox error={errorText(issue.error)} />}
          </div>
        )}
        {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...cols]} rowKey={(x) => x.orderId} storageKey="pos.hoa-don-cho" onRowClick={setCur} onRowDoubleClick={xemSua}
            rowClassName={(x) => (x.orderId === cur?.orderId ? 'selected' : '')} emptyText="Không có đơn chờ phát hành trong kỳ" maxHeight="60vh"
            exportName="hoa-don-cho-phat-hanh" exportTitle="Hoá đơn chờ phát hành" />
        )}
      </div>
      {cur && editing && <EditDialog orderId={cur.orderId} onClose={() => setEditing(false)} onSaved={(m) => { setMsg(m); refresh(); }} />}
    </>
  );
}

type LateDay = { date: string; count: number; branches: { code: string; count: number }[] };
const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/**
 * NT-BH-123: cảnh báo đơn ngày trước còn chờ / lỗi — nút cảnh báo ở `trai` của thanh (§3g). Chú thích ghi từng ngày (cũ nhất trước) + cửa hàng;
 * bấm = từ ngày cũ nhất tới hôm nay, chỉ Chờ + Lỗi nên không lẫn đơn đã phát hành.
 */
// [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: cảnh báo dạng khối (nút từng ngày) thành một nút cảnh báo trên thanh như MH11 "+N hạch toán ngoài kỳ" (đóng góp)
function NutTre({ late, days, onPick }: { late: number; days: LateDay[]; onPick: (from: string, to: string) => void }) {
  const shown = days.slice(0, 10);
  const ds = shown.map((d) => `${dmy(d.date)}: ${d.branches.map((b) => `${b.code} (${b.count})`).join(', ')}`).join('\n');
  return (
    <button type="button" className="btn btn-sm" style={{ color: 'var(--bad)' }} disabled={!days.length} onClick={() => days[0] && onPick(days[0].date, vnToday())}
      title={`Đơn của các ngày trước hôm nay còn Chờ phát hành / Lỗi — hoá đơn phải lập trong ngày bán.${ds ? `\n${ds}` : ''}${days.length > shown.length ? `\n… và ${days.length - shown.length} ngày khác` : ''}${days.length ? `\nBấm để lọc từ ${dmy(days[0]!.date)} tới hôm nay, trạng thái Chờ + Lỗi.` : ''}`}>
      ⚠ {late} đơn ngày trước chưa phát hành
    </button>
  );
}

type Draft = { lineKey?: string; sku: string; unitName: string; unitQty: number; unitPrice: number; isGift: boolean; name?: string };

function EditDialog({ orderId, onClose, onSaved }: { orderId: string; onClose: () => void; onSaved: (m: string) => void }) {
  const { t } = useT();
  const api = useApi();
  const d = useQuery({ queryKey: ['pos-einvoice-hold', orderId], queryFn: () => api.get<Detail>(`${M}/einvoice-holds/${orderId}`) });
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [lines, setLines] = useState<Draft[] | null>(null);
  const [buyer, setBuyer] = useState<Buyer>({});
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState('TM');
  // [2026-12-16 03:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-129: tra MST điền tên công ty + địa chỉ (cùng API tra cứu của danh mục đối tượng) (đóng góp)
  const [tra, setTra] = useState<{ busy: boolean; msg: string }>({ busy: false, msg: '' });
  const traMst = async (mst: string) => {
    const ma = mst.trim();
    if (!ma) return setTra({ busy: false, msg: 'Gõ MST trước rồi bấm Tra MST' });
    setTra({ busy: true, msg: '' });
    try {
      const r = await api.get<{ found: boolean; company: { name: string; address: string; active: boolean | null } | null }>(`/api/v1/partners/tax-lookup/${encodeURIComponent(ma)}`);
      if (!r.found || !r.company) return setTra({ busy: false, msg: `Không tìm thấy doanh nghiệp có MST ${ma}` });
      setBuyer((b) => ({ ...b, taxCode: ma, companyName: r.company!.name, address: r.company!.address }));
      setTra({ busy: false, msg: r.company.active === false ? 'Doanh nghiệp đã ngừng hoạt động — kiểm lại trước khi phát hành' : 'Đã điền tên công ty, địa chỉ theo MST' });
    } catch (e) {
      setTra({ busy: false, msg: errorText(e) });
    }
  };
  const h = d.data;
  const work = lines ?? h?.lines.map((l) => ({ lineKey: l.lineKey, sku: l.sku, unitName: l.unitName, unitQty: l.unitQty, unitPrice: l.unitPrice, isGift: l.isGift, name: l.name })) ?? [];
  const total = work.reduce((t, l) => t + (l.isGift ? 0 : l.unitPrice * l.unitQty), 0); // xem trước — máy chủ tính lại thuế / làm tròn
  const diff = h ? total - h.total : 0;
  const set = (i: number, p: Partial<Draft>) => setLines(work.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const save = useMutation({
    mutationFn: () => api.post<Detail>(`${M}/einvoice-holds/${orderId}/edit`, {
      ...(lines ? { lines: work.map(({ name: _n, ...l }) => l) } : {}),
      ...(Object.values(buyer).some(Boolean) ? { buyer } : {}), reason: reason.trim(), ...(diff !== 0 ? { methodCode: method } : {}),
    }),
    onSuccess: (x) => { onSaved(`Đã sửa đơn ${x.code}: tổng ${vnd(x.total)}.`); onClose(); },
  });
  if (d.isLoading || !h) return <Modal title="Đơn chờ phát hành" onClose={onClose}>{d.error ? <ErrorBox error={errorText(d.error)} /> : <Loading />}</Modal>;
  const edit = mode === 'edit';
  return (
    <Modal title={`${edit ? 'Sửa' : 'Xem'} đơn ${h.code} · ${h.branchCode} · ${STATUS[h.status].label}`} onClose={onClose} footer={(
      <div className="row" style={{ gap: 8 }}>
        {!edit && <button type="button" className="btn btn-primary" disabled={Boolean(h.blocked)} title={h.blocked ?? 'Sửa dòng / người mua'} onClick={() => setMode('edit')}>{t('modal.edit')}</button>}
        {edit && <button type="button" className="btn btn-primary" disabled={save.isPending || reason.trim().length < 3} onClick={() => save.mutate()}
          title="Sổ sửa theo: chứng từ bán ghi lại; chênh lệch lập phiếu thu thêm / chi trả lại">{t('common.save')}</button>}
        <button type="button" className="btn" onClick={onClose}>{t('ui.close')}</button>
      </div>
    )}>
      <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 8 }}>
        {h.blocked && <div className="muted">{h.blocked}</div>}
        <BangDong<Draft> rows={work} rowKey={(l, i) => l.lineKey ?? `n${i}`} rongToiThieu={760}
          cot={[
            { key: 'sku', ten: t('ketoan:item'), title: t('pos:tbl.item_search'), rong: 220, o: (l, i) => (edit ? <ItemPicker value={l.sku} onChange={(v) => set(i, { sku: v, name: '' })} /> : `${l.sku} · ${l.name ?? ''}`) },
            { key: 'unit', ten: t('ketoan:item.unit_short'), title: t('pos:tbl.unit_store'), o: (l, i) => (edit ? <input className="input" style={{ width: 70 }} value={l.unitName} title={t('ketoan:item.unit_short')} onChange={(e) => set(i, { unitName: e.target.value })} /> : l.unitName) },
            { key: 'qty', ten: t('ketoan:item.quantity_short'), title: t('ketoan:item.quantity'), so: true, o: (l, i) => (edit ? <input className="input num" type="number" min={0.001} step="any" style={{ width: 70 }} value={l.unitQty} title={t('ketoan:item.quantity')} onChange={(e) => set(i, { unitQty: Math.max(0, Number(e.target.value)) })} /> : l.unitQty) },
            { key: 'price', ten: t('ketoan:amount.unit_price'), title: t('pos:tbl.price_incl'), so: true, o: (l, i) => (edit
              ? <input className="input num" type="number" min={0} style={{ width: 110 }} value={l.unitPrice} disabled={l.isGift} title={l.isGift ? t('pos:tbl.gift_zero') : t('pos:tbl.price_incl')} onChange={(e) => set(i, { unitPrice: Math.max(0, Number(e.target.value)) })} />
              : vnd(l.unitPrice)) },
            { key: 'gift', ten: t('ketoan:trade.gift'), title: t('pos:tbl.gift_tip'), o: (l, i) => (edit
              ? <input type="checkbox" checked={l.isGift} title={t('pos:tbl.gift_tip')} aria-label={t('ketoan:trade.gift')} onChange={(e) => set(i, { isGift: e.target.checked, ...(e.target.checked ? { unitPrice: 0 } : {}) })} />
              : (l.isGift ? t('ketoan:trade.gift') : '')) },
            { key: 'amount', ten: t('ketoan:amount.line'), title: t('pos:tbl.amount_tip'), so: true, o: (l) => vnd(l.isGift ? 0 : l.unitPrice * l.unitQty) },
            { key: 'bo', ten: '', title: t('ketoan:action.remove_line'), an: !edit, rong: 36, o: (_l, i) => (
              <button type="button" className="btn btn-sm" title={t('ketoan:action.remove_line')} onClick={() => setLines(work.filter((_, j) => j !== i))}>✕</button>
            ) },
          ]} />
        {edit && <div><button type="button" className="btn btn-sm" title={t('pos:tbl.add_item_line')} onClick={() => setLines([...work, { sku: '', unitName: work[0]?.unitName ?? '', unitQty: 1, unitPrice: 0, isGift: false }])}>+ {t('ketoan:action.add_line')}</button></div>}
        <div title="Tổng gồm thuế; chênh lệch so với tổng hiện tại của đơn">
          Tổng: <b>{vnd(total)}</b>{diff !== 0 && <> · chênh <b style={{ color: diff > 0 ? 'var(--ok)' : 'var(--bad)' }}>{diff > 0 ? '+' : ''}{vnd(diff)}</b> ({diff > 0 ? 'thu thêm của khách' : 'trả lại khách'})</>}
        </div>
        {edit && (
          <>
            {diff !== 0 && (
              <Field label={diff > 0 ? 'Thu thêm bằng' : 'Trả lại khách bằng'} hint="Lập phiếu thu / chi phần chênh, ngày hôm nay">
                <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              </Field>
            )}
            <Field label="Người mua trên hoá đơn" hint="Ô để trống giữ theo nháp máy bán (khách lẻ: Người mua không lấy hoá đơn); ô gõ mới đè lên nháp">
              {h.buyerProblem && <p className="text-danger" style={{ margin: '0 0 6px' }}>⚠ {h.buyerProblem.message}</p>}
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <input className="input" placeholder={h.buyer?.name || h.customer?.name || 'Tên người mua'} value={buyer.name ?? ''} onChange={(e) => setBuyer({ ...buyer, name: e.target.value })} />
                <input className="input" style={{ width: 240 }} placeholder={h.buyer?.companyName || 'Tên công ty'} value={buyer.companyName ?? ''} onChange={(e) => setBuyer({ ...buyer, companyName: e.target.value })} />
                <input className="input" style={{ width: 130 }} placeholder={h.buyer?.taxCode || 'MST'} value={buyer.taxCode ?? ''} onChange={(e) => setBuyer({ ...buyer, taxCode: e.target.value })} />
                <button type="button" className="btn btn-sm" disabled={tra.busy} title={tra.busy ? 'Đang tra cứu MST' : 'Tra doanh nghiệp theo MST, điền tên công ty và địa chỉ'}
                  onClick={() => void traMst(buyer.taxCode ?? h.buyer?.taxCode ?? '')}>{tra.busy ? 'Đang tra…' : 'Tra MST'}</button>
                <input className="input" style={{ width: 260 }} placeholder={h.buyer?.address || 'Địa chỉ'} value={buyer.address ?? ''} onChange={(e) => setBuyer({ ...buyer, address: e.target.value })} />
                <input className="input" placeholder={h.buyer?.email || 'Email nhận hoá đơn'} value={buyer.email ?? ''} onChange={(e) => setBuyer({ ...buyer, email: e.target.value })} />
                <input className="input" style={{ width: 140 }} placeholder={h.buyer?.phone || h.customer?.phone || 'Số điện thoại'} value={buyer.phone ?? ''} onChange={(e) => setBuyer({ ...buyer, phone: e.target.value })} />
              </div>
              {tra.msg && <p className="muted" style={{ margin: '6px 0 0' }}>{tra.msg}</p>}
            </Field>
            <Field label="Lý do sửa" hint="Bắt buộc — ghi vào nhật ký sửa của đơn">
              <input className="input" style={{ width: 420 }} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: thu ngân nhập sai giá" />
            </Field>
          </>
        )}
        {save.error && <ErrorBox error={errorText(save.error)} />}
        {h.edits.length > 0 && (
          <div className="card" style={{ padding: 8 }}>
            <b>Lịch sử điều chỉnh</b>
            {h.edits.map((e, i) => (
              <div key={i} className="muted">
                {new Date(e.at).toLocaleString('vi-VN')} · {e.byName}: {e.reason} · {vnd(e.before.total)} → {vnd(e.after.total)}
                {e.adjust && <> · chứng từ điều chỉnh <b>{e.adjust.docNo}</b> (đảo {e.adjust.prevDocNo})</>}
                {e.settle && ` · ${e.settle.kind === 'collect' ? 'thu thêm' : 'trả lại'} ${vnd(e.settle.amount)} (${e.settle.methodCode}, ${e.settle.docNo})`}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
