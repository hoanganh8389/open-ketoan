// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — mảnh nhỏ dùng chung cho mọi màn biểu đồ: chip tăng / giảm, nhãn "mẫu", nút phân đoạn,
//   thẻ số, thanh tỷ lệ, vòng tròn tỷ lệ (đóng góp)
import type { ReactNode } from 'react';
import { so } from './dinh-dang';

/** Chip so sánh: ↑ xanh / ↓ đỏ; `xauKhiTang` cho chỉ số tăng là xấu (ngày tồn, trả hàng). */
export function ChipSoSanh({ v, donVi = '%', d = 1, xauKhiTang = false }: { v: number | null | undefined; donVi?: string; d?: number; xauKhiTang?: boolean }) {
  if (v === null || v === undefined) return <span className="chip chip-flat" title="Kỳ so sánh không có số">—</span>;
  const tot = xauKhiTang ? v < 0 : v > 0;
  const cls = v === 0 ? 'chip-flat' : tot ? 'chip-up' : 'chip-down';
  return <span className={`chip ${cls}`}>{v > 0 ? '↑' : v < 0 ? '↓' : '→'} {so(Math.abs(v), d)}{donVi}</span>;
}

/** Nhãn nhỏ "mẫu" cạnh số phần mềm chưa có nguồn thật (kế hoạch, kênh online…). */
export function NhanMau({ ly = 'Số tạm — phần mềm chưa có nguồn dữ liệu này' }: { ly?: string }) {
  return <span className="mau" title={ly}>mẫu</span>;
}

/** Nút phân đoạn (kỳ xem, chỉ số…). */
export function PhanDoan<T extends string>({ ds, chon, onChon }: { ds: { ma: T; nhan: string }[]; chon: T; onChon: (v: T) => void }) {
  return (
    <div className="seg" role="tablist">
      {ds.map((x) => <button key={x.ma} type="button" role="tab" aria-selected={x.ma === chon} className={x.ma === chon ? 'active' : ''} onClick={() => onChon(x.ma)}>{x.nhan}</button>)}
    </div>
  );
}

/** Thẻ số đầu trang. */
export function TheSo({ nhan, so: giaTri, donVi, duoi, title }: { nhan: string; so: ReactNode; donVi?: string; duoi?: ReactNode; title?: string }) {
  return (
    <div className="card kpi" title={title}>
      <div className="nhan-o">{nhan}</div>
      <div className="mono kpi-so">{giaTri}{donVi && <small>{donVi}</small>}</div>
      <div className="kpi-duoi">{duoi}</div>
    </div>
  );
}

/** Thanh tỷ lệ 0–100%. */
export function ThanhTyLe({ pt, mau, cao }: { pt: number; mau?: string; cao?: number }) {
  return <div className="bar-track" style={cao ? { height: cao } : undefined}><div className="bar-fill" style={{ width: `${Math.max(0, Math.min(100, pt))}%`, background: mau }} /></div>;
}

/** Vòng tròn tỷ lệ (giao đúng hạn…). */
export function VongTyLe({ pt, chu, phu, mau = '#059669' }: { pt: number; chu: string; phu: string; mau?: string }) {
  const r = 48, cv = 2 * Math.PI * r;
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" role="img" aria-label={`${phu} ${chu}`} style={{ flexShrink: 0 }}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="#F1F5F9" strokeWidth="12" />
      <circle cx="60" cy="60" r={r} fill="none" stroke={mau} strokeWidth="12" strokeDasharray={cv} strokeDashoffset={cv * (1 - Math.max(0, Math.min(100, pt)) / 100)} transform="rotate(-90 60 60)" strokeLinecap="round" />
      <text x="60" y="58" textAnchor="middle" fontSize="22" fontWeight="700" fill="#0F172A">{chu}</text>
      <text x="60" y="76" textAnchor="middle" fontSize="10" fill="#64748B">{phu}</text>
    </svg>
  );
}

