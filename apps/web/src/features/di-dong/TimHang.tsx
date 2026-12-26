// [2026-12-24 05:12 PM kiennt] NT-HT-007 — ô tìm hoặc quét mặt hàng ngay trên bảng (Nhập mua, bảng khuyến mại): gõ hiện kết quả dưới ô, nút quét mở dải camera quét liên tục (đóng góp)
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useChuDiDong } from './khung';
import { useCauLoi } from './KhungMan';
import { HinhVe } from './HinhVe';
import { DaiQuet } from './QuetCamera';

/** `khoa` = lý do chưa dùng được (hiện khi rê / chạm); `tamDung` = tạm ngừng đọc camera khi đang mở lớp khác. */
export function TimHang({ goiY, onMa, khoa, tamDung }: { goiY: string; onMa: (sku: string) => void; khoa?: string; tamDung?: boolean }) {
  const t = useChuDiDong();
  const cauLoi = useCauLoi();
  const [tim, setTim] = useState('');
  const [quet, setQuet] = useState(false);
  const [cho, setCho] = useState('');
  const s = tim.trim();
  const q = useQuery({ queryKey: ['dd-hang', s], enabled: s.length > 1 && !khoa, staleTime: 60_000, queryFn: () => api.get<{ sku: string; name: string; unit?: string }[]>('/api/v1/products', { search: s, status: 'active', pageSize: 20 }) });
  const chon = (sku: string) => { setTim(''); setCho(''); onMa(sku); };
  // Enter: đúng mã hoặc chỉ một kết quả thì lấy luôn; nhiều kết quả thì để người dùng chạm chọn
  const gui = () => {
    if (q.isLoading) { setCho(s); return; }
    setCho('');
    const ds = q.data ?? [];
    const dung = ds.find((x) => x.sku.toUpperCase() === s.toUpperCase()) ?? (ds.length === 1 ? ds[0] : undefined);
    if (dung) chon(dung.sku); else if (s && !ds.length) chon(s);
  };
  // máy quét cầm tay gửi Enter ngay sau mã, kết quả chưa về ⇒ nhớ lại, có kết quả thì lấy
  useEffect(() => { if (cho && cho === s && !q.isLoading) gui(); });
  return (
    <div className="dd-tim-hang">
      <form className="dd-tim dd-tim-vien" role="search" title={khoa} onSubmit={(e) => { e.preventDefault(); gui(); }}>
        <HinhVe k="tim" co={18} />
        <input type="search" enterKeyHint="search" autoComplete="off" spellCheck={false} value={tim} disabled={!!khoa} title={khoa} placeholder={goiY} aria-label={goiY} onChange={(e) => setTim(e.target.value)} />
        <button type="button" aria-pressed={quet} disabled={!!khoa} aria-label={t('didong:qm.nut_tip')} title={khoa ?? t(quet ? 'didong:qm.tat_tip' : 'didong:qm.nut_tip')} onClick={() => setQuet(!quet)}><HinhVe k="quet" /></button>
      </form>
      {quet && !khoa && <DaiQuet bat tamDung={tamDung} onMa={onMa} chu={t('didong:nm.dua_ma')} />}
      {s.length > 1 && (
        <ul className="dd-tim-kq">
          {q.isLoading && <li>{t('didong:dang_tai')}</li>}
          {q.isError && <li>{cauLoi(q.error)}</li>}
          {q.isSuccess && !q.data.length && <li>{t('didong:gb.khong_thay', { q: s })}</li>}
          {(q.data ?? []).map((x) => <li key={x.sku}><button type="button" onClick={() => chon(x.sku)}><span className="dd-ten"><b>{x.name}</b><span>{[x.sku, x.unit].filter(Boolean).join(' · ')}</span></span></button></li>)}
        </ul>
      )}
    </div>
  );
}
