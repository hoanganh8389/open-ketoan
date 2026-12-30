/** Biểu đồ cột một chỉ số theo cửa hàng, có đường ngưỡng (KSNB01, NT-KHO-020). Bấm cột → KSNB02. Cột không đạt ngưỡng đổi màu và có dấu ⚠. */
// [2026-12-30 03:43 PM kiennt] NT-KHO-020 — biểu đồ cột đứng theo bản thiết kế (đóng góp)
import { kpiBad, kpiText, type KpiDef } from '../lib';

const CAO = 220;
/** Mốc trục tròn số (1, 2, 5 × 10ⁿ), tối đa 5 khoảng. */
export function ticks(max: number): number[] {
  const raw = (max > 0 ? max : 1) / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 5, 10].find((k) => k * p >= raw - 1e-9) ?? 10) * p;
  return Array.from({ length: Math.ceil((max > 0 ? max : 1) / step - 1e-9) + 1 }, (_, i) => Number((i * step).toFixed(6)));
}
export type Cot = { code: string; name: string; value: number };

export function CotCuaHang({ def, rows, onPick }: { def: KpiDef; rows: Cot[]; onPick: (code: string) => void }) {
  const moc = ticks(Math.max(def.th ?? 0, ...rows.map((r) => r.value)));
  const top = moc[moc.length - 1]!;
  const y = (v: number) => (Math.max(0, v) / top) * CAO;
  const so = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  return (
    <div style={{ display: 'flex', gap: 6 }} role="group" aria-label={`${def.name} theo cửa hàng`}>
      <div aria-hidden="true" className="muted" style={{ position: 'relative', width: 34, height: CAO, marginTop: 24, fontSize: 11, flex: 'none' }}>
        {moc.map((m) => <span key={m} style={{ position: 'absolute', right: 0, bottom: y(m) - 7, lineHeight: '14px' }}>{so(m)}</span>)}
      </div>
      <div style={{ flex: 1, minWidth: 0, overflowX: 'auto' }}>
        <div style={{ position: 'relative', minWidth: rows.length * 60, paddingTop: 24 }}>
          {moc.map((m) => <div key={m} aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: 24 + CAO - y(m), borderTop: `1px solid var(${m ? '--line-soft' : '--line'})` }} />)}
          <div style={{ position: 'relative', display: 'flex' }}>
            {rows.map((r) => {
              const bad = kpiBad(def, r.value);
              const text = kpiText(def, r.value);
              return (
                <button key={r.code} type="button" onClick={() => onPick(r.code)} title={`${r.code} ${r.name}: ${text}${bad ? ' — không đạt ngưỡng' : ''}. Bấm để xem cửa hàng.`}
                  style={{ flex: '1 0 60px', minWidth: 0, padding: 0, border: 0, background: 'none', cursor: 'pointer', font: 'inherit', color: 'var(--ink-900)' }}>
                  <span style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', height: CAO }}>
                    <span style={{ fontSize: 12, fontWeight: 600, lineHeight: '18px', whiteSpace: 'nowrap', background: 'var(--surface)', padding: '0 3px', position: 'relative', zIndex: 2 }}>{bad ? '⚠ ' : ''}{text}</span>
                    <span style={{ width: 32, maxWidth: '60%', height: Math.max(y(r.value), r.value > 0 ? 2 : 0), background: `var(${bad ? '--bad' : '--brand-600'})`, borderRadius: '4px 4px 0 0', flex: 'none' }} />
                  </span>
                  <span className="muted" style={{ display: 'block', fontSize: 12, padding: '6px 2px 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.code}</span>
                </button>
              );
            })}
          </div>
          {def.th != null && <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: 24 + CAO - y(def.th), borderTop: '2px dashed var(--bad)', pointerEvents: 'none', zIndex: 1 }} />}
        </div>
      </div>
    </div>
  );
}
