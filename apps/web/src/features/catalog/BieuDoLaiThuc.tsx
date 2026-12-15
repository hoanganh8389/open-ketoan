// [2026-12-11 10:00 PM Nguyễn Văn Thủy] GIABAN — LÃI THỰC TẾ của một ngành / nhãn / nhóm, để khai tỷ lệ lãi có căn cứ:
//   4 ô số (số mã tính được · trung vị · thấp nhất · cao nhất), biểu đồ phân bố lãi thực (cột 5%) có vạch "Đang khai" và "Trung vị",
//   rê chuột xem số mã, bấm cột lọc danh sách; danh sách mã xếp lãi thấp nhất trước. Nút "Lấy trung vị" điền % vào ô đang khai (đóng góp)
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { BangNho } from '@/components/khung';

interface Dong { sku: string; name: string; unit: string; cost: number | null; price: number | null; taxRate: number; markup: number | null }
interface Ket { kind: string; code: string; name: string; pct: number | null; applied: { pct: number; from: string } | null; rows: Dong[] }
const vnd = (n: number | null) => (n === null ? '' : n.toLocaleString('vi-VN'));
const pc = (n: number) => `${n.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;
const BUOC = 5;
const MAU = 'var(--base, #2563eb)';

function trungVi(a: number[]): number | null { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m]! : Math.round(((s[m - 1]! + s[m]!) / 2) * 10) / 10; }

export function BieuDoLaiThuc({ kind, code, onClose, onPick }: { kind: string; code: string; onClose: () => void; onPick?: (pct: number) => void }) {
  const q = useQuery({ queryKey: ['markup-insight', kind, code], queryFn: () => api.get<Ket>('/api/v1/catalog/sale-markups/insight', { kind, code }) });
  const [loc, setLoc] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const d = q.data;
  const co = useMemo(() => (d?.rows ?? []).filter((r) => r.markup !== null) as (Dong & { markup: number })[], [d]);
  const thieu = (d?.rows.length ?? 0) - co.length;
  const ms = co.map((r) => r.markup);
  const tv = trungVi(ms);
  // Cột 5%: từ cột thấp nhất có mã tới cột cao nhất có mã (cả vạch đang khai), lãi âm gom về cột của nó.
  const cot = useMemo(() => {
    if (!ms.length) return [] as { tu: number; n: number }[];
    const ap = d?.applied?.pct;
    const lo = Math.floor(Math.min(...ms, ap ?? Infinity) / BUOC) * BUOC, hi = Math.floor(Math.max(...ms, ap ?? -Infinity) / BUOC) * BUOC;
    const out: { tu: number; n: number }[] = [];
    for (let x = lo; x <= hi && out.length < 60; x += BUOC) out.push({ tu: x, n: ms.filter((m) => m >= x && m < x + BUOC).length });
    return out;
  }, [ms.join(','), d?.applied?.pct]); // eslint-disable-line react-hooks/exhaustive-deps
  const dsHien = co.filter((r) => loc === null || (r.markup >= loc && r.markup < loc + BUOC)).sort((a, b) => a.markup - b.markup);
  const lo = co.filter((r) => r.markup < 0).length;

  // Hình học
  const W = 760, H = 220, L = 34, R = 10, T = 24, B = 30;
  const n = cot.length || 1, bw = (W - L - R) / n, max = Math.max(1, ...cot.map((c) => c.n));
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const xPct = (p: number) => (cot[0] ? L + ((p - cot[0].tu) / BUOC) * bw : L);
  const nhan = Math.max(1, Math.ceil(n / 12)); // nhãn trục x thưa khi nhiều cột
  const vachY = [0, Math.ceil(max / 2), max].filter((v, i, a) => a.indexOf(v) === i);

  return (
    <Modal wide title={`Lãi thực tế — ${d?.name ?? code}`} onClose={onClose} helpKey="bang-gia"
      footer={<><span className="muted" style={{ marginRight: 'auto', fontSize: 12 }}>Lãi thực = giá bảng giá công ty (ĐVT bán chính, bỏ thuế) ÷ giá vốn bình quân − 1.</span>
        {onPick && tv !== null && <button className="btn btn-primary" onClick={() => { onPick(Math.max(0, Math.round(tv))); onClose(); }} title="Điền mức trung vị (làm tròn) vào ô % lãi đang khai">Lấy trung vị {pc(Math.max(0, Math.round(tv)))}</button>}
        <button className="btn" onClick={onClose}>Đóng</button></>}>
      <div className="full">
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : d && <>
          <div className="lt-tiles" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 10 }}>
            {/* [2026-12-14 11:17 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: ô cần tô đỏ mang dấu riêng */}
            {([
              ['Đang khai', d.applied ? pc(d.applied.pct) : '—', d.applied && d.pct === null ? `theo ${d.applied.from}` : d.applied ? '' : 'chưa khai'],
              ['Trung vị', tv === null ? '—' : pc(tv), `${co.length} mã tính được`],
              ['Thấp nhất', ms.length ? pc(Math.min(...ms)) : '—', lo ? `${lo} mã bán dưới giá vốn` : '', lo > 0],
              ['Cao nhất', ms.length ? pc(Math.max(...ms)) : '—', ''],
              ['Chưa tính được', String(thieu), 'thiếu giá vốn hoặc giá bán'],
            ] as [string, string, string, boolean?][]).map(([t, v, g, xau]) => (
              <div key={t} style={{ border: '1px solid var(--line-soft, #e5e7eb)', borderRadius: 6, padding: '8px 10px' }}>
                <div className="muted" style={{ fontSize: 12 }}>{t}</div>
                <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.3 }}>{v}</div>
                <div className={xau ? 'mh-bad' : 'muted'} style={{ fontSize: 11.5, minHeight: 15 }}>{g}</div>
              </div>))}
          </div>
          {!co.length ? <div className="muted" style={{ padding: 16 }}>Chưa mã nào có đủ giá vốn và giá bảng giá công ty để tính lãi thực.</div> : <>
            <div style={{ position: 'relative' }}>
              <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Phân bố lãi thực tế ${co.length} mã`} style={{ display: 'block', maxHeight: 260 }}>
                {vachY.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#e5e7eb" strokeWidth={1} /><text x={L - 6} y={y(v) + 4} fontSize={11} textAnchor="end" fill="#6b7280">{v}</text></g>)}
                {cot.map((c, i) => {
                  const x = L + i * bw, h = H - B - y(c.n), on = loc === null || loc === c.tu, r = Math.max(0, Math.min(4, h, bw / 2 - 2));
                  return (
                    <g key={c.tu} style={{ cursor: c.n ? 'pointer' : 'default' }} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => c.n && setLoc(loc === c.tu ? null : c.tu)}>
                      <rect x={x} y={T} width={bw} height={H - T - B} fill="transparent" />
                      {c.n > 0 && <path d={`M${x + 1},${H - B} V${y(c.n) + r} q0,-${r} ${r},-${r} H${x + bw - 1 - r} q${r},0 ${r},${r} V${H - B} Z`} fill={MAU} opacity={on ? (hover === i ? 1 : 0.85) : 0.25} />}
                      {i % nhan === 0 && <text x={x} y={H - B + 14} fontSize={11} textAnchor="middle" fill="#6b7280">{c.tu}%</text>}
                    </g>);
                })}
                <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="#9ca3af" strokeWidth={1} />
                {tv !== null && <g><line x1={xPct(tv)} x2={xPct(tv)} y1={T - 6} y2={H - B} stroke="#6b7280" strokeWidth={1.5} strokeDasharray="4 3" /><text x={xPct(tv) + 4} y={T - 10} fontSize={11} fill="#374151">Trung vị {pc(tv)}</text></g>}
                {d.applied && <g><line x1={xPct(d.applied.pct)} x2={xPct(d.applied.pct)} y1={T - 6} y2={H - B} stroke="#111827" strokeWidth={2} /><text x={xPct(d.applied.pct) + 4} y={T + 6} fontSize={11} fontWeight={600} fill="#111827">Đang khai {pc(d.applied.pct)}</text></g>}
              </svg>
              {hover !== null && cot[hover] && (
                <div style={{ position: 'absolute', left: `${((L + hover * bw + bw / 2) / W) * 100}%`, top: 0, transform: 'translateX(-50%)', background: '#111827', color: '#fff', fontSize: 12, padding: '4px 8px', borderRadius: 4, pointerEvents: 'none', whiteSpace: 'nowrap' }}>
                  Lãi {cot[hover].tu}% – {cot[hover].tu + BUOC}%: <b>{cot[hover].n} mã</b>{cot[hover].n ? ' · bấm để lọc' : ''}
                </div>)}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0' }}>
              <b style={{ fontSize: 13 }}>{loc === null ? 'Mã lãi thấp nhất trước' : `Lãi ${loc}% – ${loc + BUOC}%`}</b>
              {loc !== null && <button type="button" className="btn btn-xs" onClick={() => setLoc(null)}>Bỏ lọc</button>}
              <span className="muted" style={{ fontSize: 12 }}>{dsHien.length} mã</span>
            </div>
            <div style={{ maxHeight: '32vh', overflow: 'auto' }}>
              {/* // [2026-12-14 06:20 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
              <BangNho rows={dsHien.slice(0, 500)} rowKey={(r) => r.sku} columns={[
                { key: 'sku', header: 'Mã hàng', className: 'mono' },
                { key: 'name', header: 'Tên hàng' },
                { key: 'unit', header: 'ĐVT' },
                { key: 'cost', header: 'Giá vốn', className: 'num', render: (r) => vnd(r.cost) },
                { key: 'price', header: 'Giá bán', title: 'Giá bảng giá công ty, gồm thuế', className: 'num', render: (r) => vnd(r.price) },
                { key: 'taxRate', header: 'Thuế', className: 'num', render: (r) => `${r.taxRate}%` },
                { key: 'markup', header: 'Lãi thực', className: 'num', render: (r) => <b className={r.markup < 0 ? 'mh-bad' : undefined}>{pc(r.markup)}</b> },
              ]} />
            </div>
          </>}
        </>}
      </div>
    </Modal>
  );
}
