// [2026-12-24 02:43 PM kiennt] NT-HT-007 — tấm tìm mặt hàng theo mã / tên, dùng chung cho Nhập mua (Thêm bằng tay) (đóng góp)
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useChuDiDong } from './khung';
import { TamDuoi, useCauLoi } from './KhungMan';
import { HinhVe } from './HinhVe';

/** Tìm rồi chạm để chọn; Enter lấy thẳng mã đang gõ. */
export function ChonHang({ onChon, onDong }: { onChon: (sku: string) => void; onDong: () => void }) {
  const t = useChuDiDong();
  const cauLoi = useCauLoi();
  const [tim, setTim] = useState('');
  const s = tim.trim();
  const q = useQuery({ queryKey: ['dd-hang', s], enabled: s.length > 1, staleTime: 60_000, queryFn: () => api.get<{ sku: string; name: string; unit?: string }[]>('/api/v1/products', { search: s, status: 'active', pageSize: 30 }) });
  return (
    <TamDuoi nhan={t('didong:chung.them_tay')}>
      <h2>{t('didong:chung.them_tay')}</h2>
      <form className="dd-tim" onSubmit={(e) => { e.preventDefault(); if (s) onChon(s); }}>
        <HinhVe k="tim" co={20} />
        <input type="search" autoFocus value={tim} placeholder={t('didong:xt.o_ma_goi_y')} aria-label={t('didong:xt.o_ma_goi_y')} onChange={(e) => setTim(e.target.value)} />
      </form>
      {q.isLoading && <p className="dd-mo">{t('didong:dang_tai')}</p>}
      {q.isError && <div className="dd-bao dd-bao-loi">{cauLoi(q.error)}</div>}
      {q.isSuccess && !q.data.length && <p className="dd-mo">{t('didong:gb.khong_thay', { q: s })}</p>}
      <ul className="dd-tam-ds">
        {(q.data ?? []).map((x) => <li key={x.sku}><button type="button" onClick={() => onChon(x.sku)}><span className="dd-ten"><b>{x.name}</b><span>{[x.sku, x.unit].filter(Boolean).join(' · ')}</span></span></button></li>)}
      </ul>
      <button type="button" className="dd-nut dd-nut-phu" onClick={onDong}>{t('didong:gb.huy')}</button>
    </TamDuoi>
  );
}
