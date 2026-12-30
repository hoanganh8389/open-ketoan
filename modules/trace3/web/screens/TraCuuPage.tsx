/** KHO19 Tra cứu nguồn gốc (NT-KHO-019) — quét một VnUid; danh sách VnUid; mọi phiếu của một lô (thu hồi); nơi cần đối chiếu. Khuôn MH11 (BIZCITY-EXTENSION §3g). */
// [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: màn tra cứu nguồn gốc (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Field, ItemPicker, PageHeader, ThanhDanhSach, TheDanhSach, errorText, useApi, useBoLoc, useCan, useKhoaQuyen, useChonDong, useNutBang, useQuery, useQueryClient, useT, type GridColumn } from '@ketoan/ui-kit';
import { M, P_CANCEL, P_CREATE, labelOf, type LotTrace, type Mismatch, type Status, type Uid } from '../lib';
import { ChiTietUid } from './ChiTietUid';
import { HopLyDo, InTem } from './hop-thoai';

type Tab = 'uid' | 'lot' | 'reconcile';
type LotDoc = LotTrace['docs'][number];
const STATUSES: Status[] = ['in_stock', 'out', 'opened', 'cancelled'];

function DanhSachUid({ onOpen }: { onOpen: (code: string) => void }) {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 09:38 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const { t } = useT();
  const [branches, setBranches] = useState('');
  const [f, setF] = useState({ q: '', status: '' as Status | '' });
  const [print, setPrint] = useState<Uid[] | null>(null);
  const [cancel, setCancel] = useState<string[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const list = useQuery({ queryKey: ['trace3', 'uid-ds', branches, f], queryFn: () => api.get<{ total: number; items: Uid[] }>(`${M}/uid`, { branchCodes: branches || undefined, q: f.q || undefined, status: f.status || undefined }) });
  const rows = list.data?.items ?? [], total = list.data?.total ?? 0;
  const nb = useNutBang();
  const ch = useChonDong(rows, (r) => r.code);
  const bl = useBoLoc(f, (v) => setF({ ...v, q: v.q.trim() }), { q: '', status: '' as Status | '' });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['trace3'] });
  const columns: GridColumn<Uid>[] = [
    { key: 'code', header: t('trace3:col.uid'), type: 'code', width: 150 },
    { key: 'status', header: t('trace3:col.status'), width: 100, value: (r) => labelOf(t, 'status', r.status) },
    { key: 'sku', header: t('trace3:col.sku'), type: 'code', width: 110 },
    { key: 'itemName', header: t('trace3:col.item'), width: 220 },
    { key: 'lotNo', header: t('trace3:col.lot'), type: 'code', width: 110 },
    { key: 'expDate', header: t('trace3:col.exp'), type: 'date', width: 95 },
    { key: 'unit', header: t('trace3:col.unit'), width: 90 },
    { key: 'ratio', header: t('trace3:col.ratio'), type: 'qty', width: 100 },
    { key: 'remaining', header: t('trace3:col.remaining'), type: 'qty', width: 90 },
    { key: 'branchCode', header: t('trace3:col.branch'), type: 'code', width: 90 },
    { key: 'warehouseCode', header: t('trace3:col.warehouse'), type: 'code', width: 90 },
    { key: 'receiptDocNo', header: t('trace3:col.receipt'), type: 'code', width: 130 },
    { key: 'supplierName', header: t('trace3:col.supplier'), width: 170 },
    { key: 'doc', header: t('trace3:col.last_doc'), type: 'code', width: 130, value: (r) => r.doc?.docNo ?? '' },
    { key: 'partner', header: t('trace3:col.partner'), width: 170, value: (r) => r.doc?.partnerName ?? '' },
    { key: 'printCount', header: t('trace3:col.prints'), type: 'qty', width: 80 },
    { key: 'createdAt', header: t('trace3:col.created_at'), type: 'datetime', width: 130 },
  ];
  return (
    <>
      <ErrorBox error={list.error ? errorText(list.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <ThanhDanhSach huongDan="trace3" lamMoi={() => void list.refetch()} bang={nb} chiNhanh={{ value: branches, onChange: setBranches }}
        trai={total > rows.length ? <span className="muted">{t('trace3:lookup.more', { n: rows.length, total })}</span> : undefined}
        boLoc={bl.boLoc(<>
          <label>{t('trace3:filter.search')} <input className="input" value={bl.nhap.q} placeholder={t('trace3:filter.search_uid')} onChange={(e) => bl.dat('q', e.target.value)} /></label>
          <label>{t('trace3:col.status')} <select className="input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value as Status | '')}>
            <option value="">{t('trace3:filter.all')}</option>
            {STATUSES.map((s) => <option key={s} value={s}>{labelOf(t, 'status', s)}</option>)}
          </select></label>
        </>)}
        chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
          <button type="button" className="btn btn-sm" disabled={ch.so !== 1} onClick={() => onOpen(ch.daChon[0]!.code)}>{t('trace3:action.detail')}</button>
          <button title={khoa(P_CREATE)} disabled={!!khoa(P_CREATE)} type="button" className="btn btn-sm" onClick={() => setPrint(ch.daChon)}>{t('trace3:action.print')}</button>
          <button type="button" className="btn btn-sm" disabled={(ch.daChon.some((u) => u.status !== 'in_stock' && u.status !== 'opened')) || !!khoa(P_CANCEL)} title={khoa(P_CANCEL) ?? (t('trace3:cancel.only_in_stock'))} onClick={() => setCancel(ch.daChon.map((u) => u.code))}>{t('trace3:action.cancel_uid')}</button>
        </> }} />
      <DataGrid<Uid> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...columns]} rowKey={(r) => r.code} storageKey="trace3-uid" exportName="trace3-uid" emptyText={t('trace3:lookup.empty_uid')} onRowDoubleClick={(r) => onOpen(r.code)} />
      {print && <InTem uids={print} onClose={() => setPrint(null)} onDone={(m) => { setNotice(m); refresh(); }} />}
      {cancel && <HopLyDo title={t('trace3:cancel.title', { n: cancel.length })} warn={t('trace3:cancel.warn')} label={t('trace3:cancel.reason')} min={3} submit={t('trace3:action.cancel_uid')} danger onClose={() => setCancel(null)}
        run={async (reason) => { await api.post(`${M}/uid/huy`, { codes: cancel, reason }); setNotice(t('trace3:cancel.done', { n: cancel.length })); ch.boChon(); refresh(); }} />}
    </>
  );
}

function TraLo({ value, onChange }: { value: { sku: string; lotNo: string }; onChange: (v: { sku: string; lotNo: string }) => void }) {
  const api = useApi();
  const { t } = useT();
  const nb = useNutBang();
  const [draft, setDraft] = useState(value);
  const ready = !!value.sku && !!value.lotNo;
  const q = useQuery({ queryKey: ['trace3', 'lo', value], enabled: ready, queryFn: () => api.get<LotTrace>(`${M}/lo/${encodeURIComponent(value.sku)}/${encodeURIComponent(value.lotNo)}`) });
  const columns: GridColumn<LotDoc>[] = [
    { key: 'docDate', header: t('trace3:col.date'), type: 'date', width: 95 },
    { key: 'docNo', header: t('trace3:col.doc_no'), type: 'code', width: 150 },
    { key: 'docType', header: t('trace3:col.doc_type'), width: 130, value: (r) => labelOf(t, 'doc', r.docType) },
    { key: 'partnerName', header: t('trace3:col.partner'), width: 240 },
    { key: 'branchCode', header: t('trace3:col.branch'), type: 'code', width: 100 },
    { key: 'in', header: t('trace3:col.in_qty'), type: 'qty', width: 100, sum: true, value: (r) => (r.qty > 0 ? r.qty : null) },
    { key: 'outQty', header: t('trace3:col.out_qty'), type: 'qty', width: 100, sum: true, value: (r) => (r.qty < 0 ? -r.qty : null) },
    { key: 'moved', header: t('trace3:col.moved_qty'), type: 'qty', width: 110, value: (r) => r.movedQty },
    { key: 'uids', header: t('trace3:col.scanned'), type: 'qty', width: 110, sum: true },
  ];
  return (
    <>
      <form style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 2fr) minmax(140px, 1fr) auto', gap: 12, alignItems: 'end', padding: 12 }} onSubmit={(e) => { e.preventDefault(); onChange({ sku: draft.sku, lotNo: draft.lotNo.trim() }); }}>
        <Field label={t('trace3:col.sku')}><ItemPicker value={draft.sku} onChange={(sku) => setDraft((d) => ({ ...d, sku }))} placeholder={t('trace3:create.item_hint')} /></Field>
        <Field label={t('trace3:col.lot')}><input className="input" value={draft.lotNo} onChange={(e) => setDraft((d) => ({ ...d, lotNo: e.target.value }))} /></Field>
        <button type="submit" className="btn btn-primary" disabled={!draft.sku || !draft.lotNo.trim()}>{t('trace3:action.search')}</button>
      </form>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      <ThanhDanhSach huongDan="trace3" bang={nb} {...(ready ? { lamMoi: () => void q.refetch() } : {})}
        trai={<span className="muted">{q.data ? t('trace3:lookup.lot_summary', { item: q.data.itemName, lot: q.data.lotNo, docs: q.data.docs.length, uids: q.data.uids }) : t('trace3:lookup.lot_need')}</span>} />
      <DataGrid<LotDoc> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={ready ? q.data?.docs ?? [] : []} columns={columns} rowKey={(r) => r.docKey} storageKey="trace3-lo" exportName="trace3-thu-hoi-lo" emptyText={ready ? t('trace3:lookup.lot_none') : t('trace3:lookup.lot_need')} />
    </>
  );
}

function DoiChieu() {
  const api = useApi();
  const { t } = useT();
  const nb = useNutBang();
  const [branches, setBranches] = useState('');
  const q = useQuery({ queryKey: ['trace3', 'doi-chieu', branches], queryFn: () => api.get<{ items: Mismatch[] }>(`${M}/doi-chieu`, { branchCodes: branches || undefined }) });
  const rows = q.data?.items ?? [];
  const columns: GridColumn<Mismatch>[] = [
    { key: 'level', header: t('trace3:col.level'), width: 100, value: (r) => labelOf(t, 'level', r.level) },
    { key: 'branchCode', header: t('trace3:col.branch'), type: 'code', width: 90 },
    { key: 'warehouseCode', header: t('trace3:col.warehouse'), type: 'code', width: 90 },
    { key: 'sku', header: t('trace3:col.sku'), type: 'code', width: 110 },
    { key: 'itemName', header: t('trace3:col.item'), width: 220 },
    { key: 'lotNo', header: t('trace3:col.lot'), type: 'code', width: 110 },
    { key: 'expDate', header: t('trace3:col.exp'), type: 'date', width: 95 },
    { key: 'stock', header: t('trace3:col.stock'), type: 'qty', width: 90 },
    { key: 'tagged', header: t('trace3:col.tagged'), type: 'qty', width: 100 },
    { key: 'excess', header: t('trace3:col.excess'), type: 'qty', width: 90, bold: true },
    { key: 'baseUnit', header: t('trace3:col.base_unit'), width: 80 },
    { key: 'uids', header: t('trace3:col.count'), type: 'qty', width: 80 },
  ];
  return (
    <>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {/* [2026-12-30 08:35 AM Nguyễn Văn Thủy] VFER-D1 — bỏ dải nhắc thuần (gây nhiễu), chỉ giữ báo lỗi / khoá / việc làm ngay (đóng góp) */}
      <ThanhDanhSach huongDan="trace3" lamMoi={() => void q.refetch()} bang={nb} chiNhanh={{ value: branches, onChange: setBranches }} />
      <DataGrid<Mismatch> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={columns} rowKey={(r) => [r.level, r.branchCode, r.warehouseCode, r.sku, r.lotNo, r.expDate].join('|')} storageKey="trace3-doi-chieu" exportName="trace3-doi-chieu" footerLabel={false} emptyText={t('trace3:reconcile.empty')} />
    </>
  );
}

export function TraCuuPage() {
  const { t } = useT();
  const [tab, setTab] = useState<Tab>('uid');
  const [lot, setLot] = useState({ sku: '', lotNo: '' });
  const [input, setInput] = useState('');
  const [code, setCode] = useState<string | null>(null);
  return (
    <div>
      <PageHeader title={t('trace3:menu.lookup')} code="KHO19" subtitle={t('trace3:lookup.subtitle')} />
      <form className="card" style={{ display: 'flex', gap: 8, padding: 12, marginBottom: 10 }} onSubmit={(e) => { e.preventDefault(); if (input.trim()) { setCode(input.trim()); setInput(''); } }}>
        <input className="input" autoFocus autoComplete="off" style={{ flex: 1, fontSize: 16 }} aria-label={t('trace3:lookup.input')} placeholder={t('trace3:lookup.input')} value={input} onChange={(e) => setInput(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={!input.trim()}>{t('trace3:action.search')}</button>
      </form>
      <div className="card">
        <TheDanhSach<Tab> chon={tab} onChon={setTab} ds={[['uid', t('trace3:lookup.tab_uid')], ['lot', t('trace3:lookup.tab_lot')], ['reconcile', t('trace3:lookup.tab_reconcile')]]} />
        {tab === 'uid' && <DanhSachUid onOpen={setCode} />}
        {tab === 'lot' && <TraLo key={`${lot.sku}|${lot.lotNo}`} value={lot} onChange={setLot} />}
        {tab === 'reconcile' && <DoiChieu />}
      </div>
      {code && <ChiTietUid code={code} onClose={() => setCode(null)} onLot={(sku, lotNo) => { setCode(null); setLot({ sku, lotNo }); setTab('lot'); }} />}
    </div>
  );
}
