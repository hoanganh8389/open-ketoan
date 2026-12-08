// [2026-12-02 05:13 PM kiennt] NT-MH-039 — bộ lọc theo cột cho bảng tự dựng (bảng dòng chứng từ): ô tìm từng cột + phễu chọn giá trị + Bỏ lọc,
//   cùng cách dùng với bảng danh sách chung (DataGrid); tách từ bảng hàng phiếu mua để phiếu của phân hệ khác dùng lại (đóng góp)
/**
 * LỌC THEO CỘT — cho bảng `<table>` tự dựng (DataGrid đã có sẵn).
 *   const loc = useLocCot<Dong>((dong, cot, o) => …chữ của ô… | null, (cot) => cot lọc được?);
 *   - tiêu đề: `loc.ganPheu(cot, <th>…</th>)` — gắn nút phễu vào (từng) ô tiêu đề của cột; cột dựng nhiều ô (vd CK % · CK (đ)) lọc riêng từng ô, khoá "cot#o";
 *   - hàng ô tìm: `loc.hangTim([[cot, soO], …])` — một `<tr>` đặt ngay dưới hàng tiêu đề (`soTh(node)` đếm số ô tiêu đề của cột);
 *   - thân: `rows.filter(loc.khop)`; `loc.coLoc` → hiện nút `loc.boLoc()`; `loc.hopChon(rows)` — hộp chọn giá trị khi bấm phễu.
 * Ô tìm là ô gõ chữ (contentEditable) nên vẫn dùng được khi bảng nằm trong khung đang khoá (phiếu đang xem).
 */
import { Children, cloneElement, Fragment, isValidElement, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Filter } from 'lucide-react';
import { ValuePicker } from '@/components/DataGrid';
import { khongDau } from '@/lib/danExcel';
import './khung.css';

type GiaTri<R> = (dong: R, cot: string, o: number) => string | null;

/** Số ô tiêu đề `<th>` trong một nút (th, hoặc Fragment gồm nhiều th). */
export const soTh = (n: ReactNode): number =>
  isValidElement(n) ? (n.type === Fragment ? Children.toArray((n.props as { children?: ReactNode }).children).reduce<number>((t, c) => t + soTh(c), 0) : n.type === 'th' ? 1 : 0) : 0;

const tach = (kk: string): [string, number] => { const [k, j] = kk.split('#'); return [k!, Number(j ?? 0)]; };

/** Tách tên cột thành tối đa 2 dòng: gãy ở khoảng trắng làm hai nửa dài gần bằng nhau; trong mỗi nửa dùng khoảng trắng không gãy. */
export function haiDong(t: string): [string, string] {
  const w = t.trim().split(/\s+/);
  if (w.length < 2) return [t, ''];
  let best = 1, lech = Infinity;
  for (let i = 1; i < w.length; i++) { const d = Math.max(w.slice(0, i).join(' ').length, w.slice(i).join(' ').length); if (d < lech) { lech = d; best = i; } }
  return [w.slice(0, best).join('\u00a0'), w.slice(best).join('\u00a0')];
}

export function useLocCot<R>(giaTri: GiaTri<R>, locDuoc: (cot: string) => boolean) {
  const [o, setO] = useState<Record<string, string>>({});
  const [chon, setChon] = useState<Record<string, Set<string>>>({});
  const [mo, setMo] = useState<{ key: string; x: number; y: number } | null>(null);
  const [lan, setLan] = useState(0); // tăng khi Bỏ lọc để xoá chữ trong các ô tìm
  const coLoc = Object.values(o).some((x) => x.trim()) || Object.keys(chon).length > 0;
  const khop = (r: R) => Object.entries(o).every(([kk, q]) => { const t = q.trim(); if (!t) return true; const g = giaTri(r, ...tach(kk)); return g === null || khongDau(g).includes(khongDau(t)); })
    && Object.entries(chon).every(([kk, set]) => { const g = giaTri(r, ...tach(kk)); return g === null || set.has(g); });
  const boLoc = () => { setO({}); setChon({}); setLan((n) => n + 1); };
  const pheu = (kk: string) => <span role="button" tabIndex={0} className={`dgrid-funnel ${chon[kk] ? 'on' : ''}`} title="Lọc nhanh theo giá trị"
    onClick={(e) => { e.stopPropagation(); const b = e.currentTarget.getBoundingClientRect(); setMo(mo?.key === kk ? null : { key: kk, x: Math.min(b.left, window.innerWidth - 300), y: b.bottom + 4 }); }}><Filter size={11} /></span>;
  /** Gắn phễu vào từng ô tiêu đề của cột (ô thứ j → khoá "cot#j"); cột không lọc được giữ nguyên. */
  const ganPheu = (cot: string, n: ReactNode): ReactNode => {
    if (!n || typeof n !== 'object' || !locDuoc(cot)) return n;
    const dem = { j: 0 };
    const gan = (x: ReactNode): ReactNode => {
      if (!isValidElement(x)) return x;
      const e = x as React.ReactElement<{ children?: ReactNode }>;
      if (e.type === 'th') {
        const kk = `${cot}#${dem.j++}`;
        // [2026-12-04 kiennt] NT-MH-048 — tên cột tối đa 2 dòng: chỉ gãy ở một khoảng trắng gần giữa; phễu đi liền chữ cuối (đóng góp)
        const chu = e.props.children;
        // Bọc trong khối căn trái: một dòng thì khối co theo chữ (cột số vẫn sát phải), xuống 2 dòng thì khối giãn hết ô → hai dòng căn trái.
        if (typeof chu === 'string') { const [d1, d2] = haiDong(chu); return cloneElement(e, undefined, <span className="th-chu">{d2 ? <>{d1} </> : null}<span className="th-dong-cuoi">{d2 || d1}{pheu(kk)}</span></span>); }
        return cloneElement(e, undefined, <>{chu}{pheu(kk)}</>);
      }
      if (e.type === Fragment) return cloneElement(e, undefined, ...Children.toArray(e.props.children).map(gan));
      return x;
    };
    return gan(n);
  };
  /** Hàng ô tìm theo cột: mỗi cột `soO` ô, theo đúng thứ tự cột đang hiện. */
  const hangTim = (cacCot: [string, number][]) => (
    <tr className="dgrid-filter">{cacCot.flatMap(([k, c]) => Array.from({ length: c }, (_, j) => <th key={`${k}-${j}`}>{locDuoc(k) && <div key={`o-${lan}`} className="o-tim-cot" role="searchbox" contentEditable suppressContentEditableWarning data-trong="🔍"
      onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} onInput={(e) => { const t = e.currentTarget.textContent ?? ''; setO((x) => ({ ...x, [`${k}#${j}`]: t })); }} />}</th>))}</tr>
  );
  /** Hộp chọn giá trị của cột đang bấm phễu (đếm theo `rows`). */
  const hopChon = (rows: R[]) => mo && createPortal(<ValuePicker x={mo.x} y={mo.y}
    values={(() => { const dem = new Map<string, number>(); for (const r of rows) { const g = giaTri(r, ...tach(mo.key)) ?? ''; dem.set(g, (dem.get(g) ?? 0) + 1); } return [...dem.entries()].sort((a, b) => a[0].localeCompare(b[0], 'vi', { numeric: true })); })()}
    selected={chon[mo.key]} onClose={() => setMo(null)}
    onApply={(sel) => { setChon((x) => { const n = { ...x }; if (sel) n[mo.key] = sel; else delete n[mo.key]; return n; }); setMo(null); }} />, document.body);
  return { coLoc, khop, boLoc, ganPheu, hangTim, hopChon };
}
