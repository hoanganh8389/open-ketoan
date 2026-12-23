/**
 * BH30 Đơn online (phiếu NT-BH-134, Hoàng chốt 21/12) — kế toán xem đơn online của MỌI cửa hàng (máy bán chỉ thấy cửa hàng mình), đếm theo
 * trạng thái, mở chi tiết, đối chiếu danh sách mã bên bot gửi về. Chỉ xem: đổi trạng thái / huỷ / hoàn tất vẫn ở máy bán.
 * API: GET /online-orders/browse (branchCodes do lõi ép theo phạm vi chi nhánh), GET /online-orders/browse/:id, POST /online-orders/reconcile.
 */
// [2026-12-21 05:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-134: màn BH30 Đơn online ở kế toán (đóng góp)
import { useState } from 'react';
import {
  DataGrid, ErrorBox, Field, Loading, Modal, Money, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useChonDong, useMutation, useNutBang, useQuery, useT, type GridColumn,
} from '@ketoan/ui-kit';
import { M, vnToday } from '../lib';

const STATUSES = ['new', 'confirmed', 'shipping', 'done', 'cancelled'] as const;
type Status = (typeof STATUSES)[number];
type Filter = 'any' | 'open' | Status;

type Line = { sku: string; name: string; unitName: string; qty: number; price: number };
type Order = {
  id: string; code: string; branchCode: string; source: string; externalRef: string | null; customerName: string; phone: string; address: string; note: string;
  shipFee: number; lines: Line[]; status: Status; cancelKind: 'customer' | 'bom' | 'shop' | null; cancelReason: string | null; orderCode: string | null;
  createdAt: string; createdByName: string | null; appointmentAt: string | null; openRequests: number; openComplaints: number; itemCount: number; goodsTotal: number;
  paymentNotice: { amount?: number; transactionRef?: string } | null;
};
type Meta = { total: number; listed: number; byStatus: Record<Status, number>; byBranch: Record<string, number>; sources: string[]; size: number };
type Detail = Order & {
  events: { id: number; kind: string; side: string; actorName: string | null; at: string }[];
  messages: { id: string; sender: string; text: string; file?: { fileName: string | null } }[];
  complaints: { id: string; kind: string; content: string; status: string }[];
  requests: { id: string; kind: string; status: string }[];
};
type Rec = {
  items: { ref: string; found: boolean; outOfScope?: boolean; code?: string; branchCode?: string; status?: Status; createdAt?: string }[];
  summary: { asked: number; found: number; missing: string[]; byBranch: Record<string, number> };
};

type Loc = { status: Filter; source: string; q: string };
const LOC0: Loc = { status: 'any', source: '', q: '' };

export function DonOnlinePage() {
  const { t } = useT();
  const api = useApi();
  const today = vnToday();
  const [ky, setKy] = useState({ from: today, to: today });
  const [branches, setBranches] = useState('');
  const [loc, setLoc] = useState<Loc>(LOC0);
  const [cur, setCur] = useState<Order | null>(null);
  const [doiChieu, setDoiChieu] = useState(false);
  const nb = useNutBang();
  const bl = useBoLoc<Loc>(loc, setLoc, LOC0);
  const qs = new URLSearchParams({ from: ky.from, to: ky.to, status: loc.status, ...(branches ? { branchCodes: branches } : {}), ...(loc.source ? { source: loc.source } : {}), ...(loc.q ? { q: loc.q } : {}) });
  const q = useQuery({
    queryKey: ['pos-online-browse', qs.toString()],
    queryFn: () => api.getPage<Order[]>(`${M}/online-orders/browse?${qs}`),
  });
  const rows = (q.data?.data ?? []) as Order[];
  const ch = useChonDong(rows, (o) => o.id);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const meta = q.data?.meta as Meta | undefined;
  const st = (s: Filter) => t(`pos:ol.st_${s}`);
  const cols: GridColumn<Order>[] = [
    { key: 'code', header: t('pos:ol.c_code'), type: 'code', width: 120 },
    { key: 'createdAt', header: t('pos:ol.c_created'), type: 'datetime', width: 135 },
    { key: 'branchCode', header: t('pos:ol.c_branch'), type: 'code', width: 90 },
    { key: 'source', header: t('pos:ol.c_source'), type: 'code', width: 80 },
    { key: 'externalRef', header: t('pos:ol.c_ext'), type: 'code', width: 120 },
    { key: 'customerName', header: t('pos:ol.c_customer'), width: 150 },
    { key: 'phone', header: t('pos:ol.c_phone'), type: 'code', width: 105 },
    { key: 'itemCount', header: t('pos:ol.c_items'), type: 'number', width: 70 },
    { key: 'goodsTotal', header: t('pos:ol.c_goods'), title: t('pos:ol.c_goods_tip'), type: 'money', width: 105 },
    { key: 'shipFee', header: t('pos:ol.c_ship'), type: 'money', width: 85 },
    { key: 'status', header: t('pos:ol.c_status'), width: 100, value: (o) => st(o.status) },
    { key: 'appointmentAt', header: t('pos:ol.c_appt'), type: 'datetime', width: 135 },
    { key: 'orderCode', header: t('pos:ol.c_order'), title: t('pos:ol.c_order_tip'), type: 'code', width: 120 },
    { key: 'attention', header: t('pos:ol.c_attention'), title: t('pos:ol.c_attention_tip'), type: 'number', width: 80, value: (o) => o.openRequests + o.openComplaints },
    { key: 'cancelReason', header: t('pos:ol.c_cancel'), width: 180, value: (o) => (o.cancelKind ? `${t(`pos:ol.ck_${o.cancelKind}`)} — ${o.cancelReason ?? ''}` : '') },
  ];
  const dem = (s: Filter) => (!meta ? 0 : s === 'any' ? meta.total : s === 'open' ? meta.byStatus.new + meta.byStatus.confirmed + meta.byStatus.shipping : meta.byStatus[s]);
  return (
    <>
      <PageHeader helpKey="pos-don-online" title={t('pos:menu.don_online')} code="BH30" subtitle={t('pos:ol.subtitle')} />
      <div className="card">
        <ThanhDanhSach huongDan="pos-don-online" lamMoi={() => void q.refetch()} bang={nb}
          ky={{ from: ky.from, to: ky.to, onChange: (from, to) => setKy({ from, to }) }}
          chiNhanh={{ value: branches, onChange: setBranches }}
          thaoTac={[{ id: 'doi-chieu', label: t('pos:ol.reconcile'), title: t('pos:ol.reconcile_tip'), run: () => setDoiChieu(true) }]}
          boLoc={bl.boLoc(<>
            <label className="rp-field"><span>{t('pos:ol.f_status')}</span>
              <select className="input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value as Filter)}>
                {(['any', 'open', ...STATUSES] as Filter[]).map((s) => <option key={s} value={s}>{st(s)}</option>)}
              </select>
            </label>
            <label className="rp-field"><span>{t('pos:ol.f_source')}</span>
              <select className="input" value={bl.nhap.source} onChange={(e) => bl.dat('source', e.target.value)}>
                <option value="">{t('pos:ol.f_source_all')}</option>
                {[...new Set([...(meta?.sources ?? []), bl.nhap.source].filter(Boolean))].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label className="rp-field" title={t('pos:ol.f_q_tip')}><span>{t('pos:ol.f_q')}</span>
              <input className="input" value={bl.nhap.q} maxLength={100} placeholder={t('pos:ol.f_q_tip')} onChange={(e) => bl.dat('q', e.target.value)} />
            </label>
          </>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: (
            <button type="button" className="btn btn-sm" disabled={!mot} title={t('pos:ol.view_tip')} onClick={() => mot && setCur(mot)}>{t('pos:ol.view')}</button>
          ) }} />
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', margin: '6px 0' }}>
          {(['any', 'open', ...STATUSES] as Filter[]).map((s) => (
            <button key={s} type="button" className={`btn btn-sm${loc.status === s ? ' btn-primary' : ''}`} title={t('pos:ol.count_tip')} onClick={() => setLoc({ ...loc, status: s })}>
              {st(s)} <b>{dem(s)}</b>
            </button>
          ))}
        </div>
        {q.error ? <ErrorBox error={errorText(q.error)} /> : null}
        {meta && meta.listed > rows.length ? <div className="alert alert-warn">{t('pos:ol.more', { shown: rows.length, total: meta.listed })}</div> : null}
        {q.isLoading ? <Loading /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...cols]} rowKey={(o) => o.id} storageKey="pos.don-online"
            onRowDoubleClick={setCur} emptyText={t('pos:ol.empty')} />
        )}
      </div>
      {cur && <ChiTiet id={cur.id} onClose={() => setCur(null)} />}
      {doiChieu && <DoiChieu onClose={() => setDoiChieu(false)} />}
    </>
  );
}

function ChiTiet({ id, onClose }: { id: string; onClose: () => void }) {
  const { t } = useT();
  const api = useApi();
  const q = useQuery({ queryKey: ['pos-online-view', id], queryFn: () => api.get<Detail>(`${M}/online-orders/browse/${encodeURIComponent(id)}`) });
  const d = q.data;
  return (
    <Modal wide title={t('pos:ol.d_title', { code: d?.code ?? '' })} onClose={onClose}>
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : d ? (
        <div style={{ display: 'grid', gap: 12, width: '100%', minWidth: 'min(1100px, 80vw)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
            <Field label={t('pos:ol.c_status')}><b>{t(`pos:ol.st_${d.status}`)}</b></Field>
            <Field label={t('pos:ol.c_branch')}>{d.branchCode}</Field>
            <Field label={t('pos:ol.c_source')}>{d.source}{d.externalRef ? ` · ${d.externalRef}` : ''}</Field>
            <Field label={t('pos:ol.c_customer')}>{d.customerName} · {d.phone}</Field>
            <Field label={t('pos:ol.d_address')}>{d.address}</Field>
            <Field label={t('pos:ol.d_note')}>{d.note}</Field>
            <Field label={t('pos:ol.c_goods')}><Money value={d.goodsTotal} bold /></Field>
            <Field label={t('pos:ol.c_ship')}><Money value={d.shipFee} /></Field>
            <Field label={t('pos:ol.d_payment')}>{d.paymentNotice?.amount ? <Money value={d.paymentNotice.amount} /> : t('pos:ol.d_payment_none')}{d.paymentNotice?.transactionRef ? ` · ${d.paymentNotice.transactionRef}` : ''}</Field>
            <Field label={t('pos:ol.c_order')}>{d.orderCode ?? ''}</Field>
            <Field label={t('pos:ol.d_created_by')}>{d.createdByName ?? ''}</Field>
          </div>
          {d.cancelKind ? <div className="alert alert-warn">{t('pos:ol.d_cancel', { kind: t(`pos:ol.ck_${d.cancelKind}`), reason: d.cancelReason ?? '' })}</div> : null}
          <Field label={t('pos:ol.d_lines')}>
            <DataGrid gon rows={d.lines.map((l, i) => ({ ...l, i, amount: Number(l.qty) * Number(l.price ?? 0) }))} rowKey={(l) => String(l.i)} storageKey="pos.don-online.dong" footerLabel={false} columns={[
              { key: 'sku', header: t('pos:ol.d_sku'), type: 'code', width: 110 },
              { key: 'name', header: t('pos:ol.d_name'), width: 240 },
              { key: 'unitName', header: t('pos:ol.d_unit'), width: 70 },
              { key: 'qty', header: t('pos:ol.d_qty'), type: 'qty', width: 70 },
              { key: 'price', header: t('pos:ol.d_price'), type: 'money', width: 100 },
              { key: 'amount', header: t('pos:ol.d_amount'), type: 'money', width: 110 },
            ]} />
          </Field>
          <Field label={t('pos:ol.d_events')}>
            <DataGrid gon rows={d.events} rowKey={(e) => String(e.id)} storageKey="pos.don-online.nhat-ky" footerLabel={false} columns={[
              { key: 'at', header: t('pos:ol.d_ev_at'), type: 'datetime', width: 140 },
              { key: 'kind', header: t('pos:ol.d_ev_kind'), type: 'code', width: 150 },
              { key: 'side', header: t('pos:ol.d_ev_side'), type: 'code', width: 80 },
              { key: 'actorName', header: t('pos:ol.d_ev_actor'), width: 160 },
            ]} />
          </Field>
          {d.messages.length ? (
            <Field label={t('pos:ol.d_messages', { n: d.messages.length })}>
              <div style={{ display: 'grid', gap: 4, maxHeight: 220, overflow: 'auto' }}>
                {d.messages.map((m) => <div key={m.id}><b>{m.sender}</b>: {m.text}{m.file ? ` ${t('pos:ol.d_msg_file', { name: m.file.fileName ?? '' })}` : ''}</div>)}
              </div>
            </Field>
          ) : null}
          {d.complaints.length ? <Field label={t('pos:ol.d_complaints', { n: d.complaints.length })}>{d.complaints.map((c) => <div key={c.id}>{c.kind} · {c.status} · {c.content}</div>)}</Field> : null}
          {d.requests.length ? <Field label={t('pos:ol.d_requests', { n: d.requests.length })}>{d.requests.map((r) => <div key={r.id}>{r.kind} · {r.status}</div>)}</Field> : null}
        </div>
      ) : null}
    </Modal>
  );
}

function DoiChieu({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const api = useApi();
  const [text, setText] = useState('');
  const refs = [...new Set(text.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))];
  const run = useMutation({ mutationFn: () => api.post<Rec>(`${M}/online-orders/reconcile`, { refs }) });
  const r = run.data;
  const cot: GridColumn<Rec['items'][number]>[] = [
    { key: 'ref', header: t('pos:ol.rc_ref'), type: 'code', width: 140 },
    { key: 'found', header: t('pos:ol.rc_found'), width: 150, value: (i) => (!i.found ? t('pos:ol.rc_no') : i.outOfScope ? t('pos:ol.rc_out') : t('pos:ol.rc_yes')),
      render: (i) => <b style={{ color: i.found ? undefined : 'var(--bad)' }}>{!i.found ? t('pos:ol.rc_no') : i.outOfScope ? t('pos:ol.rc_out') : t('pos:ol.rc_yes')}</b> },
    { key: 'code', header: t('pos:ol.c_code'), type: 'code', width: 120 },
    { key: 'branchCode', header: t('pos:ol.c_branch'), type: 'code', width: 90 },
    { key: 'status', header: t('pos:ol.c_status'), width: 110, value: (i) => (i.status ? t(`pos:ol.st_${i.status}`) : '') },
    { key: 'createdAt', header: t('pos:ol.c_created'), type: 'datetime', width: 135 },
  ];
  return (
    <Modal wide title={t('pos:ol.reconcile')} onClose={onClose}>
      <div style={{ display: 'grid', gap: 8, width: '100%', minWidth: 'min(1000px, 80vw)' }}>
        <div className="muted">{t('pos:ol.rc_hint')}</div>
        <textarea className="input" rows={6} value={text} onChange={(e) => setText(e.target.value)} aria-label={t('pos:ol.rc_ref')} />
        <div><button type="button" className="btn btn-primary" disabled={!refs.length || refs.length > 500 || run.isPending} onClick={() => run.mutate()}>{t('pos:ol.rc_run')} ({refs.length})</button></div>
        {run.error ? <ErrorBox error={errorText(run.error)} /> : null}
        {r ? (
          <>
            <div><b>{t('pos:ol.rc_sum', { found: r.summary.found, asked: r.summary.asked })}</b></div>
            {Object.keys(r.summary.byBranch).length ? <div>{t('pos:ol.rc_by_branch', { list: Object.entries(r.summary.byBranch).map(([b, n]) => `${b}: ${n}`).join(' · ') })}</div> : null}
            {r.summary.missing.length ? <div className="alert alert-warn">{t('pos:ol.rc_missing', { n: r.summary.missing.length, list: r.summary.missing.join(', ') })}</div> : null}
            <DataGrid gon rows={r.items} rowKey={(i) => i.ref} columns={cot} storageKey="pos.don-online.doi-chieu" />
          </>
        ) : null}
      </div>
    </Modal>
  );
}
