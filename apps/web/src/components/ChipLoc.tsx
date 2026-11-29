// [2026-11-30 09:30 AM Nguyễn Văn Thủy] ô lọc dạng "chip" lấy KHUNG của thanh lọc báo cáo (ThanhLocChuan: .tlc-o / .tlc-nut / .tlc-tha) — dùng riêng
// cho các màn danh mục / hợp đồng để nhìn quen như báo cáo, nội dung thả xuống do màn tự quyết (đóng góp)
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export function ChipLoc({ icon, nhan, giaTri, rong = 360, children, title, disabled, moNgoai, phai }: { /** Đổi số này để mở khung chọn từ nút ngoài. */ moNgoai?: number; /** Khung thả canh phải (chip ở mép phải màn). */ phai?: boolean; icon?: ReactNode; nhan: string; giaTri: string; rong?: number; title?: string; disabled?: boolean; children: (dong: () => void) => ReactNode }) {
  const [mo, setMo] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (moNgoai) setMo(true); }, [moNgoai]);
  useEffect(() => {
    if (!mo) return;
    const ngoai = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setMo(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMo(false); };
    document.addEventListener('mousedown', ngoai); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', ngoai); document.removeEventListener('keydown', esc); };
  }, [mo]);
  return (
    <div className="tlc-o" ref={box}>
      <button type="button" className="tlc-nut" disabled={disabled} onClick={() => setMo(!mo)} aria-expanded={mo} title={title ?? `${nhan}: ${giaTri}`}>
        {icon}<span className="tlc-nhan">{nhan}</span><span className="tlc-gt">{giaTri}</span><ChevronDown size={13} />
      </button>
      {mo && <div className="tlc-tha" style={{ width: rong, ...(phai ? { left: 'auto', right: 0 } : {}) }}>{children(() => setMo(false))}</div>}
    </div>
  );
}
