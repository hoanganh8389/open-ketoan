/** Ô chỉ số KSNB và kiểu điều hướng KSNB01 → 02 → 03 → 04 (NT-KHO-020). */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — ô chỉ số dùng chung KSNB01 / KSNB02 (đóng góp)
import { kpiBad, kpiText, type KpiDef, type Kpis } from '../lib';

export type Nav = { v: 'tong' } | { v: 'phieu' } | { v: 'cua-hang'; branch: string } | { v: 'giao-dich'; branch: string; sku: string } | { v: 'chung-tu'; ref: string; branch: string };

/** Ô chỉ số: tên, giá trị, ngưỡng; vượt ngưỡng → viền đỏ + chữ "Vượt ngưỡng" (không chỉ dựa vào màu). */
export function KpiGrid({ defs, kpis }: { defs: KpiDef[]; kpis: Kpis }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 8, margin: '8px 0' }}>
      {defs.map((d) => {
        const v = kpis[d.k];
        const bad = kpiBad(d, v);
        return (
          <div key={d.k} className="card card-body" style={{ borderLeft: `4px solid ${bad ? 'var(--bad)' : d.source ? 'var(--brand-600)' : 'var(--line)'}`, padding: 10, margin: 0 }}
            title={d.source ? `Ngưỡng ${d.lowGood ? '≤' : '≥'} ${d.th}${d.unit}` : 'Chưa có nguồn dữ liệu cho chỉ số này (đợt sau)'}>
            <div className="muted" style={{ fontSize: 12 }}>{d.code} · {d.name}</div>
            <div style={{ fontSize: 22, fontWeight: 600 }}>{kpiText(d, v)}</div>
            <div className="muted" style={{ fontSize: 12 }}>{!d.source ? 'Chưa có nguồn' : bad ? '⚠ Không đạt ngưỡng' : `Ngưỡng ${d.lowGood ? '≤' : '≥'} ${String(d.th).replace('.', ',')}${d.unit}`}</div>
          </div>
        );
      })}
    </div>
  );
}

