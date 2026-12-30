/** KHO17 Tạo VnUid và in tem (NT-KHO-019) — danh sách các lần tạo theo khuôn MH11 (BIZCITY-EXTENSION §3g) + form tạo. */
// [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: màn tạo VnUid (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useKhoaQuyen, useChonDong, useNutBang, useQuery, useQueryClient, useT, type GridColumn } from '@ketoan/ui-kit';
import { M, P_CANCEL, P_CREATE, labelOf, monthStart, today, type Batch, type Uid } from '../lib';
import { HopLyDo, InTem } from './hop-thoai';
import { TaoUidForm } from './TaoUidForm';

export function TaoUidPage() {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 09:38 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const { t } = useT();
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [branches, setBranches] = useState('');
  const [q, setQ] = useState('');
  const [form, setForm] = useState(false);
  const [print, setPrint] = useState<Uid[] | null>(null);
  const [cancel, setCancel] = useState<string[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const list = useQuery({ queryKey: ['trace3', 'lan-tao', from, to, branches, q], queryFn: () => api.get<{ items: Batch[] }>(`${M}/lan-tao`, { from, to, branchCodes: branches || undefined, q: q || undefined }) });
  const rows = list.data?.items ?? [];
  const nb = useNutBang();
  const ch = useChonDong(rows, (r) => r.id);
  const bl = useBoLoc({ q }, (v) => setQ(v.q.trim()), { q: '' });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['trace3'] });

  /** VnUid của các lần tạo: một lần tạo tối đa 1.000 VnUid nên lấy từng lần. */
  async function withUids(batches: Batch[], use: (uids: Uid[]) => void) {
    setError(null); setNotice(null);
    try {
      const out: Uid[] = [];
      for (const b of batches) out.push(...(await api.get<{ items: Uid[] }>(`${M}/uid`, { batchId: b.id })).items.reverse());
      use(out);
    } catch (e) { setError(errorText(e)); }
  }

  const columns: GridColumn<Batch>[] = [
    { key: 'createdAt', header: t('trace3:col.created_at'), type: 'datetime', width: 130 },
    { key: 'scope', header: t('trace3:col.scope'), width: 110, value: (r) => labelOf(t, 'scope', r.scope) },
    { key: 'branchCode', header: t('trace3:col.branch'), type: 'code', width: 90, hidden: true },
    { key: 'warehouseCode', header: t('trace3:col.warehouse'), type: 'code', width: 90 },
    { key: 'sku', header: t('trace3:col.sku'), type: 'code', width: 110 },
    { key: 'itemName', header: t('trace3:col.item'), width: 220 },
    { key: 'lotNo', header: t('trace3:col.lot'), type: 'code', width: 110 },
    { key: 'expDate', header: t('trace3:col.exp'), type: 'date', width: 95 },
    { key: 'unit', header: t('trace3:col.unit'), width: 90 },
    { key: 'qty', header: t('trace3:col.count'), type: 'qty', width: 80, sum: true },
    { key: 'baseQty', header: t('trace3:col.base_qty'), type: 'qty', width: 100 },
    { key: 'baseUnit', header: t('trace3:col.base_unit'), width: 80 },
    { key: 'printed', header: t('trace3:col.printed'), type: 'qty', width: 80, sum: true },
    { key: 'inStock', header: t('trace3:col.in_stock'), type: 'qty', width: 100, sum: true },
    { key: 'out', header: t('trace3:col.out'), type: 'qty', width: 80, sum: true },
    { key: 'receiptDocNo', header: t('trace3:col.receipt'), type: 'code', width: 130 },
    { key: 'supplierName', header: t('trace3:col.supplier'), width: 170 },
    { key: 'createdByName', header: t('trace3:col.creator'), width: 130 },
  ];
  return (
    <div>
      <PageHeader title={t('trace3:menu.create')} code="KHO17" subtitle={t('trace3:create.subtitle')} />
      <ErrorBox error={error ?? (list.error ? errorText(list.error) : null)} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach huongDan="trace3" lamMoi={() => void list.refetch()} bang={nb}
          ky={{ from, to, onChange: (f, v) => { setFrom(f); setTo(v); } }}
          chiNhanh={{ value: branches, onChange: setBranches }}
          them={{ quyen: P_CREATE, chinh: { key: 'them', label: t('trace3:create.add'), onClick: () => { setNotice(null); setForm(true); } }, luaChon: [] }}
          boLoc={bl.boLoc(<label>{t('trace3:filter.search')} <input className="input" value={bl.nhap.q} placeholder={t('trace3:filter.search_batch')} onChange={(e) => bl.dat('q', e.target.value)} /></label>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" onClick={() => void withUids(ch.daChon, setPrint)}>{t('trace3:action.print')}</button>
            <button type="button" className="btn btn-sm" disabled={(!ch.daChon.some((b) => b.inStock > 0) || ch.so > 1) || !!khoa(P_CANCEL)} title={khoa(P_CANCEL) ?? (t('trace3:cancel.only_in_stock'))}
              onClick={() => void withUids(ch.daChon, (u) => setCancel(u.filter((x) => x.status === 'in_stock' || x.status === 'opened').map((x) => x.code)))}>{t('trace3:action.cancel_uid')}</button>
          </> }} />
        <DataGrid<Batch> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...columns]} rowKey={(r) => r.id} storageKey="trace3-lan-tao" exportName="trace3-lan-tao-uid"
          emptyText={t('trace3:create.empty')} onRowDoubleClick={(r) => void withUids([r], setPrint)} />
      </div>
      {form && <TaoUidForm branchCode={branches.split(',')[0] ?? ''} onClose={() => setForm(false)} onCreated={(b, repeated) => {
        setForm(false); refresh();
        void withUids([b], (u) => { setPrint(u); setNotice(repeated ? t('trace3:create.repeated') : t('trace3:create.done', { n: b.qty, sku: b.sku })); });
      }} />}
      {print && <InTem uids={print} onClose={() => setPrint(null)} onDone={(m) => { setNotice(m); refresh(); }} />}
      {cancel && <HopLyDo title={t('trace3:cancel.title', { n: cancel.length })} warn={t('trace3:cancel.warn')} label={t('trace3:cancel.reason')} min={3} submit={t('trace3:action.cancel_uid')} danger onClose={() => setCancel(null)}
        run={async (reason) => { await api.post(`${M}/uid/huy`, { codes: cancel, reason }); setNotice(t('trace3:cancel.done', { n: cancel.length })); ch.boChon(); refresh(); }} />}
    </div>
  );
}
