// [2026-11-30 06:30 AM Nguyễn Văn Thủy] menu ⋯ dùng chung (việc ít dùng của một vùng / một dòng) — tách từ trang hợp đồng (đóng góp)
import { useEffect, useRef, useState } from 'react';
import './menu-them.css';

/** Menu ⋯ ở đầu hợp đồng: việc ít dùng (nhân bản, lịch sử điều chỉnh, nhật ký, thanh lý, huỷ). */
export function MenuThem({ items }: { items: { label: string; title?: string; onClick: () => void }[] }) {
  const [mo, setMo] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mo) return;
    const dong = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setMo(false); };
    document.addEventListener('mousedown', dong);
    return () => document.removeEventListener('mousedown', dong);
  }, [mo]);
  return (
    <div ref={ref} className="ncc-act">
      <button type="button" className="btn" title="Thao tác khác" aria-expanded={mo} onClick={() => setMo(!mo)}>⋯</button>
      {mo && <div className="ncc-act-menu" role="menu" style={{ right: 0 }}>{items.map((x) => <button key={x.label} type="button" role="menuitem" title={x.title} onClick={() => { setMo(false); x.onClick(); }}>{x.label}</button>)}</div>}
    </div>
  );
}
