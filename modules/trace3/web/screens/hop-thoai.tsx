/** Hộp thoại dùng chung của Trace 3: in tem, một việc kèm lý do (huỷ, bỏ quét) hoặc số lượng lẻ. */
// [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: in tem VnUid, hộp lý do (đóng góp)
import { useRef, useState } from 'react';
import { Barcode, ErrorBox, Field, Modal, errorText, useApi, useT } from '@ketoan/ui-kit';
import { M, dateText, qtyText, type Uid } from '../lib';

type Paper = 'label' | 'a4';
/** Tem 70 mm: VnUid 14 ký tự ra vạch ~0,3 mm, máy in tem 203 dpi quét được. Khổ nhỏ hơn thì vạch dính nhau. */
const PAGE: Record<Paper, string> = {
  label: '@page{size:70mm 40mm;margin:0} .tem{height:40mm;break-after:page}',
  a4: '@page{size:A4;margin:0} .to{display:grid;grid-template-columns:repeat(3,70mm);grid-auto-rows:37mm} .tem{height:37mm;break-inside:avoid}',
};
const LABEL = { width: '70mm', boxSizing: 'border-box', padding: '2.5mm 2mm', overflow: 'hidden', color: '#000', background: '#fff', fontFamily: 'Arial, sans-serif', fontSize: '8.5pt', lineHeight: 1.25 } as const;
const ONE_LINE = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const;

function Tem({ u }: { u: Uid }) {
  const { t } = useT();
  const lot = [u.lotNo && `${t('trace3:print.lot')} ${u.lotNo}`, u.expDate && `${t('trace3:print.exp')} ${dateText(u.expDate)}`].filter(Boolean).join('  ');
  return (
    <div className="tem" style={LABEL}>
      <div style={{ fontWeight: 700, height: '2.5em', overflow: 'hidden' }}>{u.itemName}</div>
      <div style={ONE_LINE}>{u.sku} · {t('trace3:lookup.contains', { unit: u.unit, ratio: qtyText(u.ratio), base: u.baseUnit })}</div>
      <div style={{ ...ONE_LINE, minHeight: '1.25em' }}>{lot}</div>
      <div style={{ marginTop: '1mm' }}><Barcode value={u.code} height={11} width="100%" /></div>
    </div>
  );
}

/** In bằng khung ẩn, không mở cửa sổ mới (trình duyệt hay chặn). */
function printHtml(title: string, css: string, html: string) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const d = f.contentDocument!, w = f.contentWindow!;
  d.open();
  d.write(`<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0}${css}</style></head><body><div class="to">${html}</div></body></html>`);
  d.close();
  d.title = title;
  w.addEventListener('afterprint', () => setTimeout(() => f.remove(), 0));
  w.focus();
  w.print();
}

const PREVIEW = 6;
export function InTem({ uids, onClose, onDone }: { uids: Uid[]; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const { t } = useT();
  const all = useRef<HTMLDivElement>(null);
  const [paper, setPaper] = useState<Paper>('label');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rows = uids.filter((u) => u.status !== 'cancelled');
  async function print() {
    setBusy(true); setError(null);
    try {
      await api.post(`${M}/uid/in`, { codes: rows.map((u) => u.code) });
      printHtml(t('trace3:print.title'), PAGE[paper], all.current!.innerHTML);
      onDone(t('trace3:print.recorded', { n: rows.length }));
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <Modal wide title={t('trace3:print.title')} onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy || !rows.length} onClick={() => void print()}>{t('trace3:action.print')} ({t('trace3:print.count', { n: rows.length })})</button>
      <button type="button" className="btn" onClick={onClose}>{t('trace3:action.close')}</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error} />
        {!rows.length && <div className="alert alert-warn">{t('trace3:print.none')}</div>}
        <Field label={t('trace3:print.paper')}>
          <select className="input" value={paper} onChange={(e) => setPaper(e.target.value as Paper)}>
            <option value="label">{t('trace3:print.paper_label')}</option>
            <option value="a4">{t('trace3:print.paper_a4')}</option>
          </select>
          <div className="muted">{t('trace3:print.scale_note')}</div>
        </Field>
        <div className="muted">{t('trace3:print.preview', { n: Math.min(PREVIEW, rows.length) })}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {rows.slice(0, PREVIEW).map((u) => <div key={u.code} style={{ border: '1px solid var(--line)' }}><Tem u={u} /></div>)}
        </div>
        <div ref={all} style={{ display: 'none' }}>{rows.map((u) => <Tem key={u.code} u={u} />)}</div>
      </div>
    </Modal>
  );
}

interface LyDoProps { title: string; warn?: string; label: string; /** Số ký tự ít nhất; 0 = không bắt buộc. */ min: number; /** Ô nhận số lượng thay cho lý do. */ number?: boolean; submit: string; danger?: boolean; run: (reason: string) => Promise<void>; onClose: () => void }

/** Số lượng gõ kiểu VN: dấu phẩy thập phân, tối đa 4 số lẻ, lớn hơn 0; dấu chấm không nhận vì dễ lẫn phần nghìn. null = chưa đúng. */
export const readQty = (s: string): number | null => (/^\d+(,\d{1,4})?$/.test(s) && Number(s.replace(',', '.')) > 0 ? Number(s.replace(',', '.')) : null);

function useLyDo({ min, number, submit, danger, run, onClose }: LyDoProps) {
  const { t } = useT();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true); setError(null);
    try { await run(reason.trim()); onClose(); } catch (e) { setError(errorText(e)); setBusy(false); }
  }
  return { reason, setReason, error, buttons: <>
    <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy || (number ? readQty(reason.trim()) === null : reason.trim().length < min)} onClick={() => void go()}>{submit}</button>
    <button type="button" className="btn" onClick={onClose}>{t('trace3:action.close')}</button>
  </> };
}
function NoiDungLyDo({ p, s }: { p: LyDoProps; s: ReturnType<typeof useLyDo> }) {
  return <>
    <ErrorBox error={s.error} />
    {p.warn && <div className="alert alert-warn">{p.warn}</div>}
    <Field label={p.label}><input className="input" autoFocus value={s.reason} maxLength={p.number ? 16 : 500} {...(p.number ? { inputMode: 'decimal' as const, autoComplete: 'off' } : {})} onChange={(e) => s.setReason(e.target.value)} /></Field>
  </>;
}
/** Hỏi lý do rồi chạy một việc, trong hộp thoại riêng. */
export function HopLyDo(p: LyDoProps) {
  const s = useLyDo(p);
  return <Modal title={p.title} onClose={p.onClose} footer={s.buttons}><div className="full" style={{ display: 'grid', gap: 10 }}><NoiDungLyDo p={p} s={s} /></div></Modal>;
}
/** Như `HopLyDo` nhưng nằm trong hộp thoại đang mở: hộp chồng hộp thì khung thu hộp ngoài xuống thanh cửa sổ. */
export function KhungLyDo(p: LyDoProps) {
  const s = useLyDo(p);
  return (
    <div role="group" aria-label={p.title} style={{ display: 'grid', gap: 10, padding: 12, border: '1px solid var(--line)', borderRadius: 6 }}>
      <b>{p.title}</b><NoiDungLyDo p={p} s={s} /><div style={{ display: 'flex', gap: 8 }}>{s.buttons}</div>
    </div>
  );
}
