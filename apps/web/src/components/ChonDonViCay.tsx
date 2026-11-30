// [2026-11-30 03:00 AM Nguyễn Văn Thủy] HD — GĐ14 tài liệu 31 §2.2: chọn MỘT đơn vị theo cây cơ cấu (cùng cây với Phạm vi áp dụng), có ô tìm (đóng góp)
/**
 * ChonDonViCay: nút hiện đơn vị đang chọn → bấm mở cây (cha trước, con thụt vào). `allowed` = các mã được chọn (null = mọi đơn vị);
 * đơn vị cấp trên không được chọn vẫn hiện mờ để thấy vị trí trong cây. Gõ tìm theo mã / tên (không dấu), giữ nhánh cha của dòng khớp.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { useCayDonVi } from '@/lib/cayDonVi';
import { matchText } from '@/lib/orgUnits';
import './cay-don-vi.css';

/** Danh sách đơn vị dạng cây có ô tìm (dùng trong ô chọn hoặc khung thả xuống của thanh lọc). dauDs: dòng đặc biệt đầu danh sách (vd "Toàn công ty"). */
export function DanhSachDonViCay({ value, allowed = null, onPick, dauDs }: { value: string; allowed?: string[] | null; onPick: (code: string) => void; dauDs?: { nhan: string; onClick: () => void } }) {
  const cay = useCayDonVi();
  const [q, setQ] = useState('');
  const duoc = useMemo(() => (allowed ? new Set(allowed) : null), [allowed]);
  const dong = useMemo(() => {
    const ds = cay.list.filter((u) => u.isActive || u.code === value);
    const giu = new Set<string>();
    const themCha = (code: string) => { let u = cay.index.get(code); let n = 0; while (u && n++ < 30 && !giu.has(u.code)) { giu.add(u.code); u = u.parentCode ? cay.index.get(u.parentCode) : undefined; } };
    for (const u of ds) if ((!duoc || duoc.has(u.code)) && (!q || matchText(q, u.code, u.name))) themCha(u.code);
    return ds.filter((u) => giu.has(u.code));
  }, [cay.list, cay.index, duoc, q, value]);
  return (
    <div>
      <div className="dv-cay-tim"><Search size={13} /><input className="input" autoFocus placeholder="Tìm mã, tên đơn vị" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="dv-cay-ds">
        {dauDs && !q && <button type="button" className={`dv-cay-dong ${!value ? 'on' : ''}`} onClick={dauDs.onClick}><b>{dauDs.nhan}</b></button>}
        {dong.map((u) => { const chon = !duoc || duoc.has(u.code); return (
          <button key={u.code} type="button" className={`dv-cay-dong ${u.code === value ? 'on' : ''}`} disabled={!chon} style={{ paddingLeft: 8 + u.depth * 16 }}
            title={chon ? `${u.levelLabel}${u.parentPath ? ` · ${u.parentPath}` : ''}` : 'Không thuộc phạm vi được chọn — hiện để thấy vị trí trong cây'} onClick={() => onPick(u.code)}>
            <span className="mono">{u.code}</span> <span>{u.name}</span>{u.levelLabel && <span className="muted dv-cay-cap">{u.levelLabel}</span>}
          </button>); })}
        {!dong.length && <div className="muted" style={{ padding: 8, fontSize: 12 }}>{cay.ready ? 'Không có đơn vị khớp.' : 'Đang tải cây đơn vị…'}</div>}
      </div>
    </div>
  );
}

export function ChonDonViCay({ value, onChange, allowed = null, disabled, width = 320, placeholder = '— chọn đơn vị —', title }: {
  value: string; onChange: (code: string) => void; allowed?: string[] | null; disabled?: boolean; width?: number; placeholder?: string; title?: string;
}) {
  const cay = useCayDonVi();
  const [mo, setMo] = useState(false);
  const [q, setQ] = useState('');
  const hop = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mo) return;
    const dong = (e: MouseEvent) => { if (hop.current && !hop.current.contains(e.target as Node)) setMo(false); };
    document.addEventListener('mousedown', dong);
    return () => document.removeEventListener('mousedown', dong);
  }, [mo]);
  const duoc = useMemo(() => (allowed ? new Set(allowed) : null), [allowed]);
  const dong = useMemo(() => {
    const ds = cay.list.filter((u) => u.isActive || u.code === value);
    // Giữ: đơn vị được chọn + mọi cấp trên của chúng (để hiện đúng cây).
    const giu = new Set<string>();
    const themCha = (code: string) => { let u = cay.index.get(code); let n = 0; while (u && n++ < 30 && !giu.has(u.code)) { giu.add(u.code); u = u.parentCode ? cay.index.get(u.parentCode) : undefined; } };
    for (const u of ds) if ((!duoc || duoc.has(u.code)) && (!q || matchText(q, u.code, u.name))) themCha(u.code);
    return ds.filter((u) => giu.has(u.code));
  }, [cay.list, cay.index, duoc, q, value]);
  const cur = cay.index.get(value);
  return (
    <div ref={hop} className="dv-cay-chon" style={{ width }}>
      <button type="button" className="select input dv-cay-nut" disabled={disabled} title={title ?? (cur?.parentPath ? `${cur.parentPath} › ${cur.name}` : undefined)} onClick={() => setMo(!mo)}>
        <span>{cur ? <><b className="mono">{cur.code}</b> — {cur.name}</> : <span className="muted">{value || placeholder}</span>}</span><ChevronDown size={14} />
      </button>
      {mo && <div className="dv-cay-hop">
        <div className="dv-cay-tim"><Search size={13} /><input className="input" autoFocus placeholder="Tìm mã, tên đơn vị" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="dv-cay-ds">
          {dong.map((u) => { const chon = !duoc || duoc.has(u.code); return (
            <button key={u.code} type="button" className={`dv-cay-dong ${u.code === value ? 'on' : ''}`} disabled={!chon} style={{ paddingLeft: 8 + u.depth * 16 }}
              title={chon ? `${u.levelLabel}${u.parentPath ? ` · ${u.parentPath}` : ''}` : 'Không thuộc phạm vi được chọn — hiện để thấy vị trí trong cây'}
              onClick={() => { onChange(u.code); setMo(false); setQ(''); }}>
              <span className="mono">{u.code}</span> <span>{u.name}</span>{u.levelLabel && <span className="muted dv-cay-cap">{u.levelLabel}</span>}
            </button>); })}
          {!dong.length && <div className="muted" style={{ padding: 8, fontSize: 12 }}>{cay.ready ? 'Không có đơn vị khớp.' : 'Đang tải cây đơn vị…'}</div>}
        </div>
      </div>}
    </div>
  );
}
