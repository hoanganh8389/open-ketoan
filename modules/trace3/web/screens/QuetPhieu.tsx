/** Quét VnUid vào một phiếu (KHO18): ô quét luôn nhận mã, mã xử lý lần lượt theo đúng thứ tự quét. */
// [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: quét cả thùng, quét số lượng lẻ, bỏ quét trên một phiếu (đóng góp)
import { useRef, useState } from 'react';
import { BangDong, ErrorBox, Modal, errorText, useApi, useQuery, useQueryClient, useT, type CotDong } from '@ketoan/ui-kit';
import { M, dateText, labelOf, qtyText, type DocDetail, type DocLine, type Uid } from '../lib';
import { KhungLyDo, readQty } from './hop-thoai';

type Log = { id: number; ok: boolean; text: string };
const KEEP = 5;

export function QuetPhieu({ docKey, docNo, onClose }: { docKey: string; docNo: string; onClose: () => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const seq = useRef(0);
  const [code, setCode] = useState('');
  const [waiting, setWaiting] = useState(0);
  const [log, setLog] = useState<Log[]>([]);
  const [ask, setAsk] = useState<{ kind: 'remove' | 'loose'; code: string } | null>(null);
  const doc = useQuery({ queryKey: ['trace3', 'phieu', docKey], staleTime: 0, queryFn: () => api.get<DocDetail & { uids: Uid[] }>(`${M}/phieu/${encodeURIComponent(docKey)}`) });
  const note = (ok: boolean, text: string) => { const id = ++seq.current; setLog((l) => [{ id, ok, text }, ...l].slice(0, KEEP)); };
  const refresh = () => qc.invalidateQueries({ queryKey: ['trace3'] });

  type Scanned = { code: string; kind: 'out' | 'in' | 'move'; qty: number; unit: string; remaining: number };
  const okText = (r: Scanned) => t(`trace3:scan.ok_${r.kind}`, { code: r.code, qty: qtyText(r.qty), unit: r.unit, left: qtyText(r.remaining) });

  function scan() {
    const c = code.trim();
    if (!c) return;
    setCode(''); setWaiting((n) => n + 1);
    input.current?.focus();
    queue.current = queue.current.then(async () => {
      try {
        note(true, okText(await api.post<Scanned>(`${M}/quet`, { docKey, code: c })));
      } catch (e) { note(false, errorText(e)); }
      setWaiting((n) => n - 1);
      await refresh();
    });
  }
  const lineCols: CotDong<DocLine>[] = [
    { key: 'sku', ten: t('trace3:col.sku'), rong: 100, o: (l) => l.sku },
    { key: 'name', ten: t('trace3:col.item'), rong: 200, o: (l) => l.name },
    { key: 'dir', ten: t('trace3:col.direction'), rong: 60, o: (l) => labelOf(t, 'direction', l.direction) },
    { key: 'wh', ten: t('trace3:col.warehouse'), rong: 90, o: (l) => l.warehouseCode },
    { key: 'lots', ten: t('trace3:col.lot'), rong: 140, o: (l) => l.lots.map((x) => x.lotNo).join(', ') },
    { key: 'qty', ten: t('trace3:col.doc_qty'), so: true, rong: 90, o: (l) => qtyText(l.qty) },
    { key: 'scanned', ten: t('trace3:col.scanned_qty'), so: true, rong: 90, o: (l) => qtyText(l.scannedQty) },
    { key: 'left', ten: t('trace3:col.not_scanned'), so: true, rong: 90, o: (l) => qtyText(l.qty - l.scannedQty) },
    { key: 'unit', ten: t('trace3:col.base_unit'), rong: 70, o: (l) => l.unit },
  ];
  const uidCols: CotDong<Uid>[] = [
    { key: 'code', ten: t('trace3:col.uid'), rong: 150, o: (u) => <code>{u.code}</code> },
    { key: 'sku', ten: t('trace3:col.sku'), rong: 100, o: (u) => u.sku },
    { key: 'lot', ten: t('trace3:col.lot'), rong: 110, o: (u) => u.lotNo },
    { key: 'unit', ten: t('trace3:col.unit'), rong: 160, o: (u) => t('trace3:lookup.contains', { unit: u.unit, ratio: qtyText(u.ratio), base: u.baseUnit }) },
    { key: 'qty', ten: t('trace3:col.scanned_qty'), so: true, rong: 90, o: (u) => qtyText(u.scannedQty ?? 0) },
    { key: 'left', ten: t('trace3:col.remaining'), so: true, rong: 90, o: (u) => qtyText(u.remaining) },
    { key: 'act', ten: '', title: t('trace3:scan.remove'), rong: 80, o: (u) => (u.status !== 'cancelled' ? <button type="button" className="lk" onClick={() => setAsk({ kind: 'remove', code: u.code })}>{t('trace3:scan.remove')}</button> : null) },
  ];
  const d = doc.data;
  const done = () => { setAsk(null); input.current?.focus(); };
  return (
    <Modal wide title={t('trace3:scan.title', { no: docNo })} onClose={onClose} footer={<button type="button" className="btn" onClick={onClose}>{t('trace3:action.close')}</button>}>
      <div className="full" style={{ display: 'grid', gap: 12 }}>
        <ErrorBox error={doc.error ? errorText(doc.error) : null} />
        {d && <div className="muted">{[labelOf(t, 'doc', d.docType), dateText(d.docDate), d.partnerName].filter(Boolean).join(' · ')}</div>}
        <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); scan(); }}>
          <input ref={input} className="input" autoFocus autoComplete="off" style={{ flex: '1 1 260px', fontSize: 16 }} aria-label={t('trace3:scan.input')} placeholder={t('trace3:scan.input')} value={code} onChange={(e) => setCode(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={!code.trim()}>{t('trace3:scan.add')}</button>
          <button type="button" className="btn" disabled={!code.trim()} onClick={() => setAsk({ kind: 'loose', code: code.trim() })}>{t('trace3:loose.action')}</button>
        </form>
        {ask?.kind === 'remove' && <KhungLyDo key={ask.code} title={t('trace3:scan.remove_title', { code: ask.code })} label={t('trace3:cancel.reason')} min={3} submit={t('trace3:scan.remove')} onClose={done}
          run={async (reason) => { await api.post(`${M}/quet/bo`, { docKey, code: ask.code, reason }); note(true, t('trace3:scan.removed', { code: ask.code })); await refresh(); }} />}
        {ask?.kind === 'loose' && <KhungLyDo key={ask.code} number title={t('trace3:loose.title', { code: ask.code })} warn={t('trace3:loose.note')} label={t('trace3:loose.qty')} min={1} submit={t('trace3:loose.action')} onClose={done}
          run={async (qty) => { const r = await api.post<Scanned>(`${M}/quet`, { docKey, code: ask.code, qty: readQty(qty) }); setCode(''); note(true, okText(r)); await refresh(); }} />}
        <div role="status" aria-live="polite" style={{ display: 'grid', gap: 4 }}>
          {waiting > 0 && <div className="muted">{t('trace3:scan.waiting', { n: waiting })}</div>}
          {log.map((l) => <div key={l.id} className={`alert ${l.ok ? 'alert-ok' : 'alert-bad'}`}>{l.text}</div>)}
        </div>
        <BangDong rows={d?.lines ?? []} cot={lineCols} rowKey={(l) => `${l.itemId}|${l.warehouseCode}|${l.direction}`} rongToiThieu={820} />
        <b>{t('trace3:scan.uids', { n: d?.uids.length ?? 0 })}</b>
        <BangDong rows={d?.uids ?? []} cot={uidCols} rowKey={(u) => u.code} trong={t('trace3:scan.none')} rongToiThieu={760} />
      </div>
    </Modal>
  );
}
