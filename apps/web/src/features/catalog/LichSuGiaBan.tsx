// [2026-12-23 02:24 PM Võ Hoàng] NGHIEM-THU — NT-DM-031 (chốt 23/12): hộp Lịch sử giá của một bảng giá (DM14) — mỗi ô đổi giá một dòng:
//   thời gian, người sửa, mã, tên, ĐVT, giá cũ → giá mới, chênh, nguồn (sửa tay / Excel); lọc mã + khoảng ngày; xuất Excel.
//   Đọc GET /api/v1/catalog/price-lists/:code/history (nhật ký sẵn có của các lần Ghi giá) (đóng góp)
// [2026-12-29 10:31 PM Nguyễn Văn Thủy] O-NGAY — ô gốc ngày / giờ → NgayInput / GioInput (dd/mm/yyyy, 24 giờ) theo rào o-ngay-goc (đóng góp)
import { NgayInput } from '@/components/NgayInput';
import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useT } from '@bizcity/web-shell/i18n';
import { api, errorText } from '@/lib/api';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';

export interface DongLichSuGia { at: string; by: string; sku: string; name: string; unit: string; before: number | null; after: number | null; source: 'sua-gia' | 'excel' | 'khac' }

export function LichSuGiaBan({ code, name, sku, onClose }: { code: string; name: string; sku?: string; onClose: () => void }) {
  const { t } = useT();
  const [ma, setMa] = useState(sku ?? '');
  const [tu, setTu] = useState('');
  const [den, setDen] = useState('');
  const xuat = useRef<(() => void) | null>(null);
  const qs = useMemo(() => {
    const p = new URLSearchParams();
    if (ma.trim()) p.set('sku', ma.trim());
    if (tu) p.set('from', tu);
    if (den) p.set('to', den);
    return p.toString();
  }, [ma, tu, den]);
  const q = useQuery({
    queryKey: ['price-history', code, qs],
    queryFn: () => api.get<DongLichSuGia[]>(`/api/v1/catalog/price-lists/${encodeURIComponent(code)}/history${qs ? `?${qs}` : ''}`),
  });
  const rows = q.data ?? [];
  const columns: Column<DongLichSuGia>[] = [
    { key: 'at', header: t('ketoan:price.history.col_at'), type: 'datetime', width: 150 },
    { key: 'by', header: t('ketoan:price.history.col_by'), width: 160 },
    { key: 'sku', header: t('ketoan:item.code'), type: 'code', width: 130 },
    { key: 'name', header: t('ketoan:item.name'), width: 260 },
    { key: 'unit', header: t('ketoan:item.unit_short'), width: 70 },
    { key: 'before', header: t('ketoan:price.history.col_before'), type: 'money', width: 120 },
    { key: 'after', header: t('ketoan:price.history.col_after'), type: 'money', width: 120 },
    { key: 'chenh', header: t('ketoan:price.history.col_diff'), type: 'money', width: 110, value: (r) => (r.before !== null && r.after !== null ? r.after - r.before : null) },
    { key: 'source', header: t('ketoan:price.history.col_source'), width: 110, value: (r) => t(`ketoan:price.history.source_${r.source.replace('-', '_')}`) },
  ];
  return (
    <Modal wide title={t('ketoan:price.history.title', { name })} onClose={onClose} helpKey="bang-gia"
      footer={<>
        {rows.length > 0 && <button type="button" className="btn" onClick={() => xuat.current?.()}>{t('grid.export')}</button>}
        <button type="button" className="btn btn-primary" autoFocus onClick={onClose}>{t('ui.close')}</button>
      </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }} data-no-dirty>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div className="field"><label>{t('ketoan:item.code')}</label>
            <input className="input" value={ma} onChange={(e) => setMa(e.target.value)} placeholder={t('ketoan:price.history.sku_all')} style={{ width: 180 }} /></div>
          <div className="field"><label>{t('ketoan:price.history.from')}</label>
            <NgayInput className="input" value={tu} onChange={(e) => setTu(e.target.value)} /></div>
          <div className="field"><label>{t('ketoan:price.history.to')}</label>
            <NgayInput className="input" value={den} onChange={(e) => setDen(e.target.value)} /></div>
          <span className="muted" style={{ fontSize: 12, marginBottom: 6 }}>{t('ketoan:price.history.note')}</span>
        </div>
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : (
          <DataGrid gon storageKey="dm14-lich-su-gia-v1" exportName={`lich-su-gia-${code}`} exportRef={xuat} rows={rows}
            rowKey={(r) => `${r.at}|${r.sku}|${r.unit}`} maxHeight="60vh" footerLabel={false}
            emptyText={t('ketoan:price.history.empty')} columns={columns} />
        )}
      </div>
    </Modal>
  );
}
