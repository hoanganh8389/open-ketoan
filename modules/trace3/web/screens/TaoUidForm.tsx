/** Form tạo VnUid (KHO17): phạm vi → kho → hàng / phiếu nhập → dòng, đơn vị, số VnUid. Máy chủ tính lại số tối đa khi ghi. */
// [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: form tạo VnUid (đóng góp)
import { useState } from 'react';
import { BangDong, BranchPicker, ErrorBox, Field, ItemPicker, Modal, errorText, useApi, useQuery, useT, type CotDong } from '@ketoan/ui-kit';
import { M, dateText, daysAgo, errorField, qtyText, today, useRequestId, type Batch, type DocRow, type Scope, type ScopeLine, type Warehouse } from '../lib';

const SCOPES: Scope[] = ['lot', 'receipt', 'item'];
const keyOf = (l: ScopeLine) => [l.itemId, l.lotNo, l.expDate ?? ''].join('|');

export function TaoUidForm({ branchCode, onClose, onCreated }: { branchCode: string; onClose: () => void; onCreated: (b: Batch, repeated: boolean) => void }) {
  const api = useApi();
  const { t } = useT();
  const requestId = useRequestId();
  const [scope, setScope] = useState<Scope>('lot');
  const [branch, setBranch] = useState(branchCode);
  const [warehousePick, setWarehouse] = useState('');
  const [sku, setSku] = useState('');
  const [docKey, setDocKey] = useState('');
  const [linePick, setLine] = useState('');
  const [unitPick, setUnit] = useState('');
  const [qty, setQty] = useState('');
  const [kind, setKind] = useState<'internal' | 'vnuid'>('internal');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bad, setBad] = useState<string | null>(null);

  const wh = useQuery({ queryKey: ['trace3', 'kho', branch], enabled: !!branch, queryFn: () => api.get<{ items: Warehouse[] }>(`${M}/kho`, { branchCode: branch }) });
  const warehouses = wh.data?.items ?? [];
  const warehouse = warehouses.find((w) => w.code === warehousePick)?.code ?? warehouses.find((w) => w.isDefault)?.code ?? '';
  const docs = useQuery({ queryKey: ['trace3', 'phieu-nhap', branch, warehouse], enabled: scope === 'receipt' && !!warehouse,
    queryFn: () => api.get<{ items: DocRow[] }>(`${M}/phieu`, { dir: 'receipt', from: daysAgo(180), to: today(), branchCodes: branch, warehouseCode: warehouse }) });
  const target = scope === 'receipt' ? docKey : sku;
  const ready = !!warehouse && !!target;
  const lines = useQuery({ queryKey: ['trace3', 'pham-vi', scope, branch, warehouse, target], enabled: ready, staleTime: 0,
    queryFn: () => api.get<{ lines: ScopeLine[] }>(`${M}/pham-vi/${scope}`, { branchCode: branch, warehouseCode: warehouse, ...(scope === 'receipt' ? { docKey } : { sku }) }) });
  const rows = ready ? lines.data?.lines ?? [] : [];
  const line = rows.find((l) => keyOf(l) === linePick) ?? (rows.length === 1 ? rows[0] : undefined);
  const unit = line?.units.find((u) => u.unit === unitPick) ?? line?.units.reduce((a, b) => (b.ratio > a.ratio && b.max > 0 ? b : a));
  const n = /^\d+$/.test(qty) ? Number(qty) : 0;
  const lotBlank = scope === 'lot' && !!line && !line.lotNo;
  const canSave = !!line && !!unit && n >= 1 && n <= unit.max && !lotBlank && kind === 'internal' && !busy;
  const reset = () => { setLine(''); setUnit(''); setQty(''); setError(null); setBad(null); };
  const cls = (field: string) => `input${bad === field ? ' o-loi' : ''}`;

  async function save() {
    if (!line || !unit) return;
    const body = { kind, scope, branchCode: branch, warehouseCode: warehouse, sku: line.sku, lotNo: line.lotNo, ...(line.expDate ? { expDate: line.expDate } : {}), ...(scope === 'receipt' ? { docKey } : {}), unit: unit.unit, qty: n };
    setBusy(true); setError(null); setBad(null);
    try {
      const r = await api.post<{ batch: Batch; repeated: boolean }>(`${M}/lan-tao`, { requestId: requestId(JSON.stringify(body)), ...body });
      onCreated(r.batch, r.repeated);
    } catch (e) {
      setError(errorText(e)); setBad(errorField(e)); setBusy(false);
      void lines.refetch();
    }
  }

  const cols: CotDong<ScopeLine>[] = [
    { key: 'pick', ten: '', title: t('trace3:create.pick_line'), rong: 30, o: (l) => <input type="radio" name="trace3-line" aria-label={`${l.sku} ${l.lotNo}`} checked={line === l} onChange={() => { reset(); setLine(keyOf(l)); }} /> },
    { key: 'sku', ten: t('trace3:col.sku'), rong: 100, o: (l) => l.sku },
    { key: 'name', ten: t('trace3:col.item'), rong: 200, o: (l) => l.name },
    { key: 'lot', ten: t('trace3:col.lot'), rong: 110, an: scope === 'item', o: (l) => l.lotNo || t('trace3:create.no_lot') },
    { key: 'exp', ten: t('trace3:col.exp'), rong: 90, an: scope === 'item', o: (l) => dateText(l.expDate) },
    { key: 'stock', ten: t('trace3:col.stock'), so: true, rong: 80, o: (l) => qtyText(l.stock) },
    { key: 'tagged', ten: t('trace3:col.tagged'), so: true, rong: 80, o: (l) => qtyText(l.tagged) },
    { key: 'available', ten: t('trace3:col.available'), so: true, rong: 90, o: (l) => qtyText(l.available) },
    { key: 'base', ten: t('trace3:col.base_unit'), rong: 70, o: (l) => l.baseUnit },
  ];
  return (
    <Modal wide title={t('trace3:create.add')} onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={!canSave} onClick={() => void save()}>{t('trace3:create.submit')}</button>
      <button type="button" className="btn" onClick={onClose}>{t('trace3:action.close')}</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 12 }}>
        <ErrorBox error={error ?? (lines.error ? errorText(lines.error) : wh.error ? errorText(wh.error) : docs.error ? errorText(docs.error) : null)} />
        <div role="radiogroup" aria-label={t('trace3:col.scope')} style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
          {SCOPES.map((s) => <label key={s}><input type="radio" name="trace3-scope" checked={scope === s} onChange={() => { setScope(s); reset(); }} /> {t(`trace3:scope.${s}`)}</label>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px 16px' }}>
          <Field label={t('trace3:col.branch')}><BranchPicker value={branch} onChange={(v) => { setBranch(v); setWarehouse(''); setDocKey(''); reset(); }} /></Field>
          <Field label={t('trace3:col.warehouse')}>
            <select className={cls('warehouseCode')} value={warehouse} disabled={!warehouses.length} onChange={(e) => { setWarehouse(e.target.value); setDocKey(''); reset(); }}>
              {!warehouse && <option value="">{t('trace3:create.warehouse_pick')}</option>}
              {warehouses.map((w) => <option key={w.code} value={w.code}>{w.code} — {w.name}</option>)}
            </select>
          </Field>
          {scope === 'receipt' ? (
            <Field label={t('trace3:create.receipt')} full>
              <select className={cls('docKey')} value={docKey} disabled={!docs.data?.items.length} onChange={(e) => { setDocKey(e.target.value); reset(); }}>
                <option value="">{t('trace3:create.receipt_pick')}</option>
                {docs.data?.items.map((d) => <option key={d.docKey} value={d.docKey}>{[d.docNo, dateText(d.docDate), d.partnerName].filter(Boolean).join(' · ')}</option>)}
              </select>
              {docs.data && !docs.data.items.length && <div className="muted">{t('trace3:create.receipt_none')}</div>}
            </Field>
          ) : (
            <Field label={t('trace3:col.sku')} full><ItemPicker value={sku} placeholder={t('trace3:create.item_hint')} onChange={(v) => { setSku(v); reset(); }} /></Field>
          )}
        </div>
        <BangDong rows={rows} cot={cols} rowKey={keyOf} rongToiThieu={760} onRowClick={(l) => { if (line !== l) { reset(); setLine(keyOf(l)); } }}
          trong={ready && !lines.isFetching ? t('trace3:create.lines_none') : t('trace3:create.lines_wait')} />
        {lotBlank && <div className="alert alert-warn">{t('trace3:create.lot_blank')}</div>}
        {/* [2026-12-30 08:35 AM Nguyễn Văn Thủy] VFER-D1 — bỏ dải nhắc thuần (gây nhiễu), chỉ giữ báo lỗi / khoá / việc làm ngay (đóng góp) */}
        {line && unit && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
            <Field label={t('trace3:col.unit')}>
              <select className={cls('unit')} value={unit.unit} onChange={(e) => { setUnit(e.target.value); setQty(''); }}>
                {line.units.map((u) => <option key={u.unit} value={u.unit}>{t('trace3:lookup.contains', { unit: u.unit, ratio: qtyText(u.ratio), base: line.baseUnit })}</option>)}
              </select>
              {line.units.length === 1 && <div className="muted">{t('trace3:create.only_base')}</div>}
            </Field>
            <Field label={t('trace3:create.qty')}>
              <input className={`input${bad === 'qty' || n > unit.max ? ' o-loi' : ''}`} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, '').slice(0, 5))} />
              <div className={n > unit.max ? 'alert alert-bad' : 'muted'}>{t('trace3:create.max', { max: qtyText(unit.max), unit: unit.unit })}</div>
              {n > 0 && <div className="muted">{t('trace3:create.convert', { qty: qtyText(n), unit: unit.unit, ratio: qtyText(unit.ratio), total: qtyText(n * unit.ratio), base: line.baseUnit })}</div>}
            </Field>
            <Field label={t('trace3:create.kind')}>
              <select className={cls('kind')} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
                <option value="internal">{t('trace3:create.kind_internal')}</option>
                <option value="vnuid">{t('trace3:create.kind_vnuid')}</option>
              </select>
            </Field>
          </div>
        )}
        {kind === 'vnuid' && <div className="alert alert-warn">{t('trace3:create.kind_vnuid_note')}</div>}
      </div>
    </Modal>
  );
}
