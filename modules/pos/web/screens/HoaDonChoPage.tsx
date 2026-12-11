/**
 * BH27 Hoá đơn chờ phát hành (phiếu NT-BH-110) — công tắc BH17 "Hoá đơn POS chờ kế toán phát hành". Máy bán không phát hành tại quầy; kế toán
 * xem đơn trong ngày, sửa tự do (dòng / hàng / quà / bill Z / giá / số lượng / người mua — sổ sửa theo, chênh lệch thu thêm / chi trả lại) rồi
 * chọn nhiều đơn bấm Phát hành → website phát hành bằng plugin hoá đơn Viettel và báo kết quả về. Còn đơn chờ của ngày trước → cảnh báo đỏ.
 */
// [2026-12-11 05:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: màn hoá đơn chờ phát hành (đóng góp)
import { useMemo, useState } from 'react';
import { DataGrid, ErrorBox, Field, ItemPicker, Loading, Modal, PageHeader, errorText, useApi, useMutation, useQuery, useQueryClient, type GridColumn } from '@bizcity/ui-kit';
import { Badge, M, RangeLayout, usePage, useRange, vnd } from '../lib';

type Status = 'waiting' | 'issuing' | 'issued' | 'error';
// [2026-12-11 03:27 PM Võ Hoàng] NGHIEM-THU — NT-BH-118: người mua nháp từ máy bán (tên công ty, SĐT), cảnh báo ô thiếu trước khi phát hành (đóng góp)
type Buyer = { name?: string; companyName?: string; taxCode?: string; address?: string; email?: string; phone?: string; noInvoice?: boolean };
type Row = {
  orderId: string; code: string; branchCode: string; businessDate: string; status: Status; kind: 'sale' | 'exchange'; total: number; paidTotal: number;
  editCount: number; invoiceNo: string | null; lookupCode: string | null; error: string | null; createdAt: string | null; issuedAt: string | null;
  customer: { name?: string; phone?: string } | null; buyer: Buyer | null; buyerProblem?: { field: string; message: string } | null; editable?: boolean; orderStatus?: string;
};
type Line = { lineKey: string; sku: string; name: string; unitName: string; unitQty: number; unitPrice: number; amount: number; isGift: boolean };
type Edit = { at: string; byName: string; reason: string; before: { total: number }; after: { total: number }; settle?: { kind: 'collect' | 'refund'; methodCode: string; amount: number; docNo: string } };
type Detail = Row & { lines: Line[]; edits: Edit[]; blocked: string | null };

const STATUS: Record<Status, { label: string; tone: string }> = {
  waiting: { label: 'Chờ phát hành', tone: 'warn' }, issuing: { label: 'Đang phát hành', tone: 'info' }, issued: { label: 'Đã phát hành', tone: 'ok' }, error: { label: 'Lỗi', tone: 'bad' },
};
const FILTER: [string, string][] = [['open', 'Chờ + Lỗi'], ['waiting', 'Chờ phát hành'], ['issuing', 'Đang phát hành'], ['issued', 'Đã phát hành'], ['error', 'Lỗi'], ['any', 'Tất cả']];
const METHODS: [string, string][] = [['TM', 'Tiền mặt'], ['CK', 'Chuyển khoản'], ['POS', 'Quẹt thẻ']];

export function HoaDonChoPage() {
  const api = useApi();
  const qc = useQueryClient();
  const r = useRange({ status: 'open', q: '' });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [cur, setCur] = useState<Row | null>(null);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState('');
  const q = usePage<Row[]>('einvoice-holds', '/einvoice-holds', { ...r.applied });
  const rows = q.data?.data ?? [];
  const late = Number((q.data?.meta as { late?: number } | undefined)?.late ?? 0);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['pos-admin', 'einvoice-holds'] }); void qc.invalidateQueries({ queryKey: ['pos-einvoice-hold'] }); };
  const issue = useMutation({
    mutationFn: (ids: string[]) => api.post<{ orderId: string; code: string; ok: boolean; message?: string }[]>(`${M}/einvoice-holds/issue`, { orderIds: ids }),
    onSuccess: (res) => {
      const bad = res.filter((x) => !x.ok);
      setMsg(`Đã gửi phát hành ${res.length - bad.length} đơn${bad.length ? ` · không gửi được: ${bad.map((x) => `${x.code} (${x.message})`).join('; ')}` : ''}.`);
      setPicked(new Set());
      refresh();
    },
  });
  const issuable = (x: Row) => (x.status === 'waiting' || x.status === 'error') && x.orderStatus === 'completed';
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const cols: GridColumn<Row>[] = useMemo(() => [
    { key: 'pick', header: '', width: 34, value: () => '', render: (x) => <input type="checkbox" title="Chọn để phát hành" disabled={!issuable(x)} checked={picked.has(x.orderId)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(x.orderId)} /> },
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [picked]);
  const filters = (
    <>
      <label className="rp-field" title="Chờ + Lỗi = đơn còn phải phát hành">
        <span>Trạng thái</span>
        <select className="input" value={r.draft.status ?? 'open'} onChange={(e) => r.setDraft({ ...r.draft, status: e.target.value })}>
          {FILTER.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label className="rp-field"><span>Tìm</span><input className="input" placeholder="Mã phiếu, tên / SĐT khách" value={r.draft.q ?? ''} onChange={(e) => r.setDraft({ ...r.draft, q: e.target.value })} /></label>
    </>
  );
  const all = rows.filter(issuable);
  return (
    <>
      <PageHeader helpKey="pos-hoa-don-cho" title="Hoá đơn chờ phát hành" code="BH27"
        subtitle="Đơn máy bán chờ kế toán phát hành hoá đơn (công tắc ở BH17). Xem, sửa nếu sai (sổ sửa theo), chọn đơn rồi bấm Phát hành — website phát hành và báo số hoá đơn về." />
      <RangeLayout r={r} id="pos-hoa-don-cho" more={filters}>
        {late > 0 && (
          <div className="card" style={{ padding: 8, marginBottom: 8, borderColor: 'var(--bad)', color: 'var(--bad)' }} title="Đơn của các ngày trước hôm nay còn Chờ phát hành / Lỗi — hoá đơn phải lập trong ngày bán">
            ⚠ Còn {late} đơn của ngày trước chưa phát hành hoá đơn — chọn kỳ có các ngày đó để phát hành.
          </div>
        )}
        <div className="row" style={{ gap: 8, margin: '4px 0 8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" disabled={!picked.size || issue.isPending} onClick={() => issue.mutate([...picked])}
            title="Gửi các đơn đã chọn sang website phát hành hoá đơn">Phát hành ({picked.size})</button>
          <button type="button" className="btn" disabled={!all.length} onClick={() => setPicked(new Set(all.map((x) => x.orderId)))}>Chọn mọi đơn còn chờ ({all.length})</button>
          <button type="button" className="btn" disabled={!cur} onClick={() => setEditing(true)} title="Xem / sửa đơn đang chọn">Xem / sửa</button>
          {msg && <span className="muted">{msg}</span>}
          {issue.error && <ErrorBox error={errorText(issue.error)} />}
        </div>
        {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
          <DataGrid rows={rows} columns={cols} rowKey={(x) => x.orderId} storageKey="pos.hoa-don-cho" onRowClick={setCur}
            rowClassName={(x) => (x.orderId === cur?.orderId ? 'selected' : '')} emptyText="Không có đơn chờ phát hành trong kỳ" maxHeight="60vh"
            exportName="hoa-don-cho-phat-hanh" exportTitle="Hoá đơn chờ phát hành" />
        )}
      </RangeLayout>
      {cur && editing && <EditDialog orderId={cur.orderId} onClose={() => setEditing(false)} onSaved={(m) => { setMsg(m); refresh(); }} />}
    </>
  );
}

type Draft = { lineKey?: string; sku: string; unitName: string; unitQty: number; unitPrice: number; isGift: boolean; name?: string };

function EditDialog({ orderId, onClose, onSaved }: { orderId: string; onClose: () => void; onSaved: (m: string) => void }) {
  const api = useApi();
  const d = useQuery({ queryKey: ['pos-einvoice-hold', orderId], queryFn: () => api.get<Detail>(`${M}/einvoice-holds/${orderId}`) });
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [lines, setLines] = useState<Draft[] | null>(null);
  const [buyer, setBuyer] = useState<Buyer>({});
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState('TM');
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
        {!edit && <button type="button" className="btn btn-primary" disabled={Boolean(h.blocked)} title={h.blocked ?? 'Sửa dòng / người mua'} onClick={() => setMode('edit')}>Sửa</button>}
        {edit && <button type="button" className="btn btn-primary" disabled={save.isPending || reason.trim().length < 3} onClick={() => save.mutate()}
          title="Sổ sửa theo: chứng từ bán ghi lại; chênh lệch lập phiếu thu thêm / chi trả lại">Lưu</button>}
        <button type="button" className="btn" onClick={onClose}>Đóng</button>
      </div>
    )}>
      <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 8 }}>
        {h.blocked && <div className="muted">{h.blocked}</div>}
        <table className="table">
          <thead><tr>
            <th title="Mã hàng (gõ tìm)">Mặt hàng</th><th title="Đơn vị tính theo bảng giá cửa hàng">ĐVT</th><th title="Số lượng">SL</th>
            <th title="Đơn giá gồm thuế (sau giảm)">Đơn giá</th><th title="Hàng tặng: 0đ, giá vốn vào chi phí khuyến mại">Quà</th><th title="Đơn giá × SL (quà = 0)">Thành tiền</th>{edit && <th />}
          </tr></thead>
          <tbody>
            {work.map((l, i) => (
              <tr key={l.lineKey ?? `n${i}`}>
                <td style={{ minWidth: 220 }}>{edit ? <ItemPicker value={l.sku} onChange={(v) => set(i, { sku: v, name: '' })} /> : `${l.sku} · ${l.name ?? ''}`}</td>
                <td>{edit ? <input className="input" style={{ width: 70 }} value={l.unitName} onChange={(e) => set(i, { unitName: e.target.value })} /> : l.unitName}</td>
                <td>{edit ? <input className="input" type="number" min={0.001} step="any" style={{ width: 70 }} value={l.unitQty} onChange={(e) => set(i, { unitQty: Math.max(0, Number(e.target.value)) })} /> : l.unitQty}</td>
                <td>{edit ? <input className="input" type="number" min={0} style={{ width: 110 }} value={l.unitPrice} disabled={l.isGift} onChange={(e) => set(i, { unitPrice: Math.max(0, Number(e.target.value)) })} /> : vnd(l.unitPrice)}</td>
                <td>{edit ? <input type="checkbox" checked={l.isGift} onChange={(e) => set(i, { isGift: e.target.checked, ...(e.target.checked ? { unitPrice: 0 } : {}) })} /> : (l.isGift ? 'Quà' : '')}</td>
                <td style={{ textAlign: 'right' }}>{vnd(l.isGift ? 0 : l.unitPrice * l.unitQty)}</td>
                {edit && <td><button type="button" className="btn btn-sm" title="Bỏ dòng" onClick={() => setLines(work.filter((_, j) => j !== i))}>✕</button></td>}
              </tr>
            ))}
          </tbody>
        </table>
        {edit && <div><button type="button" className="btn btn-sm" onClick={() => setLines([...work, { sku: '', unitName: work[0]?.unitName ?? '', unitQty: 1, unitPrice: 0, isGift: false }])}>+ Thêm dòng</button></div>}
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
                <input className="input" style={{ width: 260 }} placeholder={h.buyer?.address || 'Địa chỉ'} value={buyer.address ?? ''} onChange={(e) => setBuyer({ ...buyer, address: e.target.value })} />
                <input className="input" placeholder={h.buyer?.email || 'Email nhận hoá đơn'} value={buyer.email ?? ''} onChange={(e) => setBuyer({ ...buyer, email: e.target.value })} />
              </div>
            </Field>
            <Field label="Lý do sửa" hint="Bắt buộc — ghi vào nhật ký sửa của đơn">
              <input className="input" style={{ width: 420 }} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: thu ngân nhập sai giá" />
            </Field>
          </>
        )}
        {save.error && <ErrorBox error={errorText(save.error)} />}
        {h.edits.length > 0 && (
          <div className="card" style={{ padding: 8 }}>
            <b>Nhật ký sửa</b>
            {h.edits.map((e, i) => (
              <div key={i} className="muted">
                {new Date(e.at).toLocaleString('vi-VN')} · {e.byName}: {e.reason} · {vnd(e.before.total)} → {vnd(e.after.total)}
                {e.settle && ` · ${e.settle.kind === 'collect' ? 'thu thêm' : 'trả lại'} ${vnd(e.settle.amount)} (${e.settle.methodCode}, ${e.settle.docNo})`}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
