// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — biểu đồ đường "kỳ này / kỳ trước / mục tiêu" như mẫu: vùng tô kỳ này, đường chấm kỳ trước,
//   đường đứt mục tiêu, nhãn cuối đường, ghi chú điểm cao nhất và lần đầu vượt mục tiêu; tự co theo bề rộng; rê chuột xem số từng mốc (đóng góp)
import { useEffect, useMemo, useRef, useState } from 'react';
import { so } from './dinh-dang';
import { useT } from '@bizcity/web-shell/i18n';

export type Diem = { nhan: string; nay: number; truoc: number };
const CAO = 280, TREN = 20, DUOI = 260;

/** Mốc trục tung "đẹp" (5 vạch) bao trùm [min, max]. */
function mocTruc(min: number, max: number): number[] {
  if (min === max) { max = min + 1; }
  const buoc0 = (max - min) / 4;
  const mu = 10 ** Math.floor(Math.log10(buoc0));
  const buoc = [1, 2, 2.5, 5, 10].map((k) => k * mu).find((b) => b >= buoc0) ?? buoc0;
  const goc = Math.floor(min / buoc) * buoc;
  return Array.from({ length: 5 }, (_, i) => goc + i * buoc);
}

export function DuongXuHuong({ diem, mucTieu, donVi = 'SP' }: { diem: Diem[]; mucTieu: number | null; donVi?: string }) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const hop = useRef<HTMLDivElement>(null);
  const [rong, setRong] = useState(860);
  const [tro, setTro] = useState<number | null>(null);
  useEffect(() => {
    const el = hop.current; if (!el) return;
    const ro = new ResizeObserver(() => setRong(Math.max(300, el.clientWidth)));
    ro.observe(el); setRong(Math.max(300, el.clientWidth));
    return () => ro.disconnect();
  }, []);
  const hep = rong < 520;
  const TRAI = 40, PHAI = hep ? 12 : 100;
  const W = rong;
  const x1 = W - PHAI;
  const n = diem.length;

  const tinh = useMemo(() => {
    const vals = [...diem.flatMap((d) => [d.nay, d.truoc]), ...(mucTieu !== null ? [mucTieu] : [])];
    let lo = Math.min(...vals), hi = Math.max(...vals, 0);
    // Như mẫu: trục tung không bắt buộc từ 0 khi số lớn và dao động hẹp (đọc độ dốc rõ hơn).
    if (lo > 0 && (hi - lo) / hi < 0.6) lo = lo - (hi - lo) * 0.25; else lo = Math.min(0, lo);
    const moc = mocTruc(lo, hi * 1.04 || 1);
    while (moc[moc.length - 1]! < hi) moc.push(moc[moc.length - 1]! + (moc[1]! - moc[0]!));
    return { lo: moc[0]!, hi: moc[moc.length - 1]!, moc };
  }, [diem, mucTieu]);
  const y = (v: number) => DUOI - ((v - tinh.lo) / (tinh.hi - tinh.lo || 1)) * (DUOI - TREN);
  const x = (i: number) => (n <= 1 ? (TRAI + x1) / 2 : TRAI + (i * (x1 - TRAI)) / (n - 1));
  const net = (k: 'nay' | 'truoc') => diem.map((d, i) => `${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join(' ');
  const vung = n ? `M ${net('nay').split(' ').join(' L ')} L ${x(n - 1).toFixed(1)},${DUOI} L ${x(0).toFixed(1)},${DUOI} Z` : '';
  const cuoi = diem[n - 1];

  // Ghi chú: điểm cao nhất (khi không phải điểm cuối) và lần đầu vượt mục tiêu.
  const ghiChu = useMemo(() => {
    const g: { i: number; chu: string; xanh: boolean }[] = [];
    if (n < 3) return g;
    const dinh = diem.reduce((b, d, i) => (d.nay > diem[b]!.nay ? i : b), 0);
    const vuot = mucTieu !== null && mucTieu > 0 ? diem.findIndex((d) => d.nay >= mucTieu) : -1;
    if (vuot >= 0 && vuot < n - 1) g.push({ i: vuot, chu: `Vượt mục tiêu +${so(((diem[vuot]!.nay - mucTieu!) / mucTieu!) * 100, 0)}%`, xanh: true });
    if (dinh < n - 1 && dinh !== vuot && diem[dinh]!.nay > 0) g.push({ i: dinh, chu: `Cao nhất ${diem[dinh]!.nhan}`, xanh: false });
    return g;
  }, [diem, mucTieu, n]);

  // Nhãn cuối đường: xếp theo độ cao, đẩy cách nhau ≥ 24px cho khỏi chồng.
  const nhanCuoi = useMemo(() => {
    if (!cuoi || hep) return [];
    const ds = [
      { k: 'nay', chu: `Kỳ này ${so(cuoi.nay)}`, y: y(cuoi.nay), nen: '#0F766E', vien: '#0F766E', mau: '#FFFFFF' },
      { k: 'truoc', chu: `Kỳ trước ${so(cuoi.truoc)}`, y: y(cuoi.truoc), nen: '#F8FAFC', vien: '#CBD5E1', mau: '#475569' },
      ...(mucTieu !== null ? [{ k: 'mt', chu: `Mục tiêu ${so(mucTieu)}`, y: y(mucTieu), nen: '#FEF2F2', vien: '#FECACA', mau: '#DC2626' }] : []),
    ].sort((a, b) => a.y - b.y);
    for (let i = 1; i < ds.length; i++) if (ds[i]!.y - ds[i - 1]!.y < 24) ds[i]!.y = ds[i - 1]!.y + 24;
    return ds;
  }, [cuoi, mucTieu, hep, tinh]); // eslint-disable-line react-hooks/exhaustive-deps

  const nhanTruc = n ? [...new Set([0, Math.round((n - 1) / 4), Math.round((n - 1) / 2), Math.round((3 * (n - 1)) / 4), n - 1])] : [];
  const theoChuot = (e: React.MouseEvent<SVGRectElement>) => {
    const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setTro(Math.max(0, Math.min(n - 1, Math.round(((px - TRAI) / (x1 - TRAI || 1)) * (n - 1)))));
  };
  const d = tro !== null ? diem[tro] : null;

  return (
    <div className="xh-khung" ref={hop}>
      <svg viewBox={`0 0 ${W} ${CAO}`} preserveAspectRatio="none" role="img" aria-label={`Xu hướng ${donVi}: kỳ này ${so(cuoi?.nay)}, kỳ trước ${so(cuoi?.truoc)}`}>
        <g stroke="#F1F5F9" strokeWidth="1">{tinh.moc.map((m) => <line key={m} x1={TRAI} y1={y(m)} x2={x1} y2={y(m)} />)}</g>
        <g fontSize="10" fill="#94A3B8">{tinh.moc.map((m) => <text key={m} x={TRAI - 6} y={y(m) + 4} textAnchor="end">{so(m)}</text>)}</g>
        {mucTieu !== null && <line x1={TRAI} y1={y(mucTieu)} x2={x1} y2={y(mucTieu)} stroke="#DC2626" strokeWidth="1" strokeDasharray="4,4" opacity="0.6" />}
        {n > 0 && <>
          <polyline fill="none" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="2,3" points={net('truoc')} />
          <circle cx={x(n - 1)} cy={y(cuoi!.truoc)} r="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.5" />
          <path d={vung} fill="#0F766E" fillOpacity="0.08" />
          <polyline fill="none" stroke="#0F766E" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={net('nay')} />
          <circle cx={x(n - 1)} cy={y(cuoi!.nay)} r="4" fill="#0F766E" />
          <circle cx={x(n - 1)} cy={y(cuoi!.nay)} r="8" fill="#0F766E" fillOpacity="0.2" />
        </>}
        {ghiChu.map((g) => {
          const cx = x(g.i), cy = y(diem[g.i]!.nay), w = g.chu.length * 5.4 + 12, top = Math.max(2, cy - (g.xanh ? 50 : 38));
          return (
            <g key={g.chu} fontSize="9" fontWeight={g.xanh ? 700 : 600}>
              <circle cx={cx} cy={cy} r="3" fill="#0F766E" />
              <line x1={cx} y1={cy - 4} x2={cx} y2={top + 16} stroke="#94A3B8" strokeWidth="0.8" strokeDasharray="2,2" />
              <rect x={Math.min(Math.max(TRAI, cx - w / 2), x1 - w)} y={top} width={w} height="16" rx="3" fill={g.xanh ? '#DCFCE7' : '#FFFFFF'} stroke={g.xanh ? '#86EFAC' : '#E5E7EB'} />
              <text x={Math.min(Math.max(TRAI + w / 2, cx), x1 - w / 2)} y={top + 11} textAnchor="middle" fill={g.xanh ? '#166534' : '#0F172A'}>{g.chu}</text>
            </g>
          );
        })}
        {nhanCuoi.map((l) => (
          <g key={l.k}>
            <rect x={x1 + 6} y={l.y - 10} width="88" height="20" rx="4" fill={l.nen} stroke={l.vien} strokeWidth="1" />
            <text x={x1 + 50} y={l.y + 4} textAnchor="middle" fontSize="10" fontWeight={l.k === 'nay' ? 700 : 600} fill={l.mau}>{l.chu}</text>
          </g>
        ))}
        <g fontSize="10" fill="#94A3B8">
          {nhanTruc.map((i) => <text key={i} x={x(i)} y={276} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{diem[i]!.nhan}</text>)}
        </g>
        {d && tro !== null && <g pointerEvents="none">
          <line x1={x(tro)} y1={TREN} x2={x(tro)} y2={DUOI} stroke="#CBD5E1" strokeWidth="1" />
          <circle cx={x(tro)} cy={y(d.truoc)} r="3.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.5" />
          <circle cx={x(tro)} cy={y(d.nay)} r="4.5" fill="#0F766E" stroke="#FFFFFF" strokeWidth="2" />
        </g>}
        <rect x={TRAI} y={TREN} width={Math.max(0, x1 - TRAI)} height={DUOI - TREN} fill="transparent" onMouseMove={theoChuot} onMouseLeave={() => setTro(null)} />
      </svg>
      {d && tro !== null && (
        <div className="xh-tip" style={{ left: `min(calc(${(x(tro) / W) * 100}% + 12px), calc(100% - 170px))`, top: 8 }}>
          <div className="t">{d.nhan}</div>
          <div className="d"><span>{t('ketoan:time.this_period')}</span><b className="mono">{so(d.nay)} {donVi}</b></div>
          <div className="d muted"><span>Kỳ trước</span><span className="mono">{so(d.truoc)}</span></div>
          {mucTieu !== null && <div className="d muted"><span>Mục tiêu</span><span className="mono">{so(mucTieu)}</span></div>}
        </div>
      )}
    </div>
  );
}
