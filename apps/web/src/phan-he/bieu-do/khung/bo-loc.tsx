// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — bộ lọc báo cáo biểu đồ: mỗi cấp của cây cơ cấu (DM16) một ô chọn nối tầng, cộng nhãn hàng
//   và nhóm hàng (cây DM11); ô chọn có ô tìm (không dấu), phím mũi tên / Enter / Esc; hàng "Đang áp dụng" với chip bỏ từng lọc (đóng góp)
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BoLoc, DonVi } from '../api';

/** Bỏ dấu để tìm không dấu. */
const tron = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const HIEN_TOI_DA = 300;

export type Muc = { ma: string; ten: string; phai?: string; phu?: string; sau?: number };

/** Ô chọn một giá trị, có ô tìm. Mở / đóng do cha giữ (chỉ một ô mở một lúc, như mẫu). */
export function ChonLoc({ nhan, dau, tatCa, ds, giaTri, onChon, mo, onMo, benPhai }: {
  nhan: string; dau: string; tatCa: string; ds: Muc[]; giaTri: string; onChon: (ma: string) => void;
  mo: boolean; onMo: (mo: boolean) => void; benPhai?: boolean;
}) {
  const [tim, setTim] = useState('');
  const [tro, setTro] = useState(0);
  const o = useRef<HTMLInputElement>(null);
  useEffect(() => { if (mo) { setTim(''); setTro(0); setTimeout(() => o.current?.focus(), 0); } }, [mo]);
  const loc = useMemo(() => {
    const t = tron(tim.trim());
    const all: Muc[] = [{ ma: '', ten: tatCa }, ...ds];
    return t ? all.filter((m) => m.ma && (tron(m.ten).includes(t) || tron(m.ma).includes(t))) : all;
  }, [tim, ds, tatCa]);
  const hien = loc.slice(0, HIEN_TOI_DA);
  const chon = ds.find((m) => m.ma === giaTri);
  const pick = (ma: string) => { onChon(ma); onMo(false); };
  const phim = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setTro((i) => Math.min(hien.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setTro((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter' && hien[tro]) { e.preventDefault(); pick(hien[tro]!.ma); }
    else if (e.key === 'Escape') onMo(false);
  };
  return (
    // Nghe phím ở cả ô (nút + danh sách): ô ít mục không có ô tìm, tiêu điểm vẫn ở nút.
    <div className="filter" onKeyDown={mo ? phim : undefined}>
      <div className="filter-label">{nhan}</div>
      <button type="button" className={`filter-select${giaTri ? ' scoped' : ''}${mo ? ' open' : ''}`} onClick={() => onMo(!mo)} aria-haspopup="listbox" aria-expanded={mo} title={chon?.ten ?? tatCa}>
        <span className="val">{chon?.ten ?? tatCa}</span><span className="caret">▼</span>
      </button>
      {mo && (
        <div className={`dropdown${benPhai ? ' ben-phai' : ''}`}>
          <div className="dropdown-head">{dau}</div>
          {ds.length > 7 && <div className="dropdown-tim"><input ref={o} value={tim} onChange={(e) => { setTim(e.target.value); setTro(0); }} placeholder="Gõ tên hoặc mã để tìm" aria-label={`Tìm ${nhan.toLowerCase()}`} /></div>}
          <div className="dropdown-ds" role="listbox">
            {hien.map((m, i) => (
              <div key={m.ma || '*'} role="option" aria-selected={m.ma === giaTri} className={`dropdown-item${m.ma === giaTri ? ' selected' : ''}${i === tro ? ' focus' : ''}`}
                style={m.sau && !tim ? { paddingLeft: 14 + m.sau * 14 } : undefined} onMouseEnter={() => setTro(i)} onClick={() => pick(m.ma)}>
                <span>{m.ten}{tim && m.phu && <span className="duong">{m.phu}</span>}</span>
                {m.ma === giaTri ? <span className="check">✓</span> : m.phai ? <span className="count">{m.phai}</span> : null}
              </div>
            ))}
            {!loc.length && <div className="dropdown-trong">Không thấy "{tim}"</div>}
            {loc.length > HIEN_TOI_DA && <div className="dropdown-trong">Còn {loc.length - HIEN_TOI_DA} mục — gõ thêm để thu hẹp</div>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Giá trị lọc: mã đã chọn ở mỗi cấp cơ cấu + nhãn + nhóm. */
export type ChonLocCoCau = { cap: Record<string, string>; nhan: string; nhom: string };
export const LOC_TRONG: ChonLocCoCau = { cap: {}, nhan: '', nhom: '' };

/** Đơn vị sâu nhất đang chọn (gửi API làm phạm vi). */
export function donViChon(bl: BoLoc | undefined, c: ChonLocCoCau): DonVi | undefined {
  if (!bl) return undefined;
  for (let i = bl.cap.length - 1; i >= 0; i--) { const m = c.cap[bl.cap[i]!]; if (m) return bl.donVi.find((d) => d.ma === m); }
  return undefined;
}
const trongNhanh = (d: DonVi, cha?: DonVi) => !cha || d.duong.startsWith(`${cha.duong}/`);

/** Bộ lọc: một ô mỗi cấp cơ cấu (nối tầng: chọn cấp trên thì cấp dưới chỉ còn đơn vị thuộc nhánh), nhãn, nhóm hàng; hàng chip. */
export function BoLocCoCau({ bl, chon, onDoi, hienChip = true }: { bl: BoLoc; chon: ChonLocCoCau; onDoi: (c: ChonLocCoCau) => void; hienChip?: boolean }) {
  const [mo, setMo] = useState<string | null>(null);
  const LA = bl.cap[bl.cap.length - 1]!;
  const dvTheoMa = useMemo(() => new Map(bl.donVi.map((d) => [d.ma, d])), [bl]);
  // Số cửa hàng (cấp lá) thuộc mỗi đơn vị — hiện bên phải mục chọn như "12 CH" của mẫu.
  const soLa = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of bl.donVi) if (d.cap === LA && !d.dong) for (const c of d.duong.split('/').slice(0, -1)) m.set(c, (m.get(c) ?? 0) + 1);
    return m;
  }, [bl, LA]);
  /** Đơn vị đã chọn gần nhất ở các cấp trên cấp i. */
  const chaCua = (i: number) => { for (let k = i - 1; k >= 0; k--) { const m = chon.cap[bl.cap[k]!]; if (m) return dvTheoMa.get(m); } return undefined; };
  const doiCap = (i: number, ma: string) => {
    const cap: Record<string, string> = {};
    for (let k = 0; k < i; k++) if (chon.cap[bl.cap[k]!]) cap[bl.cap[k]!] = chon.cap[bl.cap[k]!]!;
    if (ma) {
      cap[bl.cap[i]!] = ma;
      // Chọn thẳng cấp dưới khi cấp trên còn "Tất cả": điền luôn cấp trên theo đường dẫn cho ô phía trên khớp.
      const d = dvTheoMa.get(ma);
      if (d) for (const c of d.duong.split('/').slice(0, -1)) { const t = dvTheoMa.get(c); if (t && bl.cap.indexOf(t.cap) < i && !cap[t.cap]) cap[t.cap] = t.ma; }
    }
    onDoi({ ...chon, cap });
  };
  // Cây nhóm hàng: thụt lề theo cấp, chỉ mục đang dùng.
  const nhomDs = useMemo(() => {
    const con = new Map<string, typeof bl.nhom>();
    for (const n of bl.nhom) { const k = n.tren || ''; con.set(k, [...(con.get(k) ?? []), n]); }
    const out: Muc[] = [];
    const ten = new Map(bl.nhom.map((n) => [n.ma, n.ten]));
    const di = (cha: string, sau: number, duong: string) => {
      for (const n of (con.get(cha) ?? []).sort((a, b) => a.ten.localeCompare(b.ten, 'vi'))) {
        out.push({ ma: n.ma, ten: n.ten, sau, phu: duong });
        if (sau < 6) di(n.ma, sau + 1, duong ? `${duong} › ${n.ten}` : n.ten);
      }
    };
    di('', 0, '');
    for (const n of bl.nhom) if (n.tren && !ten.has(n.tren) && !out.some((o) => o.ma === n.ma)) out.push({ ma: n.ma, ten: n.ten });
    return out;
  }, [bl]);
  const nhanDs = useMemo<Muc[]>(() => bl.nhan.map((n) => ({ ma: n.ma, ten: n.ten, phai: `${n.soMa} mã` })), [bl]);
  const tenNhom = (ma: string) => bl.nhom.find((n) => n.ma === ma)?.ten ?? ma;
  const tenNhan = (ma: string) => bl.nhan.find((n) => n.ma === ma)?.ten ?? ma;

  const chips: { text: string; bo: () => void }[] = [];
  bl.cap.forEach((c, i) => { const m = chon.cap[c]; if (m) chips.push({ text: `${c}: ${dvTheoMa.get(m)?.ten ?? m}`, bo: () => doiCap(i, '') }); });
  if (chon.nhan) chips.push({ text: `Nhãn: ${tenNhan(chon.nhan)}`, bo: () => onDoi({ ...chon, nhan: '' }) });
  if (chon.nhom) chips.push({ text: `Nhóm: ${tenNhom(chon.nhom)}`, bo: () => onDoi({ ...chon, nhom: '' }) });
  const soO = bl.cap.length + 2;

  return (
    <div className="card loc">
      {mo && <button type="button" className="overlay" aria-label="Đóng danh sách" onClick={() => setMo(null)} />}
      <div className="loc-luoi" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${soO > 6 ? 150 : 170}px, 1fr))` }}>
        {bl.cap.map((c, i) => {
          const cha = chaCua(i);
          const ds = bl.donVi.filter((d) => d.cap === c && !d.dong && trongNhanh(d, cha));
          const muc: Muc[] = ds.map((d) => ({ ma: d.ma, ten: d.ten, phai: c === LA ? '' : soLa.get(d.ma) ? `${soLa.get(d.ma)} CH` : '', phu: d.duong.split('/').slice(0, -1).map((x) => dvTheoMa.get(x)?.ten ?? x).join(' › ') }));
          return (
            <ChonLoc key={c} nhan={c} tatCa={`Tất cả (${ds.length} ${c.toLowerCase()})`} dau={cha ? `${c} thuộc ${cha.ten}` : `Chọn ${c.toLowerCase()}`} ds={muc}
              giaTri={chon.cap[c] ?? ''} onChon={(ma) => doiCap(i, ma)} mo={mo === c} onMo={(v) => setMo(v ? c : null)} />
          );
        })}
        <ChonLoc nhan="Nhãn hàng" tatCa="Tất cả nhãn hàng" dau="Chọn nhãn hàng" ds={nhanDs} giaTri={chon.nhan} onChon={(ma) => onDoi({ ...chon, nhan: ma })} mo={mo === '#nhan'} onMo={(v) => setMo(v ? '#nhan' : null)} benPhai />
        <ChonLoc nhan="Nhóm hàng" tatCa="Tất cả nhóm hàng" dau="Chọn nhóm hàng" ds={nhomDs} giaTri={chon.nhom} onChon={(ma) => onDoi({ ...chon, nhom: ma })} mo={mo === '#nhom'} onMo={(v) => setMo(v ? '#nhom' : null)} benPhai />
      </div>
      {hienChip && (
        <div className="dang-ap">
          <span className="nhan-o">Đang áp dụng:</span>
          {chips.length ? (
            <>
              {chips.map((c) => <span key={c.text} className="filter-chip">{c.text}<button type="button" className="x" onClick={c.bo} aria-label={`Bỏ lọc ${c.text}`}>×</button></span>)}
              <button type="button" className="clear-btn" onClick={() => onDoi(LOC_TRONG)}>Xoá tất cả</button>
            </>
          ) : <span style={{ fontSize: 12, color: '#94A3B8', fontStyle: 'italic' }}>Chưa chọn bộ lọc — hiển thị toàn hệ thống</span>}
        </div>
      )}
    </div>
  );
}
