// [2026-12-13 Nguyễn Văn Thủy] UXMH — thanh cuộn ngang nổi cho bảng rộng: chỉ hiện khi đáy bảng (cùng thanh cuộn gốc) còn khuất dưới màn hình,
//   dính đáy vùng nhìn thấy; thấy đáy bảng thì ẩn — lúc nào cũng chỉ một thanh cuộn ngang (đóng góp)
import { useEffect, useRef, useState, type RefObject } from 'react';

export function CuonNgangNoi({ hop }: { hop: RefObject<HTMLDivElement | null> }) {
  const thanh = useRef<HTMLDivElement>(null);
  const [rong, setRong] = useState(0);
  const [hien, setHien] = useState(false);
  useEffect(() => {
    const h = hop.current;
    if (!h) return;
    const doi = () => {
      setRong(h.scrollWidth);
      const r = h.getBoundingClientRect();
      let cha = h.parentElement; while (cha && !/(auto|scroll)/.test(getComputedStyle(cha).overflowY)) cha = cha.parentElement;
      const day = cha ? Math.min(cha.getBoundingClientRect().bottom, window.innerHeight) : window.innerHeight;
      // bảng rộng hơn khung, phần đầu bảng đang thấy mà đáy (thanh cuộn gốc) còn khuất dưới màn hình
      setHien(h.scrollWidth > h.clientWidth + 1 && r.top < day - 60 && r.bottom > day - 4);
    };
    doi();
    const ro = new ResizeObserver(doi);
    ro.observe(h);
    const t = h.querySelector('table'); if (t) ro.observe(t);
    const theo = () => { if (thanh.current && Math.abs(thanh.current.scrollLeft - h.scrollLeft) > 1) thanh.current.scrollLeft = h.scrollLeft; };
    h.addEventListener('scroll', theo, { passive: true });
    window.addEventListener('scroll', doi, { capture: true, passive: true });
    window.addEventListener('resize', doi);
    return () => { ro.disconnect(); h.removeEventListener('scroll', theo); window.removeEventListener('scroll', doi, { capture: true }); window.removeEventListener('resize', doi); };
  }, [hop]);
  useEffect(() => { if (hien && thanh.current && hop.current) thanh.current.scrollLeft = hop.current.scrollLeft; }, [hien, hop]);
  if (!hien) return null;
  return (
    <div ref={thanh} className="cuon-ngang-noi" aria-hidden
      onScroll={(e) => { const h = hop.current; if (h && Math.abs(h.scrollLeft - e.currentTarget.scrollLeft) > 1) h.scrollLeft = e.currentTarget.scrollLeft; }}>
      <div style={{ width: rong, height: 1 }} />
    </div>
  );
}
